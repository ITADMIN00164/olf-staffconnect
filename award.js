/* ===========================================================================
 *  Supabase connection.
 *
 *  Both values are meant to be public. The publishable key is the browser-side
 *  key and is safe to ship in frontend code; what actually guards the data is
 *  Row Level Security, defined in the files under sql/.
 *
 *  NEVER put the secret / service_role key here, or the database password from
 *  the direct connection string. Either one bypasses RLS.
 *
 *  To point this at a different project: Supabase Dashboard -> Connect ->
 *  copy Project URL and Publishable key.
 * ======================================================================== */

window.AWARD_CONFIG = {
  SUPABASE_URL: "https://rpnxpkwcpsbxswnowuhx.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_60Ynb6EZ6Qc2GHrdqERwpw_dUdH3dKD",
};

/* Award Management — the Staff Connect tab.
 *
 * Loaded after the Supabase UMD bundle index.html already pulls in; this tab
 * talks to a different project, so it keeps its own client. Places, roles and
 * people all come from the Employees directory, never from a table here.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------- config

  var PLACEHOLDER = /YOUR-PROJECT-REF|YOUR-ANON-PUBLIC-KEY/;
  var cfg = window.AWARD_CONFIG || {};
  var db = null;

  // --------------------------------------------------------------- element

  // Re-read on every mount: this page is a fragment the shell fetches when the
  // tab is opened, so these nodes do not exist at load time and are thrown
  // away and rebuilt each visit.
  var el = {};

  function cacheElements() {
    el = {
    setupBanner: document.getElementById("setup-banner"),
    setupTitle: document.getElementById("setup-banner-title"),
    setupDetail: document.getElementById("setup-banner-detail"),

    form: document.getElementById("requisition-form"),
    district: document.getElementById("district"),
    reqWhere: document.getElementById("req-where"),
    reqStock: document.getElementById("req-stock"),
    reqExcel: document.getElementById("req-excel"),
    levelsModal: document.getElementById("levels-modal"),
    levelsSub: document.getElementById("levels-sub"),
    levelsBody: document.getElementById("levels-body"),
    reqCount: document.getElementById("req-count"),
    reqClear: document.getElementById("req-clear"),
    deliveryExcel: document.getElementById("delivery-excel"),
    stockExcel: document.getElementById("stock-excel"),
    stockTemplate: document.getElementById("stock-template"),
    stockImport: document.getElementById("stock-import"),
    goLiveBar: document.getElementById("stock-golive"),
    resetModal: document.getElementById("reset-modal"),
    stockFile: document.getElementById("stock-file"),
    importModal: document.getElementById("import-modal"),
    importSub: document.getElementById("import-sub"),
    importBody: document.getElementById("import-body"),
    requesterName: document.getElementById("requester-name"),
    requesterWho: document.getElementById("requester-who"),
    requesterSub: document.getElementById("requester-sub"),
    submitBtn: document.getElementById("submit-btn"),
    resetBtn: document.getElementById("reset-btn"),
    formBanner: document.getElementById("form-banner"),
    formBannerIcon: document.getElementById("form-banner-icon"),
    formBannerText: document.getElementById("form-banner-text"),

    refreshBtn: document.getElementById("refresh-btn"),
    subtabs: document.querySelectorAll(".award-page .aw-subtab"),
    modal: document.getElementById("requisition-modal"),
    newReqBtn: document.getElementById("new-req-btn"),
    listBanner: document.getElementById("list-banner"),
    listBannerText: document.getElementById("list-banner-text"),
    standingNote: document.getElementById("standing-note"),
    awardLines: document.getElementById("award-lines"),
    hoModal: document.getElementById("ho-modal"),
    hoHeading: document.getElementById("ho-heading"),
    hoSub: document.getElementById("ho-sub"),
    hoSummary: document.getElementById("ho-summary"),
    hoRemark: document.getElementById("ho-remark"),
    hoRemarkLabel: document.getElementById("ho-remark-label"),
    hoLinesField: document.getElementById("ho-lines-field"),
    hoLines: document.getElementById("ho-lines"),
    hoConfirm: document.getElementById("ho-confirm"),
    deliveryBody: document.getElementById("delivery-body"),
    stockYear: document.getElementById("stock-year"),
    stockState: document.getElementById("stock-state"),
    stockDivision: document.getElementById("stock-division"),
    stockDistrict: document.getElementById("stock-district"),
    stockFetch: document.getElementById("stock-fetch"),
    stockWhere: document.getElementById("stock-where"),
    stockModal: document.getElementById("stock-modal"),
    detailModal: document.getElementById("detail-modal"),
    logModal: document.getElementById("log-modal"),
    logSub: document.getElementById("log-sub"),
    logBody: document.getElementById("log-body"),
    detailHeading: document.getElementById("detail-heading"),
    detailSub: document.getElementById("detail-sub"),
    detailBody: document.getElementById("detail-body"),
    stockHeading: document.getElementById("stock-heading"),
    stockSub: document.getElementById("stock-sub"),
    stockFLabel: document.getElementById("stock-f-label"),
    stockLines: document.getElementById("stock-lines"),
    stockNote: document.getElementById("stock-note"),
    stockSave: document.getElementById("stock-save"),
    adminList: document.getElementById("admin-list"),
    adminEmail: document.getElementById("admin-email"),
    adminName: document.getElementById("admin-name"),
    adminAdd: document.getElementById("admin-add"),
    awardAdd: document.getElementById("award-add"),
    filterStatus: document.getElementById("filter-status"),
    reviewModal: document.getElementById("review-modal"),
    reviewSummary: document.getElementById("review-summary"),
    reviewLines: document.getElementById("review-lines"),
    reviewRemark: document.getElementById("review-remark"),
    reviewBanner: document.getElementById("review-banner"),
    reviewBannerText: document.getElementById("review-banner-text"),
    reviewApprove: document.getElementById("review-approve"),
    reviewDecline: document.getElementById("review-decline"),
    filterState: document.getElementById("filter-state"),
    filterDivision: document.getElementById("filter-division"),
    filterDistrict: document.getElementById("filter-district"),
    filterType: document.getElementById("filter-type"),
    filterMissing: document.getElementById("filter-missing"),
    filterManager: document.getElementById("filter-manager"),
    filterRequester: document.getElementById("filter-requester"),

    tbody: document.getElementById("requisitions-body"),
    tfoot: document.getElementById("requisitions-foot"),
    rowPill: document.getElementById("row-pill"),
    footCount: document.getElementById("foot-count"),
    };
  }

  // Every requisition row we've loaded; filtering happens in the browser.
  var allRequisitions = [];

  // Each migration adds columns; until it is run the row is read without
  // them. See loadRequisitions for how each flag gets turned off.
  var hasApproval = true;
  var hasItems = true;        // false until the multiple-awards migration runs
  var hasFulfilment = true;   // false until the fulfilment migration runs
  var hasEmails = true;       // false until the addresses migration runs
  var hasLog = true;          // false until sql/award-log-setup.sql is run
  var hasSent = true;         // false until sql/award-stock-setup.sql is run

  /* Where a requisition has got to.

       raised ─> verified ─> acknowledged ─> approved ─> dispatched ─> received
          │          │             │             │
          │          └──────── rejected ────────┘
          └── declined

     The approver's step is called "verified" and is stored as "approved", as
     it always was, so nothing already filed has to change. The step Head
     Office takes after acknowledging is "approved", stored as "ho_approved".

     declined is the approver turning it down; rejected is Head Office unable
     to fulfil it. Dispatch and receipt are likewise two events: Head Office
     knows it sent the award, only the requester knows it arrived. */
  var STAGES = {
    submitted:    { label: "Requested",    tone: "pending",  open: true  },
    approved:     { label: "Mgr verified", tone: "verified", open: true  },
    acknowledged: { label: "Mgr verified", tone: "verified", open: true  },   // old step, shown as verified
    ho_approved:  { label: "HO Approved",  tone: "hoapproved", open: true },
    on_hold:      { label: "HO on hold",   tone: "held",     open: true  },
    dispatched:   { label: "HO dispatched", tone: "sent", open: true },
    received:     { label: "Gift Received", tone: "done",   open: false },
    declined:     { label: "Mgr Declined", tone: "mgrdeclined", open: false },
    rejected:     { label: "HO Rejected",  tone: "declined", open: false }
  };

  // One state, two vantage points: receipt to the requester is delivery
  // completing to Head Office.
  function stageLabel(row, forHo) {
    var stage = STAGES[stageOf(row)];
    return (forHo && stage.hoLabel) || stage.label;
  }

  function stageOf(row) {
    var key = String((row && row.status) || "submitted").toLowerCase();
    return STAGES[key] ? key : "submitted";
  }

  /* The approver's part. Anything not still submitted has been past an
     approver, so it is read by what it is not - naming the stages meant each
     new one had to be remembered here too. */
  function statusOf(row) {
    var d = stageOf(row);
    if (d !== "submitted") {
      return { decision: d === "declined" ? "declined" : "approved",
               by: row.decided_by, byRole: row.decided_by_role,
               remark: row.decision_remark, at: row.decided_at };
    }
    return { decision: null };
  }

  /* Who an open requisition is sitting with - by name where there is one,
     by the role that has to act where there is not. A COO has no division,
     so none is named when they are the only ones left. */
  function waitingOn(row) {
    switch (stageOf(row)) {
      // Said simply: who may verify it depends on the level it was raised at and
      // the division, which the row already shows - "With Manager" is enough here.
      case "submitted":    return "Manager";

      // "acknowledged" is the old extra step; rows left there read as verified.
      case "approved":
      case "acknowledged": return "Head Office, to approve it";
      case "ho_approved":  return "Head Office, to send it";
      case "on_hold":      return "Head Office, who are waiting on stock";
      case "dispatched":
        var name = String(row.requester_name || "").trim();
        return (name || "the requester") + " or their manager, to confirm it arrived";

      // Settled. Nobody is waiting on anything.
      default: return "";
    }
  }

  /* Every step a requisition has been through, in order. The log is appended
     to and never rewritten, so a hold, a resume and a second hold all stay.
     Rows filed before the log column existed fall back to their columns. */
  var STEP_WORDS = {
    raised:       { label: "Requested",      tone: "start" },
    edited:       { label: "Gifts changed",  tone: "move"  },
    approved:     { label: "Mgr verified",   tone: "good"  },
    ho_approved:  { label: "HO Approved",    tone: "good"  },
    declined:     { label: "Mgr Declined",   tone: "bad"   },
    acknowledged: { label: "Acknowledged",   tone: "move"  },
    held:         { label: "HO on hold",     tone: "warn"  },
    resumed:      { label: "Taken off hold", tone: "move"  },
    dispatched:   { label: "HO dispatched",  tone: "move"  },
    not_received: { label: "Never arrived",  tone: "bad"   },
    received:     { label: "Gift Received",  tone: "good"  },
    rejected:     { label: "HO Rejected",    tone: "bad"   }
  };

  function trailOf(row) {
    var log = row && row.log;
    if (log && log.length) {
      return log.slice().sort(function (a, b) {
        return String(a.at || "").localeCompare(String(b.at || ""));
      }).map(function (e) {
        var word = STEP_WORDS[e.what] || { label: String(e.what || "Step"), tone: "move" };
        return { what: word.label, tone: word.tone, who: e.by || "",
                 when: e.at || "", note: e.note || "", email: e.email || "", gifts: e.gifts || null };
      });
    }

    // Nothing logged: read back what the columns can still tell us.
    var steps = [];
    var push = function (what, who, when, note, email) {
      if (who || when) {
        var word = STEP_WORDS[what];
        steps.push({ what: word.label, tone: word.tone, who: who || "",
                     when: when || "", note: note || "", email: email || "" });
      }
    };
    push("raised", row.requester_name, row.created_at, "", row.requester_email);
    if (row.decided_at) {
      push(stageOf(row) === "declined" ? "declined" : "approved",
           row.decided_by, row.decided_at, row.decision_remark, row.decided_by_email);
    }
    push("acknowledged", row.acknowledged_by, row.acknowledged_at);
    push("held", row.held_by, row.held_at);
    push("dispatched", row.dispatched_by, row.dispatched_at, row.ho_remark);
    push("not_received", row.issue_by, row.issue_at, row.issue_note);
    push("received", row.received_by, row.received_at, row.receipt_note);
    push("rejected", row.rejected_by, row.rejected_at, row.ho_remark);
    return steps;
  }

  function withLog(row, what, note, patch, gifts) {
    if (hasLog && what) patch.log = logEntry(row, what, note, gifts);
    return patch;
  }

  // The columns beside the log still record the latest of each step; the
  // log is the history, and it only ever grows.
  function logEntry(row, what, note, gifts) {
    var log = gifts ? logWithPast(row) : (row && row.log && row.log.slice()) || [];
    log.push({
      at: new Date().toISOString(),
      what: what,
      by: (signedInUser() || {}).name || myEmail() || "",
      email: myEmail() || null,
      note: note || null
    });
    if (gifts) log[log.length - 1].gifts = gifts;
    return log;
  }

  /* Who may raise a requisition and who may decide on one, both from the
     Department recorded in Employees. An approver has to sit above the level
     it was raised at:

       4  COO   Program Implementation COO    decides on DM, PM and PO
       3  DM    Program Implementation Div    decides on PM and PO
       2  PM    Program Implementation PM     decides on PO
       1  PO    Program Implementation        raises only

     Raising is for PO, PM and DM; the COO decides rather than asks. The
     directory spells PO both ways, hence the anchored patterns - a prefix
     match would make every variant look like a PO. */
  var ROLE_PATTERNS = [
    { re: /^program implementation\s*[-–]?\s*coo$/, role: "COO", level: 4 },
    { re: /^program implementation\s*[-–]?\s*div$/, role: "DM",  level: 3 },
    { re: /^program implementation\s*[-–]?\s*pm$/,  role: "PM",  level: 2 },
    { re: /^program implementation\s*[-–]?\s*po$/,  role: "PO",  level: 1 },
    { re: /^program implementation$/,                       role: "PO",  level: 1 }
  ];

  var ROLE_TITLES = {
    PO:  "Programme Officer",
    PM:  "Programme Manager",
    DM:  "Divisional Manager",
    COO: "Chief Operating Officer"
  };

  // What someone's department makes them, or null if it makes them nothing.
  function roleOfDepartment(dept) {
    var d = String(dept || "").trim().toLowerCase().replace(/\s+/g, " ");
    for (var i = 0; i < ROLE_PATTERNS.length; i++) {
      if (ROLE_PATTERNS[i].re.test(d)) {
        return { role: ROLE_PATTERNS[i].role, level: ROLE_PATTERNS[i].level };
      }
    }
    return null;
  }

  /* Null for anyone outside Programme Implementation, anyone with no
     Employees record, and anyone marked Inactive. */
  function myStanding() {
    var emp = window.__olfEmployee;
    if (!emp) return null;
    if (String(emp["Status"] || "Active").trim().toLowerCase() === "inactive") return null;

    var standing = roleOfDepartment(emp["Dept"]);
    if (!standing) return null;

    // Division is a many-valued field, so this is the set they cover.
    standing.divisions = splitSemicolons(emp["Division"]);
    return standing;
  }

  function splitSemicolons(value) {
    return String(value || "").split(/[;\r\n]/)
      .map(function (p) { return p.trim(); })
      .filter(Boolean);
  }

  /* An approver has to cover the division the requisition is for. The COO is
     the exception - no division is recorded against the role, because it sits
     above all of them. A blank Division on anyone else covers nothing, not
     everything: until it is filled in on the Employees tab they see no Review
     buttons. */
  function coversDivision(standing, row) {
    if (!standing) return false;
    if (standing.level >= 4) return true;            // the COO is org-wide

    var want = String((row && row.division_name) || "").trim().toLowerCase();
    if (!want) return false;                         // nothing to match on

    var mine = standing.divisions || [];
    for (var i = 0; i < mine.length; i++) {
      if (mine[i].trim().toLowerCase() === want) return true;
    }
    return false;
  }

  // PO, PM and DM raise; the COO decides instead, and everyone else sees
  // the list but not the button.
  function canRaise(standing)  { return !!standing && standing.level <= 3; }

  /* Legacy rows carry no level: they were filed before the role was
     recorded. Treating them as the lowest keeps them actionable rather than
     stranding them, which is the kinder failure for three test rows. */
  function levelRaisedAt(row) {
    var n = Number(row && row.requester_level);
    return n >= 1 && n <= 4 ? n : 1;
  }

  /* Head Office: the people who fulfil requisitions, kept in award_admins
     and managed from Settings. Matched on the signed-in address. */
  var hoAdmins = [];             // [{ email, name }]
  var hasAdmins = true;          // false until the fulfilment migration runs

  /* Messages and questions in this tab use one pop-up of its own, in the
     tab's colours, and never the browser's grey box. One at a time: a
     second waits for the first to be answered. */
  var AWP_ICONS = {
    info:     '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>',
    warning:  '<svg viewBox="0 0 24 24"><path d="M12 3.5l9 16H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/></svg>',
    question: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.8-1.1 1.6"/><circle cx="12" cy="16.6" r=".6" fill="currentColor"/></svg>',
    success:  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16 9.5"/></svg>'
  };
  var awpQueue = Promise.resolve();

  function awPopup(o) {
    awpQueue = awpQueue.then(function () {
      return new Promise(function (resolve) {
        var box = document.getElementById("aw-popup");
        if (!box) return resolve(o.cancel ? false : true);

        var tone = o.tone || (o.cancel ? "question" : "info");
        var icon = document.getElementById("awp-icon");
        icon.className = "awp-icon is-" + tone;
        icon.innerHTML = AWP_ICONS[tone] || AWP_ICONS.info;
        document.getElementById("awp-title").textContent = o.title || "";
        document.getElementById("awp-text").textContent = o.message || "";
        var ok = document.getElementById("awp-ok");
        var cancel = document.getElementById("awp-cancel");
        ok.textContent = o.ok || "OK";
        ok.classList.toggle("btn-danger", tone === "danger");
        ok.classList.toggle("btn-primary", tone !== "danger");
        cancel.textContent = o.cancel || "Cancel";
        cancel.hidden = !o.cancel;

        var done = function (answer) {
          box.classList.remove("is-open");
          document.removeEventListener("keydown", onKey, true);
          box.removeEventListener("click", onClick);
          resolve(answer);
        };
        var onClick = function (e) {
          if (e.target.closest("#awp-ok")) done(true);
          else if (e.target.closest("#awp-cancel") || e.target.closest("[data-awp-cancel]")) done(o.cancel ? false : true);
        };
        var onKey = function (e) {
          if (e.key === "Escape") { e.stopPropagation(); done(o.cancel ? false : true); }
          else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); done(true); }
        };
        box.addEventListener("click", onClick);
        document.addEventListener("keydown", onKey, true);
        box.classList.add("is-open");
        ok.focus();
      });
    });
    return awpQueue;
  }

  // A message with one button.
  function awAlert(title, message, tone) {
    return awPopup({ title: title, message: message, tone: tone || "info" });
  }
  // A question: resolves true on the main button, false on Cancel or Escape.
  function awConfirm(title, message, confirmText, tone) {
    return awPopup({ title: title, message: message, tone: tone || "question", ok: confirmText || "Continue", cancel: "Cancel" });
  }

  function myEmail() {
    var u = window.__olfUser || {};
    var e = window.__olfEmployee || {};
    return String(u.email || e["Email"] || "").trim().toLowerCase();
  }

  function isHoAdmin() {
    var mine = myEmail();
    if (!mine) return false;
    for (var i = 0; i < hoAdmins.length; i++) {
      if (String(hoAdmins[i].email || "").trim().toLowerCase() === mine) return true;
    }
    return false;
  }

  function isAppAdmin() {
    return String((window.__olfUser || {}).role || "").toLowerCase() === "admin";
  }

  /* Settings is for Staff Connect Admins alone: Head Office fulfils
     requisitions, appointing who does that is a different job. Admins exist
     in Firestore, independently of this list, so emptying it can never lock
     everybody out. */
  function canManageAdmins() { return isAppAdmin(); }

  /* What HO may do to a requisition at its current stage. Nothing before it
     has been verified - an unverified requisition is not HO's business
     yet. */
  function hoActions(row) {
    if (!isHoAdmin()) return [];
    switch (stageOf(row)) {
      // Head Office goes straight from verified to approve. Rows still sitting
      // at the old "acknowledged" step get the same buttons.
      case "approved":
      case "acknowledged": return ["approve", "hold", "reject"];
      case "ho_approved":  return ["dispatch", "hold", "reject"];
      // On hold is waiting, not refusing. Nothing is sent from here: the
      // hold is lifted first, so the row says the blocker was settled.
      case "on_hold":      return ["resume", "reject"];
      // Once it has been sent there is nothing left for HO to do and nothing
      // left to withhold; the next move belongs to the requester.
      default:             return [];
    }
  }

  /* Matched on the address where the row has one; rows filed before
     addresses were recorded fall back to the name, which is all they carry. */
  function isMine(row) {
    var mine = myEmail();
    var filed = String((row && row.requester_email) || "").trim().toLowerCase();
    if (mine && filed && filed === mine) return true;

    // The address on the row may be an old one: a renamed account, or one
    // since corrected in Employees. Then the person is found by name.
    var now = requesterEmailOf(row);
    if (mine && now && now === mine) return true;
    if (filed) return false;

    var myName = String((signedInUser() || {}).name || "").trim().toLowerCase();
    var theirName = String((row && row.requester_name) || "").trim().toLowerCase();
    return !!myName && myName === theirName;
  }

  /* Whoever raised it, or anyone above them in the reporting line (their manager,
     that manager's manager, and so on), may say it arrived or that it did not.
     The chain is read from the Reporting manager column in Employees, starting
     from the address on the row and, if that is no longer in Employees, from
     the requester's current one. */
  function isAboveRequester(row) {
    var me = myEmail();
    if (!me) return false;
    var filed = String((row && row.requester_email) || "").trim().toLowerCase();
    var starts = [filed, requesterEmailOf(row)];
    for (var s = 0; s < starts.length; s++) {
      var cur = starts[s];
      if (!cur || (s === 1 && cur === filed)) continue;
      var seen = {};
      for (var i = 0; i < 15 && cur && !seen[cur]; i++) {
        seen[cur] = true;
        cur = managerByEmail[cur] || "";
        if (cur === me) return true;
      }
    }
    return false;
  }

  /* The requester cannot be found in Employees at all - neither by the
     address on the row nor by name - so nobody can be shown the button.
     Then the IT Admin may confirm, as with verifying, so it is not stuck. */
  function requesterUnplaced(row) {
    if (!managersAt) return false;                   // Employees not read: no way to tell
    var now = requesterEmailOf(row);
    return !now || !Object.prototype.hasOwnProperty.call(nameByEmail, now);
  }

  function canActOnArrival(row) {
    return isMine(row) || isAboveRequester(row) ||
           (isAppAdmin() && requesterUnplaced(row));
  }

  function canConfirmReceipt(row) {
    return stageOf(row) === "dispatched" && canActOnArrival(row);
  }

  // Dispatched and nothing came; otherwise a lost parcel leaves the row
  // open for ever.
  function canReportIssue(row) {
    return stageOf(row) === "dispatched" && canActOnArrival(row);
  }

  /* Who may verify a requisition: the requester's Reporting Manager, as written
     in the Employees tab - and nobody else. No level, no division, no department.
     Only when the requester has no manager on record (or the requisition carries
     no address to look one up by) may the IT Admin do it, so nothing is left
     with nobody to act. */
  var managerByEmail = {};       // requester's email -> their reporting manager's email (all lower case)
  var nameByEmail = {};          // anyone's email -> their name, to show a manager by name
  var emailByName = {};          // a name (lower case) -> that person's email, when only one person has it
  var managersAt = 0;            // when that list was last read
  var MANAGERS_FRESH_MS = 60000;

  function ensureManagers() {
    if (Date.now() - managersAt < MANAGERS_FRESH_MS) return Promise.resolve();
    if (typeof window.olfGetEmployees !== "function") return Promise.resolve();
    return window.olfGetEmployees().then(function (list) {
      var map = {}, names = {}, byName = {};
      (list || []).forEach(function (e) {
        var mine = String(e["Email"] || "").trim().toLowerCase();
        if (mine) {
          map[mine] = String(e["Reporting manager"] || e["Reporting Manager"] || "").trim().toLowerCase();
          names[mine] = String(e["Name"] || "").trim();
          var key = nameKey(e["Name"]);
          if (key) {
            // Two people with one name cannot be told apart, so neither is used.
            var active = String(e["Status"] || "Active").trim().toLowerCase() !== "inactive";
            var had = byName[key];
            if (!had) byName[key] = { email: mine, active: active };
            else if (had.email !== mine) {
              if (active && !had.active) byName[key] = { email: mine, active: true };
              else if (active === had.active) had.email = "";
            }
          }
        }
      });
      managerByEmail = map;
      nameByEmail = names;
      emailByName = {};
      Object.keys(byName).forEach(function (k) { if (byName[k].email) emailByName[k] = byName[k].email; });
      managersAt = Date.now();
      applyStanding();                 // the note under the heading depends on who reports to me
    }).catch(function (err) {
      console.warn("Could not read the reporting managers from Employees:", err);
    });
  }

  function nameKey(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  /* The requester's address as Employees has it now. The address on the row
     is kept when Employees still knows it; when it does not (an account
     renamed or an Email corrected since the requisition was raised), the
     requester is found by name instead. */
  function requesterEmailOf(row) {
    var filed = String((row && row.requester_email) || "").trim().toLowerCase();
    if (filed && Object.prototype.hasOwnProperty.call(nameByEmail, filed)) return filed;
    return emailByName[nameKey(row && row.requester_name)] || filed;
  }

  function reportingManagerOf(row) {
    var em = requesterEmailOf(row);
    return em ? (managerByEmail[em] || "") : "";
  }

  function canDecide(standing, row) {
    if (statusOf(row).decision) return false;        // already settled
    var me = myEmail();
    if (!me) return false;
    var manager = reportingManagerOf(row);
    if (manager) return manager === me;
    return isAppAdmin();                             // no manager on record: IT Admin
  }

  /* The name on a requisition comes from the signed-in user, preferring their
     Employees record - that is the name the rest of the directory shows - over
     whatever Google has as a display name. */
  function signedInUser() {
    var emp  = window.__olfEmployee || null;
    var user = window.__olfUser || null;

    var name = (emp && String(emp["Name"] || "").trim()) ||
               (user && String(user.displayName || "").trim()) || "";
    var mail = (user && String(user.email || "").trim()) ||
               (emp && String(emp["Email"] || "").trim()) || "";
    var role = (emp && String(emp["Designation"] || "").trim()) || "";

    if (!name && mail) name = mail.split("@")[0];
    return name ? { name: name, email: mail, role: role } : null;
  }

  function showSignedInUser() {
    var who = signedInUser();
    if (!el.requesterName) return;

    if (!who) {
      el.requesterName.textContent = "Not signed in";
      el.requesterSub.textContent = "";
      if (el.requesterWho) el.requesterWho.removeAttribute("title");
      return;
    }

    el.requesterName.textContent = who.name;

    // Their job title rather than their address: it is shorter, it is what the
    // header beside it shows, and a full address made the field the loudest
    // thing in the row. The address is still there on hover for anyone
    // checking which account they are filing under.
    el.requesterSub.textContent = who.role || who.email || "";
    if (el.requesterWho && who.email) el.requesterWho.title = who.email;
  }

  // ----------------------------------------------------------- small utils

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function todayLocalISO() {
    var now = new Date();
    var m = String(now.getMonth() + 1).padStart(2, "0");
    var d = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + m + "-" + d;
  }

  // 'YYYY-MM-DD' -> '12 Oct 2026'. Split by hand rather than using Date(),
  // which would read a bare date string as UTC and shift it a day.
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function formatDate(iso) {
    if (!iso) return "—";
    var parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    var month = MONTHS[Number(parts[1]) - 1] || parts[1];
    return Number(parts[2]) + " " + month + " " + parts[0];
  }

  function formatTimestamp(value) {
    if (!value) return "—";
    var dt = new Date(value);
    if (isNaN(dt.getTime())) return String(value);
    var hh = String(dt.getHours()).padStart(2, "0");
    var mm = String(dt.getMinutes()).padStart(2, "0");
    return formatDate(
      dt.getFullYear() + "-" +
      String(dt.getMonth() + 1).padStart(2, "0") + "-" +
      String(dt.getDate()).padStart(2, "0")
    ) + ", " + hh + ":" + mm;
  }

  function setFieldError(input, errorId, message) {
    var node = document.getElementById(errorId);
    if (node) node.textContent = message || "";
    if (input) input.classList.toggle("invalid", Boolean(message));
  }

  function clearFieldErrors() {
    ["state", "division", "district", "award-type", "requester", "quantity"]
      .forEach(function (id) {
        var node = document.getElementById(id + "-error");
        if (node) node.textContent = "";
        var input = document.getElementById(id);
        if (input) input.classList.remove("invalid");
      });
  }

  /* Drawn from here rather than written into the fragment: Live Server
     treats a fragment containing inline <svg> as a document to inject its
     reload script into, and truncates the response. */
  var ICONS = {
    medal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="m12 6.6 .9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 8.7l2-.3z"/><path d="M8.6 13.6 7 21l5-2.8 5 2.8-1.6-7.4"/></svg>',
    event: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4"/><path d="m12 12.3.95 1.95 2.15.3-1.55 1.5.37 2.1L12 17.1l-1.92 1.05.37-2.1L8.9 14.55l2.15-.3z"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="10" width="17" height="10.5" rx="1.5"/><rect x="3" y="6.5" width="18" height="3.5" rx="1"/><path d="M12 6.5v14M12 6.5C10 6.5 7.8 5.7 8 4.3c.2-1.5 2.2-1.4 3.2-.3.5.6.8 1.6.8 2.5Zm0 0c2 0 4.2-.8 4-2.2-.2-1.5-2.2-1.4-3.2-.3-.5.6-.8 1.6-.8 2.5Z"/></svg>',
    utilise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9 13l2.2 2.2L15.5 11"/></svg>',
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="9" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="5.5" rx="1.8"/><rect x="3.5" y="15.5" width="7" height="5" rx="1.8"/><rect x="13.5" y="12" width="7" height="8.5" rx="1.8"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9 11h6M9 15h4"/></svg>',
    boxes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="13" width="8" height="8" rx="1.6"/><rect x="13" y="13" width="8" height="8" rx="1.6"/><rect x="8" y="3" width="8" height="8" rx="1.6"/></svg>',
    tote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 8h13l1 12.5a1 1 0 0 1-1 1.1H5.5a1 1 0 0 1-1-1.1z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8M9 12.5v.5M15 12.5v.5"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
           'stroke-width="2" stroke-linecap="round">' +
           '<path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
           'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="m4.5 12.5 5 5 10-11"/></svg>',
    plus:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
           'stroke-width="2.2" stroke-linecap="round">' +
           '<path d="M12 5v14M5 12h14"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
           'stroke-width="2" stroke-linecap="round">' +
           '<path d="M6 6l12 12M18 6L6 18"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="2" stroke-linecap="round">' +
            '<circle cx="11" cy="11" r="6"/><path d="m16 16 4.5 4.5"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
              'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M12 4v10m0 0 4-4m-4 4-4-4M5 18h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
            'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 20V10m0 0 4 4m-4-4-4 4M5 5h14"/></svg>',
    stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/></svg>',
    truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M2 6h11v10H2zM13 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/>' +
           '<circle cx="17" cy="18" r="1.8"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    done:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/></svg>',
    stopped: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
             'stroke-linecap="round" stroke-linejoin="round">' +
             '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/>' +
            '<path d="M8 6H4v2a3 3 0 0 0 4 2.8M16 6h4v2a3 3 0 0 1-4 2.8M12 13v4M8.5 20h7M10 17h4"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
              'stroke-linecap="round" stroke-linejoin="round">' +
              '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
    doc:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
             'stroke-linecap="round" stroke-linejoin="round">' +
             '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    eye:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    gear:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<circle cx="12" cy="12" r="3"/>' +
           '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
    bag:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
           'stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
  };

  function paintIcons() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page [data-aw-icon]"),
      function (node) {
        var svg = ICONS[node.getAttribute("data-aw-icon")];
        if (svg) node.innerHTML = svg;
      }
    );
  }

  var ICON_CHECK =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5 10-11"/></svg>';

  var ICON_ALERT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round"><path d="M12 8v5M12 16.5v.01"/><circle cx="12" cy="12" r="9"/></svg>';

  // kind: "ok" -> green banner with a tick, "bad" -> red banner with an alert.
  function setFormStatus(message, kind) {
    if (!message) {
      el.formBanner.hidden = true;
      el.formBannerText.textContent = "";
      return;
    }
    var bad = kind === "bad";
    el.formBannerIcon.innerHTML = bad ? ICON_ALERT : ICON_CHECK;
    el.formBannerText.textContent = message;
    el.formBanner.className = "banner " + (bad ? "banner-error" : "banner-success");
    el.formBanner.hidden = false;
  }

  function setRowPill(text) {
    if (el.rowPill) el.rowPill.textContent = text;
  }

  function showSetupBanner(html, title) {
    if (title) el.setupTitle.textContent = title;
    el.setupDetail.innerHTML = html;
    el.setupBanner.hidden = false;
  }

  function placeholderRow(message, kind) {
    setRowPill(allRequisitions.length === 1 ? "1 item" : allRequisitions.length + " items");
    // Counted from the table rather than written down: the column count has
    // changed three times and a stale number leaves the message short of the
    // width, with a ragged edge where the row stops.
    var cols = document.querySelectorAll("#requisitions-table thead tr:last-child th").length || 1;
    var inner = escapeHtml(message);
    if (kind === "none") {
      inner = '<div class="req-empty">' + EMPTY_ART + '<p class="re-title">No requisitions yet</p>' +
        '<p class="re-sub">Raise the first one to get started.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-aw-new>' +
        '<i class="aw-icon" data-aw-icon="plus" aria-hidden="true"></i>New Requisition</button></div>';
    } else if (kind === "nomatch") {
      inner = '<div class="req-empty">' + EMPTY_ART + '<p class="re-title">No matches</p>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-aw-clear>Clear filters</button></div>';
    }
    el.tbody.innerHTML = '<tr class="placeholder-row"><td colspan="' + cols + '">' + inner + "</td></tr>";
    el.tfoot.hidden = true;
    if (kind) paintIcons();
  }

  // Replace a <select>'s options, keeping the current value if it survives.
  function fillSelect(select, items, firstLabel, getValue, getLabel) {
    var previous = select.value;
    var html = '<option value="">' + escapeHtml(firstLabel) + "</option>";
    items.forEach(function (item) {
      html += '<option value="' + escapeHtml(getValue(item)) + '">' +
              escapeHtml(getLabel(item)) + "</option>";
    });
    select.innerHTML = html;
    if (previous && select.querySelector('option[value="' + previous + '"]')) {
      select.value = previous;
    }
  }

  // ------------------------------------------------------------- bootstrap

  /* The Test tab holds two things: Stock Management, which is the rest of
     this file, and Award Management, a copy of the POM page's view kept in
     award-manage.js. That one starts the first time it is opened, since it
     fetches the district list and nothing else needs it. */
  var awardViewStarted = false;
  var dashViewStarted = false;
  var eventViewStarted = false;
  var evDashStarted = false;

  /* The top tabs are Stock Management, Award Utilisation and Event Management.
     Award Utilisation holds two views of its own, Award Management and the Award
     Data Dashboard, chosen with the small tabs under it. */
  var utilView = "award";
  var eventSub = "event";        // Events: "event" = Utilisations, "evdash" = Dashboard
  var currentTop = "event";      // the top tab on screen, for the page-wide Refresh data button

  /* The tabs last chosen are remembered for this browser tab, so a reload
     comes back to the same place. A new visit starts at the beginning. */
  var TABS_KEY = "olfAwardTabs";
  function keptTabs() {
    try { return JSON.parse(window.sessionStorage.getItem(TABS_KEY)) || {}; } catch (e) { return {}; }
  }
  function keepTab(key, value) {
    try {
      var kept = keptTabs();
      kept[key] = value;
      window.sessionStorage.setItem(TABS_KEY, JSON.stringify(kept));
    } catch (e) { /* storage switched off: the page just opens as usual */ }
  }

  // The tab under Gifts. Delivery and Settings can only open once Head Office is known.
  function restoreSubTab() {
    var name = keptTabs().sub;
    if (!name) return;
    Array.prototype.forEach.call(el.subtabs, function (tab) {
      if (tab.getAttribute("data-aw-subtab") === name && !tab.hidden) {
        showTab(el.subtabs, "data-aw-subtab", name);
      }
    });
  }

  // Run once per fresh page, in place of always opening on Events.
  function restoreTabs() {
    var kept = keptTabs();
    if (kept.util) utilView = kept.util === "dash" ? "dash" : "award";
    if (kept.event) eventSub = kept.event === "evdash" ? "evdash" : "event";
    if (kept.view === "gifts" || kept.view === "list") reqView = kept.view;
    var top = /^(event|util|stock)$/.test(kept.top) ? kept.top : "event";
    var button = document.querySelector('.award-page .aw-toptab[data-aw-top="' + top + '"]');
    if (button && button.parentElement.hidden) top = "event";     // locked by IT Admin
    showTopView(top);
    restoreSubTab();
  }

  function showTopView(which) {
    currentTop = which;
    var util = which === "util";
    var event = which === "event";
    var stock = document.getElementById("aw-view-stock");
    var awardView = document.getElementById("aw-view-award");
    var dashView = document.getElementById("aw-view-dash");
    var eventView = document.getElementById("aw-view-event");
    var evDashView = document.getElementById("aw-view-evdash");
    var utilBar = document.getElementById("aw-util-bar");
    var eventBar = document.getElementById("aw-event-bar");
    if (!stock || !awardView || !dashView || !eventView || !utilBar) return;

    var award = util && utilView === "award";
    var dash = util && utilView === "dash";
    var evDash = event && eventSub === "evdash" && !!evDashView;
    var evUtil = event && !evDash;

    stock.hidden = util || event;
    var actions = document.getElementById("aw-stock-actions");
    if (actions) actions.hidden = util || event;
    utilBar.hidden = !util;
    awardView.hidden = !award;
    dashView.hidden = !dash;
    eventView.hidden = !evUtil;
    if (evDashView) evDashView.hidden = !evDash;
    if (eventBar) eventBar.hidden = !event;
    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-toptab"),
      function (tab) {
        var on = tab.getAttribute("data-aw-top") === which;
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      }
    );
    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-utiltab[data-aw-util]"),
      function (tab) {
        var on = tab.getAttribute("data-aw-util") === utilView;
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      }
    );

    if (award && !awardViewStarted && typeof window.initAwardManageUI === "function") {
      awardViewStarted = true;
      window.initAwardManageUI();
    }
    if (dash && !dashViewStarted && typeof window.initAwardDashUI === "function") {
      dashViewStarted = true;
      window.initAwardDashUI();
    } else if (dash && typeof window.awardDashShown === "function") {
      window.awardDashShown();
    }
    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-utiltab[data-aw-ev]"),
      function (tab) {
        var on = tab.getAttribute("data-aw-ev") === (evDash ? "evdash" : "event");
        tab.classList.toggle("is-active", on);
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      }
    );

    if (evUtil && !eventViewStarted && typeof window.initAwardEventUI === "function") {
      eventViewStarted = true;
      window.initAwardEventUI();
    }
    if (evDash && !evDashStarted && typeof window.initAwardEvDashUI === "function") {
      evDashStarted = true;
      window.initAwardEvDashUI();
    } else if (evDash && typeof window.aedShown === "function") {
      window.aedShown();
    }
  }

  /* The page-wide Refresh data button. It reloads what the tab on screen
     shows, through the same code each view's own Refresh used, so unsaved
     edits are still asked about first. A view answers false when the user
     cancels. */
  function waitUntil(test, ms) {
    return new Promise(function (resolve) {
      var end = Date.now() + (ms || 20000);
      (function poll() {
        if (test() || Date.now() > end) return resolve();
        setTimeout(poll, 150);
      })();
    });
  }

  function refreshStockData() {
    var stockDone = new Promise(function (resolve) {
      loadStock(function () {
        refreshStockControls(); renderStock(); renderReqStock();
        resolve();
      });
    });
    loadAwardTypes();
    loadRequisitions();          // disables the Stock Refresh button until it has an answer
    return Promise.all([stockDone, waitUntil(function () { return !el.refreshBtn.disabled; })]);
  }

  function refreshCurrentView() {
    if (currentTop === "event") {
      var evFn = eventSub === "evdash" ? window.aedRefresh : window.aweRefresh;
      return typeof evFn === "function" ? evFn() : Promise.resolve(false);
    }
    if (currentTop === "util") {
      var fn = utilView === "dash" ? window.awardDashRefresh : window.awmRefreshAll;
      return typeof fn === "function" ? fn() : Promise.resolve(false);
    }
    // On the Kathavali tab, "Refresh data" reloads that tab's own list.
    var kv = document.getElementById("aw-subpanel-kathavali");
    if (kv && !kv.hidden && window.Kathavali) return window.Kathavali.refresh();
    return refreshStockData();
  }

  var refreshing = false;
  function runRefreshAll() {
    var btn = document.getElementById("aw-refresh-all");
    if (refreshing || !btn) return;
    var label = btn.querySelector(".aw-refresh-label");
    refreshing = true;
    btn.disabled = true;
    btn.classList.remove("is-done");
    btn.classList.add("is-busy");
    if (label) label.textContent = "Refreshing…";
    Promise.resolve()
      .then(refreshCurrentView)
      .catch(function (err) { console.error("Refresh failed:", err); return false; })
      .then(function (result) {
        refreshing = false;
        btn.disabled = false;
        btn.classList.remove("is-busy");
        if (result === false) { if (label) label.textContent = "Refresh data"; return; }
        btn.classList.add("is-done");
        if (label) label.textContent = "Updated";
        setTimeout(function () {
          if (refreshing) return;
          btn.classList.remove("is-done");
          if (label) label.textContent = "Refresh data";
        }, 1600);
      });
  }

  function showUtilView(which) {
    utilView = which === "dash" ? "dash" : "award";
    showTopView("util");
  }

  // Events holds two views: Utilisations (entering counts) and Dashboard (totals).
  function showEventView(which) {
    eventSub = which === "evdash" ? "evdash" : "event";
    showTopView("event");
  }

  function mount() {
    cacheElements();
    if (!el.form) return;        // the tab is not on screen

    awardViewStarted = false;      // a fresh page has a fresh Award Management view
    dashViewStarted = false;       // and a fresh dashboard
    eventViewStarted = false;      // and fresh event counts
    evDashStarted = false;         // and a fresh event dashboard
    eventSub = "event";            // Events opens on Utilisations
    utilView = "award";            // Award Utilisation opens on Award Management
    stockScope = "awards";

    allRequisitions = [];
    returnFocusTo = null;          // the node it pointed at is gone
    scrollLockedAt = null;
    document.body.style.overflow = "";   // in case we left with it locked
    paintIcons();
    showSignedInUser();
    applyStanding();
    showTab(el.subtabs, "data-aw-subtab", "requisition");
    applyAccess();

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      showSetupBanner(
        "Check your internet connection — the page pulls the library from " +
        "the jsDelivr CDN on first load — then reload.",
        "The Supabase library did not load."
      );
      disableForm();
      placeholderRow("Supabase library unavailable.");
      return;
    }

    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY ||
        PLACEHOLDER.test(cfg.SUPABASE_URL) ||
        PLACEHOLDER.test(cfg.SUPABASE_ANON_KEY)) {
      showSetupBanner(
        "Open <code>award.js</code> and replace the two placeholder values at " +
        "the top with your project's <strong>Project URL</strong> and " +
        "<strong>publishable key</strong> (Supabase Dashboard → Project " +
        "Settings → API), then reload this page."
      );
      disableForm();
      placeholderRow("Waiting for Supabase credentials at the top of award.js.");
      return;
    }

    // One client for the life of the page, not one per visit to the tab.
    if (!db) db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

    // The Kathavali tab (kathavali.js) borrows the connection, the person and the pop-ups.
    window.AwardKit = {
      db: function () { return db; },
      myEmail: myEmail,
      isAppAdmin: isAppAdmin,
      alert: awAlert,
      confirm: awConfirm,
      saveExcel: saveExcel,
      reportError: reportError
    };
    if (window.Kathavali) window.Kathavali.mount();

    wireEvents();
    loadAdmins(function () { applyAccess(); restoreSubTab(); renderRows(); });
    loadStock(function () {
      refreshStockControls(); renderStock(); renderReqStock();
    });
    loadGeography();
    loadAwardTypes();
    loadRequisitions();
  }

  // ------------------------------------------------------------- the tabs

  /* Works off each button's own attribute and the panel it names, rather
     than a list that would have to be kept in step with the markup. */
  function showTab(buttons, attr, name) {
    Array.prototype.forEach.call(buttons, function (tab) {
      var on = tab.getAttribute(attr) === name;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      // Only the selected tab is in the tab order; the arrow keys move
      // between them, which is how a tablist is meant to behave.
      tab.tabIndex = on ? 0 : -1;

      var panel = document.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
    });

    /* The count belongs to the list of requisitions. On the stock sheet it
       sat in the corner saying "3 items" about something that was not on
       screen. */
    if (el.rowPill) el.rowPill.hidden = name !== "requisition";

    // One sheet, two tabs: it goes where it is wanted, counting what that tab is about.
    if (name === "jute") showJuteSheet();
    else if (name === "stock") attachSheet("awards");
    else if (name === "kathavali" && window.Kathavali) window.Kathavali.show();
    else if (name === "settings" && window.Kathavali) window.Kathavali.showSettings();
  }

  function wireTabList(buttons, attr) {
    Array.prototype.forEach.call(buttons, function (tab) {
      tab.addEventListener("click", function () {
        showTab(buttons, attr, tab.getAttribute(attr));
        keepTab("sub", tab.getAttribute(attr));
      });
      tab.addEventListener("keydown", function (event) {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        var list = Array.prototype.slice.call(buttons);
        var next = list[(list.indexOf(tab) + (event.key === "ArrowRight" ? 1 : -1) +
                         list.length) % list.length];
        showTab(buttons, attr, next.getAttribute(attr));
        keepTab("sub", next.getAttribute(attr));
        next.focus();
        event.preventDefault();
      });
    });
  }

  // ----------------------------------------------------------- the dialog

  // Where focus was before the dialog opened, to put it back afterwards.
  var returnFocusTo = null;

  // Where the page behind was scrolled to, so locking it does not lose it.
  var scrollLockedAt = null;

  // What was last filed, so filing several for one place does not mean
  // choosing it again every time.
  var lastPlace = null;

  function openRequisitionModal() {
    returnFocusTo = document.activeElement;

    clearFieldErrors();
    setFormStatus("");
    resetAwardLines();

    // Built each time it opens, from the directory as it stands now.
    fillMyDistricts();

    // Put back where the last one was for, if that is still on offer.
    if (lastPlace) el.district.value = lastPlace.district;
    renderReqStock();

    el.modal.classList.add("is-open");
    document.addEventListener("keydown", onModalKeydown);

    // The page behind must not scroll under the dialog, and must not lose
    // its place when the scrollbar goes.
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";

    // Straight to the first thing that still needs choosing.
    var first = el.district.value
      ? el.awardLines.querySelector(".award-line-type")
      : el.district;
    if (first && typeof first.focus === "function") first.focus();
  }

  function closeRequisitionModal() {
    el.modal.classList.remove("is-open");
    document.removeEventListener("keydown", onModalKeydown);

    document.body.style.overflow = "";
    if (scrollLockedAt !== null) {
      window.scrollTo(0, scrollLockedAt);
      scrollLockedAt = null;
    }

    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
    returnFocusTo = null;
  }

  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), ' +
                  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function onModalKeydown(event) {
    if (event.key === "Escape") {
      event.stopPropagation();      // the shell closes its own popups on Escape
      closeRequisitionModal();
      return;
    }

    // Tab must stay inside the dialog. Without this it walks off into the
    // list behind, where nothing is visible and nothing can be reached back.
    if (event.key !== "Tab") return;

    var items = Array.prototype.filter.call(
      el.modal.querySelectorAll(FOCUSABLE),
      function (n) { return n.offsetParent !== null; }
    );
    if (!items.length) return;

    var first = items[0];
    var last  = items[items.length - 1];
    var here  = document.activeElement;

    if (event.shiftKey && (here === first || !el.modal.contains(here))) {
      last.focus();
      event.preventDefault();
    } else if (!event.shiftKey && here === last) {
      first.focus();
      event.preventDefault();
    }
  }

  function showListBanner(message) {
    if (!el.listBanner) return;
    el.listBannerText.textContent = message;
    el.listBanner.hidden = false;
  }

  /* Review. A decision cannot be taken back, so it gets a dialog rather
     than a button in the row. Declining asks for a reason; verifying may
     carry one. */
  var reviewing = null;          // the requisition under review

  // A colour for each kind of gift, in the lines of the summary.
  function giftToneClass(a) {
    var n = String(a.name || "").toLowerCase();
    if (n === "jute bag") return a.category === "Big" ? "g-big" : "g-small";
    if (n === "block") return "g-block";
    if (n === "district") return "g-district";
    if (/nanhe|\bns\b/.test(n)) return "g-ns";
    if (/shikshan|\bsu\b/.test(n)) return "g-su";
    if (n === "other") return "g-other";
    return "g-plain";
  }

  /* What is being decided on, for the Review and Head Office windows: who
     asked, for where and when, why, and what - each gift a line with its
     colour, its category and how many. */
  /* ------------------------------------------------- gifts at each stage

     Gifts may be added, changed or removed at every step up to receipt. Each
     step keeps its own copy of the list on its log entry (`gifts`), so nothing
     is overwritten. The columns still mean what they did:
       items             what the requester asks for
       dispatched_items  what Head Office is sending; once received, what arrived
     Rows filed before the copies existed are read from those two columns. */
  function itemOf(a) {
    var type = typeById(a.id) || {};
    var item = { award_type_id: a.id || null, code: type.code || null, name: a.name, quantity: a.quantity };
    if (a.hasCategory) {
      item.category = a.category;
      if (a.category === "Other") item.category_other = a.categoryOther;
    }
    return item;
  }
  // A list of items as comparable lines.
  function linesOf(items) { return items && items.length ? awardsOf({ items: items }) : []; }
  function lineKey(a) {
    return (a.name === "Jute Bag" ? "jute" : a.id) + "|" + (a.category || "") + "|" +
           String(a.categoryOther || "").toLowerCase();
  }
  function quantityMap(lines) {
    var map = {};
    lines.forEach(function (a) { map[lineKey(a)] = (map[lineKey(a)] || 0) + a.quantity; });
    return map;
  }
  function sameLines(a, b) {
    var x = quantityMap(a), y = quantityMap(b);
    var keys = Object.keys(x);
    return keys.length === Object.keys(y).length && keys.every(function (k) { return x[k] === y[k]; });
  }

  // What changed between two lists, in words.
  function changesBetween(before, after) {
    var was = quantityMap(before), is = quantityMap(after), seen = {}, out = [];
    before.concat(after).forEach(function (a) {
      var k = lineKey(a), name = awardChipLabel(a);
      if (seen[k]) return;
      seen[k] = true;
      if (was[k] === is[k]) return;
      if (was[k] === undefined) out.push({ key: k, tone: "add", short: "Added " + is[k].toLocaleString(), text: name + " added: " + is[k].toLocaleString() });
      else if (is[k] === undefined) out.push({ key: k, tone: "del", short: "Removed (was " + was[k].toLocaleString() + ")", text: name + " removed (was " + was[k].toLocaleString() + ")" });
      else out.push({ key: k, tone: "mod", short: was[k].toLocaleString() + " → " + is[k].toLocaleString(), text: name + ": " + was[k].toLocaleString() + " → " + is[k].toLocaleString() });
    });
    return out;
  }

  function requestedItems(row) {
    if (row.items && row.items.length) return row.items;
    return awardsOf(row).map(itemOf);
  }

  /* Older rows keep only a total for each gift in dispatched_items. It is
     shared back over the requested lines of that gift, in order. */
  function fromTotals(base, sent) {
    if (!sent || !sent.length) return null;
    if (sent.some(function (s) { return s.category; })) return sent;
    var left = quantitiesOf({ dispatched_items: sent, items: [] }, "dispatched");
    var lines = linesOf(base), lastOf = {};
    lines.forEach(function (a, i) { lastOf[a.id] = i; });
    var out = [];
    lines.forEach(function (a, i) {
      var have = left[a.id] || 0;
      var give = lastOf[a.id] === i ? have : Math.min(have, a.quantity);
      left[a.id] = have - give;
      if (give > 0) { var item = itemOf(a); item.quantity = give; out.push(item); }
    });
    return out;
  }

  function loggedGifts(row, what) {
    var log = (row && row.log) || [];
    for (var i = log.length - 1; i >= 0; i--) {
      if (log[i].what === what && log[i].gifts) return log[i].gifts;
    }
    return null;
  }

  // The list at each stage; null for a stage the requisition has not reached.
  function stageGifts(row) {
    var stage = stageOf(row);
    var rank = { submitted: 0, declined: 0, approved: 1, acknowledged: 1, ho_approved: 2,
                 dispatched: 3, received: 4 }[stage];
    if (rank === undefined) {                    // on hold or rejected: as far as it had got
      var passed = (row.log || []).some(function (e) { return e.what === "ho_approved"; }) ||
                   !!(row.dispatched_items && row.dispatched_items.length);
      rank = passed ? 2 : 1;
    }
    var g = { requested: requestedItems(row), verified: null, approved: null, dispatched: null, received: null };
    if (rank >= 1) g.verified = loggedGifts(row, "approved") || g.requested;
    if (rank >= 2) g.approved = loggedGifts(row, "ho_approved") || fromTotals(g.verified, row.dispatched_items) || g.verified;
    if (rank >= 3) g.dispatched = loggedGifts(row, "dispatched") || g.approved;
    if (rank >= 4) g.received = loggedGifts(row, "received") || g.dispatched;
    return g;
  }

  // The list as it stands now: what the next step starts from.
  function currentGifts(row) {
    var log = (row && row.log) || [];
    for (var i = log.length - 1; i >= 0; i--) if (log[i].gifts) return log[i].gifts;
    var g = stageGifts(row);
    return g.received || g.dispatched || g.approved || g.verified || g.requested;
  }

  /* Before a new copy is added, the steps already taken are given theirs, so an
     older row does not lose what its earlier steps held. */
  function logWithPast(row) {
    var g = stageGifts(row);
    var of = { raised: g.requested, approved: g.verified, ho_approved: g.approved, dispatched: g.dispatched };
    var past = (row && row.log) || [];
    /* What Head Office sent is the figure a shortage is measured against. A row
       with no dispatch step in its log would lose it the moment the receipt
       overwrites dispatched_items, so it is written down first. */
    if (g.dispatched && !past.some(function (e) { return e.what === "dispatched"; })) {
      past = past.concat([{ at: row.dispatched_at || new Date().toISOString(), what: "dispatched",
                            by: row.dispatched_by || "", email: null, note: null }]);
    }
    return past.map(function (e) {
      if (e.gifts || !of[e.what]) return e;
      var copy = {};
      Object.keys(e).forEach(function (k) { copy[k] = e[k]; });
      copy.gifts = of[e.what];
      return copy;
    });
  }

  /* The gifts, in the same words as the Sent & Received tab. Until something
     has been sent there is only a quantity to show. */
  function giftTableHtml(row) {
    var all = receiptOf(row);
    var sent = !!(all.length && all[0].sent !== null);
    var got = !!(all.length && all[0].got !== null);
    var lines = all.filter(function (l) { return sent ? l.sent || l.got : l.now; });
    var total = { a: 0, b: 0, c: 0 };
    var body = lines.map(function (l) {
      var short = got ? Math.max(0, l.sent - l.got) : null;
      total.a += sent ? l.sent : l.now; total.b += l.got || 0; total.c += short || 0;
      return rxLine(short ? "is-short" : "", escapeHtml(l.label),
        sent ? [rxFig(l.sent), rxFig(got ? l.got : null), rxMissing(short)] : [rxFig(l.now)]);
    }).join("");
    return '<div class="rx-table' + (sent ? "" : " is-one") + '">' +
      rxLine("rx-th", "Gift", sent ? ["HO dispatched", "Gift Received", "Missing"] : ["Quantity"]) + body +
      rxLine("rx-total", "Total", sent
        ? [rxFig(total.a), rxFig(got ? total.b : null), rxMissing(got ? total.c : null)]
        : [rxFig(total.a)]) +
    "</div>";
  }

  function rxLine(cls, name, cells) {
    return '<div class="rx-line ' + cls + '"><span class="rx-name">' + name + "</span>" +
      cells.map(function (c) { return '<span class="rx-num">' + c + "</span>"; }).join("") + "</div>";
  }
  function rxFig(v) { return v === null ? '<span class="is-none">\u2014</span>' : v.toLocaleString(); }
  function rxMissing(v) { return v ? '<b class="rx-short">' + v.toLocaleString() + "</b>" : rxFig(v); }

  /* ---- what was asked, what Head Office sent, what arrived ----

     Money goes out with these figures and the vendor is told when they do not
     match, so there is one place that works them out and everything - the
     list, the opened row, the tab and its spreadsheet - reads it. */
  function receiptOf(row) {
    var g = stageGifts(row);
    var lines = {
      asked: linesOf(g.requested),
      now: linesOf(currentGifts(row)),
      sent: g.dispatched ? linesOf(g.dispatched) : null,
      got: g.received ? linesOf(g.received) : null
    };
    var maps = {};
    var order = [], byKey = {}, addedAt = {};
    Object.keys(lines).forEach(function (k) { maps[k] = lines[k] ? quantityMap(lines[k]) : null; });

    var walk = [["", lines.asked], ["Verify", g.verified && linesOf(g.verified)],
                ["Approve", g.approved && linesOf(g.approved)], ["Dispatch", lines.sent],
                ["Receipt", lines.got], ["", lines.now]];
    walk.forEach(function (step) {
      (step[1] || []).forEach(function (a) {
        var k = lineKey(a);
        if (byKey[k]) return;
        byKey[k] = a; order.push(k);
        if (maps.asked[k] === undefined) addedAt[k] = step[0];
      });
    });

    return order.map(function (k) {
      return {
        key: k, label: awardChipLabel(byKey[k]), counted: !!byKey[k].id, addedAt: addedAt[k] || "",
        asked: maps.asked[k] || 0, now: maps.now[k] || 0,
        sent: maps.sent ? (maps.sent[k] || 0) : null,
        got: maps.got ? (maps.got[k] || 0) : null
      };
    });
  }

  // "Delivered": everything that actually arrived, even where it is more than was asked.
  function matchedOf(row) {
    if (stageOf(row) !== "received") return 0;
    return receiptOf(row).reduce(function (n, l) {
      return l.counted ? n + (l.got || 0) : n;
    }, 0);
  }

  function stepNote(row, what) {
    var log = row.log || [];
    for (var i = log.length - 1; i >= 0; i--) if (log[i].what === what) return String(log[i].note || "");
    return "";
  }

  // Under the editor at receipt: what was sent against what is being entered.
  function compareLines(box, panel) {
    if (!panel) return;
    var base = box.awBase;
    if (!base) { panel.innerHTML = ""; return; }
    var now = [];
    readAwardLines(box).forEach(function (l) {
      var n = Number(l.qty);
      if (!l.id || !(n > 0)) return;
      var jt = l.id === "jute" ? juteTypeFor(l.category) : null;
      now = now.concat(linesOf([{ award_type_id: l.id === "jute" ? (jt ? jt.id : null) : Number(l.id),
        code: jt ? jt.code : (l.type ? l.type.code : null),
        name: l.type ? levelLabel(l.type.name, l.type.code) : null,
        quantity: n, category: l.category, category_other: l.other }]));
    });
    var a = quantityMap(base), b = quantityMap(now), seen = {}, rows = "", ts = 0, tr = 0, tm = 0;
    base.concat(now).forEach(function (line) {
      var k = lineKey(line);
      if (seen[k]) return;
      seen[k] = true;
      var x = a[k] || 0, y = b[k] || 0, m = Math.max(0, x - y);
      ts += x; tr += y; tm += m;
      rows += rxLine(m ? "is-short" : "", escapeHtml(awardChipLabel(line)), [rxFig(x), rxFig(y), rxMissing(m)]);
    });
    panel.innerHTML = '<div class="rx-table">' + rxLine("rx-th", "Gift", ["HO dispatched", "Gift Received", "Missing"]) + rows +
      rxLine("rx-total", "Total", [rxFig(ts), rxFig(tr), rxMissing(tm)]) + "</div>";
  }

  /* The step is written only if nobody has added to the requisition since it was
     read, or an older screen would quietly write over somebody's change. */
  function stillAsRead(row) {
    return db.from("requisitions").select("log").eq("id", row.id).then(function (res) {
      if (res.error || !res.data || !res.data.length) return true;   // the write reports it
      return (res.data[0].log || []).length === (row.log || []).length;
    });
  }

  /* ---- the gift editor: the same lines as the New Requisition form ---- */

  function fillLines(box, items) {
    var lines = linesOf(items);
    box.innerHTML = lines.length ? lines.map(awardLineHtml).join("") : awardLineHtml();
    var rows = box.querySelectorAll(".award-line");
    lines.forEach(function (a, i) {
      rows[i].querySelector(".award-line-type").value = a.name === "Jute Bag" ? "jute" : String(a.id);
      rows[i].querySelector(".award-line-qty").value = a.quantity;
    });
    syncAwardLines(box);                           // builds each line's category list
    lines.forEach(function (a, i) {
      if (a.hasCategory && a.name !== "Other") rows[i].querySelector(".award-line-cat").value = a.category;
    });
    syncAwardLines(box);                           // shows the "what for" boxes
    lines.forEach(function (a, i) {
      var other = rows[i].querySelector(".award-line-other");
      if (!other.hidden) other.value = a.categoryOther || "";
    });
    paintIcons();
    // Once raised, the gifts themselves are fixed: only the counts can be changed.
    // A box left empty by an old record stays open, or the step could never be saved.
    Array.prototype.forEach.call(box.querySelectorAll(".award-line select"), function (f) { f.disabled = !!f.value; });
    Array.prototype.forEach.call(box.querySelectorAll(".award-line-other"), function (f) { f.readOnly = !!f.value; });
    Array.prototype.forEach.call(box.querySelectorAll(".award-line-qty"), function (f) { f.readOnly = !!box.awCountsFixed; });
    box.dataset.start = linesSignature(box);
    box.dispatchEvent(new CustomEvent("aw-lines"));
  }

  // Beside each count Head Office sets: what was asked (the manager's verified number).
  function showAsked(box, row) {
    var g = stageGifts(row);
    var asked = quantityMap(linesOf(g.verified || g.requested));
    var lines = linesOf(currentGifts(row));
    Array.prototype.forEach.call(box.querySelectorAll(".award-line"), function (line, i) {
      if (!lines[i]) return;
      line.classList.add("has-asked");
      line.querySelector(".award-line-qty").insertAdjacentHTML("beforebegin",
        '<span class="aw-asked"><small>Asked </small>' + escapeHtml(String(asked[lineKey(lines[i])] || 0)) + "</span>");
    });
  }

  function linesSignature(box) {
    return JSON.stringify(readAwardLines(box).map(function (l) {
      return [l.id, l.category, l.other, l.qty];
    }));
  }

  /* The reason box asks why the moment the gifts differ from what was there,
     not only after the button has been pressed. */
  function askWhy(box, label, field, usual) {
    if (!box || !label || !field) return;
    var placeholder = field.getAttribute("placeholder") || "";
    box.addEventListener("aw-lines", function () {
      var changed = linesSignature(box) !== box.dataset.start;
      label.innerHTML = changed
        ? 'Why did you change the quantity? <span class="hint">required</span>' : usual;
      field.setAttribute("placeholder", changed ? "Say why the quantity changed" : placeholder);
      field.classList.toggle("is-asked", changed);
    });
  }

  function wireLines(box, addBtn, errorId) {
    if (!box || !addBtn) return;
    var told = function () { box.dispatchEvent(new CustomEvent("aw-lines")); };
    var clear = function () { setFieldError(null, errorId, ""); };
    box.addEventListener("input", function () { clear(); told(); });
    box.addEventListener("change", function (event) {
      if (event.target.classList.contains("award-line-type") ||
          event.target.classList.contains("award-line-cat")) { clear(); syncAwardLines(box); }
      told();
    });
    box.addEventListener("click", function (event) {
      var btn = event.target.closest && event.target.closest(".award-line-remove");
      if (!btn || box.querySelectorAll(".award-line").length < 2) return;
      btn.closest(".award-line").remove();
      clear(); syncAwardLines(box); told();
    });
    addBtn.addEventListener("click", function () {
      box.insertAdjacentHTML("beforeend", awardLineHtml());
      paintIcons(); clear(); syncAwardLines(box); told();
    });
  }

  // The lines as items, with the first thing wrong with them.
  function itemsFromLines(box, allowNone) {
    var items = [], total = 0, fault = "", seen = {};
    readAwardLines(box).forEach(function (l) {
      l.line.classList.remove("has-error");
      var n = Number(l.qty);

      if (!l.id) {
        if (!fault) fault = "Choose a gift on every line, or remove the empty one.";
      } else if (l.needsCategory && !l.category) {
        if (!fault) fault = "Choose a category for every Block, District and Jute Bag line.";
      } else if (l.needsCategory && l.category === "Other" && !l.other) {
        if (!fault) fault = l.gift ? "Say what the Other gift is." : "Say what the other category is.";
      } else if (!l.qty) {
        if (!fault) fault = "Say how many for each gift.";
      } else if (!Number.isInteger(n) || n < (allowNone ? 0 : 1)) {
        if (!fault) fault = allowNone ? "Quantities are whole numbers, 0 or more."
          : "Quantities are whole numbers of 1 or more. To drop a gift, remove its line.";
      } else if (n > 1000000) {
        if (!fault) fault = "That quantity looks too large.";
      } else if (seen[l.id + "|" + l.category + "|" + l.other.toLowerCase()]) {
        if (!fault) fault = "The same gift and category is on the requisition twice.";
      } else {
        seen[l.id + "|" + l.category + "|" + l.other.toLowerCase()] = true;
        // A jute bag is one of two types, by size, once those exist; until then it has none.
        var jt = l.id === "jute" ? juteTypeFor(l.category) : null;
        var item = {
          award_type_id: l.id === "jute" ? (jt ? jt.id : null) : Number(l.id),
          code: jt ? jt.code : (l.type ? l.type.code : null),
          name: l.type ? levelLabel(l.type.name, l.type.code) : null,
          quantity: n
        };
        if (l.needsCategory) {
          item.category = l.category;
          if (l.category === "Other") item.category_other = l.other;
        }
        items.push(item);
        total += n;
        return;
      }
      l.line.classList.add("has-error");
    });
    if (!items.length && !fault) fault = "Add at least one gift.";
    return { items: items, total: total, fault: fault };
  }

  // Each step changes the counts once. The log says whether that step has been taken.
  function stepTaken(row, what) {
    return ((row && row.log) || []).some(function (e) { return e && e.what === what; });
  }

  function requisitionSummaryHtml(row, withGifts) {
    var p = placeOf(row);
    var when = formatTimestamp(row.created_at).split(", ");
    var remark = remarkOf(row);

    return '<div class="rv">' +
      '<div class="rv-tiles">' +
        '<div class="rv-tile"><span class="rv-k">Requested by</span><b>' + escapeHtml(row.requester_name || "\u2014") + "</b>" +
          (row.requester_role ? '<span class="chip-role">' + escapeHtml(row.requester_role) + "</span>" : "") + "</div>" +
        '<div class="rv-tile"><span class="rv-k">For</span><b>' + escapeHtml(p.district || "\u2014") + "</b>" +
          '<span class="rv-sub">' + escapeHtml([p.division, p.state].filter(Boolean).join(" \u00b7 ")) + "</span></div>" +
        '<div class="rv-tile"><span class="rv-k">Filed</span><b>' + escapeHtml(when[0] || "\u2014") + "</b>" +
          (when[1] ? '<span class="rv-sub">' + escapeHtml(when[1]) + "</span>" : "") + "</div>" +
      "</div>" +
      (remark ? '<blockquote class="rv-remark"><span>Why it is needed</span>' + escapeHtml(remark) + "</blockquote>" : "") +
      (withGifts ? '<div class="rv-ghead"><span>Gifts</span></div>' + giftTableHtml(row) : "") +
    "</div>";
  }

  function openReview(id) {
    var row = null;
    for (var i = 0; i < allRequisitions.length; i++) {
      if (String(allRequisitions[i].id) === String(id)) { row = allRequisitions[i]; break; }
    }
    if (!row || !canDecide(myStanding(), row)) return;

    reviewing = row;
    returnFocusTo = document.activeElement;

    var p = placeOf(row);
    el.reviewSummary.innerHTML = requisitionSummaryHtml(row);
    fillLines(el.reviewLines, currentGifts(row));
    setFieldError(null, "review-lines-error", "");

    el.reviewRemark.value = "";
    setFieldError(el.reviewRemark, "review-remark-error", "");
    setReviewStatus("");
    el.reviewModal.classList.add("is-open");
    document.addEventListener("keydown", onReviewKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.reviewRemark.focus();
  }

  function closeReview() {
    reviewing = null;
    el.reviewModal.classList.remove("is-open");
    document.removeEventListener("keydown", onReviewKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
    returnFocusTo = null;
  }

  function onReviewKeydown(event) {
    if (event.key === "Escape") { event.stopPropagation(); closeReview(); }
  }

  function setReviewStatus(message, kind) {
    if (!el.reviewBanner) return;
    if (!message) { el.reviewBanner.hidden = true; return; }
    el.reviewBannerText.textContent = message;
    el.reviewBanner.className = "banner " + (kind === "bad" ? "banner-error" : "banner-success");
    el.reviewBanner.hidden = false;
  }

  function decide(decision) {
    if (!reviewing) return;
    var standing = myStanding();
    if (!canDecide(standing, reviewing)) {       // standing changed under them
      setReviewStatus("You cannot decide on this requisition.", "bad");
      return;
    }

    var remark = el.reviewRemark.value.trim();
    if (decision === "declined" && !remark) {
      setFieldError(el.reviewRemark, "review-remark-error",
        "Say why it is being declined.");
      el.reviewRemark.focus();
      return;
    }
    setFieldError(el.reviewRemark, "review-remark-error", "");

    var gifts = null;
    if (decision === "approved") {
      var read = itemsFromLines(el.reviewLines, true);
      if (!read.fault && !read.total) read.fault = "Every count is 0. Decline it instead.";
      if (read.fault) { setFieldError(null, "review-lines-error", read.fault); return; }
      if (!sameLines(linesOf(read.items), linesOf(currentGifts(reviewing))) && !remark) {
        setFieldError(el.reviewRemark, "review-remark-error", "You changed the quantity. Say why.");
        el.reviewRemark.focus();
        return;
      }
      gifts = read.items;
    }

    el.reviewApprove.disabled = el.reviewDecline.disabled = true;

    /* Only a row still sitting at submitted is written to, so two people
       reaching it at once cannot overwrite one another: the second finds
       nothing to change and is told so. */
    var row = reviewing;
    var patch = withLog(row, decision === "approved" ? "approved" : "declined", remark, {
      status: decision,
      decision_remark: remark || null,
      decided_by: (signedInUser() || {}).name || "",
      decided_by_email: myEmail() || null,
      decided_by_role: (standing && standing.role) || (isAppAdmin() ? "IT Admin" : "Manager"),
      decided_at: new Date().toISOString()
    }, gifts);
    stillAsRead(row).then(function (same) {
      if (!same) return { data: [] };
      return db.from("requisitions").update(patch).eq("id", row.id).eq("status", "submitted").select("id");
    })
      .then(function (res) {
        el.reviewApprove.disabled = el.reviewDecline.disabled = false;
        if (res.error) {
          setReviewStatus(/decided_|decision_remark|status/i.test(res.error.message || "")
            ? "Verification is not set up in the database yet - run " +
              "sql/award-management-setup.sql."
            : "Could not save: " + res.error.message, "bad");
          reportError("save decision", res.error);
          return;
        }
        if (!res.data || !res.data.length) {
          setReviewStatus("Somebody changed this one since you opened it. Close it and open it again.", "bad");
          loadRequisitions();
          return;
        }
        // Read before closing: closeReview clears what is being reviewed, and
        // the message is about it.
        var what = decision === "approved" ? "Verified" : "Declined";
        var whose = String((reviewing && reviewing.requester_name) || "").trim();
        var where = String((reviewing && reviewing.district_name) || "").trim();

        closeReview();
        showListBanner(
          whose
            ? what + " — " + whose + "'s requisition" + (where ? " for " + where : "") + "."
            : what + " — the requisition has been " + decision + "."
        );
        loadRequisitions();
      })
      .catch(function (err) {
        el.reviewApprove.disabled = el.reviewDecline.disabled = false;
        setReviewStatus("Could not save: " + messageOf(err), "bad");
        reportError("save decision", err);
      });
  }

  /* Delivery is Head Office's queue and Settings is where Head Office is
     decided, so neither is shown to people they mean nothing to. Hidden
     rather than disabled: a tab you may never open is clutter. */
  function applyAccess() {
    var show = { requisition: true, stock: true, jute: true, kathavali: true,
                 delivery: isHoAdmin(), settings: canManageAdmins() };

    Array.prototype.forEach.call(el.subtabs, function (tab) {
      var key = tab.getAttribute("data-aw-subtab");
      tab.hidden = !show[key];
      var panel = document.getElementById(tab.getAttribute("aria-controls"));
      if (panel && !show[key]) panel.hidden = true;
    });

    // If the open tab has just gone, fall back to the one everybody has.
    var active = null;
    Array.prototype.forEach.call(el.subtabs, function (tab) {
      if (tab.classList.contains("is-active") && !tab.hidden) active = tab;
    });
    if (!active) showTab(el.subtabs, "data-aw-subtab", "requisition");

    renderAdmins();
    refreshStockControls();
    renderStock();
  }

  function applyStanding() {
    var standing = myStanding();
    if (!el.standingNote) return;

    if (canRaise(standing)) {
      el.newReqBtn.hidden = false;
      el.standingNote.textContent =
        "You are filing as " + (ROLE_TITLES[standing.role] || standing.role) + "." +
        decidingNote();
      el.standingNote.hidden = false;
      return;
    }

    el.newReqBtn.hidden = true;
    el.standingNote.hidden = false;
    el.standingNote.textContent = standing
      ? "As " + (ROLE_TITLES[standing.role] || standing.role) +
        " you decide on requisitions rather than raise them." + decidingNote()
      : "Requisitions are raised by Programme Implementation staff. " +
        "You can see them here but not add one." + decidingNote();
  }

  /* Said under the heading, because the alternative is someone who can
     verify seeing no Review buttons and concluding the page is broken. */
  function decidingNote() {
    var me = myEmail();
    if (!me) return "";
    var reports = Object.keys(managerByEmail).filter(function (k) { return managerByEmail[k] === me; }).length;
    return reports ? " You verify the requisitions of the people who report to you." : "";
  }

  /* Head Office's moves. Acknowledging and dispatching take a note only if
     there is one to make; rejecting ends the requisition, so it asks for a
     reason. */
  var hoPending = null;          // { row, action } awaiting confirmation

  function mayDo(row, action) {
    if (action === "receive") return canConfirmReceipt(row);
    if (action === "issue")   return canReportIssue(row);
    return hoActions(row).indexOf(action) !== -1;
  }

  function startHoAction(id, action) {
    var row = null;
    for (var i = 0; i < allRequisitions.length; i++) {
      if (String(allRequisitions[i].id) === String(id)) { row = allRequisitions[i]; break; }
    }
    if (!row || !mayDo(row, action)) return;

    hoPending = { row: row, action: action };
    returnFocusTo = document.activeElement;

    var p = placeOf(row);
    var HEADINGS = {
      acknowledge: "Acknowledge requisition",
      approve:     "Approve requisition",
      dispatch:    "Mark as dispatched",
      hold:        "Put on hold",
      resume:      "Take off hold",
      reject:      "Reject requisition",
      receive:     "Confirm it arrived",
      issue:       "Report that it never arrived"
    };
    var SUBS = {
      acknowledge: "Recorded against your name, and not undone.",
      approve:     "Set how many of each gift will be delivered.",
      dispatch:    "Check what is being sent. The requester is asked to confirm it is received.",
      hold:        "It stays on the list. Nobody is told no - say what is being waited for.",
      resume:      "Back to the queue, ready to go out.",
      reject:      "The requester is told this is the reason nothing is coming.",
      receive:     "Set what actually arrived. This is what gets counted in the stock.",
      issue:       "It goes back to Head Office with what you say here."
    };
    // Reject, hold and "never arrived" are reached from here, not from a button of their own.
    var alts = ["hold", "reject", "issue"].filter(function (a) { return a !== action && mayDo(row, a); });
    var altBox = document.getElementById("ho-alt");
    if (altBox) {
      altBox.hidden = !alts.length;
      altBox.innerHTML = alts.map(function (a) {
        return '<button type="button" class="ho-alt-link' + (a === "reject" || a === "issue" ? " is-danger" : "") +
               '" data-aw-alt="' + a + '">' + escapeHtml(HO_LABELS[a]) + " instead</button>";
      }).join("");
      altBox.onclick = function (event) {
        var b = event.target.closest("[data-aw-alt]");
        if (b) startHoAction(row.id, b.getAttribute("data-aw-alt"));
      };
    }
    el.hoHeading.textContent = HEADINGS[action] || "Requisition";
    el.hoSub.textContent = action === "approve" && stepTaken(row, "ho_approved")
      ? "The quantity was set when this was first approved, so it stays as it is."
      : SUBS[action] || "";
    if ((action === "receive" || action === "issue") && !isMine(row)) {
      el.hoSub.textContent = "You are saying this for " +
        (String(row.requester_name || "").trim() || "the requester") + ", who it was sent to.";
    }


    /* Approving, sending and confirming arrival all
       start from the list as it stands, and may change the counts. */
    var LINE_LABELS = { approve: "Gifts HO approved",
                        dispatch: "Gifts HO dispatched", receive: "Gift Received" };
    el.hoSummary.innerHTML = requisitionSummaryHtml(row, !LINE_LABELS[action]);
    el.hoLinesField.hidden = !LINE_LABELS[action];
    if (LINE_LABELS[action]) {
      var lead = el.hoLinesField.querySelector("label");
      if (lead) lead.textContent = LINE_LABELS[action];
      el.hoLines.awBase = action === "receive" ? linesOf(currentGifts(row)) : null;
      el.hoLines.dataset.step = action;
      el.hoLines.awCountsFixed = action === "approve" && stepTaken(row, "ho_approved");
      fillLines(el.hoLines, currentGifts(row));
      setFieldError(null, "ho-lines-error", "");
      var cols = document.getElementById("ho-cols");
      if (cols) {
        cols.hidden = action === "receive";             // that step has its own comparison below
        document.getElementById("ho-cols-count").textContent = action === "approve" ? "HO approved" : "HO dispatched";
        if (!cols.hidden) {
          if (lead) lead.textContent = "Gifts";
          showAsked(el.hoLines, row);
        }
      }
    }

    el.hoRemark.value = "";
    el.hoRemark.classList.remove("is-asked");
    /* A reason is asked for wherever the answer is no, or not yet, or it
       did not turn up - the three a requester is owed an explanation for. */
    var NEEDS_REASON = { reject: 1, hold: 1, issue: 1 };
    el.hoRemarkLabel.innerHTML =
      action === "reject" ? 'Reason <span class="hint">required</span>' :
      action === "hold"   ? 'What is being waited for <span class="hint">required</span>' :
      action === "issue"  ? 'What happened <span class="hint">required</span>' :
      LINE_LABELS[action]  ? 'Note <span class="hint">required if you change the quantity</span>'
                           : 'Note <span class="hint">optional</span>';
    el.hoRemark.dataset.needsReason = NEEDS_REASON[action] ? "1" : "";
    setFieldError(el.hoRemark, "ho-remark-error", "");
    el.hoConfirm.textContent = HO_LABELS[action];
    el.hoConfirm.className = "btn " + (action === "reject" ? "btn-danger" : "btn-primary");

    el.hoModal.classList.add("is-open");
    document.addEventListener("keydown", onHoKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.hoRemark.focus();
  }

  function closeHo() {
    hoPending = null;
    el.hoModal.classList.remove("is-open");
    document.removeEventListener("keydown", onHoKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
    returnFocusTo = null;
  }

  function onHoKeydown(event) {
    if (event.key === "Escape") { event.stopPropagation(); closeHo(); }
  }

  function confirmHoAction() {
    if (!hoPending) return;
    var row = hoPending.row;
    var action = hoPending.action;

    if (!mayDo(row, action)) {                     // it moved under them
      setFieldError(el.hoRemark, "ho-remark-error",
        "This requisition is no longer at that stage.");
      return;
    }

    var remark = el.hoRemark.value.trim();
    if (el.hoRemark.dataset.needsReason === "1" && !remark) {
      setFieldError(el.hoRemark, "ho-remark-error",
        action === "reject" ? "Say why it is being rejected." :
        action === "hold"   ? "Say what is being waited for." :
                              "Say what happened.");
      el.hoRemark.focus();
      return;
    }
    setFieldError(el.hoRemark, "ho-remark-error", "");

    var me = (signedInUser() || {}).name || myEmail();
    var now = new Date().toISOString();
    /* Each move writes only its own columns, so one step never overwrites
       what another recorded - HO's note and the requester's stay apart,
       because they are different people saying different things. */
    var patch = {};
    var from;
    var hoNote = function () {
      patch.ho_remark = remark || null;
      patch.ho_by_email = myEmail() || null;
    };

    var gifts = null, total = 0;
    if (action === "approve" || action === "dispatch" || action === "receive") {
      var read = itemsFromLines(el.hoLines, true);
      if (read.fault) { setFieldError(null, "ho-lines-error", read.fault); return; }
      if (!read.total) {
        setFieldError(null, "ho-lines-error", action === "receive"
          ? "If nothing arrived, close this and use \u201cNever arrived\u201d."
          : "Every count is 0. At least one gift needs a quantity.");
        return;
      }
      var same = sameLines(linesOf(read.items), linesOf(currentGifts(row)));
      if (!same && !remark) {
        setFieldError(el.hoRemark, "ho-remark-error", "You changed the quantity. Say why.");
        el.hoRemark.focus();
        return;
      }
      gifts = read.items;
      total = read.total;
      setFieldError(null, "ho-lines-error", "");
    }

    if (action === "acknowledge") {
      hoNote();
      patch.status = "acknowledged";
      patch.acknowledged_by = me;
      patch.acknowledged_at = now;
      from = "approved";

    } else if (action === "approve") {
      // Head Office's own approval, between verifying and sending. It has no
      // column of its own - the log carries who and when.
      hoNote();
      patch.dispatched_items = gifts;      // what will go, which the stock sheet reads on receipt
      patch.status = "ho_approved";
      from = stageOf(row);                 // approved, or the old acknowledged

    } else if (action === "hold") {
      hoNote();
      patch.status = "on_hold";
      patch.held_by = me;
      patch.held_at = now;
      from = stageOf(row);                 // acknowledged or approved

    } else if (action === "resume") {
      hoNote();
      patch.status = "approved";         // back to the start of Head Office's part
      // held_by and held_at stay: it was on hold, and the trail should say so.
      from = "on_hold";

    } else if (action === "dispatch") {
      hoNote();
      patch.dispatched_items = gifts;
      patch.status = "dispatched";
      patch.dispatched_by = me;
      patch.dispatched_at = now;
      // Clears any earlier report of non-arrival; this is a fresh sending.
      patch.issue_by = null;
      patch.issue_at = null;
      patch.issue_note = null;
      from = "ho_approved";                // never straight out of a hold

    } else if (action === "receive") {
      patch.receipt_note = remark || null;
      patch.dispatched_items = gifts;      // what arrived is what the stock counts
      patch.status = "received";
      patch.received_by = me;
      patch.received_at = now;
      from = "dispatched";

    } else if (action === "issue") {
      // Back to Head Office, who are the only ones who can send it again.
      patch.issue_note = remark || null;
      patch.issue_by = me;
      patch.issue_at = now;
      patch.status = "ho_approved";        // already approved: it only has to be sent again
      from = "dispatched";

    } else {
      // reject: from wherever it stands, which is only ever a stage before
      // it was sent - hoActions stops offering this once it has shipped.
      hoNote();
      patch.status = "rejected";
      patch.rejected_by = me;
      patch.rejected_at = now;
      from = stageOf(row);
    }

    el.hoConfirm.disabled = true;

    /* The step goes into the log as well. "resume" is why it has to: it has
       no column of its own, so before this there was nothing anywhere to say
       a requisition had ever come back off hold. */
    if (!hasSent) delete patch.dispatched_items;
    patch = withLog(row, {
      acknowledge: "acknowledged", approve: "ho_approved", hold: "held", resume: "resumed",
      dispatch: "dispatched", receive: "received", issue: "not_received",
      reject: "rejected"
    }[action], remark, patch, gifts);

    // Conditional on the stage it was read at, so two people acting at once
    // cannot step on each other.
    stillAsRead(row).then(function (same) {
      if (!same) return { data: [] };
      return db.from("requisitions").update(patch).eq("id", row.id).eq("status", from).select("id");
    })
      .then(function (res) {
        el.hoConfirm.disabled = false;
        if (res.error) {
          setFieldError(el.hoRemark, "ho-remark-error",
            /requisitions_status_known|check constraint/i.test(res.error.message || "")
              ? "The database does not know the Approve step yet - run " +
                "sql/award-requisition-ho-approve.sql in Supabase first."
              : "Could not save: " + res.error.message);
          reportError("save fulfilment", res.error);
          return;
        }
        if (!res.data || !res.data.length) {
          setFieldError(el.hoRemark, "ho-remark-error",
            "Somebody changed this one since you opened it. Close it and open it again.");
          loadRequisitions();
          return;
        }
        var whose = String(row.requester_name || "").trim();
        var DONE = {
          acknowledge: "Acknowledged", approve: "Approved", dispatch: "Dispatched",
          hold: "Put on hold", resume: "Back in the queue",
          receive: "Receipt confirmed", issue: "Reported as not arrived",
          reject: "Rejected"
        };
        var done = DONE[action] || "Updated";
        closeHo();
        showListBanner(done + (whose ? " — " + whose + "'s requisition." : "."));
        loadRequisitions();
      })
      .catch(function (err) {
        el.hoConfirm.disabled = false;
        setFieldError(el.hoRemark, "ho-remark-error", "Could not save: " + messageOf(err));
        reportError("save fulfilment", err);
      });
  }

  /* Settings: who fulfils requisitions. The people on the list do the
     fulfilling, not the appointing. */
  function renderAdmins() {
    if (!el.adminList) return;

    if (!hasAdmins) {
      el.adminList.innerHTML =
        '<p class="aw-empty-line">Run <code>sql/award-management-setup.sql</code> ' +
        "to set this up.</p>";
      return;
    }
    if (!hoAdmins.length) {
      el.adminList.innerHTML = '<li class="admin-empty">' + EMPTY_ART + "<p>Nobody added yet.</p></li>";
      return;
    }

    el.adminList.innerHTML = hoAdmins.map(function (a) {
      var initials = String(a.name || a.email || "?").replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean)
        .slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "?";
      return '<li class="admin-row">' +
               '<span class="admin-avatar" aria-hidden="true">' + escapeHtml(initials) + "</span>" +
               '<span class="admin-who"><b>' + escapeHtml(a.name || a.email) + "</b>" +
                 (a.name ? '<span>' + escapeHtml(a.email) + "</span>" : "") +
               "</span>" +
               '<span class="admin-added">' +
                 (a.added_by ? "added by " + escapeHtml(a.added_by) : "") +
               "</span>" +
               '<button type="button" class="btn btn-ghost btn-xs is-danger" ' +
                 'data-aw-admin-remove="' + escapeHtml(a.id) + '">Remove</button>' +
             "</li>";
    }).join("");
  }

  function addAdmin() {
    var email = el.adminEmail.value.trim().toLowerCase();
    var name = el.adminName.value.trim();

    setFieldError(el.adminEmail, "admin-email-error", "");
    if (!email) {
      setFieldError(el.adminEmail, "admin-email-error", "Enter an email address.");
      return;
    }
    if (email.indexOf("@") < 1 || email.indexOf(".", email.indexOf("@")) < 0) {
      setFieldError(el.adminEmail, "admin-email-error", "That does not look like an address.");
      return;
    }
    for (var i = 0; i < hoAdmins.length; i++) {
      if (String(hoAdmins[i].email).toLowerCase() === email) {
        setFieldError(el.adminEmail, "admin-email-error", "They are already on the list.");
        return;
      }
    }

    el.adminAdd.disabled = true;
    db.from("award_admins").insert([{
      email: email, name: name || null,
      added_by: (signedInUser() || {}).name || myEmail()
    }]).select("id")
      .then(function (res) {
        el.adminAdd.disabled = false;
        if (res.error) {
          setFieldError(el.adminEmail, "admin-email-error",
            /duplicate|unique/i.test(res.error.message || "")
              ? "They are already on the list."
              : "Could not add: " + res.error.message);
          return;
        }
        el.adminEmail.value = "";
        el.adminName.value = "";
        loadAdmins(function () { renderAdmins(); applyAccess(); renderRows(); });
      })
      .catch(function (err) {
        el.adminAdd.disabled = false;
        setFieldError(el.adminEmail, "admin-email-error", "Could not add: " + messageOf(err));
      });
  }

  function removeAdmin(id) {
    var who = null;
    for (var i = 0; i < hoAdmins.length; i++) {
      if (String(hoAdmins[i].id) === String(id)) { who = hoAdmins[i]; break; }
    }
    if (!who) return;

    // Taking the last one off leaves nobody able to fulfil anything, so it
    // says so rather than removing quietly.
    var last = hoAdmins.length === 1;
    var ask = awConfirm(
      last ? "Remove the last HO admin?" : "Remove from Head Office?",
      last
        ? "Nobody will be left to acknowledge or deliver requisitions, and the Delivery tab will disappear until somebody is added again."
        : (who.name || who.email) + " will no longer see the Delivery tab.",
      "Remove", "warning");

    Promise.resolve(ask).then(function (yes) {
      if (!yes) return;

      db.from("award_admins").delete().eq("id", id)
        .then(function (res) {
          if (res.error) { reportError("remove an HO admin", res.error); return; }
          loadAdmins(function () { renderAdmins(); applyAccess(); renderRows(); });
        })
        .catch(function (err) { reportError("remove an HO admin", err); });
    });
  }

  function disableForm() {
    Array.prototype.forEach.call(
      el.form.querySelectorAll("input, select, button"),
      function (node) { node.disabled = true; }
    );
    // The button sits outside the form now, so it has to be told separately -
    // otherwise it still opens a dialog nobody can submit.
    if (el.newReqBtn) el.newReqBtn.disabled = true;
  }

  function wireEvents() {
    // The shell rebuilds this fragment on every visit, so normally these bind
    // once per fresh set of nodes. The guard is for the case where mount() is
    // called twice against the same DOM: a second submit listener would insert
    // the requisition twice, and this log cannot be edited or deleted.
    if (el.form.dataset.awWired === "1") return;
    el.form.dataset.awWired = "1";

    wireTabList(el.subtabs, "data-aw-subtab");

    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-toptab"),
      function (tab) {
        tab.addEventListener("click", function () {
          showTopView(tab.getAttribute("data-aw-top"));
          keepTab("top", currentTop);
        });
      }
    );

    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-utiltab[data-aw-util]"),
      function (tab) {
        tab.addEventListener("click", function () {
          showUtilView(tab.getAttribute("data-aw-util"));
          keepTab("top", "util");
          keepTab("util", utilView);
        });
      }
    );

    Array.prototype.forEach.call(
      document.querySelectorAll(".award-page .aw-utiltab[data-aw-ev]"),
      function (tab) {
        tab.addEventListener("click", function () {
          showEventView(tab.getAttribute("data-aw-ev"));
          keepTab("top", "event");
          keepTab("event", eventSub);
        });
      }
    );

    // The page opens on its first tab, Events - or, after a reload, where it was.
    restoreTabs();

    var refreshAll = document.getElementById("aw-refresh-all");
    if (refreshAll) refreshAll.addEventListener("click", runRefreshAll);

    Array.prototype.forEach.call(
      el.hoModal.querySelectorAll("[data-aw-close-ho]"),
      function (node) { node.addEventListener("click", closeHo); }
    );
    el.hoConfirm.addEventListener("click", confirmHoAction);

    /* Utilisation is recorded from the row it belongs to. The table is
       redrawn on every change, so the click is caught on the wrapper, which
       is not. */
    var stockWrap = document.getElementById("stock-table-wrap");
    if (stockWrap) {
      stockWrap.addEventListener("click", function (event) {
        if (!event.target.closest) return;

        var btn = event.target.closest("[data-aw-row-act]");
        if (btn) {
          openStockModal({ district: btn.getAttribute("data-aw-where"),
                           month: btn.getAttribute("data-aw-month") });
          return;
        }

        if (event.target.id === "stock-edit-save")    { saveStockEdits(); return; }
        if (event.target.id === "stock-edit-discard") { discardStockEdits(); return; }

        /* A cell that takes a figure is for typing in, and it has to be
           asked about before the row it sits in: the row carries the
           breakdown, so looking for that first would mean a cell could
           never be reached. */
        var cell = event.target.closest("td.is-editable");
        if (cell) { startCellEdit(cell); return; }

        /* The button at the end, or anywhere else on a row with something
           behind it - the sheet is wide enough that the button is often off
           the side of the screen. */
        var detail = event.target.closest("[data-aw-detail]");
        if (detail) {
          openBreakdown(detail.getAttribute("data-aw-where"),
                        detail.getAttribute("data-aw-detail"));
        }
      });

      // The same cells by keyboard, since a sheet is filled in by typing.
      stockWrap.addEventListener("keydown", function (event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        var cell = event.target.closest && event.target.closest("td.is-editable");
        if (!cell || cell.querySelector("input")) return;
        event.preventDefault();
        startCellEdit(cell);
      });
    }
    el.stockSave.addEventListener("click", saveStock);
    Array.prototype.forEach.call(
      el.stockModal.querySelectorAll("[data-aw-close-stock]"),
      function (n) { n.addEventListener("click", closeStockModal); }
    );
    Array.prototype.forEach.call(
      el.detailModal.querySelectorAll("[data-aw-close-detail]"),
      function (n) { n.addEventListener("click", closeBreakdown); }
    );
    Array.prototype.forEach.call(
      el.levelsModal.querySelectorAll("[data-aw-close-levels]"),
      function (n) { n.addEventListener("click", closeLevels); }
    );
    Array.prototype.forEach.call(
      el.logModal.querySelectorAll("[data-aw-close-log]"),
      function (n) { n.addEventListener("click", closeLog); }
    );
    // A complaint about a figure should not outlive the figure. Without
    // this the message sits there contradicting what is now on screen.
    el.stockLines.addEventListener("input", function () {
      setFieldError(null, "stock-qty-error", "");
    });
    wireLines(el.hoLines, document.getElementById("ho-add"), "ho-lines-error");
    wireLines(el.reviewLines, document.getElementById("review-add"), "review-lines-error");
    el.hoLines.addEventListener("aw-lines", function () {
      var panel = document.getElementById("ho-compare");
      if (el.hoLines.dataset.step === "receive") compareLines(el.hoLines, panel);
      else panel.innerHTML = "";
    });
    askWhy(el.hoLines, el.hoRemarkLabel, el.hoRemark,
      'Note <span class="hint">required if you change the quantity</span>');
    askWhy(el.reviewLines, document.querySelector('label[for="review-remark"]'), el.reviewRemark,
      'Remark <span class="hint">required when declining or changing quantity</span>');
    el.awardLines.addEventListener("input", function () {
      setFieldError(null, "award-type-error", "");
    });

    el.stockFetch.addEventListener("click", function () {
      stockShown = true;
      stockFresh = true;
      renderStock();
    });

    // Changing a filter puts the sheet away rather than redrawing it.
    [el.stockYear, el.stockState, el.stockDivision, el.stockDistrict].forEach(function (sel) {
      sel.addEventListener("change", function () {
        if (sel === el.stockState || sel === el.stockDivision) stockFiltersFor(sel);
        stockShown = false;
        renderStock();
      });
    });

    el.adminAdd.addEventListener("click", addAdmin);
    el.adminEmail.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addAdmin(); }
    });
    el.adminList.addEventListener("click", function (event) {
      var btn = event.target.closest && event.target.closest("[data-aw-admin-remove]");
      if (btn) removeAdmin(btn.getAttribute("data-aw-admin-remove"));
    });

    el.newReqBtn.addEventListener("click", openRequisitionModal);

    if (el.reqExcel) el.reqExcel.addEventListener("click", function () { downloadRequisitionsExcel(false); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-aw-view]"), function (b) {
      b.addEventListener("click", function () {
        setReqView(b.getAttribute("data-aw-view"));
        keepTab("view", reqView);
      });
    });
    setReqView(reqView);
    // "Show me" points at a row of the first view.
    var show = document.getElementById("act-show");
    if (show) show.addEventListener("click", function () { setReqView("list"); }, true);
    if (el.deliveryExcel) el.deliveryExcel.addEventListener("click", function () { downloadRequisitionsExcel(true); });
    if (el.stockExcel) el.stockExcel.addEventListener("click", downloadStockExcel);
    if (el.stockTemplate) {
      el.stockTemplate.addEventListener("click", downloadOpeningTemplate);
    }
    if (el.stockImport) {
      el.stockImport.addEventListener("click", function () { el.stockFile.click(); });
    }
    if (el.stockFile) {
      el.stockFile.addEventListener("change", function () {
        importOpeningFile(this.files && this.files[0]);
        this.value = "";              // the same file again still counts
      });
    }
    if (el.resetModal) {
      el.resetModal.addEventListener("click", function (event) {
        if (event.target.closest("[data-aw-close-reset]")) closeReset();
        else if (event.target.closest("#reset-go")) runReset();
      });
    }
    if (el.goLiveBar) {
      el.goLiveBar.addEventListener("click", function (event) {
        var t = event.target.closest && event.target.closest("[data-golive]");
        if (!t) return;
        var what = t.getAttribute("data-golive");
        if (what === "reset") openReset();
        else if (what === "set") setGoLiveFromBar();
      });
    }
    if (el.importModal) {
      el.importModal.addEventListener("click", function (event) {
        if (event.target.closest("[data-aw-close-import]")) closeImportResult();
      });
    }

    el.district.addEventListener("change", function () {
      setFieldError(null, "district-error", "");
      renderReqStock();
    });

    el.awardAdd.addEventListener("click", addAwardLine);

    // The lines are rebuilt as they are added and removed, so the listeners
    // sit on the container rather than on each one.
    el.awardLines.addEventListener("change", function (event) {
      if (event.target.classList.contains("award-line-type") ||
          event.target.classList.contains("award-line-cat")) {
        setFieldError(null, "award-type-error", "");
        syncAwardLines();
      }
    });
    el.awardLines.addEventListener("click", function (event) {
      var btn = event.target.closest && event.target.closest(".award-line-remove");
      if (!btn) return;
      if (el.awardLines.querySelectorAll(".award-line").length < 2) return;
      btn.closest(".award-line").remove();
      syncAwardLines();
    });

    /* One listener per table body rather than one per row, since the rows
       are thrown away and rebuilt on every render. Both tables draw the same
       buttons: the requisition list and Head Office's queue are two views of
       one set of rows, and an action offered in either has to work in
       either. */
    [el.tbody, el.deliveryBody].forEach(function (body) {
      if (!body) return;
      body.addEventListener("click", function (event) {
        if (!event.target.closest) return;

        var log = event.target.closest("[data-aw-log]");
        if (log) { openLog(log.getAttribute("data-aw-log")); return; }


        var lv = event.target.closest("[data-aw-levels]");
        if (lv) { openLevels(lv.getAttribute("data-aw-levels")); return; }

        var review = event.target.closest("[data-aw-review]");
        if (review) { openReview(review.getAttribute("data-aw-review")); return; }

        var ho = event.target.closest("[data-aw-ho]");
        if (ho) startHoAction(ho.getAttribute("data-aw-row"), ho.getAttribute("data-aw-ho"));
      });
    });

    Array.prototype.forEach.call(
      el.reviewModal.querySelectorAll("[data-aw-close-review]"),
      function (node) { node.addEventListener("click", closeReview); }
    );
    el.reviewApprove.addEventListener("click", function () { decide("approved"); });
    el.reviewDecline.addEventListener("click", function () { decide("declined"); });
    if (el.filterStatus) el.filterStatus.addEventListener("change", renderTableFresh);

    // The close button, and the backdrop behind the box.
    Array.prototype.forEach.call(
      el.modal.querySelectorAll("[data-aw-close]"),
      function (node) { node.addEventListener("click", closeRequisitionModal); }
    );

    el.form.addEventListener("submit", onSubmit);

    el.resetBtn.addEventListener("click", function () {
      // Runs before the browser's own reset, so restore defaults after it.
      window.setTimeout(function () {
        clearFieldErrors();
        setFormStatus("");
        fillMyDistricts();
      }, 0);
    });

    el.refreshBtn.addEventListener("click", function () { loadRequisitions(); });

    // Narrowing from the left clears what sat to its right, so the filters
    // cannot be left describing a combination that matches nothing.
    el.filterState.addEventListener("change", function () {
      el.filterDivision.value = "";
      el.filterDistrict.value = "";
      buildFilterOptions();
      renderTableFresh();
    });
    el.filterDivision.addEventListener("change", function () {
      el.filterDistrict.value = "";
      buildFilterOptions();
      renderTableFresh();
    });
    el.filterDistrict.addEventListener("change", renderTableFresh);
    el.filterType.addEventListener("change", renderTableFresh);
    if (el.filterMissing) el.filterMissing.addEventListener("change", renderTableFresh);
    el.filterManager.addEventListener("change", renderTableFresh);
    enhanceFilterDropdowns();
    el.filterRequester.addEventListener("change", renderTableFresh);
    if (el.reqClear) el.reqClear.addEventListener("click", clearReqFilters);

    // A row that is waiting is pressed like a button.
    var onRow = function (event) {
      var tr = event.target.closest && event.target.closest("tr.needs-me");
      if (!tr) return;
      if (event.type === "keydown") {
        if (event.target !== tr || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
      } else if (event.target.closest("button, a, input, select, textarea, label")) {
        return;                                // its own buttons (View, View log) keep their own meaning
      }
      pressWaitingRow(tr);
    };
    el.tbody.addEventListener("click", onRow);
    el.tbody.addEventListener("keydown", onRow);
    if (el.deliveryBody) {
      el.deliveryBody.addEventListener("click", onRow);
      el.deliveryBody.addEventListener("keydown", onRow);
    }
    var showBtn = document.getElementById("act-show");
    if (showBtn) showBtn.addEventListener("click", showFirstWaiting);

    // The buttons an empty list offers.
    el.tbody.addEventListener("click", function (event) {
      if (event.target.closest("[data-aw-new]")) openRequisitionModal();
      else if (event.target.closest("[data-aw-clear]")) clearReqFilters();
    });
  }

  // -------------------------------------------------------- reference data

  /* Where the organisation works, read from the Employees directory: the
     shell builds the State -> Division -> District tree, this only reads it. */
  var geography = [];

  /* The districts this person may raise a requisition for: the ones in the
     division or divisions recorded against them in Employees. */
  function myPlaces() {
    var standing = myStanding();
    var mine = ((standing && standing.divisions) || []).map(function (d) {
      return String(d).trim().toLowerCase();
    });
    if (!mine.length) return [];

    var out = [];
    geography.forEach(function (st) {
      st.divisions.forEach(function (dv) {
        if (mine.indexOf(String(dv.name).trim().toLowerCase()) === -1) return;
        dv.districts.forEach(function (d) {
          out.push({ state: st.name, division: dv.name, district: d });
        });
      });
    });
    return out;
  }

  // The entry for a district, where it is one of theirs.
  function myPlaceOf(district) {
    var want = String(district || "").trim().toLowerCase();
    return myPlaces().filter(function (p) {
      return String(p.district).trim().toLowerCase() === want;
    })[0] || null;
  }

  function fillMyDistricts() {
    var places = myPlaces();
    var standing = myStanding();

    // Nothing to file against is nothing to submit.
    if (el.submitBtn) el.submitBtn.disabled = !places.length;

    /* The directory arrives after the page does, so opening the dialog in
       that gap must not read as having nowhere to file. */
    if (!geography.length) {
      el.district.innerHTML = '<option value="">Loading…</option>';
      el.district.disabled = true;
      el.reqWhere.hidden = true;
      return;
    }

    if (!places.length) {
      el.district.innerHTML = '<option value="">Nothing to choose</option>';
      el.district.disabled = true;
      el.reqWhere.hidden = false;
      el.reqWhere.className = "req-where is-bad";
      el.reqWhere.textContent = standing && (standing.divisions || []).length
        ? "The division recorded against you is not one the directory has " +
          "districts for, so there is nowhere to file this. Ask IT to check " +
          "your Division on the Employees tab."
        : "No Division is recorded against you on the Employees tab, so there " +
          "is nowhere to file this. Ask IT to fill it in.";
      return;
    }

    // The divisions in play, in the order they came out of the directory.
    var divisions = [];
    places.forEach(function (p) {
      if (!divisions.filter(function (d) { return d.division === p.division; }).length) {
        divisions.push({ division: p.division, state: p.state });
      }
    });

    // Said in words, so there is no guessing which name is which.
    var states = [];
    divisions.forEach(function (d) {
      if (states.indexOf(d.state) < 0) states.push(d.state);
    });
    var pair = function (label, value) {
      return "<span><i>" + label + "</i><b>" + escapeHtml(value) + "</b></span>";
    };

    el.reqWhere.hidden = false;
    el.reqWhere.className = "req-where";
    el.reqWhere.innerHTML =
      pair(states.length === 1 ? "State" : "States", states.join(", ")) +
      pair(divisions.length === 1 ? "Division" : "Divisions",
           divisions.map(function (d) { return d.division; }).join(", "));

    var html = '<option value="">Select district</option>';
    if (divisions.length === 1) {
      places.forEach(function (p) {
        html += '<option value="' + escapeHtml(p.district) + '">' +
                escapeHtml(p.district) + "</option>";
      });
    } else {
      divisions.forEach(function (d) {
        html += '<optgroup label="' + escapeHtml(d.division) + '">';
        places.filter(function (p) { return p.division === d.division; })
              .forEach(function (p) {
                html += '<option value="' + escapeHtml(p.district) + '">' +
                        escapeHtml(p.district) + "</option>";
              });
        html += "</optgroup>";
      });
    }
    el.district.innerHTML = html;
    el.district.disabled = false;

    // One district and nothing to decide: choose it.
    if (places.length === 1) el.district.value = places[0].district;
    renderReqStock();
  }

  /* What the district is holding as things stand - the sheet's balance
     column for one district, as at this month. Shown before anything is
     asked for, since how much to ask for depends on it. */
  function renderReqStock() {
    if (!el.reqStock) return;

    var district = String(el.district.value || "").trim();
    if (!district) { el.reqStock.hidden = true; return; }

    el.reqStock.hidden = false;

    if (!hasStock || !awardTypes.length) {
      el.reqStock.className = "req-stock is-quiet";
      el.reqStock.textContent = "What " + district + " is holding is not " +
        "available yet.";
      return;
    }

    var monthKey = monthKeyOf(new Date());
    var held = balanceOn(district, fyStartOf(new Date()), monthKey, mainIds());

    el.reqStock.className = "req-stock";
    el.reqStock.innerHTML =
      '<p class="req-stock-head">In stock at <b>' + escapeHtml(district) +
        "</b><span>as at " + escapeHtml(monthLabelOf(monthKey)) + "</span></p>" +
      '<table class="req-stock-table"><thead><tr>' +
        awardTypes.map(function (t) {
          return '<th class="num col-bal">' + escapeHtml(shortType(t)) + "</th>";
        }).join("") +
        '<th class="num col-bal is-total">Total</th>' +
      "</tr></thead><tbody><tr>" +
        cellsHtml(held, awardTypes, "bal", {}, false) +
      "</tr></tbody></table>";
  }

  function loadGeography() {
    if (typeof window.olfGeography !== "function") {
      el.district.innerHTML = '<option value="">Unavailable</option>';
      showSetupBanner(
        "This page reads the states, divisions and districts from the " +
        "Employees directory, and that is not loaded. Reload Staff Connect " +
        "and open the tab again.",
        "Could not reach the staff directory."
      );
      disableForm();
      return;
    }

    window.olfGeography()
      .then(function (tree) {
        geography = tree || [];

        if (!geography.length) {
          el.district.innerHTML = '<option value="">No locations found</option>';
          showSetupBanner(
            "No employee has a State, Division and District recorded, so " +
            "there is nothing to choose from. Fill those in on the Employees " +
            "tab and reload.",
            "The directory has no locations yet."
          );
          disableForm();
          return;
        }

        fillMyDistricts();
      })
      .catch(function (err) {
        el.district.innerHTML = '<option value="">Could not load districts</option>';
        reportError("load the directory's locations", err);
      });
  }

  /* The award types, kept so a line can be built whenever one is added.
     awardTypes is the four awards the stock sheet counts. Jute bags are two
     more types in the same table - Small and Big - but they are kept apart:
     they have a sheet of their own, and never count towards the awards. */
  var awardTypes = [];
  var juteTypes = [];            // present once sql/award-jute-types.sql has been run
  var stockScope = "awards";     // which sheet the stock view is showing: "awards" or "jute"

  function isJuteType(t) { return /^JUTE_/i.test(String((t && t.code) || "")); }
  function allTypes() { return awardTypes.concat(juteTypes); }
  function stockTypes() { return stockScope === "jute" ? juteTypes : awardTypes; }
  function mainIds() { return awardTypes.map(function (t) { return t.id; }); }
  function scopeIds() { return stockTypes().map(function (t) { return t.id; }); }
  function scopeHas(id) {
    return scopeIds().some(function (i) { return Number(i) === Number(id); });
  }
  function juteSizeOfCode(code) {
    var c = String(code || "").toUpperCase();
    return c === "JUTE_SMALL" ? "Small" : c === "JUTE_BIG" ? "Big" : "";
  }
  function juteTypeFor(size) {
    var code = size === "Big" ? "JUTE_BIG" : size === "Small" ? "JUTE_SMALL" : "";
    for (var i = 0; i < juteTypes.length; i++) {
      if (String(juteTypes[i].code).toUpperCase() === code) return juteTypes[i];
    }
    return null;
  }
  function juteTypeId(size) { var t = juteTypeFor(size); return t ? t.id : null; }
  // What a type is called where the level alone is not enough: a jute bag by its size.
  function typeLabel(t) {
    var label = levelLabel(t.name, t.code);
    return isJuteType(t) ? label + " · " + juteSizeOfCode(t.code) : label;
  }
  // The part of a map of quantities that belongs to the sheet being shown.
  function inScope(map) {
    var out = {};
    Object.keys(map).forEach(function (k) { if (scopeHas(k)) out[k] = map[k]; });
    return out;
  }

  function awardLineHtml() {
    var opts = '<option value="">Select gift</option>';
    awardTypes.forEach(function (t) {
      opts += '<option value="' + escapeHtml(t.id) + '">' +
              escapeHtml(levelLabel(t.name, t.code)) + "</option>";
    });
    opts += '<option value="jute">Jute Bag</option>';
    var cats = '<option value="">Select category</option>';
    CATEGORY_CHOICES.forEach(function (c) {
      cats += '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>";
    });
    return '<div class="award-line">' +
             '<select class="award-line-type" aria-label="Gift">' + opts + "</select>" +
             '<select class="award-line-cat" aria-label="Category" hidden>' + cats + "</select>" +
             '<input type="number" class="award-line-qty mono" min="1" max="1000000" ' +
                    'step="1" placeholder="Qty" aria-label="Quantity" />' +
             '<button type="button" class="award-line-remove" aria-label="Remove this gift">' +
               '<i class="aw-icon" data-aw-icon="close" aria-hidden="true"></i>' +
             "</button>" +
             '<input type="text" class="award-line-other" maxlength="60" hidden ' +
                    'placeholder="What is it for?" aria-label="Other category" />' +
           "</div>";
  }

  var MAX_LEVEL_LINES = 12;

  function addAwardLine() {
    el.awardLines.insertAdjacentHTML("beforeend", awardLineHtml());
    paintIcons();
    syncAwardLines();
    var lines = el.awardLines.querySelectorAll(".award-line");
    var last = lines[lines.length - 1];
    if (last) last.querySelector(".award-line-type").focus();
  }

  function resetAwardLines() {
    el.awardLines.innerHTML = awardLineHtml();
    var remark = document.getElementById("req-remark");
    if (remark) remark.value = "";
    setFieldError(null, "remark-error", "");
    paintIcons();
    syncAwardLines();
  }

  function typeById(id) {
    if (String(id) === "jute") return JUTE;
    var every = allTypes();
    for (var i = 0; i < every.length; i++) {
      if (String(every[i].id) === String(id)) return every[i];
    }
    return null;
  }

  /* Keeps each line in step with what it says. Block and District ask for a
     category, and "Other" asks for words. Nanhe Sitare and Shikshan Utsav
     have neither, and can only be on the requisition once: the same one twice
     is a mistake every time, and catching it here beats refusing it on submit.
     Block and District may repeat, once for each category. */
  function syncAwardLines(box) {
    box = box || el.awardLines;
    var lines = Array.prototype.slice.call(box.querySelectorAll(".award-line"));
    var chosen = lines.map(function (l) { return l.querySelector(".award-line-type").value; });
    var labels = chosen.map(function (v) {
      var t = typeById(v);
      return t ? levelLabel(t.name, t.code) : "";
    });
    var needs = labels.map(function (label) { return levelHasCategory(label); });
    var gift = labels.map(function (label) { return isOtherGift(label); });

    // A level offers its own categories. When a line changes to a level with a
    // different set, the list is rebuilt and the old choice dropped.
    lines.forEach(function (line, i) {
      var cat = line.querySelector(".award-line-cat");
      cat.hidden = !needs[i] || gift[i];
      if (!needs[i] || gift[i]) { cat.value = ""; cat.setAttribute("data-set", ""); return; }
      var set = categoriesFor(labels[i]);
      var key = set.join("|");
      if (cat.getAttribute("data-set") !== key) {
        var html = '<option value="">Select category</option>';
        set.forEach(function (c) {
          html += '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>";
        });
        cat.innerHTML = html;
        cat.setAttribute("data-set", key);
      }
    });

    // First settle what each line holds. A line that holds a category an
    // earlier line at the same level already has loses it: the earlier line
    // keeps it. "Other" can be asked for more than once - each is its own
    // words - so every other category is taken once.
    var used = {};              // level id -> { category: true }
    lines.forEach(function (line, i) {
      if (!needs[i] || gift[i]) return;
      var cat = line.querySelector(".award-line-cat");
      var u = used[chosen[i]] || (used[chosen[i]] = {});
      if (cat.value && cat.value !== "Other" && u[cat.value]) cat.value = "";
      if (cat.value && cat.value !== "Other") u[cat.value] = true;
    });

    // Then what each line may still choose: nothing another line holds.
    lines.forEach(function (line, i) {
      var select = line.querySelector(".award-line-type");
      Array.prototype.forEach.call(select.options, function (opt) {
        var t = opt.value === "" ? null : typeById(opt.value);
        var single = t && !levelHasCategory(levelLabel(t.name, t.code));
        opt.disabled = !!single && opt.value !== chosen[i] && chosen.indexOf(opt.value) !== -1;
      });

      var cat = line.querySelector(".award-line-cat");
      var other = line.querySelector(".award-line-other");

      if (needs[i] && !gift[i]) {
        Array.prototype.forEach.call(cat.options, function (opt) {
          var heldElsewhere = lines.some(function (l2, j) {
            return j !== i && chosen[j] === chosen[i] &&
                   l2.querySelector(".award-line-cat").value === opt.value;
          });
          opt.disabled = opt.value !== "" && opt.value !== "Other" && heldElsewhere;
        });
      }

      other.hidden = gift[i] ? false : !(needs[i] && cat.value === "Other");
      if (other.hidden) other.value = "";
      other.placeholder = gift[i] ? "What is it?" : "What is it for?";
      other.setAttribute("aria-label", gift[i] ? "What the other gift is" : "Other category");
      line.classList.toggle("has-category", needs[i] && !gift[i]);
      line.classList.toggle("is-gift-other", gift[i]);
      line.classList.toggle("has-other", !gift[i] && !other.hidden);

      // Gifts are only added or removed while the requisition is being raised.
      line.querySelector(".award-line-remove").hidden = box !== el.awardLines || lines.length < 2;
    });

    // The remark is asked for on every requisition except one that is only
    // jute bags, where it is optional.
    var juteOnly = chosen.some(Boolean) && chosen.every(function (v) { return !v || v === "jute"; });
    var star = document.getElementById("remark-star");
    var hint = document.getElementById("remark-hint");
    if (box === el.awardLines) {
      if (star) star.hidden = juteOnly;
      if (hint) hint.hidden = !juteOnly;
    }

    var add = box === el.awardLines ? el.awardAdd : box.nextElementSibling;
    if (add) add.hidden = box !== el.awardLines || lines.length >= MAX_LEVEL_LINES;
  }

  function readAwardLines(box) {
    return Array.prototype.map.call(
      (box || el.awardLines).querySelectorAll(".award-line"),
      function (line) {
        var id = line.querySelector(".award-line-type").value;
        var qty = line.querySelector(".award-line-qty").value.trim();
        var type = typeById(id);
        var needs = !!type && levelHasCategory(levelLabel(type.name, type.code));
        var gift = !!type && isOtherGift(levelLabel(type.name, type.code));
        return {
          line: line, id: id, qty: qty, type: type, needsCategory: needs, gift: gift,
          category: gift ? "Other" : needs ? line.querySelector(".award-line-cat").value : "",
          other: needs ? line.querySelector(".award-line-other").value.trim() : ""
        };
      }
    );
  }

  function loadAdmins(done) {
    if (!hasAdmins) { hoAdmins = []; return done && done(); }

    db.from("award_admins").select("id, email, name, added_by, added_at")
      .order("email")
      .then(function (res) {
        if (res.error) {
          if (/award_admins/i.test(res.error.message || "")) {
            hasAdmins = false;                // fulfilment migration not run
          } else {
            reportError("load the HO list", res.error);
          }
          hoAdmins = [];
          return done && done();
        }
        hoAdmins = res.data || [];
        done && done();
      })
      .catch(function (err) {
        reportError("load the HO list", err);
        hoAdmins = [];
        done && done();
      });
  }

  function loadAwardTypes() {
    db.from("award_types").select("id, code, name")
      .order("sort_order").order("name")
      .then(function (res) {
        if (res.error) {
          el.awardLines.innerHTML =
            '<p class="error">Could not load the gifts.</p>';
          reportError("load award types", res.error);
          return;
        }
        var every = res.data || [];
        awardTypes = every.filter(function (t) { return !isJuteType(t); });
        juteTypes = every.filter(isJuteType);
        resetAwardLines();
        // Requisitions filed before the jute types existed read their size from the line.
        if (allRequisitions.length) renderRows();
      })
      .catch(function (err) {
        el.awardLines.innerHTML = '<p class="error">Could not load the gifts.</p>';
        reportError("load award types", err);
      });
  }

  // ------------------------------------------------------------ validation

  function readForm() {
    clearFieldErrors();

    /* The district is chosen; the state and division come with it. All
       three are recorded as names, not ids - the directory covers districts
       this database has never heard of - and written onto the row rather
       than looked up later, because who may approve this depends on the
       division it was for at the time. */
    var where = myPlaceOf(el.district.value) || {};

    var values = {
      state_name: where.state || "",
      division_name: where.division || "",
      district_name: el.district.value || "",
      // Filled in below, from the award lines.
      award_type_id: null,
      items: null,
      requester_name: (signedInUser() || {}).name || "",
      // The name is what gets shown; the address is what identifies the
      // account behind it, and names are neither unique nor permanent.
      requester_email: myEmail() || null,
      // Recorded now, not looked up later: who may approve this depends on
      // the level it was raised at, and people move between roles.
      requester_role: (myStanding() || {}).role || null,
      requester_level: (myStanding() || {}).level || null,
      quantity: 0,
      // The moment it was filed, which the clock knows. It used to be typed,
      // which meant a requisition could be dated anything at all - and the
      // Submitted column sat beside it saying something different.
      requisition_date: todayLocalISO(),
    };

    // The first entry in the log; every step after this appends to it.
    if (hasLog) {
      values.log = [{
        at: new Date().toISOString(), what: "raised",
        by: (signedInUser() || {}).name || myEmail() || "",
        email: myEmail() || null, note: null
      }];
    }

    var ok = true;

    if (!values.district_name) {
      setFieldError(el.district, "district-error", "Select a district."); ok = false;
    } else if (!values.state_name || !values.division_name) {
      /* The district is no longer one of theirs - the directory changed
         under the form, or their own posting did. Better to stop than to
         file a requisition against a division nobody can approve. */
      setFieldError(el.district, "district-error",
        "That district is no longer one of yours. Choose again.");
      ok = false;
    }
    /* The awards asked for. Every line has to name one and say how many.
       Only the first fault is reported: a list of complaints about a
       three-line form reads worse than one clear sentence. */
    var lines = readAwardLines();
    var read = itemsFromLines(el.awardLines);
    var items = read.items, total = read.total, lineFault = read.fault;

    /* The remark says why these are needed, and is asked for on every requisition
       but one that is only jute bags. It is kept as the note on the first step of
       the log, which is where the people reading it already look. */
    var remarkEl = document.getElementById("req-remark");
    var remark = remarkEl ? remarkEl.value.trim() : "";
    var juteOnly = lines.length > 0 && lines.every(function (l) { return l.id === "jute"; });
    if (!remark && !juteOnly) {
      setFieldError(remarkEl, "remark-error", "Add a remark: say what these are needed for.");
      ok = false;
    } else {
      setFieldError(remarkEl, "remark-error", "");
      if (remark && values.log) values.log[0].note = remark;
    }
    if (values.log) values.log[0].gifts = items;

    if (lineFault) {
      setFieldError(null, "award-type-error", lineFault);
      ok = false;
    } else {
      setFieldError(null, "award-type-error", "");
      values.items = items;
      values.quantity = total;
      // Still set when exactly one is asked for, so the older rows and the
      // join keep meaning something.
      values.award_type_id = items.length === 1 ? items[0].award_type_id : null;
    }
    // Nothing to type here any more, so the only way this fails is a session
    // that has gone away underneath them.
    if (!values.requester_name) {
      setFieldError(null, "requester-error",
        "Could not tell who you are. Reload the page and sign in again."); ok = false;
    }


    return ok ? values : null;
  }

  // ---------------------------------------------------------------- submit

  function onSubmit(event) {
    event.preventDefault();
    setFormStatus("");

    var values = readForm();
    if (!values) {
      setFormStatus("Please fix the highlighted fields.", "bad");
      return;
    }

    el.submitBtn.disabled = true;
    el.submitBtn.textContent = "Submitting…";

    db.from("requisitions").insert([values])
      .then(function (res) {
        if (res.error) {
          // The columns these names go into arrive with a migration. Say so,
          // rather than showing the raw PostgREST complaint, which reads
          // "Could not find the 'state_name' column of 'requisitions'" - the
          // name comes before the word column, so this matches on the name.
          var missing = /(state_name|division_name|district_name|requester_email)/i
            .test(res.error.message || "");
          setFormStatus(missing
            ? "This database has not been updated for divisions yet. Run " +
              "sql/award-management-setup.sql in the " +
              "Supabase SQL editor, then try again."
            : "Could not save: " + res.error.message, "bad");
          reportError("save requisition", res.error);
          return;
        }

        // Remembered so that filing several for one place does not mean
        // choosing it again each time the dialog opens.
        lastPlace = {
          state: values.state_name,
          division: values.division_name,
          district: values.district_name
        };

        // Read before clearing: the message names the award type.
        var first = values.items[0];
        var typeName = values.items.length === 1
          ? first.name + (first.category ? " · " + (first.category_other || first.category) : "")
          : "across " + values.items.length + " gifts";

        resetAwardLines();

        // The dialog closes, so the confirmation goes above the list, which
        // is where they are now looking and where the new row appears.
        closeRequisitionModal();
        showListBanner(
          "Saved — " + values.quantity + " " + typeName +
          " for " + values.district_name + ", " + values.state_name + "."
        );

        loadRequisitions();
      })
      .catch(function (err) {
        setFormStatus("Could not save: " + messageOf(err), "bad");
        reportError("save requisition", err);
      })
      .then(function () {
        el.submitBtn.disabled = false;
        el.submitBtn.textContent = "Submit Requisition";
      });
  }

  function selectedText(select) {
    var option = select.options[select.selectedIndex];
    return option ? option.textContent : "";
  }

  // ------------------------------------------------------------- load list

  /* Asking for a column that is not there fails the whole query, so each
     migration's columns are tried once and switched off if the database says
     no. Narrower tests come first: the fulfilment pattern would otherwise
     swallow dispatched_items. */
  var hasNameColumns  = true;

  function loadRequisitions() {
    el.refreshBtn.disabled = true;
    reqFresh = true;

    db.from("requisitions")
      .select("id, requester_name, quantity, requisition_date, status, created_at," +
              (hasNameColumns  ? " state_name, division_name, district_name," : "") +
              (hasItems ? " items," : "") +
              (hasFulfilment ? " acknowledged_by, acknowledged_at, dispatched_by," +
                               " dispatched_at, received_by, received_at, receipt_note," +
                               " rejected_by, rejected_at, ho_remark," +
                               " held_by, held_at, issue_by, issue_at, issue_note," : "") +
              // What Head Office actually sent, which the stock sheet reads.
              (hasSent ? " dispatched_items," : "") +
              (hasLog ? " log," : "") +
              (hasEmails ? " requester_email, decided_by_email, ho_by_email," : "") +
              (hasApproval ? " requester_role, requester_level, decided_by," +
                             " decided_by_role, decided_at, decision_remark," : "") +
              " award_types ( code, name )")
      .order("created_at", { ascending: false })
      .limit(500)
      .then(function (res) {
        el.refreshBtn.disabled = false;

        if (res.error) {
          var msg = res.error.message || "";

          if (hasNameColumns && /(state_name|division_name|district_name)/i.test(msg)) {
            hasNameColumns = false;      // not migrated yet - read the old shape
            loadRequisitions();
            return;
          }
          if (hasEmails && /(requester_email|decided_by_email|ho_by_email)/i.test(msg)) {
            hasEmails = false;                // addresses not migrated yet
            loadRequisitions();
            return;
          }
          if (hasLog && /\blog\b/i.test(msg)) {
            hasLog = false;                   // the log migration is not run
            loadRequisitions();
            return;
          }
          if (hasSent && /dispatched_items/i.test(msg)) {
            hasSent = false;                  // the stock migration is not run
            loadRequisitions();
            return;
          }
          if (hasFulfilment &&
              /(acknowledged_|dispatched_|received_|receipt_note|rejected_)/i.test(msg) ||
              /(ho_remark|held_|issue_)/i.test(msg)) {
            hasFulfilment = false;            // fulfilment not migrated yet
            loadRequisitions();
            return;
          }
          if (hasItems && /items/i.test(msg)) {
            hasItems = false;                 // multiple awards not migrated yet
            loadRequisitions();
            return;
          }
          if (hasApproval &&
              /(requester_role|requester_level|decided_|decision_remark)/i.test(msg)) {
            hasApproval = false;      // the approvals migration is not run yet
            showSetupBanner(
              "Verification needs one more migration - run " +
              "<code>sql/award-management-setup.sql</code> in the Supabase " +
              "SQL Editor. Until then every requisition shows as pending.",
              "Verification is not set up yet."
            );
            loadRequisitions();
            return;
          }
          placeholderRow("Could not load requisitions: " + msg);
          reportError("load requisitions", msg);
          return;
        }

        allRequisitions = res.data || [];
        return ensureManagers().then(function () {
          buildFilterOptions();
          renderTable();
          // Their own tables, and renderTable returns early when the list is
          // empty - which is exactly when they need their empty states.
          renderDelivery();
          refreshStockControls();
          renderStock();
        });
      })
      .catch(function (err) {
        el.refreshBtn.disabled = false;
        placeholderRow("Could not load requisitions: " + messageOf(err));
        reportError("load requisitions", err);
      });
  }

  // Where a row says it is for, as the names it was filed with.
  function placeOf(row) {
    return {
      state:    row.state_name    || "",
      division: row.division_name || "",
      district: row.district_name || ""
    };
  }

  /* The filters offer what the loaded rows contain, not everything the
     directory knows, so nothing on offer can return nothing. Each narrows the
     next; award type is left alone, since it has nothing to do with place. */
  function buildFilterOptions() {
    var stateFilter    = el.filterState.value;
    var divisionFilter = el.filterDivision.value;

    var states = {}, divisions = {}, districts = {}, types = {};

    allRequisitions.forEach(function (row) {
      var p = placeOf(row);
      if (p.state) states[p.state] = true;
      awardsOf(row).concat(linesOf(currentGifts(row))).forEach(function (a) { types[a.name] = true; });

      if (stateFilter && p.state !== stateFilter) return;
      if (p.division) divisions[p.division] = true;

      if (divisionFilter && p.division !== divisionFilter) return;
      if (p.district) districts[p.district] = true;
    });

    fillSelect(el.filterState, Object.keys(states).sort(), "All states",
      function (name) { return name; },
      function (name) { return name; });

    fillSelect(el.filterDivision, Object.keys(divisions).sort(), "All divisions",
      function (name) { return name; }, function (name) { return name; });

    fillSelect(el.filterDistrict, Object.keys(districts).sort(), "All districts",
      function (name) { return name; }, function (name) { return name; });

    fillSelect(el.filterType, Object.keys(types).sort(), "All gifts",
      function (name) { return name; }, function (name) { return name; });

    // The requesters' reporting managers, by name.
    var managers = {};
    allRequisitions.forEach(function (row) {
      var m = reportingManagerOf(row);
      if (m) managers[m] = true;
    });
    var mgrLabel = function (m) { return nameByEmail[m] || m; };
    fillSelect(el.filterManager,
      Object.keys(managers).sort(function (a, b) {
        return mgrLabel(a).toLowerCase() < mgrLabel(b).toLowerCase() ? -1 : 1;
      }), "All managers",
      function (m) { return m; }, mgrLabel);
    // Whoever raised a requisition, by name (the same name written two ways counts once).
    var requesters = {};
    allRequisitions.forEach(function (row) {
      var n = String(row.requester_name || "").trim();
      if (n && !requesters[n.toLowerCase()]) requesters[n.toLowerCase()] = n;
    });
    fillSelect(el.filterRequester,
      Object.keys(requesters).sort(), "All requesters",
      function (k) { return k; }, function (k) { return requesters[k]; });
    syncFilterDropdowns();
  }

  /* The filter dropdowns. The real <select> stays as the source of truth (the
     rest of this file reads and fills it) and is hidden; a nicer control is drawn
     in front of it: grouped, searchable when the list is long, with a count
     against every choice and the status colours. */
  var filterDrops = [];

  function enhanceFilterDropdowns() {
    [
      { select: el.filterState,    noun: "states" },
      { select: el.filterDivision, noun: "divisions" },
      { select: el.filterDistrict, noun: "districts" },
      { select: el.filterManager,  noun: "managers" },
      { select: el.filterRequester, noun: "requesters", alwaysSearch: true },
      { select: el.filterStatus,   noun: "statuses", dots: true },
      { select: el.filterType,     noun: "gifts" },
      { select: el.filterMissing,  noun: "choices" }
    ].forEach(function (cfg) { if (cfg.select) buildFilterDrop(cfg); });

    document.addEventListener("click", function (e) {
      filterDrops.forEach(function (d) { if (!d.wrap.contains(e.target)) closeFilterDrop(d); });
    });
  }

  function dropKey(select) { return select.id.replace("filter-", ""); }

  function buildFilterDrop(cfg) {
    var select = cfg.select;
    var wrap = document.createElement("div");
    wrap.className = "dd";
    wrap.innerHTML =
      '<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="dd-dot" hidden></span><span class="dd-label"></span>' +
        '<svg class="dd-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<div class="dd-panel" hidden>' +
        '<input type="search" class="dd-search" placeholder="Type to search" aria-label="Search ' + cfg.noun + '" autocomplete="off" />' +
        '<ul class="dd-list" role="listbox"></ul>' +
      '</div>';
    select.classList.add("dd-native");
    select.parentNode.insertBefore(wrap, select.nextSibling);

    var d = { cfg: cfg, select: select, wrap: wrap, active: -1, items: [],
      btn: wrap.querySelector(".dd-btn"), panel: wrap.querySelector(".dd-panel"),
      search: wrap.querySelector(".dd-search"), list: wrap.querySelector(".dd-list"),
      dot: wrap.querySelector(".dd-dot"), label: wrap.querySelector(".dd-label") };
    filterDrops.push(d);

    d.btn.addEventListener("click", function () {
      if (d.panel.hidden) openFilterDrop(d); else closeFilterDrop(d);
    });
    d.search.addEventListener("input", function () { paintFilterDrop(d); });
    d.wrap.addEventListener("keydown", function (e) { filterDropKey(d, e); });
    d.list.addEventListener("click", function (e) {
      var li = e.target.closest("li[data-value]");
      if (li) chooseFilterDrop(d, li.getAttribute("data-value"));
    });
    syncFilterDrop(d);
  }

  function openFilterDrop(d) {
    filterDrops.forEach(function (o) { if (o !== d) closeFilterDrop(o); });
    d.panel.hidden = false;
    d.btn.setAttribute("aria-expanded", "true");
    d.wrap.classList.add("is-open");
    d.search.value = "";
    d.search.hidden = !d.cfg.alwaysSearch && d.select.options.length <= 10;     // only a long list needs searching
    paintFilterDrop(d);
    if (!d.search.hidden) d.search.focus();
  }

  function closeFilterDrop(d) {
    if (d.panel.hidden) return;
    d.panel.hidden = true;
    d.btn.setAttribute("aria-expanded", "false");
    d.wrap.classList.remove("is-open");
  }

  function chooseFilterDrop(d, value) {
    d.select.value = value;
    closeFilterDrop(d);
    d.select.dispatchEvent(new Event("change", { bubbles: true }));
    syncFilterDrop(d);
    d.btn.focus();
  }

  // How many requisitions each choice would show, given every other filter.
  function paintFilterDrop(d) {
    var key = dropKey(d.select);
    var rows = filteredRequisitions(key);
    var counts = {};
    rows.forEach(function (row) {
      filterValuesOf(row, key).forEach(function (v) { counts[v] = (counts[v] || 0) + 1; });
    });

    var q = d.search.hidden ? "" : d.search.value.trim().toLowerCase();
    var html = "", items = [], lastGroup = null;
    Array.prototype.forEach.call(d.select.options, function (opt) {
      var label = opt.textContent;
      if (q && (!opt.value || label.toLowerCase().indexOf(q) === -1)) return;
      var group = opt.parentNode.tagName === "OPTGROUP" ? opt.parentNode.label : "";
      if (group !== lastGroup) {
        if (group) html += '<li class="dd-group" role="presentation">' + escapeHtml(group) + "</li>";
        lastGroup = group;
      }
      var n = opt.value ? (counts[opt.value] || 0) : rows.length;
      var dot = "";
      if (d.cfg.dots && opt.value && STAGES[opt.value]) {
        dot = '<span class="dd-dot is-' + STAGES[opt.value].tone + '"></span>';
      }
      var cls = "dd-item" + (opt.value === d.select.value ? " is-selected" : "") +
                (opt.value && !n ? " is-empty" : "");
      html += '<li class="' + cls + '" role="option" data-value="' + escapeHtml(opt.value) + '"' +
              ' aria-selected="' + (opt.value === d.select.value) + '">' + dot +
              '<span class="dd-text">' + escapeHtml(label) + '</span>' +
              '<span class="dd-n">' + n + "</span></li>";
      items.push(opt.value);
    });
    if (!items.length) html = '<li class="dd-none" role="presentation">Nothing matches</li>';
    d.list.innerHTML = html;
    d.items = items;
    d.active = Math.max(0, items.indexOf(d.select.value));
    markActiveFilterItem(d);
  }

  function markActiveFilterItem(d) {
    var lis = d.list.querySelectorAll("li.dd-item");
    Array.prototype.forEach.call(lis, function (li, i) {
      li.classList.toggle("is-active", i === d.active);
      if (i === d.active) li.scrollIntoView({ block: "nearest" });
    });
  }

  function filterDropKey(d, e) {
    var isOpen = !d.panel.hidden;
    if (e.key === "Escape" && isOpen) { closeFilterDrop(d); d.btn.focus(); e.preventDefault(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) { openFilterDrop(d); return; }
      var step = e.key === "ArrowDown" ? 1 : -1;
      d.active = Math.min(d.items.length - 1, Math.max(0, d.active + step));
      markActiveFilterItem(d);
      return;
    }
    if (e.key === "Enter" && isOpen && e.target !== d.btn) {
      e.preventDefault();
      if (d.items.length) chooseFilterDrop(d, d.items[d.active]);
    }
  }

  // The closed control: what is picked, with its colour for a status.
  function syncFilterDrop(d) {
    var opt = d.select.options[d.select.selectedIndex];
    d.label.textContent = opt ? opt.textContent : "";
    d.wrap.classList.toggle("is-set", !!d.select.value);
    var stage = d.cfg.dots && d.select.value ? STAGES[d.select.value] : null;
    d.dot.hidden = !stage;
    d.dot.className = "dd-dot" + (stage ? " is-" + stage.tone : "");
  }

  function syncFilterDropdowns() { filterDrops.forEach(syncFilterDrop); }

  // Both views of the same rows: the list, and Head Office's queue.
  function renderRows() {
    renderTable();
    renderDelivery();
    updateActionAlerts();
  }

  /* The counts on the tabs and the banner above the list: what is waiting for
     the person looking, visible whichever tab they are on. */
  function setCount(id, n) {
    var node = document.getElementById(id);
    if (!node) return;
    node.textContent = n;
    node.hidden = !n;
  }

  function updateActionAlerts() {
    var mine = { review: 0, receive: 0, ho: 0 };
    allRequisitions.forEach(function (r) { var a = actionFor(r); if (a) mine[a.kind] += 1; });
    var reqN = mine.review + mine.receive;
    setCount("req-tab-count", reqN);
    setCount("delivery-tab-count", mine.ho);
    setCount("top-tab-count", reqN + mine.ho);

    var banner = document.getElementById("act-banner");
    if (!banner) return;
    banner.hidden = !reqN;
    if (reqN) {
      document.getElementById("act-text").textContent =
        reqN === 1 ? "1 requisition is waiting for you" : reqN + " requisitions are waiting for you";
    }
  }

  /* Pressing a row that is waiting does what its own button does: the review,
     the confirmation, or Head Office's next step. The buttons stay for anyone
     who would rather use them. */
  function pressWaitingRow(tr) {
    if (!tr) return;
    var id = tr.getAttribute("data-aw-id"), op = tr.getAttribute("data-aw-op");
    if (!id || !op) return;
    if (op === "review") openReview(id); else startHoAction(id, op);
  }

  // Brings a waiting row into view and flashes it, for the banner's "Show me".
  function spotlightRow(tr) {
    var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    tr.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    tr.classList.remove("flash-row");
    void tr.offsetWidth;
    tr.classList.add("flash-row");
    setTimeout(function () { tr.classList.remove("flash-row"); }, 2800);
  }

  function showFirstWaiting() {
    var first = el.tbody.querySelector("tr.needs-me");
    if (!first && allRequisitions.some(function (r) { return actionFor(r); })) {
      clearReqFilters();                       // it is hidden by a filter
      first = el.tbody.querySelector("tr.needs-me");
    }
    if (first) spotlightRow(first);
  }

  /* ------------------------------------------------------------- jute bags

     Asked for on the same requisitions as everything else, but not an award:
     they are not in the stock sheet and are never counted in it. So they have
     a tab of their own, where they are counted by size instead. */

  /* ------------------------------------------------------- the jute sheet

     Jute bags are counted on the same sheet as the awards - requisition,
     delivery, utilisation, balance, by month and district - only in two
     columns, Small and Big. It is the same sheet, so there is one of it: when
     the Jute Bags tab is opened the sheet is moved there and told to count
     jute bags; when the Stock tab is opened it is moved back. Everything that
     can be done on the stock sheet can be done on this one. */
  function attachSheet(scope) {
    var sheet = document.getElementById("stock-sheet");
    var host = document.getElementById(scope === "jute" ? "jute-view-stock" : "stock-host");
    if (!sheet || !host) return;

    var changed = stockScope !== scope;
    stockScope = scope;
    if (sheet.parentNode !== host) host.appendChild(sheet);
    sheet.classList.toggle("is-jute", scope === "jute");

    if (changed) {
      stockShown = false;           // the other sheet's figures are not this one's
      discardStockEdits();
      refreshStockControls();
      renderStock();
    }
  }

  // The Jute Bags tab is the stock sheet, counting jute bags.
  function showJuteSheet() {
    attachSheet("jute");
    document.getElementById("jute-view-stock").hidden = false;
  }

  /* ------------------------------------------------------------- summaries

     A strip of figures above each list, so what is going on can be read before
     the rows are: how many requisitions are where, and how much of what was
     asked for has actually arrived. They are drawn from the same rows the
     table shows, so a filter narrows them too. */

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // Counts up to the figure instead of appearing at it.
  function runCounters(root) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-count]"), function (node) {
      var to = Number(node.getAttribute("data-count")) || 0;
      if (reducedMotion() || to === 0) { node.textContent = to.toLocaleString(); return; }
      var start = null;
      var span = 700;
      function step(now) {
        if (start === null) start = now;
        var t = Math.min(1, (now - start) / span);
        var eased = 1 - Math.pow(1 - t, 3);
        node.textContent = Math.round(to * eased).toLocaleString();
        if (t < 1) window.requestAnimationFrame(step);
      }
      node.textContent = "0";
      window.requestAnimationFrame(step);
      // A page that is not on screen does not run animation frames; the figure still has to be right.
      window.setTimeout(function () { node.textContent = to.toLocaleString(); }, span + 200);
    });
  }

  function kpiHtml(icon, tone, count, label, hint, sub) {
    return '<div class="kpi kpi-' + tone + '">' +
             '<span class="kpi-ico"><i class="aw-icon" data-aw-icon="' + icon + '" aria-hidden="true"></i></span>' +
             '<div class="kpi-text"><b data-count="' + count + '">' + count.toLocaleString() + "</b>" +
             "<small>" + escapeHtml(label) + "</small>" +
             (hint ? "<em>" + escapeHtml(hint) + "</em>" : "") + "</div>" +
             (sub ? '<div class="kpi-sub"><span class="kpi-chip">' + escapeHtml(sub[0]) + "</span>" + subDistrictsHtml(sub) + "</div>" : "") +
           "</div>";
  }

  // The districts line: a button that opens the list when there is something to list.
  function subDistrictsHtml(sub) {
    if (!sub[2]) return '<span class="kpi-chip">' + escapeHtml(sub[1]) + "</span>";
    return '<button type="button" class="kpi-dl" data-kpi-dist="' + escapeHtml(sub[2]) + '">' + escapeHtml(sub[1]) + '<i aria-hidden="true">›</i></button>';
  }

  // "120 gifts, 5 districts" for one card, from the figures gathered for it.
  function subText(g, name) {
    var d = Object.keys(g.d).length;
    return [g.g.toLocaleString() + (g.g === 1 ? " gift" : " gifts"), d + (d === 1 ? " district" : " districts"), d ? name : ""];
  }

  var PIPE = [
    { key: "pending",  label: "Pending",    cls: "pipe-pending",  stages: ["submitted"] },
    { key: "moving",   label: "In progress", cls: "pipe-moving",   stages: ["approved", "acknowledged", "ho_approved", "dispatched"] },
    { key: "held",     label: "On hold",    cls: "pipe-held",     stages: ["on_hold"] },
    { key: "done",     label: "Gift Received",   cls: "pipe-done",     stages: ["received"] },
    { key: "stopped",  label: "Declined",   cls: "pipe-stopped",  stages: ["declined", "rejected"] }
  ];

  var kpiGroups = {};
  function closeKpiPop() { var o = document.getElementById("kpi-pop"); if (o) o.remove(); }
  function openKpiPop(name) {
    var g = kpiGroups[name]; if (!g) return;
    closeKpiPop();
    var list = Object.keys(g.d).map(function (k) { return g.d[k]; }).sort(function (a, b) { return (b.g - a.g) || a.district.localeCompare(b.district); });
    var host = document.querySelector(".award-page") || document.body;
    var o = document.createElement("div");
    o.id = "kpi-pop"; o.className = "kpi-pop";
    o.innerHTML = '<div class="kpi-pop-card" role="dialog" aria-modal="true"><div class="kpi-pop-h"><div><b>' + escapeHtml(name) +
      ' – districts</b><small>' + list.length + (list.length === 1 ? " district" : " districts") + " · " + g.g.toLocaleString() + (g.g === 1 ? " gift" : " gifts") +
      '</small></div><button type="button" class="kpi-pop-x" aria-label="Close">×</button></div><div class="kpi-pop-b"><table><thead><tr><th>District</th><th>State</th><th class="n">Requisitions</th><th class="n">Gifts</th></tr></thead><tbody>' +
      list.map(function (d) { return "<tr><td>" + escapeHtml(d.district) + "</td><td>" + escapeHtml(d.state) + '</td><td class="n">' + d.reqs + '</td><td class="n"><b>' + d.g.toLocaleString() + "</b></td></tr>"; }).join("") +
      "</tbody></table></div></div>";
    o.addEventListener("click", function (e) { if (e.target === o || e.target.closest(".kpi-pop-x")) closeKpiPop(); });
    host.appendChild(o);
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeKpiPop(); });
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-kpi-dist]") : null;
    if (b) openKpiPop(b.getAttribute("data-kpi-dist"));
  });

  function renderReqSummary(rows) {
    var box = document.getElementById("req-summary");
    if (!box) return;
    if (!allRequisitions.length) { box.hidden = true; box.innerHTML = ""; return; }

    var count = {};
    PIPE.forEach(function (p) { count[p.key] = 0; });
    var asked = 0, got = 0, sent = 0;
    var G = { all: { g: 0, d: {} }, wait: { g: 0, d: {} }, move: { g: 0, d: {} }, sent: { g: 0, d: {} }, done: { g: 0, d: {} } };
    function tally(k, n, dist, row) {
      G[k].g += n;
      var e = G[k].d[dist] || (G[k].d[dist] = { district: placeOf(row).district || "(no district)", state: placeOf(row).state || "", g: 0, reqs: 0 });
      e.g += n; e.reqs += 1;
    }
    rows.forEach(function (row) {
      var st = stageOf(row);
      var gd = (placeOf(row).state || "") + "|" + (placeOf(row).district || "(no district)");
      tally("all", askedOf(row), gd, row);
      if (st === "submitted" || st === "on_hold") tally("wait", askedOf(row), gd, row);
      if (st === "approved" || st === "acknowledged" || st === "ho_approved" || st === "dispatched") tally("move", askedOf(row), gd, row);
      if (st === "dispatched") tally("sent", askedOf(row), gd, row);
      if (st === "received") tally("done", deliveredOf(row), gd, row);
      if (st === "dispatched") sent += 1;
      PIPE.forEach(function (p) { if (p.stages.indexOf(st) !== -1) count[p.key] += 1; });
      asked += askedOf(row);
      got += matchedOf(row);
    });
    var total = rows.length;
    var pct = asked ? Math.min(100, Math.round((got / asked) * 100)) : 0;
    var C = 2 * Math.PI * 26;

    var segments = PIPE.filter(function (p) { return count[p.key]; }).map(function (p) {
      return '<span class="pipe-seg ' + p.cls + '" style="--w:' + (count[p.key] / total * 100) +
             '%" title="' + escapeHtml(p.label) + ": " + count[p.key] + '"></span>';
    }).join("");
    var legend = PIPE.filter(function (p) { return count[p.key]; }).map(function (p) {
      return '<span class="pipe-key"><i class="' + p.cls + '"></i>' + escapeHtml(p.label) +
             " <b>" + count[p.key] + "</b></span>";
    }).join("");

    box.innerHTML =
      '<div class="kpis">' +
        kpiHtml("doc", "total", total, total === 1 ? "Requisition" : "Requisitions", "", subText(G.all, "Requisitions")) +
        kpiHtml("clock", "wait", count.pending + count.held, "Waiting", "pending or on hold", subText(G.wait, "Waiting")) +
        kpiHtml("truck", "move", count.moving, "In progress", "verified to dispatched", subText(G.move, "In progress")) +
        kpiHtml("truck", "sent", sent, "HO dispatched", "awaiting Gift Received", subText(G.sent, "Dispatched")) +
        kpiHtml("done", "good", count.done, "Gift Received", "", subText(G.done, "Received")) +
        '<div class="kpi kpi-ring">' +
          '<svg class="ring" viewBox="0 0 64 64" aria-hidden="true">' +
            '<circle class="ring-bg" cx="32" cy="32" r="26"/>' +
            '<circle class="ring-fg" cx="32" cy="32" r="26" stroke-dasharray="' + C.toFixed(1) +
              '" style="--c:' + C.toFixed(1) + ";--to:" + (C * (1 - Math.min(1, pct / 100))).toFixed(1) + '"/>' +
          "</svg>" +
          '<div class="kpi-text"><b><span data-count="' + pct + '">' + pct + '</span>%</b>' +
            "<small>Gift Received</small><em>" + got.toLocaleString() + " of " + asked.toLocaleString() + "</em></div>" +
            '<div class="kpi-sub"><span class="kpi-chip">' + escapeHtml(subText(G.done, "Delivered")[0]) + "</span>" + subDistrictsHtml(subText(G.done, "Delivered")) + "</div>" +
        "</div>" +
      "</div>" +
      (total ? '<div class="pipe"><div class="pipe-bar">' + segments + '</div><div class="pipe-legend">' +
               legend + "</div></div>" : "");
    box.hidden = false;
    kpiGroups = { Requisitions: G.all, Waiting: G.wait, "In progress": G.move, Dispatched: G.sent, Received: G.done, Delivered: G.done };
    paintIcons();
    runCounters(box);
  }

  // What a row answers to for each filter. Status goes by the stage itself: the
  // old "acknowledged" step counts as verified.
  // The gifts of a received requisition that arrived short of what HO dispatched.
  function shortGiftNames(row) {
    if (stageOf(row) !== "received") return [];
    var short = {};
    receiptOf(row).forEach(function (l) { if (l.sent > l.got && l.got !== null) short[l.key] = true; });
    var g = stageGifts(row);
    return linesOf(g.dispatched || g.requested)
      .filter(function (a) { return short[lineKey(a)]; })
      .map(function (a) { return a.name; });
  }

  function filterValuesOf(row, key, onlyMissing) {
    var p;
    switch (key) {
      case "state":    return [placeOf(row).state];
      case "division": return [placeOf(row).division];
      case "district": return [placeOf(row).district];
      case "manager":  return [reportingManagerOf(row)];
      case "requester": return [String(row.requester_name || "").trim().toLowerCase()];
      case "type":
        // With "Missing gifts" on, the gift filter asks which gift is short.
        if (onlyMissing === undefined) onlyMissing = !!el.filterMissing && el.filterMissing.value === "yes";
        var names = (onlyMissing ? shortGiftNames(row)
          : awardsOf(row).concat(linesOf(currentGifts(row))).map(function (a) { return a.name; }));
        return names.filter(function (n, at) { return names.indexOf(n) === at; });
      case "missing":
        // Only a Gift Received requisition can say whether something is missing.
        if (stageOf(row) !== "received") return [];
        return [shortGiftNames(row).length ? "yes" : "no"];
      case "status":
        p = stageOf(row);
        return [p === "acknowledged" ? "approved" : p];
    }
    return [];
  }

  function filterChoices() {
    return {
      state: el.filterState.value, division: el.filterDivision.value,
      district: el.filterDistrict.value, manager: el.filterManager.value, requester: el.filterRequester.value,
      type: el.filterType.value, status: el.filterStatus ? el.filterStatus.value : "",
      missing: el.filterMissing ? el.filterMissing.value : ""
    };
  }

  // The requisitions the filters leave, which is what the list shows. "except"
  // leaves one filter out, which is how each dropdown counts its own choices.
  function filteredRequisitions(except) {
    var want = filterChoices();

    return allRequisitions.filter(function (row) {
      for (var key in want) {
        if (want[key] && key !== except && filterValuesOf(row, key, want.missing === "yes" && except !== "missing").indexOf(want[key]) === -1) return false;
      }
      return true;
    });
  }

  var reqFresh = false;            // the draw after a load or a filter animates; an action on a row does not

  // What was dispatched and what is missing, for one requisition; null until there is a figure.
  function dispatchTotals(row) {
    var sent = null, missing = null;
    receiptOf(row).forEach(function (l) {
      if (l.sent !== null) sent = (sent || 0) + l.sent;
      if (l.got !== null) missing = (missing || 0) + Math.max(0, l.sent - l.got);
    });
    return { sent: sent, missing: missing };
  }

  function renderTableFresh() { reqFresh = true; renderTable(); }

  function anyReqFilter() {
    return !!(el.filterState.value || el.filterDivision.value || el.filterDistrict.value ||
              el.filterManager.value || el.filterRequester.value || el.filterType.value || (el.filterStatus && el.filterStatus.value) ||
              (el.filterMissing && el.filterMissing.value));
  }

  function clearReqFilters() {
    [el.filterState, el.filterDivision, el.filterDistrict, el.filterType, el.filterManager, el.filterRequester, el.filterStatus, el.filterMissing].forEach(function (s) {
      if (s) s.value = "";
    });
    buildFilterOptions();
    renderTableFresh();
  }

  // The two view buttons carry the totals; "Showing 3 of 12" and a way back appear once a filter is on.
  function updateReqToolbar(shown) {
    var total = allRequisitions.length;
    var filtered = anyReqFilter();
    if (el.reqCount) {
      el.reqCount.textContent = total && filtered ? "Showing " + shown + " of " + total : "";
    }
    setViewCount("list", shown);
    if (el.reqClear) el.reqClear.hidden = !filtered;
  }

  function setViewCount(view, n) {
    var slot = document.getElementById("req-view-n-" + view);
    if (slot) slot.textContent = n.toLocaleString();
  }

  /* ---------------------------------------------------- gift details

     The same requisitions, one line to a gift, with the count at every step. */
  var reqView = "list";

  function setReqView(view) {
    reqView = view;
    var list = document.getElementById("req-list-wrap"), gifts = document.getElementById("gift-lines-wrap");
    if (!list || !gifts) return;
    list.hidden = view !== "list";
    gifts.hidden = view !== "gifts";
    Array.prototype.forEach.call(document.querySelectorAll("[data-aw-view]"), function (b) {
      var on = b.getAttribute("data-aw-view") === view;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  // One entry per gift of each requisition; a step not reached yet is null.
  function giftLines(list) {
    var wanted = el.filterType.value;
    var onlyMissing = !!el.filterMissing && el.filterMissing.value === "yes";
    var out = [];
    list.forEach(function (row, at) {
      var g = stageGifts(row), changed = changesByGift(row);
      var steps = [g.requested, g.verified, g.approved, g.dispatched, g.received];
      var maps = steps.map(function (l) { return l ? quantityMap(linesOf(l)) : null; });
      var names = {};
      steps.forEach(function (l) { linesOf(l).forEach(function (a) { names[lineKey(a)] = a.name; }); });
      receiptOf(row).forEach(function (l) {
        if (!(l.asked || l.sent || l.got || changed[l.key])) return;
        if (wanted && names[l.key] !== wanted) return;
        var missing = l.got === null ? null : Math.max(0, l.sent - l.got);
        if (onlyMissing && !missing) return;
        var seen = false;              // before a gift first appears there is nothing to say
        var counts = maps.map(function (m) {
          if (!m) return null;
          if (m[l.key] !== undefined) { seen = true; return m[l.key]; }
          return seen ? 0 : null;
        });
        out.push({ row: row, at: at, label: l.label, counts: counts, missing: missing });
      });
    });
    return out;
  }

  // The date with its time underneath, so the column stays narrow.
  function dateTwoLines(at) {
    var when = formatTimestamp(at).split(", ");
    return escapeHtml(when[0] || "\u2014") + (when[1] ? " <small>" + escapeHtml(when[1]) + "</small>" : "");
  }

  // District first, with its division and state small underneath.
  function whereCellHtml(row) {
    var p = placeOf(row);
    return "<b>" + escapeHtml(p.district || "\u2014") + "</b> <small>" +
      ([["Division", p.division], ["State", p.state]].filter(function (x) { return x[1]; }).map(function (x) {
        return '<span title="' + x[0] + ": " + escapeHtml(x[1]) + '">' + escapeHtml(x[1]) + "</span>";
      }).join(" \u00b7 ") || "Unknown state") + "</small>";
  }

  function renderGiftLines(list) {
    var body = document.getElementById("gift-lines-body"), foot = document.getElementById("gift-lines-foot");
    if (!body) return;
    var lines = giftLines(list);
    setViewCount("gifts", lines.length);
    if (!lines.length) {
      body.innerHTML = '<tr class="placeholder-row"><td colspan="11">' +
        (allRequisitions.length ? "No matches." : "No requisitions yet.") + "</td></tr>";
      foot.hidden = true;
      return;
    }
    var dash = '<span class="qty-none">\u2014</span>';
    var totals = [0, 0, 0, 0, 0], short = 0, band = 0, last = null;
    // The requisition's own details are written once, beside all of its gifts.
    var span = {};
    lines.forEach(function (line) { span[line.at] = (span[line.at] || 0) + 1; });
    var html = lines.map(function (line) {
      var row = line.row, first = line.at !== last, before = null;
      if (first) { band++; last = line.at; }
      short += line.missing || 0;
      var once = function (cls, inner) {
        return '<td class="gl-once ' + cls + '" rowspan="' + span[line.at] + '">' + inner + "</td>";
      };
      var cells = line.counts.map(function (n, i) {
        if (n === null) return '<td class="num">' + dash + "</td>";
        totals[i] += n;
        var moved = before !== null && n !== before;
        before = n;
        return '<td class="num' + (moved ? " gl-changed" : "") + '">' + n.toLocaleString() + "</td>";
      }).join("");
      return '<tr class="' + (band % 2 ? "gl-a" : "gl-b") + (first ? " gl-first" : "") + '">' +
        (first ? once("rq-where", whereCellHtml(row)) +
                 once("gl-sep", escapeHtml(row.requester_name)) : "") +
        '<td class="gl-gift gl-sep"><b class="gl-name">' + escapeHtml(line.label) + "</b></td>" + cells +
        '<td class="num">' + (line.missing === null ? dash
          : line.missing ? '<span class="rq-short">' + line.missing.toLocaleString() + "</span>" : "0") + "</td>" +
        (first ? once("gl-sep cell-date muted", dateTwoLines(row.created_at)) +
                 once("gl-status", statusCellHtml(row)) : "") + "</tr>";
    }).join("");
    body.innerHTML = html;
    foot.innerHTML = '<tr><td colspan="3">' + lines.length + (lines.length === 1 ? " gift line" : " gift lines") + "</td>" +
      totals.concat([short]).map(function (n) { return '<td class="num mono">' + n.toLocaleString() + "</td>"; }).join("") +
      '<td colspan="2"></td></tr>';
    foot.hidden = false;
  }

  function saveGiftLines(list) {
    var rows = [["State", "Division", "District", "Requester", "Gift", "Requested", "Mgr Verified", "HO Approved",
                 "HO dispatched", "Gift Received", "Missing", "Submitted", "Status"]];
    giftLines(list).forEach(function (line) {
      var row = line.row, p = placeOf(row);
      rows.push([p.state, p.division, p.district, row.requester_name || "", line.label]
        .concat(line.counts.map(function (n) { return n === null ? "" : n; }))
        .concat([line.missing === null ? "" : line.missing, formatTimestamp(row.created_at), stageLabel(row)]));
    });
    saveExcel("Gift details", rows, [16, 18, 18, 22, 30, 11, 13, 13, 13, 13, 9, 18, 18],
      "Gift-details-" + todayLocalISO() + ".xlsx");
  }

  function renderTable() {
    updateActionAlerts();
    var rows = filteredRequisitions();
    // What is waiting for the person looking comes first.
    if (rows.some(function (r) { return actionFor(r); })) {
      rows = rows.map(function (r, i) { return { r: r, i: i, m: actionFor(r) ? 0 : 1 }; })
        .sort(function (a, b) { return a.m - b.m || a.i - b.i; })
        .map(function (x) { return x.r; });
    }
    var fresh = reqFresh;
    reqFresh = false;

    renderReqSummary(rows);
    updateReqToolbar(rows.length);
    renderGiftLines(rows);

    if (!allRequisitions.length) {
      placeholderRow("No requisitions yet.", "none");
      return;
    }
    if (!rows.length) {
      placeholderRow("No matches.", "nomatch");
      return;
    }

    var total = 0;
    var gotTotal = 0;
    var sentTotal = 0;
    var missingTotal = 0;
    var html = "";
    var dash = '<span class="qty-none">\u2014</span>';

    rows.forEach(function (row, idx) {
      var figures = dispatchTotals(row);
      total += askedOf(row);
      gotTotal += matchedOf(row);
      sentTotal += figures.sent || 0;
      missingTotal += figures.missing || 0;

      var act = actionFor(row);
      html +=
        '<tr class="req-row is-' + STAGES[stageOf(row)].tone + (act ? " needs-me" : "") + '" style="--i:' + idx + '"' +
          (act ? ' tabindex="0" role="button" aria-label="' + escapeHtml(act.label) + '" data-aw-id="' + escapeHtml(row.id) + '" data-aw-op="' + escapeHtml(act.op) + '"' : "") + ">" +
          '<td class="rq-where">' + (act ? actionFlagHtml(row, act) : "") + whereCellHtml(row) + "</td>" +
          "<td>" + escapeHtml(row.requester_name) + "</td>" +
          '<td class="cell-awards">' + levelsCellHtml(row) + "</td>" +
          '<td class="num">' + (figures.sent === null ? dash : figures.sent.toLocaleString()) + "</td>" +
          '<td class="num">' + quantityCellHtml(row) + "</td>" +
          '<td class="num">' + (figures.missing === null ? dash
            : figures.missing ? '<span class="rq-short">' + figures.missing.toLocaleString() + "</span>" : "0") + "</td>" +
          '<td class="cell-date muted">' + dateTwoLines(row.created_at) + "</td>" +
          "<td>" + statusCellHtml(row) + "</td>" +
          '<td class="cell-log-col">' + logCellHtml(row) + "</td>" +
        "</tr>";
    });

    el.tbody.innerHTML = html;
    el.tbody.classList.toggle("is-fresh", fresh);
    if (fresh) setTimeout(function () { el.tbody.classList.remove("is-fresh"); }, 1800);
    setRowPill(rows.length === allRequisitions.length
      ? (rows.length === 1 ? "1 item" : rows.length + " items")
      : rows.length + " of " + allRequisitions.length);
    el.footCount.textContent = rows.length === allRequisitions.length
      ? rows.length + (rows.length === 1 ? " requisition" : " requisitions")
      : rows.length + " of " + allRequisitions.length;
    document.getElementById("foot-sent").textContent = sentTotal.toLocaleString();
    document.getElementById("foot-total").innerHTML = '<span class="qty-got">' + escapeHtml(gotTotal.toLocaleString()) +
      '</span><span class="qty-sep"> / </span><span class="qty-asked">' + escapeHtml(total.toLocaleString()) + "</span>";
    document.getElementById("foot-missing").textContent = missingTotal.toLocaleString();
    el.tfoot.hidden = false;
    paintIcons();
  }

  /* ------------------------------------------------------------- levels

     A requisition asks for stock at a level: Block, District, Nanhe Sitare
     (NS), Shikshan Utsav (SU), Other, Coffee With CEO or Top Clusters. District
     splits again by what the awards are for - Academic, POM, or something else
     that is typed in; Block the same, without Academic.
     The database still holds the four award types it always had; "POM Block"
     is the Block level, and a row filed before categories existed was a POM
     one, so that is what it reads as. */
  var CATEGORY_CHOICES = ["Academic", "POM", "Other"];       // District
  var BLOCK_CATEGORIES = ["POM", "Other"];                    // Block has no Academic

  /* Jute bags are asked for on the same form but are not an award: they have
     no row in award_types, so they never become a column in the stock sheet,
     and what is held, arrives or is given out never counts them. */
  var JUTE = { id: "jute", code: "JUTE_BAG", name: "Jute Bag" };
  var JUTE_CATEGORIES = ["Small", "Big"];

  function levelLabel(name, code) {
    var n = String(name || "");
    var c = String(code || "");
    if (/jute/i.test(c) || /jute/i.test(n)) return "Jute Bag";
    if (/block/i.test(c) || (!c && /block/i.test(n))) return "Block";
    if (/district/i.test(c) || (!c && /district/i.test(n))) return "District";
    return n || c || "Award";
  }

  function levelHasCategory(label) {
    return label === "Block" || label === "District" || label === "Jute Bag" || label === "Other";
  }

  /* The Other gift has no category list: the words saying what it is take the
     category's place on the line, and are kept as category_other. */
  function isOtherGift(label) { return label === "Other"; }

  // What a level can be for: Block and District by what the awards are for, a jute bag by its size.
  function categoriesFor(label) {
    return label === "Jute Bag" ? JUTE_CATEGORIES :
           label === "Block"    ? BLOCK_CATEGORIES : CATEGORY_CHOICES;
  }

  // What a line reads as: "Block · Academic", "Jute Bag · Small", or just the level.
  function awardChipLabel(a) {
    if (!a.hasCategory) return a.name;
    return a.name + " · " +
      (a.category === "Other" ? (a.categoryOther || "Other") : a.category);
  }

  /* Everything asked for that can be counted: the awards and the jute bags. A jute
     line with no type behind it yet - filed before the jute types existed in
     the database - cannot be sent or counted, so it waits. This is the "asked"
     in delivered / asked. */
  // "Asked" is the figure the manager verified; until then, what the requester put.
  function askedOf(row) {
    var g = stageGifts(row);
    return linesOf(g.verified || g.requested).reduce(function (n, x) {
      return x.id ? n + x.quantity : n;
    }, 0);
  }

  // Why it was asked for, written by whoever raised it: the note on the first step of the log.
  function remarkOf(row) {
    var log = row && row.log;
    if (log && log.length && log[0] && log[0].what === "raised") return String(log[0].note || "");
    return "";
  }

  // What was asked for at a level, split by category, for where the split matters.
  function askedSplit(row, id) {
    var parts = awardsOf(row).filter(function (a) { return a.id === Number(id) && a.hasCategory; })
      .map(function (a) { return awardChipLabel(a).replace(/^[^\u00b7]*\u00b7 /, "") + " " + a.quantity; });
    return parts.length ? " (" + parts.join(", ") + ")" : "";
  }

  /* What a requisition asks for. New rows carry a list; the ones filed
     before that asked for one award and are read from the join. */
  function awardsOf(row) {
    var typeOf = function (id) {
      var every = allTypes();
      for (var i = 0; i < every.length; i++) {
        if (String(every[i].id) === String(id)) return every[i];
      }
      return null;
    };
    var make = function (id, name, code, quantity, category, other) {
      var t = typeOf(id);
      var label = levelLabel(name || (t && t.name), code || (t && t.code));
      var has = levelHasCategory(label);
      if (isOtherGift(label)) { category = "Other"; }
      // A jute bag's size is in its type; one filed before the types existed has it on the line.
      var size = label === "Jute Bag" ? (category || juteSizeOfCode(code || (t && t.code))) : "";
      var typeId = Number(id) || (label === "Jute Bag" ? (juteTypeId(size) || 0) : 0);
      return { id: typeId, name: label, quantity: quantity,
               hasCategory: has,
               category: has ? (label === "Jute Bag" ? size : (category || "POM")) : "",
               categoryOther: has && category === "Other" ? (other || "") : "" };
    };

    if (row && row.items && row.items.length) {
      return row.items.map(function (it) {
        return make(it.award_type_id, it.name || it.code || "Award", it.code,
                    Number(it.quantity) || 0, it.category, it.category_other);
      });
    }
    if (row && row.award_types) {
      return [make(row.award_type_id, row.award_types.name, row.award_types.code,
                   Number(row.quantity) || 0, "POM", "")];
    }
    return [];
  }

  // Where a requisition stands and who it is sitting with. The steps that
  // got it there are a column of their own.
  function statusCellHtml(row, forHo) {
    var stage = STAGES[stageOf(row)];
    var waiting = waitingOn(row);

    var since = waiting ? waitingSince(row) : "";
    var days = daysSince(since);
    var age = days === null ? "" : days < 1 ? "today" : days + (days === 1 ? " day" : " days");

    return '<span class="chip-status is-' + escapeHtml(stage.tone) + '">' +
             escapeHtml(stageLabel(row, forHo)) + "</span>" +
           (waiting ? '<span class="cell-waiting" title="With ' + escapeHtml(waiting) +
                      (age ? " \u2014 since " + escapeHtml(formatTimestamp(since)) : "") + '">With ' +
                      escapeHtml(waiting.split(",")[0]) + (age ? " \u00b7 " + age : "") + "</span>" : "");
  }

  // The last step taken is when it reached whoever has it now.
  function waitingSince(row) {
    var steps = trailOf(row);
    return (steps.length && steps[steps.length - 1].when) || row.created_at || "";
  }

  // Whole calendar days, so something sent yesterday evening reads "1 day".
  function daysSince(at) {
    var then = new Date(at || "");
    if (isNaN(then.getTime())) return null;
    var now = new Date();
    return Math.max(0, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
                                   new Date(then.getFullYear(), then.getMonth(), then.getDate())) / 86400000));
  }

  /* The journey: every step, who took it, when, and anything they said.
     Coloured by what the step was. */
  function logCellHtml(row) {
    var steps = trailOf(row);
    if (!steps.length) return '<span class="log-none">—</span>';
    return '<button type="button" class="btn btn-ghost btn-xs" title="View log" aria-label="View log" data-aw-log="' +
             escapeHtml(row.id) + '"><i class="aw-icon" data-aw-icon="doc" aria-hidden="true"></i><span class="log-count">' +
             steps.length + "</span></button>";
  }

  /* What has actually reached the district: only a received requisition
     has delivered anything, and it is what was dispatched that counts. */
  function deliveredOf(row) {
    if (stageOf(row) !== "received") return 0;
    var sent = quantitiesOf(row, "dispatched");
    return allTypes().reduce(function (n, t) { return n + (sent[t.id] || 0); }, 0);
  }

  function quantityCellHtml(row) {
    var asked = askedOf(row);
    if (!asked) return '<span class="qty-none" title="Nothing to count yet">\u2014</span>';
    var got = matchedOf(row);
    // Until Gift Received there is nothing to count, so a dash - "0" read as if something went wrong.
    var shown = stageOf(row) === "received" ? got.toLocaleString() : "\u2013";
    return '<span class="qty-got' + (got ? "" : " is-none") + '">' + escapeHtml(shown) + "</span>" +
           '<span class="qty-sep"> / </span>' +
           '<span class="qty-asked">' + escapeHtml(asked.toLocaleString()) + "</span>";
  }

  function logListHtml(row) {
    var steps = trailOf(row);
    if (!steps.length) return '<span class="log-none">\u2014</span>';

    var before = null;
    var html = '<ol class="cell-log">' + steps.map(function (st) {
      var changed = "";
      if (st.gifts) {
        var now = linesOf(st.gifts);
        if (before) {
          changed = changesBetween(before, now).map(function (c) {
            var text = st.what === "Gift Received" ? c.text.replace(/ removed \(was (.*)\)$/, ": $1 \u2192 0") : c.text;
            return '<span class="log-change is-' + c.tone + '">' + escapeHtml(text) + "</span>";
          }).join("");
        }
        before = now;
      }
      return '<li class="log-step is-' + escapeHtml(st.tone) + '"' +
               (st.email ? ' title="' + escapeHtml(st.email) + '"' : "") + ">" +
               '<span class="log-what">' + escapeHtml(st.what) + "</span>" +
               (st.who ? '<span class="log-who">' + escapeHtml(st.who) + "</span>" : "") +
               (st.when ? '<span class="log-when">' +
                          escapeHtml(formatTimestamp(st.when)) + "</span>" : "") +
               changed +
               (st.note ? '<span class="log-note">\u201c' + escapeHtml(st.note) +
                          "\u201d</span>" : "") +
             "</li>";
    }).join("") + "</ol>";

    // A remark held only in a column, on a row whose log has no notes.
    var noted = steps.some(function (st) { return !!st.note; });
    var remark = row.issue_note || row.receipt_note || row.ho_remark ||
                 row.decision_remark || "";
    if (remark && !noted) {
      html += '<span class="log-note is-loose">\u201c' + escapeHtml(remark) +
              "\u201d</span>";
    }
    return html;
  }

  /* In the tables a requisition takes one line: the levels it asked for, named,
     and a button for the detail. The level, category and quantity lines open in a
     pop-up, the same way the log does. */
  function levelsCellHtml(row) {
    var awards = linesOf(currentGifts(row));
    if (!awards.length) return "\u2014";
    var names = [];
    awards.forEach(function (a) {
      var m = /\(([A-Z]{2,})\)\s*$/.exec(a.name);
      var n = m ? m[1] : a.name;
      if (names.indexOf(n) === -1) names.push(n);
    });
    // The names on the left and the button on the right, so the buttons of every row
    // stand in one column.
    return '<div class="lvl-cell"><span class="lvl-summary" title="' + escapeHtml(names.join(", ")) + '">' +
             escapeHtml(names.join(" \u00b7 ")) + "</span>" +
           '<button type="button" class="btn btn-ghost btn-xs" title="View gifts" aria-label="View gifts" data-aw-levels="' +
             escapeHtml(row.id) + '"><i class="aw-icon" data-aw-icon="eye" aria-hidden="true"></i><span class="log-count">' + awards.length + "</span></button></div>";
  }

  /* One table, read left to right through the statuses. A number that was
     changed at a step is coloured there, with who did it and why in the same box. */
  function viewTablesHtml(row) {
    var g = stageGifts(row);
    var columns = [
      { name: STAGES.submitted.label, list: g.requested },
      { name: STAGES.approved.label, list: g.verified },
      { name: STAGES.ho_approved.label, list: g.approved },
      { name: STAGES.dispatched.label, list: g.dispatched },
      { name: STAGES.received.label, list: g.received }
    ];
    var columnOf = function (step) {
      if (step === STEP_WORDS.edited.label) return STAGES.submitted.label;
      return step || STAGES.dispatched.label;      // older rows: only the end result is known
    };
    var marks = {};
    giftChanges(row).forEach(function (st) {
      st.changes.forEach(function (ch) {
        var at = columnOf(st.step) + "|" + ch.key;
        (marks[at] = marks[at] || []).push({ tone: ch.tone, short: ch.short, who: st.who, why: st.why });
      });
    });

    var maps = columns.map(function (c) { return c.list ? quantityMap(linesOf(c.list)) : null; });
    var changed = changesByGift(row);
    var lines = receiptOf(row).filter(function (l) { return l.asked || l.sent || l.got || changed[l.key]; });
    var receipt = stepNote(row, "received") || row.receipt_note;

    var by = function (who, why) {
      return (who ? '<span class="gv-by">' + escapeHtml(who) + "</span>" : "") +
        (why ? '<span class="gv-text">' + escapeHtml(why) + "</span>" : "");
    };

    var body = lines.map(function (l) {
      var cells = columns.map(function (c, i) {
        var n = maps[i] ? maps[i][l.key] || 0 : null;
        var list = marks[c.name + "|" + l.key] || [];
        var last = list[list.length - 1];
        var short = i === 4 && n !== null ? Math.max(0, l.sent - n) : 0;
        var extra = i === 4 && n !== null ? Math.max(0, n - l.sent) : 0;     // more arrived than was dispatched
        var tone = short ? "short" : extra ? "mod" : last ? last.tone : "";
        var inside = (n === null || (maps[i][l.key] === undefined && !list.length && !short)
          ? '<span class="gv-dim">\u2014</span>' : "<b>" + n.toLocaleString() + "</b>") +
          list.map(function (m) {
            var word = m.tone === "add" ? "added" : m.tone === "del" ? "removed" : m.short.replace(/^(\S+) .*$/, "was $1");
            return "<small>" + word + "</small>" + by(m.who, m.why);
          }).join("") +
          (short ? "<small>" + short.toLocaleString() + " missing</small>" + by(row.received_by, receipt) : "") +
          (extra ? "<small>" + extra.toLocaleString() + " extra</small>" + by(row.received_by, receipt) : "");
        return "<td" + (tone ? ' class="gv-' + tone + '"' : "") + ">" + inside + "</td>";
      }).join("");
      return "<tr><td><b>" + escapeHtml(l.label) + "</b></td>" + cells + "</tr>";
    }).join("");

    return '<div class="gv-scroll"><table class="gv-table"><thead><tr><th>Gift</th>' +
        columns.map(function (c) { return "<th>" + escapeHtml(c.name) + "</th>"; }).join("") +
        "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function openLevels(id) {
    var row = allRequisitions.filter(function (r) { return String(r.id) === String(id); })[0];
    if (!row) return;
    var p = placeOf(row);
    el.levelsSub.textContent = [row.requester_name, p.district].filter(Boolean).join(" \u00b7 ") +
      " \u00b7 " + stageLabel(row, false);
    el.levelsBody.innerHTML = viewTablesHtml(row) +
      (remarkOf(row) ? '<p class="lvls-remark"><b>Remark</b>' + escapeHtml(remarkOf(row)) + "</p>" : "");
    el.levelsModal.classList.add("is-open");
    document.addEventListener("keydown", onLevelsKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.levelsModal.querySelector("[data-aw-close-levels]").focus();
  }

  function closeLevels() {
    el.levelsModal.classList.remove("is-open");
    document.removeEventListener("keydown", onLevelsKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
  }

  function onLevelsKeydown(e) {
    if (e.key === "Escape") { e.stopPropagation(); closeLevels(); }
  }

  function openLog(id) {
    var row = allRequisitions.filter(function (r) { return String(r.id) === String(id); })[0];
    if (!row) return;
    var p = placeOf(row);
    el.logSub.textContent = [row.requester_name, p.district].filter(Boolean).join(" · ") +
      " · " + stageLabel(row, false);
    el.logBody.innerHTML = logListHtml(row);
    el.logModal.classList.add("is-open");
    document.addEventListener("keydown", onLogKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.logModal.querySelector("[data-aw-close-log]").focus();
  }

  function closeLog() {
    el.logModal.classList.remove("is-open");
    document.removeEventListener("keydown", onLogKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
  }

  function onLogKeydown(e) {
    if (e.key === "Escape") { e.stopPropagation(); closeLog(); }
  }

  var HO_LABELS = {
    acknowledge: "Acknowledge",
    approve:     "Approve",
    dispatch:    "Mark dispatched",
    hold:        "Put on hold",
    resume:      "Take off hold",
    reject:      "Reject",
    receive:     "Confirm received",
    issue:       "Never arrived"
  };

  /* What is waiting for whoever is signed in on a requisition: to review it,
     to say it arrived, or - for Head Office - to move it on. null when
     nothing is. This is what the highlights, the flag and the counts read. */
  function actionFor(row) {
    if (!hasApproval) return null;
    if (canDecide(myStanding(), row)) return { kind: "review", op: "review", label: "Click to review" };
    if (canConfirmReceipt(row)) return { kind: "receive", op: "receive", label: "Click to confirm" };
    var acts = hoActions(row).filter(function (a) { return a !== "reject" && a !== "hold"; });
    if (acts.length) {
      var name = HO_LABELS[acts[0]];
      return { kind: "ho", op: acts[0], label: "Click to " + name.charAt(0).toLowerCase() + name.slice(1) };
    }
    return null;
  }

  // The flag in the first column, where it can be seen without scrolling.
  function actionFlagHtml(row, act) {
    return '<span class="act-flag" title="Waiting for you"><i></i>' + escapeHtml(act.label) + "</span>";
  }

  /* HO's queue: what has been verified and not yet finished with. Settled
     requisitions drop off - this is a list of work, not a record. */
  // Head Office's queue, in the order they have to act on it.
  function deliveryQueue() {
    var ORDER = { approved: 0, acknowledged: 0, ho_approved: 2, on_hold: 3,
                  dispatched: 4, received: 5, rejected: 6 };
    return allRequisitions.filter(function (r) {
      return ORDER[stageOf(r)] !== undefined;
    }).sort(function (a, b) {
      var d = ORDER[stageOf(a)] - ORDER[stageOf(b)];
      return d !== 0 ? d : String(b.created_at).localeCompare(String(a.created_at));
    });
  }

  function renderDelivery() {
    if (!el.deliveryBody) return;
    updateActionAlerts();

    /* Everything that has reached Head Office, ordered by what they have to
       do next: waiting to be picked up, ready to send, blocked, sent and
       waiting on somebody else, then finished. A dispatched requisition
       stays rather than vanishing - Head Office needs to see it turn into
       Delivered. */
    var rows = deliveryQueue();

    if (!rows.length) {
      el.deliveryBody.innerHTML =
        '<tr class="placeholder-row"><td colspan="' +
        (document.querySelectorAll("#delivery-table thead th").length || 9) + '">' +
        (hasAdmins
          ? "Nothing yet. Requisitions appear here once they are verified."
          : "Run sql/award-management-setup.sql to set this up.") +
        "</td></tr>";
      return;
    }

    el.deliveryBody.innerHTML = rows.map(function (row, idx) {
      var p = placeOf(row);
      var awards = awardsOf(row);
      var act = actionFor(row);
      return '<tr class="req-row is-' + STAGES[stageOf(row)].tone + (act ? " needs-me" : "") + '" style="--i:' + idx + '"' +
        (act ? ' tabindex="0" role="button" aria-label="' + escapeHtml(act.label) + '" data-aw-id="' + escapeHtml(row.id) + '" data-aw-op="' + escapeHtml(act.op) + '"' : "") + ">" +
        '<td><span class="state-code">' + escapeHtml(p.state || "—") +
          "</span>" + (act ? actionFlagHtml(row, act) : "") + "</td>" +
        "<td>" + escapeHtml(p.division || "—") + "</td>" +
        "<td>" + escapeHtml(p.district || "—") + "</td>" +
        "<td>" + escapeHtml(row.requester_name || "—") + "</td>" +
        '<td class="cell-awards">' + levelsCellHtml(row) + "</td>" +
        '<td class="num">' + quantityCellHtml(row) + "</td>" +
        "<td>" + statusCellHtml(row, true) + "</td>" +
        '<td class="cell-log-col">' + logCellHtml(row) + "</td>" +
      "</tr>";
    }).join("");
  }

  /* ----------------------------------------------------------- Excel

     Each list can be taken away as a spreadsheet: the rows the screen shows,
     with a coloured heading row. The writer is the one the dashboard uses. */
  var EXCEL_STYLES = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  // rows[0] is the heading row.
  function saveExcel(sheetName, rows, widths, filename) {
    if (!window.awardXlsx || !window.awardXlsx.buildWorkbook) {
      awAlert("Excel is not ready", "Refresh the page and try again.", "warning");
      return;
    }
    var head = rows[0].map(function (text) { return { s: 1, v: text }; });
    var bytes = window.awardXlsx.buildWorkbook(
      [{ name: sheetName, rows: [head].concat(rows.slice(1)), widths: widths }],
      { styles: EXCEL_STYLES });
    window.awardXlsx.download(bytes, filename);
  }

  // The same lines as the table, for the vendor and the accounts.
  function saveRequisitionLines(list) {
    var rows = [["State", "Division", "District", "Requester", "Gift", "Requested", "HO dispatched",
                 "Gift Received", "Missing", "Gift changes", "Changed by", "Why", "Status", "Submitted",
                 "HO dispatched on", "Gift Received on", "Remark"]];
    list.forEach(function (row) {
      var p = placeOf(row), changed = changesByGift(row);
      receiptOf(row).filter(function (l) { return l.asked || l.sent || l.got || changed[l.key]; }).forEach(function (l) {
        var list = changed[l.key] || [];
        var join = function (key) { return list.map(function (ch) { return ch[key] || "\u2014"; }).join("; "); };
        rows.push([
          p.state, p.division, p.district, row.requester_name || "", l.label, l.asked,
          l.sent === null ? "" : l.sent, l.got === null ? "" : l.got,
          l.got === null ? "" : Math.max(0, l.sent - l.got),
          join("what"), join("by"), join("why"), stageLabel(row),
          formatTimestamp(row.created_at),
          row.dispatched_at ? formatTimestamp(row.dispatched_at) : "",
          row.received_at ? formatTimestamp(row.received_at) : "",
          remarkOf(row)
        ]);
      });
    });
    saveExcel("Requisitions", rows, [16, 18, 18, 22, 30, 11, 13, 13, 9, 22, 28, 44, 18, 18, 18, 18, 36],
      "Requisitions-" + todayLocalISO() + ".xlsx");
  }

  function downloadRequisitionsExcel(forHo) {
    var list = forHo ? deliveryQueue() : filteredRequisitions();
    if (!list.length) {
      if (forHo) awAlert("Nothing in the queue", "Requisitions appear here once they are verified.");
      else if (!allRequisitions.length) awAlert("No requisitions yet", "There is nothing to download yet.");
      else awAlert("Nothing matches", "Change or clear the filters, then try again.");
      return;
    }

    if (!forHo) { (reqView === "gifts" ? saveGiftLines : saveRequisitionLines)(list); return; }

    var rows = [["State", "Division", "District", "Requester", "Gifts", "Asked",
                 "Delivered", "Status", "Submitted", "Gift Received on", "Remark"]];
    list.forEach(function (row) {
      var p = placeOf(row);
      rows.push([
        p.state, p.division, p.district, row.requester_name || "",
        linesOf(currentGifts(row)).map(function (a) { return awardChipLabel(a) + " " + a.quantity; }).join("; "),
        askedOf(row), deliveredOf(row), stageLabel(row, forHo),
        formatTimestamp(row.created_at),
        row.received_at ? formatTimestamp(row.received_at) : "",
        remarkOf(row)
      ]);
    });
    saveExcel(forHo ? "Delivery" : "Requisitions", rows,
      [16, 18, 18, 22, 44, 9, 11, 20, 18, 18, 36],
      (forHo ? "Delivery-queue-" : "Requisitions-") + todayLocalISO() + ".xlsx");
  }

  /* ---- Sent & Received: everything that has left Head Office ----

     One line for each gift of each requisition, so that what was sent, what
     arrived and what is missing can be read straight across. */
  /* What was added, removed or changed between the request and the dispatch,
     step by step, with who did it and why. A shortage at receipt is not repeated
     here: the Missing column is for that. */
  function giftChanges(row) {
    var steps = trailOf(row);
    var raised = steps.filter(function (st) { return st.what === STEP_WORDS.raised.label && st.gifts; })[0];
    var asked = linesOf(raised ? raised.gifts : requestedItems(row));
    var before = asked, out = [], logged = false;
    steps.forEach(function (st) {
      if (!st.gifts || st === raised || st.what === STEP_WORDS.received.label) return;
      logged = true;
      var now = linesOf(st.gifts), changes = changesBetween(before, now);
      before = now;
      if (changes.length) out.push({ step: st.what, who: st.who, by: [st.what, st.who].filter(Boolean).join(" \u00b7 "), changes: changes, why: st.note });
    });
    // Requisitions from before each step kept its own list: only the end result is known.
    if (!logged) {
      var sent = stageGifts(row).dispatched;
      var changes = sent ? changesBetween(asked, linesOf(sent)) : [];
      if (changes.length) out.push({ by: "After the request", changes: changes, why: "" });
    }
    return out;
  }

  // The same changes, gathered under the gift each one was made to.
  function changesByGift(row) {
    var map = {};
    giftChanges(row).forEach(function (st) {
      st.changes.forEach(function (ch) {
        (map[ch.key] = map[ch.key] || []).push({ tone: ch.tone, what: ch.short, by: st.by, why: st.why });
      });
    });
    return map;
  }



  /* ==================================================================
     Stock

       balance = delivered - utilised +/- corrections

     carried month to month, per district, per award type. Nothing stores the
     balance; it is added up from what happened each time it is shown. A
     district gains stock when it confirms the award arrived - not when it was
     asked for, and not when Head Office sent it.
     ================================================================== */

  // The year runs April to March, so anything before April belongs to the
  // year that started the previous April.
  function fyStartOf(date) {
    var d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return null;
    return d.getMonth() + 1 >= 4 ? d.getFullYear() : d.getFullYear() - 1;
  }

  function fyLabel(fyStart) {
    return fyStart + "-" + String((fyStart + 1) % 100).padStart(2, "0");
  }

  function monthKeyOf(value) {
    var d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }

  var MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function monthLabelOf(key) {
    var parts = String(key).split("-");
    var m = Number(parts[1]);
    if (!m) return key;
    return MONTH_NAMES[m - 1] + "'" + String(Number(parts[0]) % 100).padStart(2, "0");
  }

  // April through March, in order.
  function fyMonthKeys(fyStart) {
    var keys = [];
    for (var i = 0; i < 12; i++) {
      var m = 4 + i;
      var year = fyStart + (m > 12 ? 1 : 0);
      var month = m > 12 ? m - 12 : m;
      keys.push(year + "-" + String(month).padStart(2, "0"));
    }
    return keys;
  }

  function fyStartsBefore(key, fyStart) {
    return key !== "" && key < (fyStart + "-04");
  }

  /* The awards on a requisition as a map of type to quantity: what was
     dispatched where that was recorded, what was asked for where it was
     not. */
  function quantitiesOf(row, which) {
    var list = (which === "dispatched" && row.dispatched_items && row.dispatched_items.length)
      ? row.dispatched_items
      : row.items;

    var out = {};
    if (list && list.length) {
      list.forEach(function (it) {
        var id = Number(it.award_type_id);
        // A jute line filed before the types existed has no id; its size says which it is.
        if (!id && /jute/i.test(String(it.code || it.name || ""))) {
          id = juteTypeId(it.category || juteSizeOfCode(it.code)) || 0;
        }
        if (id) out[id] = (out[id] || 0) + (Number(it.quantity) || 0);
      });
    } else if (row.award_type_id) {
      out[Number(row.award_type_id)] = Number(row.quantity) || 0;
    }
    return out;
  }

  function addInto(target, source) {
    Object.keys(source).forEach(function (id) {
      target[id] = (target[id] || 0) + source[id];
    });
  }

  /* Every movement of stock, flattened to one shape so the running total
     does not have to care where each came from. */
  /* Which column a movement is reported in, and which way it moves the
     balance. A requisition is reported and nothing else: asking for an award
     does not put one in the cupboard. */
  var MOVEMENT_KINDS = {
    requisition: { column: "requisition", sign: 0 },
    delivery:    { column: "delivery",    sign: 1 },
    utilised:    { column: "utilisation", sign: -1 },
    opening:     { column: "other",       sign: 1 },
    adjustment:  { column: "other",       sign: 1 }
  };

  function stockEvents(requisitions, movements, ids) {
    var events = [];

    (requisitions || []).forEach(function (row) {
      var district = String(row.district_name || "").trim();
      if (!district) return;

      // what was asked for, which does not move stock but is reported
      var raised = monthKeyOf(row.created_at);
      if (raised) {
        events.push({ district: district, month: raised, column: "requisition",
                      quantities: quantitiesOf(row, "items") });
      }

      // what arrived, which does - unless it arrived before go-live, when the opening balance already holds it
      if (stageOf(row) === "received" && row.received_at &&
          !(goLive && String(row.received_at).slice(0, 10) < goLive)) {
        // No note: what was said about the parcel belongs on the
        // requisition. The sheet's Remark column is for the stock itself.
        events.push({ district: district, month: monthKeyOf(row.received_at),
                      column: "delivery", sign: 1,
                      quantities: quantitiesOf(row, "dispatched") });
      }
    });

    (movements || []).forEach(function (m) {
      var district = String(m.district_name || "").trim();
      if (!district) return;
      var q = {};
      q[Number(m.award_type_id)] = Number(m.quantity) || 0;
      var kind = MOVEMENT_KINDS[m.kind] || MOVEMENT_KINDS.adjustment;

      events.push({
        district: district,
        month: monthKeyOf(m.occurred_on),
        column: kind.column,
        sign: kind.sign,
        quantities: q,
        note: m.note || ""
      });
    });

    /* Verified awards come off the stock in the month they belong to - the month
       the Utilisations tab shows them under - from the go-live month on. */
    /* An award may be saved with the district written a little differently
       ("Raigarh - MH" against "Raigarh MH"). It belongs to the directory
       district that has the same letters and numbers - capitals, spaces and
       dashes ignored. Nothing is renamed and no list is kept: the names come
       from Employees, and an award with no such district is left alone. */
    var looseKey = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); };
    var byLoose = {};
    stockPlaces().forEach(function (p) {
      var k = looseKey(p.district);
      byLoose[k] = (k in byLoose && byLoose[k] !== p.district) ? null : p.district;   // null = two districts share it, so no guess
    });

    verifiedUse.forEach(function (u) {
      var t = typeForGift(u.gift);
      var district = String(u.district_name || "").trim();
      if (!t || !district) return;
      district = byLoose[looseKey(district)] || district;
      var q = {};
      q[t.id] = Number(u.n) || 0;
      events.push({ district: district, month: String(u.month_start).slice(0, 7),
                    column: "utilisation", sign: -1, quantities: q, note: "" });
    });

    /* The months of the go-live year before it are not part of the live
       books: the opening balance stands for them. */
    if (goLive) {
      var from = goLiveFy() + "-04", to = goLive.slice(0, 7);
      events = events.filter(function (e) { return !(e.month >= from && e.month < to); });
    }

    // One sheet counts its own types and no others.
    var allow = {};
    (ids || scopeIds()).forEach(function (i) { allow[i] = true; });
    events.forEach(function (e) {
      Object.keys(e.quantities).forEach(function (k) { if (!allow[k]) delete e.quantities[k]; });
    });

    return events;
  }

  /* One block of rows per district: what it was holding when the year
     started, then every month of that year whether or not anything moved -
     a month with no activity still has to show the stock sitting there. */
  function stockRows(fyStart, requisitions, movements, places, ids) {
    var events = stockEvents(requisitions, movements, ids);
    var months = fyMonthKeys(fyStart);
    var live = goLiveFy() === fyStart;
    var rows = [];

    places.forEach(function (place) {
      var mine = events.filter(function (e) { return e.district === place.district; });

      // Everything before April is one number: the carry forward.
      var balance = {};
      mine.forEach(function (e) {
        if (e.sign && fyStartsBefore(e.month, fyStart)) {
          var signed = {};
          Object.keys(e.quantities).forEach(function (id) {
            signed[id] = e.quantities[id] * e.sign;
          });
          addInto(balance, signed);
        }
      });

      rows.push(Object.assign({}, place, {
        month: live ? "Opening" : "Carry forward", monthKey: "", remark: "",
        requisition: {}, delivery: {}, utilisation: {},
        balance: Object.assign({}, balance)
      }));

      months.forEach(function (key) {
        var cell = { requisition: {}, delivery: {}, utilisation: {}, other: {} };
        var notes = [];
        mine.forEach(function (e) {
          if (e.month !== key) return;
          addInto(cell[e.column], e.quantities);
          if (e.note && notes.indexOf(e.note) === -1) notes.push(e.note);
        });

        addInto(balance, cell.delivery);
        addInto(balance, cell.other);
        Object.keys(cell.utilisation).forEach(function (id) {
          balance[id] = (balance[id] || 0) - cell.utilisation[id];
        });

        rows.push(Object.assign({}, place, {
          month: monthLabelOf(key), monthKey: key,
          requisition: cell.requisition,
          delivery: cell.delivery,
          utilisation: cell.utilisation,
          balance: Object.assign({}, balance),
          remark: notes.join(" · ")
        }));
      });
    });

    return rows;
  }

  /* Who manages the place, one name to a line. A stand-in is marked so it is
     not read as the post-holder: the name, then a small "interim" badge. */
  function pmHtml(text) {
    if (!text) return "—";
    return String(text).split(", ").map(function (one) {
      var m = one.match(/^(.*?)\s*\((interim [^)]+)\)$/i);
      return '<span class="pm-one">' + escapeHtml(m ? m[1] : one) +
        // the badge says just "interim", nothing else
        (m ? ' <em class="pm-interim">interim</em>' : "") + "</span>";
    }).join("");
  }

  // Every district the directory knows, with who manages it.
  function stockPlaces() {
    var out = [];
    var seen = {};

    geography.forEach(function (st) {
      st.divisions.forEach(function (dv) {
        dv.districts.forEach(function (d) {
          seen[d.toLowerCase()] = true;
          out.push({ state: st.name, division: dv.name, district: d, pm: (dv.pmByDistrict && dv.pmByDistrict[d]) || dv.pm || "" });
        });
      });
    });

    /* The directory is the only source of districts here, as it is for the
       requisition form, so the two can never disagree. A district nobody is
       posted to is not in it. */
    return out;
  }

  var stockMovements = [];
  var hasStock = true;             // false until the stock migration is run

  /* The go-live date, and what has been verified since. Until a date is set
     stock behaves as it always did and verifying moves nothing. Utilisation
     follows the day an award is VERIFIED, not the month it was for. */
  var goLive = "";                 // YYYY-MM-DD, or "" while unset
  var verifiedUse = [];            // award_use_by_month rows from the go-live month on: { district_name, gift, month_start, n }
  var goLiveProblem = "";          // what is missing, if the SQL has not been run

  function loadStock(done) {
    loadStockMovements(function () {
      loadGoLive(function () { loadVerifiedUse(done); });
    });
  }

  function loadGoLive(done) {
    db.from("award_settings").select("value").eq("key", "stock_go_live")
      .then(function (res) {
        goLiveProblem = "";
        if (res.error) {
          goLive = "";
          if (/award_settings/i.test(res.error.message || "")) {
            goLiveProblem = "Run sql/award-stock-golive.sql in the Supabase SQL Editor to set up the go-live date.";
          } else reportError("load the go-live date", res.error);
        } else {
          var v = res.data && res.data[0] && res.data[0].value;
          goLive = /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "";
        }
        done && done();
      })
      .catch(function (err) {
        reportError("load the go-live date", err);
        goLive = "";
        done && done();
      });
  }

  function loadVerifiedUse(done) {
    verifiedUse = [];
    if (!goLive) return done && done();
    var all = [];
    (function page(from) {
      db.from("award_use_by_month")
        .select("district_name, gift, month_start, n")
        .gte("month_start", goLive.slice(0, 7) + "-01")
        .order("month_start").order("district_name").order("gift")
        .range(from, from + 999)
        .then(function (res) {
          if (res.error) {
            if (/award_use_by_month/i.test(res.error.message || "")) {
              goLiveProblem = "Run sql/award-stock-by-month.sql in the Supabase SQL Editor to count verified awards.";
            } else reportError("load verified awards", res.error);
            verifiedUse = [];
            return done && done();
          }
          var rows = res.data || [];
          all = all.concat(rows);
          if (rows.length === 1000) return page(from + 1000);
          verifiedUse = all;
          done && done();
        })
        .catch(function (err) {
          reportError("load verified awards", err);
          verifiedUse = [];
          done && done();
        });
    })(0);
  }

  // The year the go-live date falls in, and the first month that counts.
  function goLiveFy() {
    if (!goLive) return null;
    var y = Number(goLive.slice(0, 4)), m = Number(goLive.slice(5, 7));
    return m >= 4 ? y : y - 1;
  }

  /* The gift an award uses up is worked out in the database (sql/award-stock-by-month.sql):
     Block Level -> Block, District Level -> District (Spelling Bee -> NS), a category
     that names Nanhe Sitare -> NS, Shikshan Utsav -> SU, Other -> Other. Here it is
     only matched to this sheet's gift. */
  function typeForGift(gift) {
    var want = String(gift || "").trim();
    if (!want) return null;
    for (var i = 0; i < awardTypes.length; i++) {
      if (shortType(awardTypes[i]) === want) return awardTypes[i];
    }
    return null;
  }

  function dayText(day) {
    var p = String(day).split("-");
    return Number(p[2]) + " " + MONTH_NAMES[Number(p[1]) - 1] + " " + p[0];
  }
  function goLiveText() { return dayText(goLive); }

  // The month chosen in the bar becomes the go-live date (the 1st of it).
  function setGoLiveFromBar() {
    if (!canSetStock()) return;
    var input = document.getElementById("golive-month");
    var month = input ? input.value : "";
    if (!/^\d{4}-\d{2}$/.test(month)) { showStockEditError("Choose the month the stock goes live."); return; }
    var day = month + "-01";
    if (day === goLive) { showStockEditError(""); return; }
    awConfirm(goLive ? "Change the go-live date?" : "Make stock live?",
      (goLive ? "From " + goLiveText() + " to " + dayText(day) + ". " : "Stock goes live on " + dayText(day) + ". ") +
      "From then on, every verified award comes off stock as Utilisation, in the month it belongs to. " +
      "Months before it are not counted: the opening balance stands for them.",
      goLive ? "Change" : "Go live", "warning")
      .then(function (ok) {
        if (ok) saveGoLive(day, function () { renderGoLive(); }, true);
      });
  }

  function renderGoLive() {
    if (!el.goLiveBar) return;
    var admin = canSetStock();
    /* The go-live date and the reset are the administrator's: nobody else
       is shown the bar, not even to read the date. */
    if (!admin) {
      el.goLiveBar.innerHTML = "";
      el.goLiveBar.classList.remove("has-note", "is-off");
      return;
    }
    var html = "";
    if (goLiveProblem) {
      html = '<span class="golive-note is-bad">' + escapeHtml(goLiveProblem) + "</span>";
    } else if (goLive) {
      html = '<span class="golive-note"><i class="live-dot" aria-hidden="true"></i>Live from <b>' + escapeHtml(goLiveText()) + "</b></span>";
    } else if (admin) {
      html = '<span class="golive-note is-off">Stock is not live yet, so verified awards do not come off stock. Choose the month it goes live.</span>';
    }
    /* The go-live month: from it on, a verified award is one use of its gift, counted as
       Utilisation in the month the award belongs to. The months before it are not counted -
       the opening balance stands for them. */
    if (admin && !goLiveProblem) {
      html += ' <label class="golive-set"><span class="sr-only">Go-live month</span>' +
        '<input type="month" id="golive-month" value="' + escapeHtml(goLive ? goLive.slice(0, 7) : "") + '"></label>' +
        ' <button type="button" class="btn btn-primary btn-xs" data-golive="set">' + (goLive ? "Change" : "Set go-live") + "</button>";
    }
    if (admin) {
      html += ' <button type="button" class="btn btn-ghost btn-xs golive-reset" data-golive="reset">Reset data\u2026</button>';
    }
    var show = true;
    el.goLiveBar.classList.toggle("has-note", show);
    el.goLiveBar.classList.toggle("is-off", !goLive && !goLiveProblem);
    el.goLiveBar.innerHTML = html;
  }

  /* Wipes what testing left behind, as ticked. Admins only - and the
     database has a switch of its own (award_settings.allow_reset) that is
     turned off when the tab goes live, because the check here is only in
     the page. */
  function openReset() {
    if (!canSetStock() || !el.resetModal) return;
    /* The two sheets are reset apart: the Stock tab empties the award side
       (its requisitions and stock figures), the Jute Bags tab only the jute
       bag stock figures. */
    var jute = stockScope === "jute";
    var oldResult = document.getElementById("reset-result");       // from a reset just done
    if (oldResult) oldResult.remove();
    Array.prototype.forEach.call(document.getElementById("reset-body").children, function (n) { n.hidden = false; });
    [["reset-req", !jute], ["reset-award", !jute], ["reset-jreq", jute], ["reset-jute", jute]].forEach(function (p) {
      var box = document.getElementById(p[0]);
      box.checked = p[1];
      box.closest("label").hidden = !p[1];
    });
    document.getElementById("reset-heading").textContent = jute ? "Reset jute bag data" : "Reset stock data";
    document.getElementById("reset-confirm").value = "";
    document.getElementById("reset-error").hidden = true;
    document.getElementById("reset-go").disabled = false;
    document.getElementById("reset-actions").hidden = false;
    el.resetModal.classList.add("is-open");
    document.addEventListener("keydown", onResetKeydown);
    document.getElementById("reset-confirm").focus();
  }

  function closeReset() {
    if (el.resetModal) el.resetModal.classList.remove("is-open");
    document.removeEventListener("keydown", onResetKeydown);
  }

  function onResetKeydown(event) {
    if (event.key === "Escape") closeReset();
  }

  function resetFail(message) {
    var bar = document.getElementById("reset-error");
    bar.textContent = message;
    bar.hidden = false;
    document.getElementById("reset-go").disabled = false;
  }

  function runReset() {
    if (!canSetStock()) return;
    var want = {
      p_award_req: document.getElementById("reset-req").checked,
      p_jute_req: document.getElementById("reset-jreq").checked,
      p_award_stock: document.getElementById("reset-award").checked,
      p_jute_stock: document.getElementById("reset-jute").checked,
      p_go_live: false
    };
    // The go-live date belongs to the opening balance: emptying the award stock starts it afresh.
    want.p_go_live = want.p_award_stock;
    if (!want.p_award_req && !want.p_jute_req && !want.p_award_stock && !want.p_jute_stock) {
      return resetFail("Tick what to delete.");
    }
    if (document.getElementById("reset-confirm").value.trim() !== "DELETE") {
      return resetFail("Type DELETE, in capitals, to confirm.");
    }
    document.getElementById("reset-go").disabled = true;
    document.getElementById("reset-error").hidden = true;

    db.rpc("award_reset_data", want).then(function (res) {
      if (res.error) {
        var m = res.error.message || "";
        if (/switched off/i.test(m)) return resetFail("Reset is switched off.");
        if (/award_reset_data|function/i.test(m)) return resetFail("Run sql/award-reset-data.sql in the Supabase SQL Editor to set this up.");
        reportError("reset the data", res.error);
        return resetFail("The data could not be deleted.");
      }
      var r = res.data || {};
      pendingEdits = {};
      var parts = [];
      if (want.p_award_req) parts.push((r.award_req || 0) + " award requisitions");
      if (want.p_jute_req) parts.push((r.jute_req || 0) + " jute bag requisitions");
      if (want.p_award_stock) parts.push((r.award_stock || 0) + " award stock figures");
      if (want.p_jute_stock) parts.push((r.jute_stock || 0) + " jute stock figures");
      // The form is put away, not thrown away, so the window can be opened again for the other sheet.
      var body = document.getElementById("reset-body");
      Array.prototype.forEach.call(body.children, function (n) { n.hidden = true; });
      var done = document.createElement("div");
      done.id = "reset-result";
      done.innerHTML = '<p class="import-said">Deleted: ' + escapeHtml(parts.join(", ")) + ".</p>" +
        '<div class="form-actions"><button type="button" class="btn btn-primary" data-aw-close-reset>Close</button></div>';
      body.appendChild(done);
      document.getElementById("reset-actions").hidden = true;
      loadRequisitions();
      loadStock(function () { refreshStockControls(); renderStock(); renderReqStock(); });
    }).catch(function (err) {
      reportError("reset the data", err);
      resetFail("The data could not be deleted.");
    });
  }

  function saveGoLive(value, then, confirmed) {
    if (!canSetStock()) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) { showStockEditError("Choose the go-live date."); return; }
    var proceed = function () {
      db.from("award_settings")
        .upsert({ key: "stock_go_live", value: value, updated_by: myEmail() || null,
                  updated_at: new Date().toISOString() })
        .then(function (res) {
          if (res.error) { reportError("save the go-live date", res.error); showStockEditError("The go-live date could not be saved."); return; }
          showStockEditError("");
          goLive = value;
          loadVerifiedUse(function () {
            refreshStockControls(); renderStock(); renderReqStock();
            if (then) then();
          });
        })
        .catch(function (err) { reportError("save the go-live date", err); });
    };
    if (!confirmed && goLive && goLive !== value) {
      awConfirm("Change the go-live date?", "From " + goLiveText() + " to " + dayText(value) + ".", "Change", "warning")
        .then(function (ok) { if (ok) proceed(); });
      return;
    }
    proceed();
  }

  function loadStockMovements(done) {
    if (!hasStock) { stockMovements = []; return done && done(); }

    db.from("award_stock_movements")
      .select("id, kind, state_name, division_name, district_name, award_type_id," +
              " quantity, occurred_on, note, recorded_by")
      .order("occurred_on")
      .then(function (res) {
        if (res.error) {
          if (/award_stock_movements/i.test(res.error.message || "")) hasStock = false;
          else reportError("load stock", res.error);
          stockMovements = [];
          return done && done();
        }
        stockMovements = res.data || [];
        done && done();
      })
      .catch(function (err) {
        reportError("load stock", err);
        stockMovements = [];
        done && done();
      });
  }

  // ------------------------------------------------------------ the sheet

  function stockYears() {
    var years = {};
    var now = fyStartOf(new Date());
    years[now] = true;
    if (goLive) years[goLiveFy()] = true;

    allRequisitions.forEach(function (r) {
      var y = fyStartOf(r.created_at); if (y) years[y] = true;
    });
    stockMovements.forEach(function (m) {
      // Dated the March before the year they open, so they would offer a
      // year holding nothing but a carried figure.
      if (m.kind === "opening") return;
      var y = fyStartOf(m.occurred_on); if (y) years[y] = true;
    });
    return Object.keys(years).map(Number).sort(function (a, b) { return b - a; });
  }

  /* One group of cells, carrying its group so the sheet can be read by
     colour. Nothing is greyed; a negative figure is red - it should never
     happen, and should be seen first if it does.

     An administrator types into the three groups that are recorded; the
     balance is worked out and the totals add up, so neither takes a figure.
     The cell says which district, month, column and award it stands for, so
     the editor does not have to be told. */
  function cellsHtml(map, types, kind, r, editable) {
    var html = "";
    var cell = function (n, extra, edit) {
      var pending = edit && hasPendingEdit(r.district, r.monthKey, kind, edit);
      return '<td class="num col-' + kind + (n ? "" : " is-nil") +
             (n < 0 ? " is-neg" : "") + (edit ? " is-editable" : "") +
             (pending ? " is-pending" : "") + extra + '"' +
             (edit ? ' data-edit="' + kind + '" data-type="' + escapeHtml(edit) +
                     '" data-month="' + escapeHtml(r.monthKey) +
                     '" data-where="' + escapeHtml(r.district) + '" tabindex="0"' : "") +
             ">" + (n ? escapeHtml(n.toLocaleString()) : "\u2013") + "</td>";
    };
    types.forEach(function (t) {
      html += cell(map[t.id] || 0, "", editable ? String(t.id) : null);
    });
    return html + cell(sumOf(map), " is-total", null);
  }

  /* The filters narrow each other, the same way the requisition form does:
     a division that is not in the chosen state is not an option. */
  function stockFiltersFor(changed) {
    var places = stockPlaces();
    if (changed === el.stockState) {
      el.stockDivision.value = ""; el.stockDistrict.value = "";
    } else if (changed === el.stockDivision) {
      el.stockDistrict.value = "";
    }

    var inState = places.filter(function (p) {
      return !el.stockState.value || p.state === el.stockState.value;
    });
    var divs = [], dists = [];
    inState.forEach(function (p) {
      if (divs.indexOf(p.division) === -1) divs.push(p.division);
      if ((!el.stockDivision.value || p.division === el.stockDivision.value) &&
          dists.indexOf(p.district) === -1) dists.push(p.district);
    });

    fillSelect(el.stockDivision, divs.sort(), "All divisions",
      function (n) { return n; }, function (n) { return n; });
    fillSelect(el.stockDistrict, dists.sort(), "All districts",
      function (n) { return n; }, function (n) { return n; });
  }

  function refreshStockControls() {
    if (!el.stockYear) return;

    var years = stockYears();
    var current = el.stockYear.value;
    el.stockYear.innerHTML = years.map(function (y) {
      return '<option value="' + y + '">' + escapeHtml(fyLabel(y)) + '</option>';
    }).join("");
    if (current && years.indexOf(Number(current)) !== -1) el.stockYear.value = current;

    var states = [];
    stockPlaces().forEach(function (p) {
      if (states.indexOf(p.state) === -1) states.push(p.state);
    });
    fillSelect(el.stockState, states.sort(), "All states",
      function (n) { return n; }, function (n) { return n; });
    stockFiltersFor(null);

    if (el.stockTemplate) el.stockTemplate.hidden = !canSetStock();
    if (el.stockImport) el.stockImport.hidden = !canSetStock();
    renderGoLive();
  }

  /* Whether the sheet has been asked for. The tab opens on its filters and
     the figures come when Fetch is pressed - thirty-five districts over
     twelve months is four hundred rows. */
  var stockShown = false;
  var stockFresh = false;          // true for the draw that follows Fetch, which is the one that animates

  var PIN_SVG = '<svg class="db-pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" fill="currentColor" opacity=".18"/>' +
    '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<circle cx="12" cy="10" r="2.6" fill="currentColor"/></svg>';

  /* The line that opens each district's rows: who it is and who manages it,
     so one district can be told from the next at a glance. */
  function districtBandHtml(r, colCount, n) {
    return '<tr class="district-band" style="--n:' + Math.min(n, 18) + '"><td colspan="' + colCount + '"><div class="db">' +
      PIN_SVG + '<span class="db-name">' + escapeHtml(r.district) + "</span>" +
      '<span class="db-state">' + escapeHtml(r.state) + "</span>" +
      (r.pm ? '<span class="db-pm">' + escapeHtml(r.pm) + "</span>" : "") +
      "</div></td></tr>";
  }

  /* A small drawing for the empty states: a stack of boxes. */
  var EMPTY_ART = '<svg class="empty-art" viewBox="0 0 120 90" aria-hidden="true">' +
    '<ellipse cx="60" cy="80" rx="38" ry="6" class="ea-shadow"/>' +
    '<path d="M30 52l30-14 30 14v18L60 84 30 70z" class="ea-side"/>' +
    '<path d="M30 52l30 14 30-14-30-14z" class="ea-top"/>' +
    '<path d="M60 66v18" class="ea-line"/>' +
    '<rect x="44" y="22" width="32" height="26" rx="4" class="ea-box"/>' +
    '<path d="M50 32h20M50 39h12" class="ea-line"/></svg>';

  function renderStock() {
    var wrap = document.getElementById("stock-table-wrap");
    if (!wrap) return;

    if (stockScope === "jute" && !juteTypes.length) {
      wrap.innerHTML = '<p class="aw-empty-line">Run <code>sql/award-jute-types.sql</code> in the Supabase SQL Editor to set this up.</p>';
      return;
    }

    if (!stockShown) {
      wrap.innerHTML =
        '<div class="stock-prompt">' + EMPTY_ART +
          "<p><b>Choose a year and press Fetch.</b></p>" +
        "</div>";
      return;
    }

    if (!hasStock) {
      wrap.innerHTML = '<p class="aw-empty-line">Run ' +
        "<code>sql/award-stock-setup.sql</code> in the Supabase SQL Editor to " +
        "set this up.</p>";
      return;
    }
    if (!geography.length) {
      wrap.innerHTML = '<p class="aw-empty-line">Waiting for the staff directory.</p>';
      return;
    }

    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var places = stockPlaces().filter(function (p) {
      return (!el.stockState.value    || p.state === el.stockState.value) &&
             (!el.stockDivision.value || p.division === el.stockDivision.value) &&
             (!el.stockDistrict.value || p.district === el.stockDistrict.value);
    });

    if (!places.length) {
      wrap.innerHTML = '<p class="aw-empty-line">No districts match.</p>';
      return;
    }

    var types = stockTypes();
    // Drawn with the unsaved edits in it, so every balance below one of them
    // follows along as it is typed.
    var rows = stockRows(fy, allRequisitions,
                         stockMovements.concat(pendingMovements(fy)), places);

    // Every district is listed, whether or not anything has happened there.

    if (!rows.length) {
      wrap.innerHTML =
        '<div class="stock-prompt">' + EMPTY_ART +
          "<p><b>Nothing to show yet.</b></p>" +
        "</div>";
      return;
    }


    var head = groupHeadHtml(types, { before:
        '<th rowspan="2" class="col-no" title="Row number">#</th>' +
        '<th rowspan="2" class="col-month">Month</th>' +
        '<th rowspan="2" class="col-district">District</th>' +
        '<th rowspan="2">State</th><th rowspan="2">PM</th>' },
      '<th rowspan="2">Remark</th>' +
      '<th rowspan="2" class="col-act"><span class="sr-only">Record</span></th>');

    var colCount = 5 + GROUPS.length * (types.length + 1) + 2;     // the row number, then the four that say which row
    var lastDistrict = null;
    var bandNo = 0;
    var rowNo = 0;                       // numbers every row of the sheet 1, 2, 3 ...
    var fresh = stockFresh;
    stockFresh = false;

    var body = rows.map(function (r) {
      var band = "";
      if (r.district !== lastDistrict) {
        lastDistrict = r.district;
        band = districtBandHtml(r, colCount, bandNo++);
      }
      var carry = r.monthKey === "";
      var happened = monthHasHappened(r.monthKey, fy);
      // Nothing held is nothing to give out.
      var mayUse = !carry && happened && canUseHere(r.district) &&
                   sumOf(r.balance) > 0;
      /* An administrator types the three recorded groups straight into the
         sheet. The carry forward has none of them - it is one opening
         figure - so there the balance itself is what gets typed. */
      var mayEdit = happened && canSetStock();
      var tellable = hasAnything(r);
      return band + '<tr class="' + (carry ? "is-carry" : "") +
             (tellable ? " is-tellable" : "") + '"' +
             (tellable ? ' data-aw-detail="' + escapeHtml(r.monthKey) +
                         '" data-aw-where="' + escapeHtml(r.district) + '"' : "") +
             ">" +
        '<td class="col-no">' + (++rowNo) + "</td>" +
        '<td class="col-month">' + escapeHtml(r.month) + "</td>" +
        '<td class="col-district is-district">' + escapeHtml(r.district) + "</td>" +
        "<td>" + escapeHtml(r.state) + "</td>" +
        '<td class="col-pm" title="' + escapeHtml(r.pm || "") + '">' +
          pmHtml(r.pm) + "</td>" +
        cellsHtml(r.requisition, types, "req", r, mayEdit && !carry) +
        cellsHtml(r.delivery, types, "del", r, mayEdit && !carry) +
        cellsHtml(r.utilisation, types, "use", r, mayEdit && !carry) +
        cellsHtml(r.balance, types, "bal", r, mayEdit && carry) +
        '<td class="cell-remark-col" title="' + escapeHtml(r.remark || "") + '">' +
          escapeHtml(r.remark || "") + "</td>" +
        '<td class="col-act">' +
          (tellable
            ? '<button type="button" class="btn btn-ghost btn-xs" ' +
              'data-aw-detail="' + escapeHtml(r.monthKey) + '" data-aw-where="' +
              escapeHtml(r.district) + '">Breakdown</button>'
            : "") +
          (mayUse ? rowActionHtml("utilised", "Record use", r) : "") +
        "</td>" +
      "</tr>";
    }).join("");

    var waiting = countPendingEdits();
    wrap.innerHTML =
      (canSetStock()
        ? '<p class="stock-howto">Click an underlined cell to edit it.</p>'
        : "") +
      '<div class="stock-editbar" id="stock-editbar"' + (waiting ? "" : " hidden") + ">" +
        "<span>" + (waiting === 1 ? "One figure changed"
                                  : waiting + " figures changed") +
        ", not saved yet.</span>" +
        '<button type="button" class="btn btn-ghost btn-sm" id="stock-edit-discard">' +
          "Discard</button>" +
        '<button type="button" class="btn btn-primary btn-sm" id="stock-edit-save">' +
          "Save changes</button>" +
      "</div>" +
      '<p class="error" id="stock-edit-error" hidden role="alert"></p>' +
      '<table id="stock-table">' + head + "<tbody>" + body + "</tbody></table>";

    // The entrance plays once, after Fetch - not again each time a figure is edited.
    wrap.classList.toggle("is-fresh", fresh);
    if (fresh) setTimeout(function () { wrap.classList.remove("is-fresh"); }, 2200);
  }

  // A row with nothing in any of its own columns has nothing to break down;
  // its balance is only what carried in from an earlier month.
  function hasAnything(r) {
    return !!(sumOf(r.requisition) || sumOf(r.delivery) || sumOf(r.utilisation) ||
              (r.monthKey === "" && sumOf(r.balance)));
  }

  /* The four groups of the sheet, in the order they read across it. The
     breakdown is the same table for one month, so it reads from the same
     list. */
  var GROUPS = [
    { kind: "req", label: "Requisition",   column: "requisition" },
    { kind: "del", label: "Delivery",      column: "delivery" },
    { kind: "use", label: "Utilisation",   column: "utilisation" },
    { kind: "bal", label: "Stock Balance", column: "balance" }
  ];

  /* The two-row head both tables wear: a band per group, the award columns
     under it. `lead` is whatever columns come first, which differ. */
  function groupHeadHtml(types, lead, trail) {
    return "<thead><tr>" + lead.before +
      GROUPS.map(function (g) {
        return '<th colspan="' + (types.length + 1) + '" class="grp col-' + g.kind +
               '">' + escapeHtml(g.label) + "</th>";
      }).join("") + (trail || "") +
      "</tr><tr>" +
      GROUPS.map(function (g) {
        return types.map(function (t) {
          return '<th class="num col-' + g.kind + '">' + escapeHtml(shortType(t)) +
                 "</th>";
        }).join("") + '<th class="num col-' + g.kind + ' is-total">Total</th>';
      }).join("") +
      "</tr></thead>";
  }

  function rowActionHtml(kind, label, r) {
    return '<button type="button" class="btn btn-ghost btn-xs" data-aw-row-act="' +
           escapeHtml(kind) + '" data-aw-where="' + escapeHtml(r.district) +
           '" data-aw-month="' + escapeHtml(r.monthKey) + '">' +
           escapeHtml(label) + "</button>";
  }

  /* Block, District, NS, SU - the names the sheet uses, which are the award
     names with the part they all share taken off. */
  function shortType(t) {
    var code = String(t.code || "").toUpperCase();
    if (code === "POM_BLOCK") return "Block";
    if (code === "POM_DISTRICT") return "District";
    if (code === "JUTE_SMALL") return "Small";
    if (code === "JUTE_BIG") return "Big";
    if (code === "OTHER") return "Other";
    if (code === "COFFEE_CEO") return "Coffee With CEO";
    if (code === "TOP_CLUSTERS") return "Top Clusters";
    return code || t.name;
  }

  /* Setting a district's figures by hand is an administrator's job: it is
     how the first year's numbers get in, and how a miscount is put right. It
     writes a correction, so the balance is still added up from what moved. */
  function canSetStock() { return isAppAdmin(); }

  /* Which districts somebody may record against: their own division, or
     anywhere for the COO, Head Office and administrators. */
  function placesIMayRecord() {
    var all = stockPlaces();
    var standing = myStanding();
    if (isHoAdmin() || isAppAdmin() || (standing && standing.level >= 4)) return all;
    if (!standing) return [];

    var mine = (standing.divisions || []).map(function (d) {
      return String(d).trim().toLowerCase();
    });
    return all.filter(function (p) {
      return mine.indexOf(String(p.division).trim().toLowerCase()) !== -1;
    });
  }

  /* A month that has not arrived cannot have had anything given out in it,
     and there is nothing to count in it either - the figures shown for it
     are what the district will be holding if nothing else happens. The
     carry forward is the March before the year, so it is settled as soon as
     the year has started. */
  function monthHasHappened(monthKey, fy) {
    return monthKey ? monthKey <= monthKeyOf(new Date()) && !beforeGoLive(monthKey, fy)
                    : fy <= fyStartOf(new Date());
  }

  // A month of the go-live year that came before the go-live month: the opening figure stands for it.
  function beforeGoLive(monthKey, fy) {
    return !!goLive && goLiveFy() === fy && monthKey < goLive.slice(0, 7);
  }

  /* ------------------------------------------------------------ editing

     An administrator types figures straight into the sheet. Nothing is
     written as it is typed: the edits are held here, the sheet is added up
     with them included so every balance below follows along, and one Save
     writes them all.

     What is held is the figure the cell should read, not the difference.
     The difference is worked out against what is recorded at the moment of
     saving, so an edit made while somebody else was recording a utilisation
     does not quietly undo theirs. */
  var pendingEdits = {};

  var EDIT_COLUMNS = {
    req: { column: "requisition", kind: "requisition" },
    del: { column: "delivery",    kind: "delivery" },
    use: { column: "utilisation", kind: "utilised" },
    bal: { column: "balance",     kind: "adjustment" }
  };

  function editKey(district, monthKey, col, typeId) {
    return [district, monthKey, col, typeId].join("\u0000");
  }

  function hasPendingEdit(district, monthKey, col, typeId) {
    return Object.prototype.hasOwnProperty.call(
      pendingEdits, editKey(district, monthKey, col, typeId));
  }

  function countPendingEdits() { return Object.keys(pendingEdits).length; }

  /* What the sheet reads for one cell as it stands in the database, which is
     what an edit is measured against. */
  function recordedFigure(district, fy, monthKey, col, typeId) {
    var rows = stockRows(fy, allRequisitions, stockMovements,
                         [{ state: "", division: "", district: district, pm: "" }]);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].monthKey === monthKey) {
        return (rows[i][EDIT_COLUMNS[col].column] || {})[typeId] || 0;
      }
    }
    return 0;
  }

  /* The edits as movements, so the sheet can be drawn with them in it before
     any of them is saved. */
  function pendingMovements(fy) {
    return Object.keys(pendingEdits).map(function (key) {
      var parts = key.split("\u0000");
      var district = parts[0], monthKey = parts[1], col = parts[2], typeId = parts[3];
      var want = pendingEdits[key];
      var have = recordedFigure(district, fy, monthKey, col, typeId);
      if (want === have) return null;

      return {
        kind: EDIT_COLUMNS[col].kind,
        state_name: null, division_name: null, district_name: district,
        award_type_id: Number(typeId),
        quantity: want - have,
        occurred_on: (monthKey || (fy + "-03")) + "-01",
        note: null
      };
    }).filter(Boolean);
  }


  /* ------------------------------------------------- a year at a time

     Setting a district's figures one cell at a time is fine for a correction
     and hopeless for a year that has to be keyed in from a workbook. The
     sheet goes out as a file, comes back filled, and lands as the same
     unsaved edits typing would have made - so Save is still the one thing
     that writes, and the sheet still shows every change before it does. */

  function csvField(value) {
    var text = value === null || value === undefined ? "" : String(value);
    return /[",\r\n;\t]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // RFC 4180, plus the delimiter a spreadsheet chose for its locale.
  function parseCsv(text) {
    var body = String(text || "").replace(/^\uFEFF/, "");
    var head = body.split(/\r?\n/)[0] || "";
    var delim = [",", ";", "\t"].reduce(function (best, d) {
      return head.split(d).length > head.split(best).length ? d : best;
    }, ",");

    var rows = [], row = [], field = "", quoted = false, i = 0;
    while (i < body.length) {
      var c = body.charAt(i);
      if (quoted) {
        if (c === '"' && body.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
        if (c === '"') { quoted = false; i += 1; continue; }
        field += c; i += 1; continue;
      }
      if (c === '"') { quoted = true; i += 1; continue; }
      if (c === delim) { row.push(field); field = ""; i += 1; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i += 1; continue; }
      if (c === "\r") { i += 1; continue; }
      field += c; i += 1;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }

    return rows.filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ""; });
    });
  }

  function normalHeader(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  /* A figure in the file replaces what is recorded for that cell. An empty
     one is not an answer - it is a cell nobody filled in - so what is there
     is left alone. A dash or a nought are answers: they mean nothing held,
     and will take a figure away. */
  function parseFigureCell(text) {
    var raw = String(text || "").trim();
    if (!raw) return { skip: true };
    if (/^[-\u2013\u2014]$/.test(raw)) return { value: 0 };

    var cleaned = raw.replace(/[,\s\u00a0]/g, "");
    if (!/^\d+$/.test(cleaned)) {
      return { error: '"' + raw + '" is not a whole number' };
    }
    return { value: Number(cleaned) };
  }

  /* The opening balance: what each district holds on the go-live date, one
     row to a district. It is used once, to start the book. It lands as the
     opening figure of the go-live year, as unsaved edits, so the sheet shows
     what it would do before Save writes it. Every figure is required (a
     district holding none writes 0), a district the staff directory does not
     know turns the whole file away, and what it holds replaces what is
     recorded. */
  function oncePerDistrict() {
    var seen = {}, out = [];
    stockPlaces().forEach(function (p) {
      var k = p.district.trim().toLowerCase();
      if (seen[k]) return;
      seen[k] = true;
      out.push(p);
    });
    return out.sort(function (a, b) {
      return a.state.localeCompare(b.state) || a.district.localeCompare(b.district);
    });
  }

  function downloadOpeningTemplate() {
    if (!canSetStock()) return;
    var types = stockTypes();
    if (!types.length) { showStockEditError("There are no gift types for this sheet yet."); return; }
    var fy = goLive ? goLiveFy() : fyStartOf(new Date());
    // The closing balance of the month before this one is the opening stock.
    var now = new Date();
    var last = monthKeyOf(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    var lastLabel = MONTH_NAMES[Number(last.slice(5, 7)) - 1] + " " + last.slice(0, 4);
    var lines = [["State", "District name", "Balance month"].concat(types.map(shortType))];
    oncePerDistrict().forEach(function (p) {
      var row = stockRows(fy, allRequisitions, stockMovements, [p])[0];
      lines.push([p.state, p.district, lastLabel].concat(types.map(function (t) {
        var n = row ? (row.balance[t.id] || 0) : 0;
        return n ? String(n) : "";
      })));
    });
    var text = lines.map(function (l) { return l.map(csvField).join(","); }).join("\r\n");
    // The byte order mark is what makes a spreadsheet read it as UTF-8.
    var blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "opening-balance-" + (stockScope === "jute" ? "jute-bags" : "awards") + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }

  /* The month a balance is held for, from whatever a spreadsheet made of it:
     "Oct'26", "Oct-26", "October 2026", "2026-10", or a date on the first. */
  function parseBalanceMonth(text) {
    var raw = String(text || "").trim();
    var pad = function (n) { return String(Number(n)).padStart(2, "0"); };
    var m = raw.match(/^(\d{4})[-\/.](\d{1,2})(?:[-\/.]\d{1,2})?$/);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return m[1] + "-" + pad(m[2]);
    m = raw.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
    if (m) {
      var a = Number(m[1]), b = Number(m[2]);
      if (a === 1 && b >= 1 && b <= 12) return m[3] + "-" + pad(b);
      if (b === 1 && a >= 1 && a <= 12) return m[3] + "-" + pad(a);
      return "";
    }
    m = raw.match(/^([A-Za-z]{3,9})[^0-9]*(\d{2,4})$/);
    if (m) {
      var want = m[1].slice(0, 3).toLowerCase();
      for (var i = 0; i < MONTH_NAMES.length; i++) {
        if (MONTH_NAMES[i].toLowerCase() === want) {
          var year = Number(m[2]);
          return (year < 100 ? 2000 + year : year) + "-" + pad(i + 1);
        }
      }
    }
    return "";
  }

  // The first day of the month after a month key: the day stock goes live.
  function dayAfterMonth(key) {
    var y = Number(key.slice(0, 4)), mo = Number(key.slice(5, 7));
    if (mo === 12) { y += 1; mo = 1; } else { mo += 1; }
    return y + "-" + String(mo).padStart(2, "0") + "-01";
  }

  function fyOfDay(day) {
    var y = Number(day.slice(0, 4)), mo = Number(day.slice(5, 7));
    return mo >= 4 ? y : y - 1;
  }

  /* The stock sheet in Excel, drawn like the one on screen: a coloured band
     for each group - Requisition, Delivery, Utilisation, Stock Balance - over
     its gifts and a Total, one row to a district and month, a dash for
     nothing, and a negative balance in red. */
  var STOCK_XLS_STYLES = (function () {
    var fill = function (rgb) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>'; };
    var font = function (rgb, bold) { return '<font>' + (bold ? '<b/>' : '') + '<sz val="11"/><color rgb="FF' + rgb + '"/><name val="Calibri"/></font>'; };
    var xf = function (fontId, fillId, borderId, h, numFmt) {
      return '<xf numFmtId="' + (numFmt || 0) + '" fontId="' + fontId + '" fillId="' + fillId + '" borderId="' + borderId + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1"' +
        (numFmt ? ' applyNumberFormat="1"' : '') + ' applyAlignment="1"><alignment horizontal="' + h + '" vertical="center" wrapText="1"/></xf>';
    };
    return '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;\\-#,##0;&quot;\u2013&quot;"/></numFmts>' +
      // 0 text, 1 white bold, 2 green, 3 amber, 4 graphite bold, 5 red bold, 6 dark bold
      '<fonts count="8">' + font("1A1D23") + font("FFFFFF", true) + font("15803D") + font("B45309") + font("1E293B", true) + font("DC2626", true) + font("1A1D23", true) + font("0F766E", true) + '</fonts>' +
      // 0 none, 1 gray125, 2 slate, 3 requisition, 4 delivery, 5 utilisation, 6 balance, 7-10 body tints, 11 red tint, 12 opening
      '<fills count="14"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        fill("334155") + fill("64748B") + fill("15803D") + fill("B45309") + fill("1E293B") +
        fill("FAFBFC") + fill("F4FBF6") + fill("FFFCF4") + fill("EEF2F6") + fill("FEF2F2") + fill("F1F5F9") + fill("E6F4F1") + '</fills>' +
      '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>' +
        '<border><left style="thin"><color rgb="FFE3E7EE"/></left><right style="thin"><color rgb="FFE3E7EE"/></right><top style="thin"><color rgb="FFE3E7EE"/></top><bottom style="thin"><color rgb="FFE3E7EE"/></bottom><diagonal/></border>' +
        '<border><left/><right/><top style="medium"><color rgb="FF0F766E"/></top><bottom style="thin"><color rgb="FF99D6CC"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="14">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        xf(1, 2, 1, "center") +            // 1 heading of a plain column
        xf(1, 3, 1, "center") +            // 2 Requisition band
        xf(1, 4, 1, "center") +            // 3 Delivery band
        xf(1, 5, 1, "center") +            // 4 Utilisation band
        xf(1, 6, 1, "center") +            // 5 Stock Balance band
        xf(0, 7, 1, "center", 164) +       // 6 requisition figure
        xf(2, 8, 1, "center", 164) +       // 7 delivery figure
        xf(3, 9, 1, "center", 164) +       // 8 utilisation figure
        xf(4, 10, 1, "center", 164) +      // 9 balance figure
        xf(5, 11, 1, "center", 164) +      // 10 negative balance
        xf(0, 0, 1, "left") +              // 11 text
        xf(6, 12, 1, "left") +             // 12 text on the Opening row
        xf(7, 13, 2, "left") +             // 13 the band above a district
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  })();

  function downloadStockExcel() {
    if (!hasStock || !geography.length) { awAlert("Still loading", "The stock sheet is not ready yet. Try again in a moment."); return; }
    if (!window.awardXlsx || !window.awardXlsx.buildWorkbook) {
      awAlert("Excel is not ready", "Refresh the page and try again.", "warning");
      return;
    }

    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var types = stockTypes();
    // Every district in the places chosen, whether or not anything has happened there.
    var rows = stockRows(fy, allRequisitions, stockMovements, visibleStockPlaces());
    if (!rows.length) { awAlert("Nothing to download", "No districts match the places you chose."); return; }

    var span = types.length + 1;                       // a group: its gifts, then Total
    var lastCol = 4 + GROUPS.length * span;            // the Remark column, 0-based
    var band = { req: 2, del: 3, use: 4, bal: 5 };
    var figure = { req: 6, del: 7, use: 8, bal: 9 };
    var col = function (n) { var s = ""; n += 1; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

    // Two heading rows, like the screen: the group bands, then the gifts under them.
    var top = [], sub = [];
    ["Month", "District", "State", "PM"].forEach(function (t) { top.push({ s: 1, v: t }); sub.push(""); });
    var merges = ["A1:A2", "B1:B2", "C1:C2", "D1:D2"];
    GROUPS.forEach(function (g, gi) {
      var first = 4 + gi * span;
      top.push({ s: band[g.kind], v: g.label });
      for (var i = 1; i < span; i++) top.push({ s: band[g.kind], v: "" });
      merges.push(col(first) + "1:" + col(first + span - 1) + "1");
      types.forEach(function (t) { sub.push({ s: band[g.kind], v: shortType(t) }); });
      sub.push({ s: band[g.kind], v: "Total" });
    });
    top.push({ s: 1, v: "Remark" }); sub.push("");
    merges.push(col(lastCol) + "1:" + col(lastCol) + "2");

    var out = [top, sub];
    var lastDistrict = null;
    rows.forEach(function (r) {
      // A band above each district, across the whole sheet, so the districts read as blocks.
      if (r.district !== lastDistrict) {
        lastDistrict = r.district;
        var text = r.district + "   ·   " + r.state + (r.pm ? "   ·   PM: " + r.pm : "");
        var bandRow = [{ s: 13, v: text }];
        for (var c = 1; c <= lastCol; c++) bandRow.push({ s: 13, v: "" });
        out.push(bandRow);
        merges.push("A" + out.length + ":" + col(lastCol) + out.length);
      }
      var opening = r.monthKey === "";
      var cellStyle = opening ? 12 : 11;
      var line = [{ s: cellStyle, v: r.month }, { s: cellStyle, v: r.district }, { s: cellStyle, v: r.state }, { s: cellStyle, v: r.pm || "" }];
      GROUPS.forEach(function (g) {
        var map = r[g.column] || {};
        types.concat([null]).forEach(function (t) {
          var n = t ? (map[t.id] || 0) : sumOf(map);
          line.push({ s: g.kind === "bal" && n < 0 ? 10 : figure[g.kind], v: n });
        });
      });
      line.push({ s: 11, v: r.remark || "" });
      out.push(line);
    });

    var widths = [14, 20, 16, 24];
    GROUPS.forEach(function () { for (var i = 0; i < span; i++) widths.push(11); });
    widths.push(30);

    var bytes = window.awardXlsx.buildWorkbook(
      [{ name: "Stock", rows: out, widths: widths, merges: merges, freeze: { cols: 2, rows: 2 } }],
      { styles: STOCK_XLS_STYLES });
    window.awardXlsx.download(bytes,
      "Stock-" + fyLabel(fy) + "-" + (stockScope === "jute" ? "jute-bags" : "awards") + ".xlsx");
  }

  function visibleStockPlaces() {
    return stockPlaces().filter(function (p) {
      return (!el.stockState.value    || p.state === el.stockState.value) &&
             (!el.stockDivision.value || p.division === el.stockDivision.value) &&
             (!el.stockDistrict.value || p.district === el.stockDistrict.value);
    });
  }

  function readOpeningImport(text) {
    var out = { edits: {}, problems: [], unchanged: 0, cleared: 0,
                districts: {}, rows: 0, blocked: false };
    var rows = parseCsv(text);
    if (!rows.length) { out.problems.push({ line: 0, why: "The file is empty." }); out.blocked = true; return out; }

    var types = stockTypes();
    var heads = rows[0].map(normalHeader);
    var nameAt = heads.indexOf("district name");
    if (nameAt < 0) {
      out.problems.push({ line: 1, why: 'Missing the "District name" column. Use the template.' });
      out.blocked = true; return out;
    }
    var monthAt = heads.indexOf("balance month");
    if (monthAt < 0) {
      out.problems.push({ line: 1, why: 'Missing the "Balance month" column. Use the template.' });
      out.blocked = true; return out;
    }
    var typeAt = {};
    types.forEach(function (t) {
      var at = [shortType(t), t.code, t.name].map(normalHeader).reduce(function (found, h) {
        return found >= 0 ? found : heads.indexOf(h);
      }, -1);
      if (at < 0) out.problems.push({ line: 1, why: 'The column "' + shortType(t) + '" is missing.' });
      typeAt[t.id] = at;
    });
    if (out.problems.length) { out.blocked = true; return out; }

    var known = {};
    stockPlaces().forEach(function (p) { known[p.district.trim().toLowerCase()] = p; });
    var seen = {};
    var monthKey = "";
    var nowKey = monthKeyOf(new Date());

    // The month first, because it decides which year the figures belong to.
    rows.slice(1).forEach(function (row, index) {
      if (row.length !== rows[0].length) return;
      var k = parseBalanceMonth(row[monthAt]);
      if (k && !monthKey) monthKey = k;
    });
    if (!monthKey) {
      out.problems.push({ line: 2, why: "no balance month (like Oct 2026)" });
      out.blocked = true; return out;
    }
    if (monthKey > nowKey) {
      out.problems.push({ line: 2, why: monthLabelOf(monthKey) + " is in the future" });
      out.blocked = true; return out;
    }
    out.goLive = dayAfterMonth(monthKey);
    var fy = fyOfDay(out.goLive);

    rows.slice(1).forEach(function (row, index) {
      var line = index + 2;
      out.rows += 1;
      if (row.length !== rows[0].length) {
        out.problems.push({ line: line, why: "has " + row.length + " fields, expected " + rows[0].length + ' (put quotes around a number like "1,250")' });
        return;
      }
      var name = String(row[nameAt] || "").trim();
      var place = known[name.toLowerCase()];
      if (!name) { out.problems.push({ line: line, why: "no district name on this line" }); return; }
      if (!place) { out.problems.push({ line: line, why: '"' + name + '" is not a district in the staff directory (Employees)' }); return; }
      if (seen[place.district]) { out.problems.push({ line: line, why: place.district + " is on line " + seen[place.district] + " as well" }); return; }
      seen[place.district] = line;

      var rowMonth = parseBalanceMonth(row[monthAt]);
      if (rowMonth !== monthKey) {
        out.problems.push({ line: line, why: place.district + ": the balance month " +
          (rowMonth ? monthLabelOf(rowMonth) : '"' + String(row[monthAt] || "").trim() + '"') +
          " differs from " + monthLabelOf(monthKey) + " - use one month" });
        return;
      }

      var edits = [];
      var bad = false;
      types.forEach(function (t) {
        var raw = String(row[typeAt[t.id]] || "").trim();
        if (!raw) { out.problems.push({ line: line, why: place.district + ": " + shortType(t) + " is empty (use 0)" }); bad = true; return; }
        var cell = parseFigureCell(raw);
        if (cell.error) { out.problems.push({ line: line, why: place.district + ": " + cell.error + ", under " + shortType(t) }); bad = true; return; }
        edits.push({ t: t, value: cell.value });
      });
      if (bad) return;

      edits.forEach(function (e) {
        var have = recordedFigure(place.district, fy, "", "bal", e.t.id);
        if (e.value === have) { out.unchanged += 1; return; }
        if (!e.value) out.cleared += 1;
        out.edits[editKey(place.district, "", "bal", e.t.id)] = e.value;
        out.districts[place.district] = true;
      });
    });

    if (out.problems.length) { out.edits = {}; out.districts = {}; out.blocked = true; }
    return out;
  }

  /* Month-by-month figures, from a file laid out like the sheet's own download:
     Month, State, Division, District, then a column for every gift under
     Requisition, Delivery and Utilisation (the Balance columns, and the
     Carry forward rows, are ignored: a balance is worked out, not typed).
     One row to a district and month. A figure replaces what is recorded for
     that cell; an empty cell is left alone; a dash or 0 is an answer and
     takes a figure away. Like the opening balance it lands as unsaved
     edits, so Save is still the one thing that writes. Any problem turns the
     whole file away. */
  var MONTHLY_GROUPS = [
    { word: "requisition", col: "req", label: "Requisition" },
    { word: "delivery",    col: "del", label: "Delivery" },
    { word: "utilisation", col: "use", label: "Utilisation" }
  ];

  function isMonthlyImport(rows) {
    if (!rows || !rows.length) return false;
    var heads = rows[0].map(normalHeader);
    if (heads.indexOf("balance month") >= 0 || heads.indexOf("month") < 0) return false;
    return heads.some(function (h) { return /^(requisition|delivery|utilisation) /.test(h); });
  }

  function readMonthlyImport(rows) {
    var out = { edits: {}, problems: [], unchanged: 0, cleared: 0,
                districts: {}, rows: 0, blocked: false, monthly: true, fy: 0 };
    var types = stockTypes();
    var heads = rows[0].map(normalHeader);
    var nameAt = heads.indexOf("district name");
    if (nameAt < 0) nameAt = heads.indexOf("district");
    var monthAt = heads.indexOf("month");
    if (nameAt < 0) {
      out.problems.push({ line: 1, why: 'Missing the "District" column.' });
      out.blocked = true; return out;
    }

    // Where each group's gift columns are; a gift with no column is simply not touched.
    var cols = [];
    MONTHLY_GROUPS.forEach(function (g) {
      types.forEach(function (t) {
        var at = [shortType(t), t.code, t.name].map(function (n) { return normalHeader(g.word + " " + n); })
          .reduce(function (found, h) { return found >= 0 ? found : heads.indexOf(h); }, -1);
        if (at >= 0) cols.push({ g: g, t: t, at: at });
      });
    });
    if (!cols.length) {
      out.problems.push({ line: 1, why: "No Requisition, Delivery or Utilisation columns for this sheet's gifts were found." });
      out.blocked = true; return out;
    }

    var known = {};
    stockPlaces().forEach(function (p) { known[p.district.trim().toLowerCase()] = p; });
    var nowKey = monthKeyOf(new Date());

    // The year first: the sheet shows one year at a time, so every month must be in it.
    var fy = 0;
    rows.slice(1).forEach(function (row) {
      var k = parseBalanceMonth(row[monthAt]);
      if (k && !fy) fy = fyOfDay(k + "-01");
    });
    if (!fy) {
      out.problems.push({ line: 2, why: "no month (like Apr'26) on any line" });
      out.blocked = true; return out;
    }
    out.fy = fy;

    // What each district's sheet reads now, worked out once per district.
    var recorded = {};
    var recordedFor = function (place, key, col, typeId) {
      if (!recorded[place.district]) {
        recorded[place.district] = {};
        stockRows(fy, allRequisitions, stockMovements,
                  [{ state: "", division: "", district: place.district, pm: "" }])
          .forEach(function (r) { recorded[place.district][r.monthKey] = r; });
      }
      var row = recorded[place.district][key];
      return row ? ((row[EDIT_COLUMNS[col].column] || {})[typeId] || 0) : 0;
    };

    var seen = {};
    rows.slice(1).forEach(function (row, index) {
      var line = index + 2;
      out.rows += 1;
      if (row.length !== rows[0].length) {
        out.problems.push({ line: line, why: "has " + row.length + " fields, expected " + rows[0].length });
        return;
      }
      var monthText = String(row[monthAt] || "").trim();
      if (/^(carry forward|opening)$/i.test(monthText)) return;     // balance rows: nothing to read

      var name = String(row[nameAt] || "").trim();
      var place = known[name.toLowerCase()];
      if (!name) { out.problems.push({ line: line, why: "no district on this line" }); return; }
      if (!place) { out.problems.push({ line: line, why: '"' + name + '" is not a district in the staff directory (Employees)' }); return; }

      var key = parseBalanceMonth(monthText);
      if (!key) { out.problems.push({ line: line, why: place.district + ': no month like Apr 2026 (found "' + monthText + '")' }); return; }
      if (fyOfDay(key + "-01") !== fy) {
        out.problems.push({ line: line, why: place.district + ": " + monthLabelOf(key) + " is not in " + fyLabel(fy) + " - one year at a time" });
        return;
      }
      if (key > nowKey) { out.problems.push({ line: line, why: place.district + ": " + monthLabelOf(key) + " has not happened yet" }); return; }
      if (!monthHasHappened(key, fy)) {
        out.problems.push({ line: line, why: place.district + ": " + monthLabelOf(key) + " is before the go-live month, so its figures are not entered" });
        return;
      }
      var pair = place.district + "|" + key;
      if (seen[pair]) { out.problems.push({ line: line, why: place.district + " " + monthLabelOf(key) + " is on line " + seen[pair] + " as well" }); return; }
      seen[pair] = line;

      cols.forEach(function (c) {
        var cell = parseFigureCell(row[c.at]);
        if (cell.skip) return;
        if (cell.error) {
          out.problems.push({ line: line, why: place.district + " " + monthLabelOf(key) + ": " + cell.error + ", under " + c.g.label + " " + shortType(c.t) });
          return;
        }
        var have = recordedFor(place, key, c.g.col, c.t.id);
        if (cell.value === have) { out.unchanged += 1; return; }
        if (!cell.value) out.cleared += 1;
        out.edits[editKey(place.district, key, c.g.col, c.t.id)] = cell.value;
        out.districts[place.district] = true;
      });
    });

    if (out.problems.length) { out.edits = {}; out.districts = {}; out.blocked = true; }
    return out;
  }

  // The figures land in the year the file is for, as unsaved edits.
  function applyMonthly(result) {
    refreshStockControls();
    el.stockYear.value = String(result.fy);
    pendingEdits = result.edits;
    var hidden = Object.keys(result.districts).filter(function (d) {
      return !visibleStockPlaces().some(function (p) { return p.district === d; });
    });
    if (hidden.length) {
      el.stockState.value = ""; el.stockDivision.value = ""; el.stockDistrict.value = "";
      stockFiltersFor(null);
      result.opened = hidden.length;
    }
    stockShown = true;
    showStockEditError("");
    renderStock();
    showImportResult(result, null);
  }

  function importMonthlyFile(result) {
    var count = Object.keys(result.edits).length;
    if (!count) { showStockEditError(""); renderStock(); showImportResult(result, null); return; }
    if (countPendingEdits() > 0) {
      return awConfirm("Replace your unsaved figures?", "The sheet has figures you typed and have not saved. This file will replace them.", "Replace", "warning")
        .then(function (ok) { if (ok) applyMonthly(result); });
    }
    applyMonthly(result);
  }

  function importOpeningFile(file) {
    if (!canSetStock() || !file) return;
    var reader = new FileReader();
    reader.onerror = function () { showImportResult(null, "That file could not be read."); };
    reader.onload = function () {
      var result;
      try {
        // A file of month-by-month figures goes its own way; anything else is the opening balance.
        var sheetRows = parseCsv(String(reader.result || ""));
        if (isMonthlyImport(sheetRows)) { importMonthlyFile(readMonthlyImport(sheetRows)); return; }
        result = readOpeningImport(String(reader.result || ""));
      }
      catch (err) { showImportResult(null, "That file could not be read: " + messageOf(err)); return; }

      var count = Object.keys(result.edits).length;

      /* A file of zeros against an empty book changes no figure - and still has
         one job: the month it names fixes the go-live date, which is what
         starts the stock counting verified awards. */
      if (!count) {
        if (result.blocked || goLive === result.goLive) {
          showStockEditError(""); renderStock(); showImportResult(result, null);
          return;
        }
        var setLive = function () {
          saveGoLive(result.goLive, function () {
            result.liveNote = "Stock is live from " + dayText(result.goLive) + ". Opening stock stays as it is.";
            showStockEditError(""); renderStock(); showImportResult(result, null);
          }, true);
        };
        if (!goLive) return setLive();
        return awConfirm("Move the go-live date?", "Stock will go live on " + dayText(result.goLive) + " instead of " + dayText(goLive) + ".", "Move it", "warning")
          .then(function (ok) { if (ok) setLive(); });
      }

      var already = stockMovements.some(function (m) {
        return String(m.occurred_on || "").slice(0, 7) === fyOfDay(result.goLive) + "-03";
      });
      var apply = function () {
        if (goLive !== result.goLive) saveGoLive(result.goLive, function () { applyOpening(result); }, true);
        else applyOpening(result);
      };
      var moves = goLive && goLive !== result.goLive;

      // One question at a time, in the order they matter.
      var ask = already
        ? awConfirm("Replace opening balances?", "Opening balances are already recorded for these districts.", "Replace", "warning")
        : Promise.resolve(true);
      ask.then(function (ok) {
        if (!ok) return;
        if (!moves) return apply();
        return awConfirm("Move the go-live date?", "Stock will go live on " + dayText(result.goLive) + " instead of " + dayText(goLive) + ".", "Move it", "warning")
          .then(function (ok2) { if (ok2) apply(); });
      });
    };
    reader.readAsText(file);
  }

  function monthBefore(day) {
    var y = Number(day.slice(0, 4)), mo = Number(day.slice(5, 7));
    if (mo === 1) { y -= 1; mo = 12; } else { mo -= 1; }
    return y + "-" + String(mo).padStart(2, "0");
  }

  // The opening figures belong to the go-live year, so that is the year shown.
  function applyOpening(result) {
    var fy = goLiveFy();
    refreshStockControls();
    el.stockYear.value = String(fy);
    pendingEdits = result.edits;
    var hidden = Object.keys(result.districts).filter(function (d) {
      return !visibleStockPlaces().some(function (p) { return p.district === d; });
    });
    if (hidden.length) {
      el.stockState.value = ""; el.stockDivision.value = ""; el.stockDistrict.value = "";
      stockFiltersFor(null);
      result.opened = hidden.length;
    }
    stockShown = true;
    showStockEditError("");
    renderStock();
    showImportResult(result, null);
  }

  function showImportResult(result, failure) {
    var lines = [];
    var sub;

    if (failure) {
      sub = "Nothing was changed.";
      lines.push('<p class="import-bad">' + escapeHtml(failure) + "</p>");
    } else {
      var count = Object.keys(result.edits).length;
      var districts = Object.keys(result.districts).length;

      sub = result.blocked
        ? "Nothing was uploaded. Fix the file and try again."
        : (!count && result.liveNote) ? result.liveNote
        : count
        ? (count === 1 ? "1 figure" : count + " figures") + " in " +
          (districts === 1 ? "1 district" : districts + " districts") +
          ". Press Save changes to store them."
        : "No changes.";

      var said = [];
      said.push(result.rows + (result.rows === 1 ? " line read" : " lines read"));
      if (result.unchanged) {
        said.push(result.unchanged + " already matching");
      }
      // A nought written in on purpose, which is the only thing that clears.
      if (result.cleared) {
        said.push(result.cleared +
          (result.cleared === 1 ? " figure set to nothing"
                                : " figures set to nothing"));
      }
      if (result.replaced) {
        said.push(result.replaced +
          (result.replaced === 1 ? " unsaved figure replaced"
                                 : " unsaved figures replaced"));
      }
      if (result.opened) {
        said.push("filters cleared to show " + result.opened +
          (result.opened === 1 ? " district" : " districts") + " the file reaches");
      }
      lines.push('<p class="import-said">' + escapeHtml(said.join(" \u00b7 ")) + "</p>");

      var trouble = count ? negativeAfterImport() : null;
      if (trouble) {
        lines.push('<p class="import-bad">' + escapeHtml(trouble) + "</p>");
      }

      if (result.problems.length) {
        lines.push("<h4>" + (result.problems.length === 1
          ? "One line was left out"
          : result.problems.length + " lines were left out") + "</h4>");
        lines.push('<ul class="import-problems">' +
          result.problems.slice(0, 50).map(function (p) {
            return "<li><b>" + (p.line ? "Line " + p.line : "The file") +
                   "</b> " + escapeHtml(p.why) + "</li>";
          }).join("") +
          (result.problems.length > 50
            ? "<li><b>and " + (result.problems.length - 50) + " more</b></li>"
            : "") +
          "</ul>");
      }
    }

    el.importSub.textContent = sub;
    el.importBody.innerHTML = lines.join("");

    returnFocusTo = document.activeElement;
    el.importModal.classList.add("is-open");
    document.addEventListener("keydown", onImportKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.importModal.querySelector("[data-aw-close-import]").focus();
  }

  // Said here as well as on Save, so it is known before the file is trusted.
  function negativeAfterImport() {
    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var moves = pendingMovements(fy);
    var districts = {};
    moves.forEach(function (m) { districts[m.district_name] = true; });

    var trouble = null;
    Object.keys(districts).some(function (district) {
      var mine = moves.filter(function (m) { return m.district_name === district; });
      var earliest = mine.map(function (m) { return m.occurred_on; }).sort()[0];
      var from = earliest.slice(0, 7) === fy + "-03" ? "" : earliest.slice(0, 7);
      var bad = wouldGoNegative(district, fy, from, mine);
      if (bad) { trouble = { district: district, bad: bad }; return true; }
      return false;
    });
    if (!trouble) return "";

    var type = allTypes().filter(function (a) {
      return Number(a.id) === trouble.bad.award_type_id;
    })[0] || {};
    return "Saving these would leave " + trouble.district + " holding " +
           trouble.bad.short + " fewer " + (type.name || "of that award") +
           " than nothing by " + trouble.bad.month + ". Put that right in the " +
           "sheet before saving.";
  }

  function closeImportResult() {
    el.importModal.classList.remove("is-open");
    document.removeEventListener("keydown", onImportKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) {
      window.scrollTo(0, scrollLockedAt);
      scrollLockedAt = null;
    }
    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
  }

  function onImportKeydown(event) {
    if (event.key === "Escape") closeImportResult();
  }

  function startCellEdit(cell) {
    if (cell.querySelector("input")) return;

    var was = cell.textContent.trim();
    var shown = was === "\u2013" ? "" : was.replace(/,/g, "");
    cell.classList.add("is-editing");
    cell.innerHTML = '<input type="number" class="cell-input mono" step="1" ' +
                     'min="0" max="1000000" value="' + escapeHtml(shown) + '" />';

    var input = cell.querySelector("input");
    input.focus();
    input.select();

    var done = function (commit) {
      if (!cell.classList.contains("is-editing")) return;
      cell.classList.remove("is-editing");
      if (commit) commitCellEdit(cell, input.value);
      else renderStock();
    };

    input.addEventListener("blur", function () { done(true); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter")      { e.preventDefault(); done(true); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === "Tab")    { done(true); }   // the browser moves on
    });
  }

  function commitCellEdit(cell, raw) {
    var district = cell.getAttribute("data-where");
    var monthKey = cell.getAttribute("data-month");
    var col      = cell.getAttribute("data-edit");
    var typeId   = cell.getAttribute("data-type");
    var fy = Number(el.stockYear.value) || fyStartOf(new Date());

    var text = String(raw || "").trim();
    var n = text === "" ? 0 : Number(text);
    if (!Number.isInteger(n) || n < 0) {
      // Drawn first: the sheet is rebuilt whole, error line included.
      renderStock();
      showStockEditError("Figures are whole numbers, nothing or more.");
      return;
    }

    var key = editKey(district, monthKey, col, typeId);
    if (n === recordedFigure(district, fy, monthKey, col, typeId)) delete pendingEdits[key];
    else pendingEdits[key] = n;

    showStockEditError("");
    renderStock();
  }

  function discardStockEdits() {
    pendingEdits = {};
    showStockEditError("");
    renderStock();
  }

  function showStockEditError(message) {
    var bar = document.getElementById("stock-edit-error");
    if (!bar) return;
    bar.textContent = message || "";
    bar.hidden = !message;
  }

  /* One insert for the lot. The differences are worked out here rather than
     when each cell was typed, so they are measured against what the database
     holds now. */
  function saveStockEdits() {
    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var moves = pendingMovements(fy);
    if (!moves.length) { discardStockEdits(); return; }

    var districts = {};
    moves.forEach(function (m) { districts[m.district_name] = true; });

    var trouble = null;
    Object.keys(districts).some(function (district) {
      var mine = moves.filter(function (m) { return m.district_name === district; });
      var earliest = mine.map(function (m) { return m.occurred_on; }).sort()[0];
      var from = earliest.slice(0, 7) === fy + "-03" ? "" : earliest.slice(0, 7);
      var bad = wouldGoNegative(district, fy, from, mine);
      if (bad) { trouble = { district: district, bad: bad }; return true; }
      return false;
    });

    if (trouble) {
      var short = allTypes().filter(function (a) {
        return Number(a.id) === trouble.bad.award_type_id;
      })[0] || {};
      showStockEditError(
        "That would leave " + trouble.district + " holding " + trouble.bad.short +
        " fewer " + (short.name || "of that award") + " than nothing by " +
        trouble.bad.month + ".");
      return;
    }

    var places = stockPlaces();
    var rows = moves.map(function (m) {
      var place = places.filter(function (p) {
        return p.district === m.district_name;
      })[0] || {};
      /* No note. The Remark column is for what somebody wrote about the
         stock, and a typed figure writes a movement for the difference -
         noting each one turned the column into a changelog, where typing 88
         and taking it off again left "+88 · -88" against a month in which
         nothing had happened. Who typed it and when is on the movement
         itself. */
      return {
        kind: m.kind,
        state_name: place.state || "",
        division_name: place.division || null,
        district_name: m.district_name,
        award_type_id: m.award_type_id,
        quantity: m.quantity,
        occurred_on: m.occurred_on,
        note: null,
        recorded_by: (signedInUser() || {}).name || myEmail(),
        recorded_email: myEmail() || null
      };
    });

    var bar = document.getElementById("stock-edit-save");
    if (bar) bar.disabled = true;

    db.from("award_stock_movements").insert(rows).select("id")
      .then(function (res) {
        if (bar) bar.disabled = false;
        if (res.error) {
          var msg = res.error.message || "";
          showStockEditError(/kind_check|quantity_sane/i.test(msg)
            ? "Figures typed by hand need sql/award-stock-manual.sql run in " +
              "the Supabase SQL editor first."
            : "Could not save: " + msg);
          reportError("save stock edits", res.error);
          return;
        }
        pendingEdits = {};
        loadStock(function () {
          stockShown = true;
          renderStock();
          showListBanner(rows.length === 1 ? "One figure saved."
                                           : rows.length + " figures saved.");
        });
      })
      .catch(function (err) {
        if (bar) bar.disabled = false;
        showStockEditError("Could not save: " + messageOf(err));
      });
  }

  /* ---------------------------------------------------------- breakdown

     A month's figure is often several things added together - two
     requisitions raised in the same month show as one number, and there is
     no way to tell from the sheet which. This lists what went into it:
     every requisition, arrival, utilisation and typed figure behind the row,
     in the order it happened. */
  function monthBreakdown(district, monthKey, fy) {
    var want = String(district || "").trim().toLowerCase();
    var mine = function (row) {
      return String(row.district_name || "").trim().toLowerCase() === want;
    };
    var inMonth = function (key) {
      return monthKey ? key === monthKey : fyStartsBefore(key, fy);
    };
    var none = function () {
      return { requisition: {}, delivery: {}, utilisation: {}, other: {} };
    };

    var entries = [];

    /* A requisition and the delivery it turned into are one line, not two:
       what was asked for sits beside what actually came, so a part-filled
       one reads as sixteen asked and fifteen arrived rather than as two rows
       to be matched up by eye.

       One raised in a month and received in another belongs to both,
       carrying only the half that happened in each. */
    allRequisitions.filter(mine).forEach(function (row) {
      var raisedHere = inMonth(monthKeyOf(row.created_at));
      var cameHere = stageOf(row) === "received" &&
                     inMonth(monthKeyOf(row.received_at));
      if (!raisedHere && !cameHere) return;

      var cells = none();
      if (raisedHere) cells.requisition = inScope(quantitiesOf(row, "items"));
      if (cameHere) cells.delivery = inScope(quantitiesOf(row, "dispatched"));
      // Nothing of this requisition belongs to this sheet.
      if (!sumOf(cells.requisition) && !sumOf(cells.delivery)) return;

      entries.push({
        sort: 0,
        at: raisedHere ? row.created_at : row.received_at,
        what: raisedHere ? "Requisition" : "Delivery",
        when: formatTimestamp(raisedHere ? row.created_at : row.received_at),
        who: row.requester_name || "",
        note: raisedHere ? stageLabel(row, false)
                         : "raised " + formatTimestamp(row.created_at),
        levels: raisedHere
          ? awardsOf(row).filter(function (a) { return scopeHas(a.id); }).map(function (a) {
              return { label: awardChipLabel(a), qty: a.quantity };
            })
          : [],
        cells: cells
      });
    });

    // Utilisation and figures typed in stand on their own: no requisition
    // lies behind them.
    stockMovements.filter(mine).forEach(function (m) {
      if (!scopeHas(m.award_type_id)) return;
      if (!inMonth(monthKeyOf(m.occurred_on))) return;
      var kind = MOVEMENT_KINDS[m.kind] || MOVEMENT_KINDS.adjustment;
      var cells = none();
      cells[kind.column][Number(m.award_type_id)] = Number(m.quantity) || 0;

      /* A movement is stamped to a month, not to a minute: occurred_on is
         the first of it. Showing a clock time there invents one. */
      entries.push({
        sort: m.kind === "utilised" ? 1 : 2,
        at: m.occurred_on,
        what: m.kind === "utilised" ? "Utilisation" : "Entered by hand",
        when: monthLabelOf(monthKeyOf(m.occurred_on)),
        who: m.recorded_by || "",
        note: m.note || "",
        cells: cells
      });
    });

    /* Requisitions first, then what was given out, then anything typed in -
       the way the sheet reads across. By date inside each, which is as far
       as the clock can be trusted: a utilisation is recorded against a month
       rather than a day. */
    return entries.sort(function (a, b) {
      return (a.sort - b.sort) || String(a.at).localeCompare(String(b.at));
    });
  }

  // "4 requisitions and 2 utilisations", in the order the lines come.
  function countsPhrase(entries) {
    var order = [];
    var count = {};
    entries.forEach(function (e) {
      if (!count[e.what]) { count[e.what] = 0; order.push(e.what); }
      count[e.what] += 1;
    });

    var parts = order.map(function (what) {
      var n = count[what];
      var name = what.toLowerCase();
      var plural = n === 1 || name === "entered by hand" ? name : name + "s";
      return n + " " + plural;
    });
    if (parts.length === 1) return parts[0];
    return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
  }

  function openBreakdown(district, monthKey) {
    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var entries = monthBreakdown(district, monthKey, fy);
    var types = stockTypes();
    var left = balanceOn(district, fy, monthKey);

    returnFocusTo = document.activeElement;
    el.detailHeading.textContent = district + " \u00b7 " +
      (monthKey ? monthLabelOf(monthKey) : "Before " + fyLabel(fy));

    el.detailSub.textContent = entries.length
      ? countsPhrase(entries) + " behind this month. The last line is the " +
        "month itself, as the sheet shows it."
      : "Nothing was recorded against this month.";

    /* The same table, for one month. Each thing that happened takes a row,
       its figures sitting under the group they belong to; the balance walks
       down beside them, so a row says what the district was holding once
       that had happened. The last row is the month itself - the very row
       that was clicked to get here. */
    var totals = { requisition: {}, delivery: {}, utilisation: {}, other: {} };

    /* A line touches one group, or two when a requisition and the delivery
       it turned into sit together. The groups it does not touch are left
       empty rather than filled with a row of dashes, so the eye goes
       straight to the figures that are there. */
    var group = function (map, kind) {
      return Object.keys(map).length
        ? cellsHtml(map, types, kind, {}, false)
        : '<td class="num col-' + kind + ' is-blank" colspan="' +
          (types.length + 1) + '"></td>';
    };

    var body = entries.map(function (e) {
      Object.keys(totals).forEach(function (column) {
        addInto(totals[column], e.cells[column]);
      });

      return '<tr class="detail-line">' +
        '<td class="detail-what"><b>' + escapeHtml(e.what) + "</b>" +
          (e.who ? "<span>" + escapeHtml(e.who) + "</span>" : "") +
          "<time>" + escapeHtml(e.when) + "</time>" +
          (e.note ? "<em>" + escapeHtml(e.note) + "</em>" : "") +
          (e.levels && e.levels.length
            ? '<ul class="detail-levels">' + e.levels.map(function (l) {
                return "<li>" + escapeHtml(l.label) + "<b>" +
                       escapeHtml(Number(l.qty).toLocaleString()) + "</b></li>";
              }).join("") + "</ul>"
            : "") +
        "</td>" +
        group(e.cells.requisition, "req") +
        group(e.cells.delivery, "del") +
        group(e.cells.utilisation, "use") +
        group({}, "bal") +
      "</tr>";
    }).join("");

    body += '<tr class="detail-line is-final">' +
      '<td class="detail-what"><b>' +
        escapeHtml(monthKey ? monthLabelOf(monthKey) : "Carried into " + fyLabel(fy)) +
      "</b><time>the row this came from</time></td>" +
      cellsHtml(totals.requisition, types, "req", {}, false) +
      cellsHtml(totals.delivery, types, "del", {}, false) +
      cellsHtml(totals.utilisation, types, "use", {}, false) +
      cellsHtml(left, types, "bal", {}, false) +
    "</tr>";

    el.detailBody.innerHTML = entries.length
      ? '<div class="table-scroll"><table id="detail-table">' +
        groupHeadHtml(types, { before: '<th rowspan="2" class="detail-what">What</th>' }) +
        "<tbody>" + body + "</tbody></table></div>"
      : '<p class="aw-empty-line">Nothing was recorded against this month. ' +
        "The figures beside it are what carried in from before.</p>";

    el.detailModal.classList.add("is-open");
    document.addEventListener("keydown", onDetailKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    el.detailModal.querySelector("[data-aw-close-detail]").focus();
  }

  function closeBreakdown() {
    el.detailModal.classList.remove("is-open");
    document.removeEventListener("keydown", onDetailKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
    returnFocusTo = null;
  }

  function onDetailKeydown(e) {
    if (e.key === "Escape") { e.stopPropagation(); closeBreakdown(); }
  }

  // Whether this district is one of theirs to record against.
  function canUseHere(district) {
    var d = String(district || "").trim().toLowerCase();
    return placesIMayRecord().some(function (p) {
      return String(p.district).trim().toLowerCase() === d;
    });
  }

  /* Where a utilisation is being recorded, taken from the row it was opened
     from. Null for opening stock, which is entered for a district that may
     have no row in the sheet yet and so has to be chosen. */
  var stockCtx = null;

  function openStockModal(ctx) {
    // Where and when are the row's, not a form's.
    var where = placesIMayRecord().filter(function (p) {
      return String(p.district).trim().toLowerCase() ===
             String((ctx && ctx.district) || "").trim().toLowerCase();
    })[0];
    if (!where) return;

    var fy = Number(el.stockYear.value) || fyStartOf(new Date());
    var monthKey = (ctx && ctx.month) || "";
    if (!monthKey) return;                        // use is recorded in a month
    if (!monthHasHappened(monthKey, fy)) return;  // and not in a month to come

    stockCtx = { state: where.state, division: where.division,
                 district: where.district, month: monthKey, fy: fy,
                 // The carry-forward row belongs to the March before the year
                 // starts, which is where last year's closing figure sits.
                 occurredOn: (monthKey || (fy + "-03")) + "-01" };

    returnFocusTo = document.activeElement;

    el.stockHeading.textContent = "Record utilisation";
    el.stockSub.textContent =
      "Awards handed out. This comes off what the district is holding.";
    el.stockFLabel.textContent = "How many were given out";
    el.stockSave.textContent = "Record";

    el.stockWhere.innerHTML =
      '<b>' + escapeHtml(stockCtx.district) + "</b>" +
      '<span>' + escapeHtml(stockCtx.division || "") +
        (stockCtx.division ? ", " : "") + escapeHtml(stockCtx.state) + "</span>" +
      '<em>' + escapeHtml(monthLabelOf(monthKey)) + "</em>";

    // What there is to give out, which is the ceiling for what is typed.
    var held = balanceOn(stockCtx.district, fy, monthKey);

    el.stockLines.innerHTML = stockTypes().map(function (t) {
      var have = held[t.id] || 0;
      return '<div class="stock-line' + (have ? "" : " is-empty") + '">' +
             "<label>" + escapeHtml(typeLabel(t)) +
               '<span class="hint">' +
                 (have ? escapeHtml(have.toLocaleString()) + " in stock"
                       : "none in stock") +
               "</span>" +
             "</label>" +
             '<input type="number" class="mono stock-qty" data-type="' + escapeHtml(t.id) +
             '" data-have="' + have + '" min="0" max="' + have +
             '" step="1" placeholder="0"' + (have ? "" : " disabled") +
             " /></div>";
    }).join("");

    el.stockNote.value = "";
    setFieldError(null, "stock-qty-error", "");

    el.stockModal.classList.add("is-open");
    document.addEventListener("keydown", onStockKeydown);
    scrollLockedAt = window.scrollY;
    document.body.style.overflow = "hidden";
    var first = el.stockLines.querySelector(".stock-qty:not([disabled])");
    (first || el.stockSave).focus();
  }

  function closeStockModal() {
    el.stockModal.classList.remove("is-open");
    document.removeEventListener("keydown", onStockKeydown);
    document.body.style.overflow = "";
    if (scrollLockedAt !== null) { window.scrollTo(0, scrollLockedAt); scrollLockedAt = null; }
    if (returnFocusTo && typeof returnFocusTo.focus === "function") returnFocusTo.focus();
    returnFocusTo = null;
  }

  function onStockKeydown(e) {
    if (e.key === "Escape") { e.stopPropagation(); closeStockModal(); }
  }

  // One movement, ready to write.
  function movementRow(kind, awardTypeId, quantity, note) {
    return {
      kind: kind,
      state_name: stockCtx.state,
      division_name: stockCtx.division || null,
      district_name: stockCtx.district,
      award_type_id: awardTypeId,
      quantity: quantity,
      occurred_on: stockCtx.occurredOn,
      note: [note, el.stockNote.value.trim()].filter(Boolean).join(" \u00b7 ") || null,
      recorded_by: (signedInUser() || {}).name || myEmail(),
      recorded_email: myEmail() || null
    };
  }

  /* What the district holds at the end of a month - or, for the empty month
     key, what it carried into the year. */
  function balanceOn(district, fy, monthKey, ids) {
    var rows = stockRows(fy, allRequisitions, stockMovements,
                         [{ state: "", division: "", district: district, pm: "" }], ids);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].monthKey === monthKey) return rows[i].balance;
    }
    return {};
  }

  /* What the months from here on would look like if these movements were
     recorded. Checking only the month being edited is not enough: the number
     that goes wrong is not always the one being typed. */
  function wouldGoNegative(district, fy, fromKey, movements) {
    var pretend = stockMovements.concat(movements.map(function (m) {
      return { kind: m.kind, district_name: district,
               award_type_id: m.award_type_id, quantity: m.quantity,
               occurred_on: m.occurred_on };
    }));

    var place = [{ state: "", division: "", district: district, pm: "" }];
    var rows = stockRows(fy, allRequisitions, pretend, place);
    // The same sheet without these changes: a balance that was already below nothing
    // is not something the changes did, so only a balance they make WORSE is refused.
    // (Verified awards count as used even where no stock has been entered yet, so a
    // delivery must still be savable in a district that is already short.)
    var before = stockRows(fy, allRequisitions, stockMovements, place);

    for (var i = 0; i < rows.length; i++) {
      // The carry-forward row counts only when the figure being set is the
      // carry-forward itself; otherwise start at the month being edited.
      var key = rows[i].monthKey;
      if (fromKey ? (!key || key < fromKey) : false) continue;

      var balance = rows[i].balance;
      var was = (before[i] && before[i].monthKey === key) ? before[i].balance : {};
      var ids = Object.keys(balance);
      for (var j = 0; j < ids.length; j++) {
        if (balance[ids[j]] < 0 && balance[ids[j]] < (was[ids[j]] || 0)) {
          return { month: key ? monthLabelOf(key) : "the carry forward",
                   award_type_id: Number(ids[j]), short: -balance[ids[j]] };
        }
      }
    }
    return null;
  }

  function saveStock() {
    if (!stockCtx) {
      setFieldError(null, "stock-qty-error",
        "Open this from the row you are recording against.");
      return;
    }

    var rows = [];
    var fault = "";

    var nameOf = function (id) {
      var t = allTypes().filter(function (a) { return Number(a.id) === Number(id); })[0];
      return (t && typeLabel(t)) || "that award";
    };

    Array.prototype.forEach.call(el.stockLines.querySelectorAll(".stock-qty"),
      function (input) {
        var raw = String(input.value || "").trim();
        if (!raw) return;

        var n = Number(raw);
        var have = Number(input.getAttribute("data-have")) || 0;
        var id = Number(input.getAttribute("data-type"));

        if (!Number.isInteger(n) || n < 1) {
          if (!fault) fault = "Quantities are whole numbers of 1 or more.";
          return;
        }
        if (n > have) {
          if (!fault) {
            fault = stockCtx.district + " is holding " + have.toLocaleString() +
                    " " + nameOf(id) + " in " + monthLabelOf(stockCtx.month) +
                    ", so it cannot give out " + n.toLocaleString() + ".";
          }
          return;
        }
        rows.push(movementRow("utilised", id, n, null));
      });

    if (fault) { setFieldError(null, "stock-qty-error", fault); return; }
    if (!rows.length) {
      setFieldError(null, "stock-qty-error", "Enter at least one quantity.");
      return;
    }
    setFieldError(null, "stock-qty-error", "");

    // No correction may leave a later month holding less than nothing.
    var trouble = wouldGoNegative(stockCtx.district, stockCtx.fy, stockCtx.month, rows);
    if (trouble) {
      var short = allTypes().filter(function (a) {
        return Number(a.id) === trouble.award_type_id;
      })[0] || {};
      setFieldError(null, "stock-qty-error",
        "That would leave " + stockCtx.district + " holding " + trouble.short +
        " fewer " + (short.name || "of that award") + " than nothing by " +
        trouble.month + ". Something later has already been " +
        "recorded against this stock.");
      return;
    }

    el.stockSave.disabled = true;
    db.from("award_stock_movements").insert(rows).select("id")
      .then(function (res) {
        el.stockSave.disabled = false;
        if (res.error) {
          var msg = res.error.message || "";
          setFieldError(null, "stock-qty-error",
            /kind_check|quantity_sane/i.test(msg)
              ? "Figures typed by hand need sql/award-stock-manual.sql run in " +
                "the Supabase SQL editor first."
              : "Could not save: " + msg);
          reportError("save stock", res.error);
          return;
        }
        var where = stockCtx.district;
        closeStockModal();
        showListBanner("Utilisation recorded for " + where + ".");
        loadStock(function () { stockShown = true; renderStock(); });
      })
      .catch(function (err) {
        el.stockSave.disabled = false;
        setFieldError(null, "stock-qty-error", "Could not save: " + messageOf(err));
      });
  }

  function sumOf(map) {
    return Object.keys(map).reduce(function (n, id) { return n + (map[id] || 0); }, 0);
  }

  // ----------------------------------------------------------------- errors

  function messageOf(err) {
    if (!err) return "unknown error";
    return err.message || String(err);
  }

  // A failure on the very first calls usually means the URL/key are wrong or
  // schema.sql hasn't been run, so point at that rather than just logging.
  function reportError(what, err) {
    var message = messageOf(err);
    console.error("[award-management] Failed to " + what + ":", err);

    if (el.setupBanner.hidden) {
      /* A refusal is not a failure to connect. Saying "could not reach the
         database, check your Project URL" when the database answered - and
         said no - sends whoever reads it to the wrong place entirely. */
      var refused = /violates|constraint|duplicate key|permission denied|row-level security/i
        .test(message);
      var missingTable = !refused && /schema cache|does not exist/i.test(message);
      showSetupBanner(
        "Failed to " + escapeHtml(what) + ": <code>" + escapeHtml(message) +
        "</code>. " + (missingTable
          // The old states and districts tables were dropped on purpose; this
          // page does not use them. Something in the database still does -
          // a row-level security policy or a trigger on requisitions is the
          // usual culprit, since neither shows up until you write.
          ? "This page does not read those tables. Something in the database " +
            "still refers to them — run " +
            "<code>sql/award-management-setup.sql</code> " +
            "in the Supabase SQL Editor to find what."
          : refused
            ? "The database refused it. Nothing was saved, and nothing is " +
              "broken - this is a rule in the database disagreeing with what " +
              "the page sent. The migrations in <code>sql/</code> are where " +
              "those rules are set."
            : "Check that the config block at the top of <code>award.js</code> " +
              "holds the right Project URL and publishable key."),
        missingTable ? "Something in the database is missing."
          : refused ? "The database would not accept that."
          : "Could not reach the database."
      );
    }
  }

  // The shell decides when this page exists; it calls mount() after the
  // fragment is in the DOM.
  window.AwardManagement = { mount: mount };
})();
