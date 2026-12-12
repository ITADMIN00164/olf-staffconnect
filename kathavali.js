/* Kathavali requisition - the Kathavali sub-tab of Awards & Gifts -> Gifts.

   Every month, each Programme Officer (PO) needs some copies of Vinoba Kathavali
   sent to an address. That PO's Reporting Manager types the address and the
   quantity here.

   Who is a PO       Employees, Dept exactly "Program Implementation", and Active.
   Who may fill a row  that PO's Reporting Manager (as written in Employees),
                     the Kathavali account chosen in Settings, and a Staff Connect
                     Admin. Everyone else sees the table and can download it.
   The Kathavali account and Admins also open a month, set its last date, lock
   and unlock it (the whole month, or one PO's row).

   The month locks itself after its last date. The database refuses edits to a
   locked month as well (sql/kathavali-setup.sql), so the page is not the only guard.

   It borrows the Supabase connection, the signed-in person and the pop-ups
   from award.js through window.AwardKit. */
(function () {
  "use strict";

  // A year here runs April to March ("2026-27"). The first one is 2026-27; later ones
  // appear by themselves: on 1 April 2027 the tab opens on 2027-28.
  var FIRST_YEAR = 2026;
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
                     "August", "September", "October", "November", "December"];
  var PO_DEPT = "program implementation";
  var MAX_QTY = 1000000;
  var SETUP_FILE = "sql/kathavali-setup.sql";
  var ACCOUNTS_FILE = "sql/kathavali-accounts.sql";

  var S = fresh();

  function fresh() {
    return {
      started: false,
      employees: [],          // everyone in Employees
      byKey: {},              // PO key -> their Employees record
      emailByName: {},        // a name -> that person's email, when only one person has it
      nameByEmail: {},
      owners: [],             // [{ email, name }] the Kathavali accounts
      monthRows: {},          // "2026-04-01" -> row of kathavali_months
      month: defaultMonth(),
      lines: [],
      edits: {},              // line id -> { address, quantity } typed but not saved
      saving: {},
      editing: {},            // line id -> true while its pencil is on
      filters: { q: "", state: "", district: "", manager: "", status: "" },
      settingsError: "",
      accBusy: false,
      busy: false,
      error: ""
    };
  }

  // ------------------------------------------------------------ small helpers

  function kit() { return window.AwardKit || {}; }
  function db() { return kit().db ? kit().db() : null; }
  function root() { return document.getElementById("kv-root"); }
  function esc(s) {
    return String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); }
  function me() { return kit().myEmail ? kit().myEmail() : ""; }
  function myName() {
    var e = window.__olfEmployee || {}, u = window.__olfUser || {};
    return String(e["Name"] || u.name || u.displayName || u.email || "").trim();
  }
  function isAdmin() { return !!(kit().isAppAdmin && kit().isAppAdmin()); }
  function isOwner() { var m = me(); return !!m && S.owners.some(function (o) { return o.email === m; }); }
  function isController() { return isAdmin() || isOwner(); }

  // Today in India, the same day the database uses for the last date.
  function today() {
    try { return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); }
    catch (e) { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function addDays(iso, n) {
    var p = iso.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }
  function niceDate(iso) {
    if (!iso) return "";
    var p = String(iso).slice(0, 10).split("-").map(Number);
    return p[2] + " " + MONTH_NAMES[p[1] - 1].slice(0, 3) + " " + p[0];
  }
  // "12 Dec 2026, 3:42 pm" in Indian time.
  function niceStamp(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    if (isNaN(d)) return "";
    var day = niceDate(d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
    var time = d.toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
    return day + ", " + time;
  }

  // The year a month belongs to, as the year it starts in: Feb 2027 -> 2026.
  function yearOf(iso) {
    var p = iso.split("-").map(Number);
    return p[1] >= 4 ? p[0] : p[0] - 1;
  }
  function currentYear() { return yearOf(today().slice(0, 7) + "-01"); }
  function lastYear() { return Math.max(currentYear() + 1, FIRST_YEAR); }   // one year ahead can be opened early
  function yearLabel(y) { return y + "\u2013" + String(y + 1).slice(2); }
  function monthList(y) {
    var out = [], m = 4, yy = y;
    for (var i = 0; i < 12; i++) {
      out.push(yy + "-" + pad(m) + "-01");
      if (++m > 12) { m = 1; yy++; }
    }
    return out;
  }
  function defaultMonth() {
    var now = today().slice(0, 7) + "-01", first = FIRST_YEAR + "-04-01";
    return now < first ? first : now;
  }
  function monthName(iso) {
    var p = iso.split("-").map(Number);
    return MONTH_NAMES[p[1] - 1] + " " + p[0];
  }
  function shortMonth(iso) {
    var p = iso.split("-").map(Number);
    return MONTH_NAMES[p[1] - 1].slice(0, 3) + " " + String(p[0]).slice(2);
  }

  // ------------------------------------------------------------- the people

  function isActive(e) { return norm(e["Status"] || "Active") !== "inactive"; }
  function isPo(e) { return norm(e["Dept"]) === PO_DEPT && isActive(e); }
  function keyOf(e) {
    var mail = String(e["Email"] || "").trim().toLowerCase();
    return mail || (e.id ? "id:" + e.id : "");
  }
  function joinMulti(v) {
    return String(v || "").split(/[;,]/).map(function (x) { return x.trim(); }).filter(Boolean).join(", ");
  }

  function indexEmployees(list) {
    S.employees = list || [];
    S.byKey = {}; S.nameByEmail = {};
    var byName = {};
    S.employees.forEach(function (e) {
      var mail = String(e["Email"] || "").trim().toLowerCase(), k = keyOf(e);
      if (k) S.byKey[k] = e;
      if (mail) {
        S.nameByEmail[mail] = String(e["Name"] || "").trim();
        var n = norm(e["Name"]);
        if (n) {                            // two people with one name cannot be told apart
          var had = byName[n], active = isActive(e);
          if (!had) byName[n] = { email: mail, active: active };
          else if (had.email !== mail) {
            if (active && !had.active) byName[n] = { email: mail, active: true };
            else if (active === had.active) had.email = "";
          }
        }
      }
    });
    S.emailByName = {};
    Object.keys(byName).forEach(function (n) { if (byName[n].email) S.emailByName[n] = byName[n].email; });
  }

  // The Reporting manager column holds an address, or sometimes a name.
  function managerRaw(emp) {
    return emp ? String(emp["Reporting manager"] || emp["Reporting Manager"] || "").trim() : "";
  }
  function managerEmail(emp) {
    var raw = managerRaw(emp).toLowerCase();
    if (!raw) return "";
    return raw.indexOf("@") >= 0 ? raw : (S.emailByName[norm(raw)] || "");
  }
  function managerLabel(emp) {
    var raw = managerRaw(emp);
    if (!raw) return "";
    if (raw.indexOf("@") >= 0) return S.nameByEmail[raw.toLowerCase()] || raw;
    return raw;
  }

  // ------------------------------------------------------------ month state

  function monthRow() { return S.monthRows[S.month] || null; }
  function isClosed(m) {
    return !!m && (m.locked || (!!m.deadline && today() > m.deadline));
  }
  function rowUnlocked(line) { return !!line.open_until && today() <= line.open_until; }
  // Open for typing, as far as the calendar goes.
  function timeAllows(line) {
    var m = monthRow();
    return !!m && (!isClosed(m) || rowUnlocked(line));
  }
  function isManagerOf(line) {
    var emp = S.byKey[line.po_key];
    var mgr = managerEmail(emp);
    return !!mgr && mgr === me();
  }
  function canEdit(line) {
    return timeAllows(line) && (isController() || isManagerOf(line));
  }
  function filled(line, edit) {
    var q = edit ? edit.quantity : line.quantity;
    var a = edit ? edit.address : line.address;
    if (q === null || q === undefined || q === "") return false;
    return Number(q) === 0 || !!String(a || "").trim();
  }
  function managerOfLine(line) { return managerLabel(S.byKey[line.po_key]); }

  // --------------------------------------------------------------- loading

  function failText(err) {
    var msg = (err && err.message) || String(err || "");
    if (/kathavali_accounts/i.test(msg) && /(does not exist|schema cache|relation|could not find)/i.test(msg)) {
      return "Kathavali accounts are not in the database yet. Run " + ACCOUNTS_FILE + " in the Supabase SQL editor, then reload.";
    }
    if (/kathavali/i.test(msg) && /(does not exist|schema cache|relation|could not find)/i.test(msg)) {
      return "The Kathavali tables are not in the database yet. Run " + SETUP_FILE +
             " in the Supabase SQL editor, then reload.";
    }
    return msg || "Something went wrong.";
  }

  function loadEmployees() {
    if (typeof window.olfGetEmployees !== "function") return Promise.reject(new Error("Employees could not be read."));
    return window.olfGetEmployees().then(indexEmployees);
  }
  function loadAccounts() {
    return db().from("kathavali_accounts").select("email, name, added_by, added_at").order("added_at").then(function (r) {
      if (r.error) throw r.error;
      S.owners = (r.data || []).map(function (d) { return { email: String(d.email).toLowerCase(), name: d.name || "", added_by: d.added_by || "" }; });
    });
  }
  function loadMonths() {
    return db().from("kathavali_months").select("month, deadline, locked, opened_by, opened_at").then(function (r) {
      if (r.error) throw r.error;
      S.monthRows = {};
      (r.data || []).forEach(function (m) { S.monthRows[String(m.month).slice(0, 10)] = m; });
    });
  }
  function loadLines() {
    if (!monthRow()) { S.lines = []; return Promise.resolve(); }
    var month = S.month;
    return db().from("kathavali_lines")
      .select("id, month, po_key, po_email, po_name, district, state, address, quantity, open_until, filled_by, filled_at")
      .eq("month", month).order("po_name").limit(5000)
      .then(function (r) {
        if (r.error) throw r.error;
        if (month !== S.month) return;
        S.lines = r.data || [];
      });
  }

  function loadAll() {
    S.error = "";
    return Promise.all([loadEmployees(), loadAccounts(), loadMonths()])
      .then(loadLines)
      .catch(function (err) {
        S.error = failText(err);
        if (kit().reportError) kit().reportError("load Kathavali", err);
      });
  }

  // ------------------------------------------------------------- the screen

  function render() {
    var box = root();
    if (!box) return;
    if (S.error) {
      box.innerHTML = '<div class="kv-error" role="alert">' + esc(S.error) +
        '</div><button type="button" class="btn btn-ghost btn-sm" data-kv="reload">Try again</button>';
      return;
    }
    var m = monthRow();
    var html = headHtml() + monthStripHtml() + monthBarHtml(m);
    if (m) html += summaryHtml() + filtersHtml() + tableHtml();
    box.innerHTML = html;
    growAll();
    updateBar();
    var dl = box.querySelector("#kv-deadline");
    if (dl && m && m.deadline) dl.value = m.deadline;
  }

  var PENCIL = '<svg class="kv-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>';
  var LOCK = '<svg class="kv-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  var OPEN = '<svg class="kv-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';
  var DOWN = '<svg class="kv-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14"/></svg>';

  function headHtml() {
    var names = S.owners.map(function (o) { return o.name || o.email; });
    var acct = names.length
      ? '<span class="kv-acct" title="' + esc(names.join(", ")) + '">' + (names.length === 1 ? "Account: " : "Accounts: ") +
          esc(names.slice(0, 2).join(", ")) + (names.length > 2 ? " +" + (names.length - 2) : "") + "</span>"
      : (isAdmin() ? '<span class="kv-acct kv-warn-text">No account chosen. Add one in Settings.</span>' : "");
    return '<div class="kv-head"><div class="kv-title"><h3>Kathavali</h3>' + acct + "</div>" +
      '<div class="kv-head-btns">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-kv="excel"' + (monthRow() ? "" : " disabled") + '>' + DOWN + 'Excel</button>' +
      "</div></div>";
  }

  // ---- Settings tab, "Kathavali" section: who the Kathavali accounts are
  function accountsHtml() {
    if (S.settingsError) return '<div class="kv-error" role="alert">' + esc(S.settingsError) + "</div>";
    var have = {};
    S.owners.forEach(function (o) { have[o.email] = true; });
    var people = S.employees.filter(isActive).filter(function (e) {
      var mail = String(e["Email"] || "").trim().toLowerCase();
      return mail && !have[mail];
    }).sort(function (a, b) { return String(a["Name"]).localeCompare(String(b["Name"])); });
    var list = S.owners.length ? S.owners.map(function (o) {
      var ini = String(o.name || o.email).replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2)
        .map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "?";
      return '<li class="admin-row"><span class="admin-avatar" aria-hidden="true">' + esc(ini) + "</span>" +
        '<span class="admin-who"><b>' + esc(o.name || o.email) + "</b>" + (o.name ? "<span>" + esc(o.email) + "</span>" : "") + "</span>" +
        '<span class="admin-added">' + (o.added_by ? "added by " + esc(o.added_by) : "") + "</span>" +
        '<button type="button" class="btn btn-ghost btn-xs is-danger" data-kva="remove" data-email="' + esc(o.email) + '">Remove</button></li>';
    }).join("") : '<li class="admin-empty"><p>No account yet.</p></li>';
    return '<div class="aw-panel-head"><h3>Kathavali</h3></div>' +
      '<p class="kv-muted kv-set-note">Kathavali accounts can open a month, set the last date, lock and unlock, and fill any row.</p>' +
      '<div class="kv-acc-add"><div class="field field-sm"><label for="kv-acc-pick">Employee</label>' +
        '<select id="kv-acc-pick"><option value="">Choose a person</option>' +
        people.map(function (e) {
          var mail = String(e["Email"]).trim().toLowerCase();
          return '<option value="' + esc(mail) + '">' + esc(e["Name"]) + (e["Dept"] ? " \u00b7 " + esc(e["Dept"]) : "") + "</option>";
        }).join("") + '</select></div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-kva="add"' + (S.accBusy ? " disabled" : "") + '>Add</button></div>' +
      '<ul class="admin-list">' + list + "</ul>";
  }

  function renderSettings() {
    var box = document.getElementById("kv-settings-root");
    if (box) box.innerHTML = accountsHtml();
  }

  function onSettingsClick(e) {
    var b = e.target.closest && e.target.closest("[data-kva]");
    if (!b || S.accBusy) return;
    if (b.dataset.kva === "add") {
      var sel = document.getElementById("kv-acc-pick"), mail = sel && sel.value;
      if (!mail) { say("Choose a person", "Pick someone from the list first.", "warning"); return; }
      var name = S.nameByEmail[mail] || mail;
      S.accBusy = true; renderSettings();
      db().from("kathavali_accounts").insert({ email: mail, name: name, added_by: who() }).then(function (r) {
        S.accBusy = false;
        if (r.error) { renderSettings(); say("Could not add", failText(r.error), "warning"); return; }
        S.owners.push({ email: mail, name: name, added_by: who() });
        renderSettings();
      });
    } else if (b.dataset.kva === "remove") {
      var email = b.dataset.email, o = S.owners.filter(function (x) { return x.email === email; })[0];
      ask("Remove account", (o && (o.name || o.email) || email) + " will no longer be a Kathavali account.", "Remove", "danger").then(function (yes) {
        if (!yes) return;
        S.accBusy = true;
        db().from("kathavali_accounts").delete().eq("email", email).then(function (r) {
          S.accBusy = false;
          if (r.error) { say("Could not remove", failText(r.error), "warning"); return; }
          S.owners = S.owners.filter(function (x) { return x.email !== email; });
          renderSettings();
        });
      });
    }
  }

  // Called when the Settings tab opens (admins only see that tab).
  function showSettings() {
    var box = document.getElementById("kv-settings-root");
    if (!box || !db()) return;
    if (box.dataset.kvWired !== "1") { box.dataset.kvWired = "1"; box.addEventListener("click", onSettingsClick); }
    if (S.started) { renderSettings(); return; }
    box.innerHTML = '<p class="kv-muted">Loading\u2026</p>';
    Promise.all([loadEmployees(), loadAccounts()]).then(function () { S.settingsError = ""; renderSettings(); })
      .catch(function (err) { S.settingsError = failText(err); renderSettings(); });
  }

  function monthState(iso) {
    var m = S.monthRows[iso];
    if (!m) return { key: "none", label: "Not opened" };
    if (m.locked) return { key: "locked", label: "Locked" };
    if (m.deadline && today() > m.deadline) return { key: "locked", label: "Closed \u00b7 " + niceDate(m.deadline) };
    return { key: "open", label: m.deadline ? "Open \u00b7 until " + niceDate(m.deadline) : "Open" };
  }

  function monthStripHtml() {
    var y = yearOf(S.month);
    var bar = '<div class="kv-yearbar"><button type="button" class="kv-yr" data-kv="year" data-dir="-1" aria-label="Earlier year"' + (y <= FIRST_YEAR ? " disabled" : "") + '>&#8249;</button>' +
      '<span class="kv-yr-label">' + yearLabel(y) + '</span>' +
      '<button type="button" class="kv-yr" data-kv="year" data-dir="1" aria-label="Later year"' + (y >= lastYear() ? " disabled" : "") + '>&#8250;</button></div>';
    return bar + '<div class="kv-months" role="tablist" aria-label="Month">' + monthList(y).map(function (iso) {
      var st = monthState(iso);
      return '<button type="button" role="tab" class="kv-month is-' + st.key + (iso === S.month ? " is-on" : "") +
        '" data-kv="month" data-month="' + iso + '" aria-selected="' + (iso === S.month) + '" title="' + esc(st.label) + '">' +
        '<span class="kv-month-name">' + shortMonth(iso) + '</span><span class="kv-dot" aria-hidden="true"></span></button>';
    }).join("") + "</div>";
  }

  function monthBarHtml(m) {
    var name = monthName(S.month), ctl = isController();
    if (!m) {
      return '<div class="kv-bar"><div class="kv-bar-state"><b>' + name + '</b><span class="kv-tag is-none">Not opened</span></div>' +
        (ctl ? '<div class="kv-ctrls"><button type="button" class="btn btn-primary btn-sm" data-kv="open-month">Open month</button></div>' : "") + "</div>";
    }
    var st = monthState(S.month), closed = isClosed(m);
    var tag = '<span class="kv-tag is-' + st.key + '">' + (closed ? LOCK : "") + esc(st.label) + "</span>";
    var ctrls = "";
    if (ctl) {
      ctrls = '<div class="kv-ctrls">' +
        '<label class="kv-date">Last date <input type="date" id="kv-deadline" min="' + today() + '"></label>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-kv="set-date" disabled>Set</button>' +
        (closed
          ? '<button type="button" class="btn btn-primary btn-sm" data-kv="unlock-month">' + OPEN + "Unlock</button>"
          : '<button type="button" class="btn btn-ghost btn-sm" data-kv="lock-month">' + LOCK + "Lock</button>") +
        '<button type="button" class="btn btn-ghost btn-sm" data-kv="sync" title="Add POs who joined after this month was opened">Add POs</button>' +
        "</div>";
    }
    return '<div class="kv-bar"><div class="kv-bar-state"><b>' + name + "</b>" + tag + "</div>" + ctrls + "</div>";
  }

  function summaryHtml() {
    var total = S.lines.length, done = 0, copies = 0;
    S.lines.forEach(function (l) {
      if (filled(l)) done++;
      if (l.quantity) copies += Number(l.quantity);
    });
    var pending = total - done;
    var pct = total ? Math.round(done * 100 / total) : 0;
    var html = '<div class="kv-stats">' +
      '<div class="kv-prog-wrap"><div class="kv-prog-top"><strong>' + done + ' of ' + total + '</strong> filled<span>' + pct + '%</span></div>' +
      '<div class="kv-prog" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div></div>' +
      stat("Pending", pending, pending ? "is-warn" : "is-good") +
      stat("Total quantity", copies.toLocaleString("en-IN"), "") + "</div>";

    // Who is still pending, under their manager.
    if (pending) {
      var groups = {}, order = [];
      S.lines.forEach(function (l) {
        if (filled(l)) return;
        var k = managerOfLine(l) || "No manager";
        if (!groups[k]) { groups[k] = []; order.push(k); }
        groups[k].push(l.po_name);
      });
      order.sort(function (a, b) { return groups[b].length - groups[a].length || a.localeCompare(b); });
      html += '<details class="kv-pending"><summary>Who is still pending <span>' + pending + "</span></summary><ul>" +
        order.map(function (k) {
          return "<li><b>" + esc(k) + "</b> <span class=\"kv-muted\">(" + groups[k].length + ")</span> – " +
            groups[k].map(esc).join(", ") + "</li>";
        }).join("") + "</ul></details>";
    }
    return html;
  }
  function stat(label, value, cls) {
    return '<div class="kv-stat ' + cls + '"><small>' + label + "</small><strong>" + value + "</strong></div>";
  }

  function distinct(list, fn) {
    var seen = {};
    list.forEach(function (x) { var v = fn(x); if (v) seen[v] = 1; });
    return Object.keys(seen).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
  }
  function options(values, chosen, all) {
    return '<option value="">' + all + "</option>" + values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === chosen ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("");
  }
  function filtersHtml() {
    var f = S.filters;
    return '<div class="kv-filters">' +
      '<label class="kv-search"><span class="kv-sr">Search</span><input type="search" id="kv-q" placeholder="Search" value="' + esc(f.q) + '"></label>' +
      '<select id="kv-state" aria-label="State">' + options(distinct(S.lines, function (l) { return l.state; }), f.state, "All states") + "</select>" +
      '<select id="kv-district" aria-label="District">' + options(distinct(S.lines, function (l) { return l.district; }), f.district, "All districts") + "</select>" +
      '<select id="kv-manager" aria-label="Reporting manager">' + options(distinct(S.lines, managerOfLine), f.manager, "All managers") + "</select>" +
      '<select id="kv-status" aria-label="Status">' + options(["Pending", "Filled"], f.status, "All statuses") + "</select>" +
      '<span class="kv-count" id="kv-count"></span></div>';
  }

  function visibleLines() {
    var f = S.filters, q = norm(f.q);
    return S.lines.filter(function (l) {
      if (f.state && l.state !== f.state) return false;
      if (f.district && l.district !== f.district) return false;
      if (f.manager && managerOfLine(l) !== f.manager) return false;
      if (f.status && (f.status === "Filled") !== filled(l, S.edits[l.id])) return false;
      if (q && (norm(l.po_name) + " " + norm(l.district) + " " + norm(l.address)).indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) {
      if (!isController()) {                       // a manager's own POs come first
        var ea = canEdit(a) ? 0 : 1, eb = canEdit(b) ? 0 : 1;
        if (ea !== eb) return ea - eb;
      }
      return String(a.state || "").localeCompare(String(b.state || "")) ||
             String(a.district || "").localeCompare(String(b.district || "")) ||
             String(a.po_name).localeCompare(String(b.po_name));
    });
  }

  function tableHtml() {
    var rows = visibleLines();
    return '<div class="kv-scroll"><table class="kv-table"><thead><tr>' +
      "<th>PO</th><th>Reporting manager</th><th>Address</th><th>Quantity</th><th>Status</th><th></th>" +
      "</tr></thead><tbody id=\"kv-body\">" +
      (rows.length ? rows.map(rowHtml).join("")
        : '<tr><td colspan="6" class="kv-empty">' + (S.lines.length ? "Nothing matches." : "No Programme Officers found.") + "</td></tr>") +
      "</tbody></table></div>";
  }

  function statusHtml(l, e) {
    var ok = filled(l, e);
    return '<span class="kv-st ' + (ok ? "is-ok" : "is-wait") + '">' + (ok ? "Filled" : "Pending") + "</span>";
  }

  function rowHtml(l) {
    var editable = canEdit(l), editing = editable && !!S.editing[l.id], e = editing ? S.edits[l.id] : null;
    var addr = e ? e.address : (l.address || ""), qty = e ? e.quantity : (l.quantity === null || l.quantity === undefined ? "" : l.quantity);
    var mgr = managerOfLine(l);
    var locked = !timeAllows(l) && !!monthRow();
    var place = [l.district, l.state].filter(Boolean).join(", ");
    var lockNote = locked ? '<span class="kv-lock" title="Locked">' + LOCK + "Locked</span>"
                          : (isClosed(monthRow()) && rowUnlocked(l)
                              ? '<span class="kv-lock is-open" title="Unlocked by hand">Open until ' + niceDate(l.open_until) + "</span>" : "");
    var by = l.filled_at ? '<small class="kv-by">' + esc(l.filled_by || "") + "<br>" + niceStamp(l.filled_at) + "</small>" : "";

    var addrCell = editing
      ? '<textarea class="kv-addr" rows="1" maxlength="500" data-id="' + l.id + '" placeholder="Address" aria-label="Address for ' + esc(l.po_name) + '">' + esc(addr) + "</textarea>"
      : '<div class="kv-text">' + (addr ? esc(addr) : '<span class="kv-muted">\u2014</span>') + "</div>";
    var qtyCell = editing
      ? '<input class="kv-qty" type="number" inputmode="numeric" min="0" max="' + MAX_QTY + '" step="1" data-id="' + l.id + '" value="' + esc(qty) + '" placeholder="Qty" aria-label="Quantity for ' + esc(l.po_name) + '">'
      : '<div class="kv-text kv-num">' + (l.quantity === null || l.quantity === undefined ? '<span class="kv-muted">\u2014</span>' : esc(l.quantity)) + "</div>";

    var acts = isController() && locked
      ? '<button type="button" class="btn btn-ghost btn-xs" data-kv="unlock-row" data-id="' + l.id + '">' + OPEN + "Unlock</button>"
      : (editing
          ? '<button type="button" class="btn btn-primary btn-sm kv-save" data-kv="save" data-id="' + l.id + '">Save</button>' +
            '<button type="button" class="btn btn-ghost btn-sm kv-cancel" data-kv="cancel" data-id="' + l.id + '">Cancel</button>'
          : (editable ? '<button type="button" class="kv-pencil" data-kv="edit" data-id="' + l.id + '" title="Edit" aria-label="Edit ' + esc(l.po_name) + '">' + PENCIL + "</button>" : ""));

    return '<tr data-id="' + l.id + '" class="' + (editing ? "is-editing" : "") + (e ? " is-dirty" : "") + (editable ? " is-editable" : "") + '">' +
      '<td data-label="PO"><b>' + esc(l.po_name) + "</b>" + (place ? "<small>" + esc(place) + "</small>" : "") + "</td>" +
      '<td data-label="Manager">' + (mgr ? esc(mgr) : '<span class="kv-muted">\u2014</span>') + "</td>" +
      '<td data-label="Address">' + addrCell + "</td>" +
      '<td data-label="Quantity">' + qtyCell + "</td>" +
      '<td data-label="Status" class="kv-status">' + statusHtml(l, e) + lockNote + by + "</td>" +
      '<td class="kv-act">' + acts + "</td></tr>";
  }

  function refreshCount() {
    var n = document.getElementById("kv-count");
    if (n) n.textContent = visibleLines().length + " of " + S.lines.length + " shown";
  }
  function redrawTable() {
    var host = document.querySelector("#kv-root .kv-scroll");
    if (host) host.outerHTML = tableHtml();
    refreshCount();
    growAll();
    updateBar();
  }

  // A text box is one line until the address needs more.
  function grow(t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 160) + "px"; }
  function growAll() {
    Array.prototype.forEach.call(document.querySelectorAll("#kv-root .kv-addr"), grow);
  }

  // The bar at the bottom: appears only while something is typed and not saved.
  function updateBar() {}
  function flashSaved() {}

  function say(title, text, tone) { return kit().alert ? kit().alert(title, text, tone) : Promise.resolve(); }
  function ask(title, text, ok, tone) { return kit().confirm ? kit().confirm(title, text, ok, tone) : Promise.resolve(true); }
  function who() { return myName() || me(); }

  function dirtyCount() { return Object.keys(S.edits).length; }

  function goMonth(iso) {
    if (iso === S.month) return;
    var go = function () {
      S.month = iso; S.edits = {}; S.editing = {}; S.filters = { q: "", state: "", district: "", manager: "", status: "" };
      S.lines = []; render();
      loadLines().then(render).catch(function (err) { S.error = failText(err); render(); });
    };
    if (!dirtyCount()) return go();
    ask("Unsaved changes", "You typed in " + dirtyCount() + " row" + (dirtyCount() === 1 ? "" : "s") + " without saving. Leave this month and lose them?", "Leave")
      .then(function (yes) { if (yes) go(); });
  }

  // Another year: its current month if it is this year, otherwise its April.
  function goYear(dir) {
    var y = yearOf(S.month) + dir;
    if (y < FIRST_YEAR || y > lastYear()) return;
    goMonth(y === currentYear() ? today().slice(0, 7) + "-01" : y + "-04-01");
  }

  function reload() { refresh(); }

  // Also what the page-wide "Refresh data" button runs on this tab. Resolves false if the user backs out.
  function refresh() {
    if (!S.started) return Promise.resolve(true);
    var go = function () {
      S.edits = {}; S.editing = {};
      var box = root(); if (box) box.innerHTML = '<p class="kv-muted">Loading\u2026</p>';
      return loadAll().then(function () { render(); return true; });
    };
    if (!dirtyCount()) return go();
    return ask("Unsaved changes", "Refreshing will lose what you typed and did not save. Continue?", "Refresh")
      .then(function (yes) { return yes ? go() : false; });
  }

  function readEdit(l) {
    var e = S.edits[l.id];
    var qtyText = String(e ? e.quantity : (l.quantity === null || l.quantity === undefined ? "" : l.quantity)).trim();
    var address = String(e ? e.address : (l.address || "")).trim();
    var qty = null;
    if (qtyText !== "") {
      if (!/^\d+$/.test(qtyText) || Number(qtyText) > MAX_QTY) return { error: l.po_name + ": quantity must be a whole number, 0 or more." };
      qty = Number(qtyText);
    }
    if (qty && !address) return { error: l.po_name + ": add the address, because the quantity is more than 0." };
    return { address: address || null, quantity: qty };
  }

  function saveLine(l) {
    var v = readEdit(l);
    if (v.error) return Promise.resolve(v.error);
    if (S.saving[l.id]) return Promise.resolve("");
    S.saving[l.id] = true;
    return db().from("kathavali_lines")
      .update({ address: v.address, quantity: v.quantity, filled_by: who(), filled_at: new Date().toISOString() })
      .eq("id", l.id)
      .select("id, address, quantity, filled_by, filled_at, updated_at").single()
      .then(function (r) {
        delete S.saving[l.id];
        if (r.error) return l.po_name + ": " + failText(r.error);
        l.address = r.data.address; l.quantity = r.data.quantity;
        l.filled_by = r.data.filled_by; l.filled_at = r.data.filled_at;
        delete S.edits[l.id]; delete S.editing[l.id];
        return "";
      }, function (err) { delete S.saving[l.id]; return l.po_name + ": " + failText(err); });
  }

  function lineById(id) { return S.lines.filter(function (l) { return l.id === id; })[0]; }

  function saveOne(id) {
    var l = lineById(id);
    if (!l) return;
    if (!S.edits[id]) { delete S.editing[id]; redrawRow(id); return; }      // nothing changed: just close
    saveLine(l).then(function (err) {
      if (err) { say("Not saved", err, "warning"); return; }
      redrawTable(); refreshSummary(); flashSaved(1);
    });
  }

  function redrawRow(id) {
    var l = lineById(id), tr = document.querySelector('#kv-body tr[data-id="' + id + '"]');
    if (!l || !tr) return;
    var tmp = document.createElement("tbody");
    tmp.innerHTML = rowHtml(l);
    tr.replaceWith(tmp.firstChild);
    growAll();
  }

  function startEdit(id) {
    S.editing[id] = true;
    redrawRow(id);
    var a = document.querySelector('#kv-body tr[data-id="' + id + '"] .kv-addr');
    if (a) { a.focus(); a.setSelectionRange(a.value.length, a.value.length); }
  }

  function cancelEdit(id) {
    delete S.edits[id]; delete S.editing[id];
    redrawRow(id);
    refreshSummary();
  }

  function saveAll() {
    var ids = Object.keys(S.edits);
    if (!ids.length || S.busy) return;
    var btn = document.querySelector("#kv-savebar [data-kv=save-all]");
    S.busy = true;
    if (btn) { btn.disabled = true; btn.textContent = "Saving\u2026"; }
    var errors = [], saved = 0;
    ids.reduce(function (chain, id) {
      return chain.then(function () {
        var l = lineById(id);
        if (!l) return null;
        return saveLine(l).then(function (err) { if (err) errors.push(err); else saved++; });
      });
    }, Promise.resolve()).then(function () {
      S.busy = false;
      if (btn) { btn.disabled = false; btn.textContent = "Save all"; }
      redrawTable(); refreshSummary();
      if (errors.length) say(saved ? "Some rows were not saved" : "Not saved", errors.join("\n"), "warning");
      else if (saved) flashSaved(saved);
    });
  }

  function refreshSummary() {
    var old = document.querySelector("#kv-root .kv-stats");
    var det = document.querySelector("#kv-root .kv-pending");
    var open = det && det.open;
    var tmp = document.createElement("div");
    tmp.innerHTML = summaryHtml();
    if (old) {
      if (det) det.remove();
      old.replaceWith.apply(old, Array.prototype.slice.call(tmp.childNodes));
      var nd = document.querySelector("#kv-root .kv-pending");
      if (nd && open) nd.open = true;
    }
  }

  function openMonth() {
    var iso = S.month, name = monthName(iso);
    if (!isController()) return;
    ask("Open " + name + "?", "This lists every active Programme Officer.", "Open month").then(function (yes) {
      if (!yes) return;
      S.busy = true;
      loadEmployees()
        .then(function () { return db().from("kathavali_months").upsert({ month: iso, opened_by: who() }, { onConflict: "month", ignoreDuplicates: true }); })
        .then(function (r) {
          if (r.error) throw r.error;
          return syncLines(iso);
        })
        .then(function () { return loadMonths(); })
        .then(function () { return loadLines(); })
        .then(function () { S.busy = false; render(); })
        .catch(function (err) { S.busy = false; say("Could not open the month", failText(err), "warning"); });
    });
  }

  // Adds a row for every PO that has none yet in this month. Addresses come from the latest earlier month.
  function syncLines(iso) {
    return db().from("kathavali_lines").select("po_key").eq("month", iso).limit(5000).then(function (r) {
      if (r.error) throw r.error;
      var have = {};
      (r.data || []).forEach(function (x) { have[x.po_key] = 1; });
      var missing = S.employees.filter(function (e) { return isPo(e) && keyOf(e) && !have[keyOf(e)]; });
      if (!missing.length) return 0;
      return db().from("kathavali_lines").select("po_key, address, month").lt("month", iso)
        .not("address", "is", null).order("month", { ascending: false }).limit(5000)
        .then(function (p) {
          if (p.error) throw p.error;
          var last = {};
          (p.data || []).forEach(function (x) { if (!last[x.po_key] && x.address) last[x.po_key] = x.address; });
          var rows = missing.map(function (e) {
            var k = keyOf(e);
            return { month: iso, po_key: k, po_email: String(e["Email"] || "").trim().toLowerCase() || null,
                     po_name: String(e["Name"] || "").trim() || k, district: joinMulti(e["District"]) || null,
                     state: joinMulti(e["State"]) || null, address: last[k] || null };
          });
          var chunks = [], i;
          for (i = 0; i < rows.length; i += 400) chunks.push(rows.slice(i, i + 400));
          return chunks.reduce(function (chain, part) {
            return chain.then(function () {
              return db().from("kathavali_lines").upsert(part, { onConflict: "month,po_key", ignoreDuplicates: true })
                .then(function (w) { if (w.error) throw w.error; });
            });
          }, Promise.resolve()).then(function () { return rows.length; });
        });
    });
  }

  function syncPos() {
    var iso = S.month;
    loadEmployees().then(function () { return syncLines(iso); }).then(function (n) {
      return loadLines().then(function () { render(); say(n ? "Added " + n + " PO" + (n === 1 ? "" : "s") : "Nothing to add", n ? "" : "All active POs are listed.", "info"); });
    }).catch(function (err) { say("Could not add POs", failText(err), "warning"); });
  }

  function updateMonth(patch, done) {
    patch.updated_by = who(); patch.updated_at = new Date().toISOString();
    return db().from("kathavali_months").update(patch).eq("month", S.month).select().single().then(function (r) {
      if (r.error) throw r.error;
      S.monthRows[S.month] = r.data;
      render();
      if (done) done();
    }).catch(function (err) { say("Could not change the month", failText(err), "warning"); });
  }

  function setDate() {
    var input = document.getElementById("kv-deadline");
    var v = input ? input.value : "";
    if (v && v < today()) { say("Pick a later date", "The last date cannot be in the past.", "warning"); return; }
    updateMonth({ deadline: v || null });
  }
  function lockMonth() {
    ask("Lock " + monthName(S.month) + "?", "Nobody can change it until it is unlocked.", "Lock now", "danger")
      .then(function (yes) { if (yes) updateMonth({ locked: true }); });
  }

  // A small date question, because the pop-ups elsewhere cannot hold a field.
  function askDate(title, text, value, ok, optional) {
    return new Promise(function (resolve) {
      var veil = document.createElement("div");
      veil.className = "kv-veil";
      veil.innerHTML = '<div class="kv-dialog" role="dialog" aria-modal="true" aria-labelledby="kv-dt"><h4 id="kv-dt">' + esc(title) + "</h4><p>" + esc(text) + "</p>" +
        '<label class="kv-date">' + (optional ? "Last date (optional)" : "Last date") + ' <input type="date" id="kv-dd" min="' + today() + '" value="' + esc(value || "") + '"></label>' +
        '<p class="kv-err" id="kv-de" hidden></p>' +
        '<div class="kv-dialog-btns"><button type="button" class="btn btn-ghost btn-sm" data-x="no">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-x="ok">' + esc(ok) + "</button></div></div>";
      var host = document.querySelector(".award-page") || document.body;
      host.appendChild(veil);
      var input = veil.querySelector("#kv-dd"), err = veil.querySelector("#kv-de");
      input.focus();
      var done = function (answer) { document.removeEventListener("keydown", onKey, true); veil.remove(); resolve(answer); };
      var onKey = function (e) {
        if (e.key === "Escape") { e.stopPropagation(); done(false); }
        else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submit(); }
      };
      var submit = function () {
        var v = input.value;
        if (!v && !optional) { err.textContent = "Pick a date."; err.hidden = false; return; }
        if (v && v < today()) { err.textContent = "The date cannot be in the past."; err.hidden = false; return; }
        done({ date: v || null });
      };
      document.addEventListener("keydown", onKey, true);
      veil.addEventListener("click", function (e) {
        var b = e.target.closest("[data-x]");
        if (b) { if (b.dataset.x === "ok") submit(); else done(false); }
        else if (e.target === veil) done(false);
      });
    });
  }

  function unlockMonth() {
    askDate("Unlock " + monthName(S.month), "Choose a new last date, or leave it empty.", addDays(today(), 3), "Unlock month", true)
      .then(function (a) { if (a) updateMonth({ locked: false, deadline: a.date }); });
  }

  function unlockRow(id) {
    var l = lineById(id);
    if (!l) return;
    askDate("Unlock " + l.po_name, "Only this PO’s row opens, until the date you choose. Then it locks again by itself.", addDays(today(), 2), "Unlock row", false)
      .then(function (a) {
        if (!a) return;
        db().from("kathavali_lines").update({ open_until: a.date }).eq("id", id).select("id, open_until").single().then(function (r) {
          if (r.error) { say("Could not unlock", failText(r.error), "warning"); return; }
          l.open_until = r.data.open_until;
          redrawTable();
        });
      });
  }

  function download() {
    var m = monthRow();
    if (!m) return;
    var list = visibleLines();
    if (!list.length) { say("Nothing to download", "No rows match the filters.", "info"); return; }
    var rows = [["Month", "PO", "Email", "District", "State", "Reporting manager", "Address", "Quantity", "Status", "Filled by", "Filled on"]];
    list.forEach(function (l) {
      rows.push([monthName(S.month), l.po_name, l.po_email || "", l.district || "", l.state || "", managerOfLine(l),
                 l.address || "", l.quantity === null || l.quantity === undefined ? "" : l.quantity,
                 filled(l) ? "Filled" : "Pending", l.filled_by || "", l.filled_at ? niceStamp(l.filled_at) : ""]);
    });
    if (kit().saveExcel) {
      kit().saveExcel("Kathavali", rows, [28, 26, 30, 18, 16, 24, 54, 10, 10, 22, 14],
        "Kathavali-" + monthName(S.month).replace(" ", "-") + "-" + today() + ".xlsx");
    }
  }

  // ---------------------------------------------------------------- events

  function onClick(e) {
    var b = e.target.closest && e.target.closest("[data-kv]");
    if (!b || !root() || !root().contains(b)) return;
    switch (b.dataset.kv) {
      case "month": goMonth(b.dataset.month); break;
      case "year": goYear(Number(b.dataset.dir)); break;
      case "reload": reload(); break;
      case "excel": download(); break;
      case "open-month": openMonth(); break;
      case "set-date": setDate(); break;
      case "lock-month": lockMonth(); break;
      case "unlock-month": unlockMonth(); break;
      case "unlock-row": unlockRow(b.dataset.id); break;
      case "sync": syncPos(); break;
      case "save": saveOne(b.dataset.id); break;
      case "edit": startEdit(b.dataset.id); break;
      case "cancel": cancelEdit(b.dataset.id); break;
    }
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === "kv-q") { S.filters.q = t.value; redrawTable(); return; }
    if (t.id === "kv-deadline") {
      var set = document.querySelector("[data-kv=set-date]"), m = monthRow();
      if (set) set.disabled = t.value === ((m && m.deadline) || "");
      return;
    }
    var id = t.dataset && t.dataset.id;
    if (!id || !(t.classList.contains("kv-addr") || t.classList.contains("kv-qty"))) return;
    var l = lineById(id);
    if (!l) return;
    var cur = S.edits[id] || { address: l.address || "", quantity: l.quantity === null || l.quantity === undefined ? "" : String(l.quantity) };
    if (t.classList.contains("kv-addr")) cur.address = t.value; else cur.quantity = t.value;
    var same = String(cur.address).trim() === String(l.address || "").trim() &&
               String(cur.quantity).trim() === (l.quantity === null || l.quantity === undefined ? "" : String(l.quantity));
    if (same) delete S.edits[id]; else S.edits[id] = cur;
    if (t.classList.contains("kv-addr")) grow(t);
    var tr = t.closest("tr");
    if (tr) {
      tr.classList.toggle("is-dirty", !same);
      var st = tr.querySelector(".kv-status .kv-st");
      if (st) { var ok = filled(l, S.edits[id] || null); st.className = "kv-st " + (ok ? "is-ok" : "is-wait"); st.textContent = ok ? "Filled" : "Pending"; }
    }
    updateBar();
  }

  function onChange(e) {
    var map = { "kv-state": "state", "kv-district": "district", "kv-manager": "manager", "kv-status": "status" };
    var k = map[e.target.id];
    if (!k) return;
    S.filters[k] = e.target.value;
    redrawTable();
  }

  function onKey(e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "s" && dirtyCount()) {
      e.preventDefault();
      saveAll();
      return;
    }
    if (e.key === "Escape" && e.target.classList && (e.target.classList.contains("kv-addr") || e.target.classList.contains("kv-qty"))) {
      cancelEdit(e.target.dataset.id);
      return;
    }
    if (e.key === "Enter" && e.target.classList && e.target.classList.contains("kv-qty")) {
      e.preventDefault();
      saveOne(e.target.dataset.id);
    }
  }

  function wire() {
    var box = root();
    if (!box || box.dataset.kvWired === "1") return;
    box.dataset.kvWired = "1";
    box.addEventListener("click", onClick);
    box.addEventListener("input", onInput);
    box.addEventListener("change", onChange);
    box.addEventListener("keydown", onKey);
  }

  // -------------------------------------------------------------- the entry

  function mount() { S = fresh(); }

  function show() {
    var box = root();
    if (!box) return;
    wire();
    if (!db()) { box.innerHTML = '<p class="kv-muted">The database is not connected.</p>'; return; }
    if (S.started) { render(); return; }
    S.started = true;
    box.innerHTML = '<p class="kv-muted">Loading…</p>';
    loadAll().then(render);
  }

  window.Kathavali = { mount: mount, show: show, refresh: refresh, showSettings: showSettings };
})();
