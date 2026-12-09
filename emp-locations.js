/* =====================================================================
   emp-locations.js - the Locations tab on the Employees page
   ---------------------------------------------------------------------
   One list of where OLF works: State > Division > District > Block.
   It lives in the Field Team Review System's Supabase tables (states,
   districts, blocks) - the same rows Field Review, its targets and its
   uploads already match against - so there is still only one list. This
   tab is now the place to look after it; Field Review only reads it.

   Everyone who opens the Employees page can see the list and who covers
   each block. Only IT Admin can add, rename or delete:
     - a new name that is 90% or more like an existing one asks first,
       and an exact duplicate (ignoring case, spaces and punctuation) is
       refused;
     - a rename also changes every Employees record that holds the old
       name, and the Field Review records that are matched by it, so
       nothing is left pointing at a name that no longer exists;
     - a delete is refused while anyone on the Employees page still
       holds the name.

   Who covers a block: someone who lists the block, or someone who lists
   its district and no blocks at all (they see the whole district).

   Classic script, loaded after pos-supabase.js (window.posSupabase) and
   started by app.js's initEmployeesPage() through EmpLocations.init().
   Uses window.notify / showAppAlert / showAppConfirm, olfGetEmployees,
   olfIsItAdmin and olfPatchEmployees, all from app.js.
   ===================================================================== */
(function () {
    "use strict";
    if (window.EmpLocations) return;

    var SIMILAR_AT = 0.9;          // warn at 90% alike or more
    var FRESH_MS   = 60 * 1000;    // re-read the lists after a minute

    var S = {
        states: [], districts: [], blocks: [], emps: [],
        at: 0, loading: null, error: "",
        q: "", state: "", district: "", noPO: false
    };

    /* ---------------- small helpers ---------------- */
    function db() { return window.posSupabase; }
    function isIT() { return !!(window.olfIsItAdmin && window.olfIsItAdmin()); }
    function $(id) { return document.getElementById(id); }
    function esc(v) {
        return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    function tidy(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
    function norm(s) { return tidy(s).toLowerCase(); }                       // names, as Field Review compares districts
    function blockKey(s) { return String(s == null ? "" : s).toUpperCase().replace(/\s+/g, ""); } // Field Review's normBlock
    function squash(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]/g, ""); }
    function splitMulti(v) {
        return String(v == null ? "" : v).split(/[;\r\n]/).map(tidy).filter(Boolean);
    }
    function uniq(list) {
        var seen = {}, out = [];
        list.forEach(function (x) { var k = norm(x); if (k && !seen[k]) { seen[k] = 1; out.push(x); } });
        return out;
    }
    function isActive(e) {
        var s = norm((e || {})["Status"] || (e || {})["Employee status"] || (e || {}).status || (e || {})["Employee Status"]);
        return ["inactive", "disabled", "resigned", "left", "terminated"].indexOf(s) < 0;
    }
    function roleOf(e) {
        var d = norm((e || {}).Dept).replace(/\s*[-–]\s*/g, " ");
        if (d.indexOf("program implementation") !== 0) return "";
        if (/ coo$/.test(d)) return "COO";
        if (/ div$/.test(d)) return "DM";
        if (/ pm$/.test(d)) return "PM";
        return d === "program implementation" ? "PO" : "";
    }
    function byName(a, b) { return String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: "base" }); }
    function icon(name) {
        var P = {
            edit:  '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
            trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
            pin:   '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'
        };
        return '<svg class="emp-i" viewBox="0 0 24 24" aria-hidden="true">' + P[name] + "</svg>";
    }

    /* similarity: 1 - edit distance / longer length, on letters and digits only */
    function lev(a, b) {
        var m = a.length, n = b.length, i, j, prev, cur;
        if (!m) return n; if (!n) return m;
        prev = []; for (j = 0; j <= n; j++) prev[j] = j;
        for (i = 1; i <= m; i++) {
            cur = [i];
            for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = cur;
        }
        return prev[n];
    }
    function similarity(a, b) {
        var x = squash(a), y = squash(b);
        if (!x && !y) return 1;
        return 1 - lev(x, y) / Math.max(x.length, y.length);
    }
    function blockCode(s) { var m = String(s || "").match(/^\s*(\d{4,})/); return m ? m[1] : ""; }
    function blockWord(s) { return String(s || "").replace(/^\s*\d+\s*-?\s*/, ""); }

    /* ---------------- data ---------------- */
    async function fetchAll(table, cols) {
        var out = [], from = 0, size = 1000;
        for (;;) {
            var res = await db().from(table).select(cols).range(from, from + size - 1);
            if (res.error) throw res.error;
            out = out.concat(res.data || []);
            if (!res.data || res.data.length < size) return out;
            from += size;
        }
    }

    async function load(force) {
        if (!force && S.at && Date.now() - S.at < FRESH_MS) return;
        if (S.loading) return S.loading;
        S.loading = (async function () {
            try {
                if (!db()) throw new Error("The Field Review database connection (pos-supabase.js) is not loaded.");
                var r = await Promise.all([
                    fetchAll("states", "id,name"),
                    fetchAll("districts", "id,name,state_id,division"),
                    fetchAll("blocks", "id,name,district_id"),
                    window.olfGetEmployees ? window.olfGetEmployees() : Promise.resolve([])
                ]);
                S.states = r[0]; S.districts = r[1]; S.blocks = r[2];
                S.emps = (r[3] || []).map(function (e) {
                    var ds = splitMulti(e.District), bs = splitMulti(e.Block);
                    return {
                        id: String(e.id || "").trim(), name: tidy(e.Name) || e.id, role: roleOf(e), dept: tidy(e.Dept),
                        active: isActive(e), raw: e,
                        states: splitMulti(e.State), divisions: splitMulti(e.Division), districts: ds, blocks: bs,
                        dKeys: ds.map(norm), bKeys: bs.map(blockKey)
                    };
                });
                S.at = Date.now(); S.error = "";
            } catch (err) {
                console.error("Locations: load failed", err);
                S.error = (err && err.message) || "Could not load the locations.";
            } finally {
                S.loading = null;
            }
        })();
        return S.loading;
    }

    function stateById(id) { return S.states.filter(function (s) { return s.id === id; })[0] || null; }
    function districtById(id) { return S.districts.filter(function (d) { return d.id === id; })[0] || null; }
    function blockById(id) { return S.blocks.filter(function (b) { return b.id === id; })[0] || null; }
    function districtsOf(stateId) { return S.districts.filter(function (d) { return d.state_id === stateId; }).sort(byName); }
    function blocksOf(districtId) { return S.blocks.filter(function (b) { return b.district_id === districtId; }).sort(byName); }
    function divisionsOf(stateId) {
        return uniq(districtsOf(stateId).map(function (d) { return tidy(d.division); }).filter(Boolean))
            .sort(function (a, b) { return a.localeCompare(b); });
    }

    /* who sees a block / a district (active people only) */
    function peopleForBlock(b, d) {
        var bk = blockKey(b.name), dk = norm(d ? d.name : "");
        return S.emps.filter(function (p) {
            if (!p.active) return false;
            if (p.bKeys.length) return p.bKeys.indexOf(bk) >= 0;
            return !!dk && p.dKeys.indexOf(dk) >= 0;
        });
    }
    function peopleForDistrict(d) {
        var dk = norm(d.name);
        return S.emps.filter(function (p) { return p.active && p.dKeys.indexOf(dk) >= 0; });
    }
    /* anyone, active or not, who holds the name - a delete must not orphan them */
    function holders(field, name) {
        var k = field === "Block" ? blockKey(name) : norm(name);
        return S.emps.filter(function (p) {
            var list = field === "State" ? p.states : field === "Division" ? p.divisions : field === "District" ? p.districts : p.blocks;
            return list.some(function (x) { return (field === "Block" ? blockKey(x) : norm(x)) === k; });
        });
    }
    function personLine(p, wholeDistrict) {
        return p.name + " · " + (p.role || p.dept || "—") + (wholeDistrict ? " (whole district)" : "") + (p.active ? "" : " · Inactive");
    }

    /* ---------------- rows ---------------- */
    function buildRows() {
        var rows = [];
        var states = S.states.slice().sort(byName);
        var stray = S.districts.filter(function (d) { return !stateById(d.state_id); });
        if (stray.length) states.push({ id: null, name: "(no state)" });
        states.forEach(function (st) {
            var ds = st.id === null ? stray.sort(byName) : districtsOf(st.id);
            if (!ds.length) { rows.push({ state: st, district: null, block: null }); return; }
            ds.forEach(function (d) {
                var bs = blocksOf(d.id);
                if (!bs.length) { rows.push({ state: st, district: d, block: null }); return; }
                bs.forEach(function (b) { rows.push({ state: st, district: d, block: b }); });
            });
        });
        rows.forEach(function (r) {
            if (r.block) r.people = peopleForBlock(r.block, r.district);
            else if (r.district) r.people = peopleForDistrict(r.district);
            else r.people = [];
            r.hasPO = r.people.some(function (p) { return p.role === "PO"; });
        });
        return rows;
    }

    function filtered(rows) {
        var q = norm(S.q);
        return rows.filter(function (r) {
            if (S.state && String(r.state.id) !== S.state) return false;
            if (S.district && (!r.district || String(r.district.id) !== S.district)) return false;
            if (S.noPO && (!r.block || r.hasPO)) return false;
            if (q) {
                var hay = norm([r.state.name, r.district && r.district.division, r.district && r.district.name, r.block && r.block.name].join(" | "));
                if (hay.indexOf(q) < 0) return false;
            }
            return true;
        });
    }

    /* ---------------- render ---------------- */
    function fillFilters() {
        var ss = $("locStateFilter"), dsel = $("locDistrictFilter");
        if (!ss || !dsel) return;
        ss.innerHTML = '<option value="">All states</option>' + S.states.slice().sort(byName).map(function (s) {
            return '<option value="' + s.id + '"' + (String(s.id) === S.state ? " selected" : "") + ">" + esc(s.name) + "</option>";
        }).join("");
        if (S.state && !stateById(Number(S.state))) S.state = "";
        var ds = S.state ? districtsOf(Number(S.state)) : S.districts.slice().sort(byName);
        if (S.district && !ds.some(function (d) { return String(d.id) === S.district; })) S.district = "";
        dsel.innerHTML = '<option value="">All districts</option>' + ds.map(function (d) {
            return '<option value="' + d.id + '"' + (String(d.id) === S.district ? " selected" : "") + ">" + esc(d.name) + "</option>";
        }).join("");
    }

    function render() {
        var tbody = $("locTbody");
        if (!tbody) return;
        var it = isIT();
        var page = document.querySelector(".employees-page");
        if (page) page.classList.toggle("loc-can-edit", it);
        var bar = $("locAdminBtns"); if (bar) bar.hidden = !it;

        if (S.error) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><span class="emp-empty-title">Could not load the locations</span>' + esc(S.error) + "</td></tr>";
            setMeta("Not loaded");
            return;
        }
        fillFilters();
        var all = buildRows(), rows = filtered(all);
        var nobody = all.filter(function (r) { return r.block && !r.people.length; }).length;
        var noPO = all.filter(function (r) { return r.block && !r.hasPO; }).length;
        setMeta(S.states.length + " states · " + S.districts.length + " districts · " + S.blocks.length + " blocks" +
                (rows.length !== all.length ? " · showing " + rows.length : ""));
        var note = $("locNote");
        if (note) {
            note.innerHTML = (nobody ? '<span class="loc-nobody">' + nobody + " block" + (nobody === 1 ? "" : "s") + " covered by nobody</span> " : "") +
                '<span class="loc-hint">' + noPO + " block" + (noPO === 1 ? " has" : "s have") + " no PO. A person with a district and no blocks sees the whole district." +
                (it ? " Click a state or district name to rename it." : "") + "</span>";
        }

        if (!rows.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-icon">' + icon("pin") + '</div><span class="emp-empty-title">Nothing matches</span>Try another search or filter.</td></tr>';
            return;
        }
        var lastState = null, lastDistrict = null;
        tbody.innerHTML = rows.map(function (r) {
            var newState = r.state !== lastState, newDistrict = r.district !== lastDistrict || newState;
            lastState = r.state; lastDistrict = r.district;
            var st = r.state.id === null ? '<span class="loc-muted">(no state)</span>'
                : (it ? '<button type="button" class="loc-name" data-act="edit-state" data-id="' + r.state.id + '" title="Rename state">' + esc(r.state.name) + icon("edit") + "</button>" : esc(r.state.name));
            var dv = r.district ? (esc(r.district.division) || '<span class="loc-muted">no division</span>') : "";
            var dt = !r.district ? '<span class="loc-muted">no districts yet</span>'
                : (it ? '<button type="button" class="loc-name" data-act="edit-district" data-id="' + r.district.id + '" title="Rename district or change its division">' + esc(r.district.name) + icon("edit") + "</button>" : esc(r.district.name));
            var bl = r.block ? esc(r.block.name) : (r.district ? '<span class="loc-muted">no blocks yet</span>' : "");
            var ppl;
            if (!r.block && !r.district) ppl = "";
            else if (!r.people.length) ppl = '<span class="loc-nobody">Nobody</span>';
            else ppl = '<button type="button" class="badge-multi loc-people" data-act="people" data-key="' + (r.block ? "b" + r.block.id : "d" + r.district.id) + '">' +
                r.people.length + (r.people.length === 1 ? " person" : " people") + "</button>";
            if (r.block && r.people.length && !r.hasPO) ppl += '<span class="loc-nopo" title="No PO covers this block">No PO</span>';
            var act = "";
            if (it) {
                if (r.block) act = '<button class="btn-edit" data-act="edit-block" data-id="' + r.block.id + '" title="Rename block" aria-label="Rename block">' + icon("edit") + "</button>" +
                                   '<button class="btn-delete" data-act="del-block" data-id="' + r.block.id + '" title="Delete block" aria-label="Delete block">' + icon("trash") + "</button>";
                else if (r.district) act = '<button class="loc-row-add" data-act="add-block" data-id="' + r.district.id + '" title="Add a block to ' + esc(r.district.name) + '">+ Block</button>' +
                                           '<button class="btn-delete" data-act="del-district" data-id="' + r.district.id + '" title="Delete district" aria-label="Delete district">' + icon("trash") + "</button>";
                else if (r.state.id !== null) act = '<button class="btn-delete" data-act="del-state" data-id="' + r.state.id + '" title="Delete state" aria-label="Delete state">' + icon("trash") + "</button>";
            }
            return "<tr" + (newDistrict ? ' class="loc-group"' : "") + ">" +
                '<td class="' + (newState ? "" : "loc-rep") + '">' + st + "</td>" +
                '<td class="' + (newDistrict ? "" : "loc-rep") + '">' + dv + "</td>" +
                '<td class="' + (newDistrict ? "" : "loc-rep") + '">' + dt + "</td>" +
                "<td>" + bl + "</td>" +
                '<td class="loc-ppl">' + ppl + "</td>" +
                '<td class="col-actions loc-col-actions">' + act + "</td></tr>";
        }).join("");
    }

    function setMeta(t) { var m = $("locMeta"); if (m) m.textContent = t; }

    async function show(force) {
        var tbody = $("locTbody");
        if (tbody && (!S.at || force)) tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><span class="emp-spin" aria-hidden="true"></span>Loading…</td></tr>';
        await load(force);
        render();
    }

    /* ---------------- tabs ---------------- */
    function setTab(tab) {
        var page = document.querySelector(".employees-page");
        if (!page) return;
        var loc = tab === "locations";
        page.classList.toggle("is-loc", loc);
        document.querySelectorAll("[data-emp-tab]").forEach(function (b) {
            var on = b.dataset.empTab === tab;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
        });
        var sub = page.querySelector(".pg-hero-sub");
        if (sub) {
            if (!sub.dataset.peopleText) sub.dataset.peopleText = sub.textContent;
            sub.textContent = loc ? "States, districts and blocks OLF works in, and who covers each one." : sub.dataset.peopleText;
        }
        if (loc) show(false);
    }

    /* ---------------- the add / edit window ---------------- */
    var M = { onSave: null, onDelete: null, busy: false };

    function openModal(o) {
        $("locModalTitle").textContent = o.title;
        $("locModalBody").innerHTML = o.body;
        $("locModalSave").textContent = o.saveText || "Save";
        var del = $("locModalDelete");
        del.hidden = !o.onDelete;
        M.onSave = o.onSave; M.onDelete = o.onDelete || null; M.busy = false;
        $("locModalSave").disabled = false;
        $("locModal").classList.add("open");
        if (o.onOpen) o.onOpen();
        var first = $("locModalBody").querySelector("input:not([hidden]), select");
        if (first && first.tagName === "INPUT") setTimeout(function () { first.focus(); }, 30);
    }
    function closeModal() { var m = $("locModal"); if (m) m.classList.remove("open"); M.onSave = M.onDelete = null; }
    async function runModal(fn) {
        if (!fn || M.busy) return;
        M.busy = true; $("locModalSave").disabled = true;
        try {
            var keepOpen = await fn();
            if (keepOpen !== true) closeModal();
        } catch (err) {
            console.error("Locations:", err);
            window.notify(friendly(err), "error");
        } finally {
            M.busy = false; var s = $("locModalSave"); if (s) s.disabled = false;
        }
    }
    function friendly(err) {
        if (!err) return "Something went wrong.";
        if (err.code === "23505") return "That name already exists.";
        if (err.code === "23503") return "Can't delete it - something still points to it.";
        return err.message || String(err);
    }
    function val(id) { var el = $(id); return el ? tidy(el.value) : ""; }

    function stateOptions(sel) {
        return S.states.slice().sort(byName).map(function (s) {
            return '<option value="' + s.id + '"' + (s.id === sel ? " selected" : "") + ">" + esc(s.name) + "</option>";
        }).join("");
    }
    function districtOptions(stateId, sel) {
        return districtsOf(stateId).map(function (d) {
            return '<option value="' + d.id + '"' + (d.id === sel ? " selected" : "") + ">" + esc(d.name) + "</option>";
        }).join("");
    }
    function divisionField(stateId, current) {
        var list = divisionsOf(stateId);
        if (current && list.map(norm).indexOf(norm(current)) < 0) list.unshift(current);
        var opts = list.map(function (v) { return '<option value="' + esc(v) + '"' + (norm(v) === norm(current) ? " selected" : "") + ">" + esc(v) + "</option>"; }).join("");
        return '<select id="locDivSel">' + opts + '<option value="__new"' + (!list.length ? " selected" : "") + ">+ New division…</option></select>" +
               '<input id="locDivNew" type="text" placeholder="New division name"' + (list.length ? " hidden" : "") + ' style="margin-top:8px">';
    }
    function wireDivision(stateSelId) {
        var sel = $("locDivSel"), inp = $("locDivNew");
        function sync() { if (sel && inp) inp.hidden = sel.value !== "__new"; }
        if (sel) sel.addEventListener("change", function () { sync(); if (!inp.hidden) inp.focus(); });
        if (stateSelId) {
            $(stateSelId).addEventListener("change", function () {
                $("locDivWrap").innerHTML = divisionField(Number(this.value), "");
                wireDivision(null);
            });
        }
        sync();
    }
    function chosenDivision() {
        var sel = $("locDivSel");
        if (!sel) return "";
        return sel.value === "__new" ? val("locDivNew") : tidy(sel.value);
    }

    /* Names that are the same or nearly the same as `name`.
       Returns { same: "existing name" | null, near: ["Name - 93% alike", ...] } */
    function lookAlikes(kind, name, o) {
        o = o || {};
        var pool, label;
        if (kind === "state") { pool = S.states; label = function (x) { return x.name; }; }
        else if (kind === "district") {
            pool = S.districts;
            label = function (x) { var s = stateById(x.state_id); return x.name + (s ? " (" + s.name + ")" : ""); };
        } else if (kind === "division") {
            pool = divisionsOf(o.stateId).map(function (v) { return { id: v, name: v }; });
            label = function (x) { return x.name; };
        } else {
            pool = S.blocks;
            label = function (x) { var d = districtById(x.district_id); return x.name + (d ? " (" + d.name + ")" : ""); };
        }
        var same = null, near = [], key = squash(name), code = kind === "block" ? blockCode(name) : "";
        pool.forEach(function (x) {
            if (o.excludeId != null && x.id === o.excludeId) return;
            if (squash(x.name) === key) { same = same || label(x); return; }
            var s = similarity(name, x.name);
            // the same block word inside one district ("272710-SHIRUR" vs "272712-SHIRUR")
            if (kind === "block" && x.district_id === o.districtId) s = Math.max(s, similarity(blockWord(name), blockWord(x.name)));
            if (s >= SIMILAR_AT) near.push({ t: label(x) + " - " + Math.round(s * 100) + "% alike", s: s });
            else if (code && blockCode(x.name) === code) near.push({ t: label(x) + " - same block code " + code, s: 0.89 });
        });
        near.sort(function (a, b) { return b.s - a.s; });
        return { same: same, near: near.map(function (n) { return n.t; }) };
    }

    /* true = go ahead */
    async function checkName(kind, name, o, verb) {
        var noun = kind === "block" ? "block" : kind;
        var r = lookAlikes(kind, name, o);
        if (r.same) {
            await window.showAppAlert({ title: "Already in the list", type: "error",
                message: "\"" + name + "\" is already there as \"" + r.same + "\" (capitals, spaces and punctuation are ignored)." });
            return false;
        }
        if (!r.near.length) return true;
        return window.showAppConfirm({
            title: "A similar " + noun + " already exists", type: "warning",
            message: "\"" + name + "\" looks like " + (r.near.length === 1 ? "this one" : "these") + ". If it is the same place, go back and use the existing name.",
            list: r.near.slice(0, 8), confirmText: verb + " anyway", cancelText: "Go back"
        });
    }

    /* ---------------- add ---------------- */
    function addState(onAdded) {
        openModal({
            title: "Add State", saveText: "Add State",
            body: '<div class="form-group"><label>State name <span class="req">*</span></label><input id="locName" type="text" placeholder="e.g. Maharashtra"></div>',
            onSave: async function () {
                var name = val("locName");
                if (!name) { window.notify("Write the state's name.", "warning"); return true; }
                if (!(await checkName("state", name, {}, "Add"))) return true;
                var res = await db().from("states").insert({ name: name });
                if (res.error) throw res.error;
                window.notify("State \"" + name + "\" added.", "success");
                await show(true);
                if (onAdded) onAdded(name);
            }
        });
    }

    function addDistrict(stateId, onAdded) {
        if (!S.states.length) { window.notify("Add a state first.", "warning"); return; }
        stateId = stateId || (S.state ? Number(S.state) : S.states.slice().sort(byName)[0].id);
        openModal({
            title: "Add District", saveText: "Add District",
            body: '<div class="form-row"><div class="form-group"><label>State <span class="req">*</span></label><select id="locState">' + stateOptions(stateId) + "</select></div>" +
                  '<div class="form-group"><label>Division <span class="req">*</span></label><div id="locDivWrap">' + divisionField(stateId, "") + "</div></div></div>" +
                  '<div class="form-group"><label>District name <span class="req">*</span></label><input id="locName" type="text" placeholder="e.g. Parbhani">' +
                  '<div class="field-hint">Field Review\'s target and academic-plan files must use this exact spelling.</div></div>',
            onOpen: function () { wireDivision("locState"); },
            onSave: async function () {
                var sid = Number($("locState").value), name = val("locName"), division = chosenDivision();
                if (!sid) { window.notify("Pick a state.", "warning"); return true; }
                if (!division) { window.notify("Pick or write the division.", "warning"); return true; }
                if (!name) { window.notify("Write the district's name.", "warning"); return true; }
                if ($("locDivSel").value === "__new" && !(await checkName("division", division, { stateId: sid }, "Use"))) return true;
                if (!(await checkName("district", name, {}, "Add"))) return true;
                var res = await db().from("districts").insert({ name: name, state_id: sid, division: division });
                if (res.error) throw res.error;
                window.notify("District \"" + name + "\" added. Add its blocks next.", "success");
                await show(true);
                if (onAdded) { onAdded(name); return; }
                var made = S.districts.filter(function (x) { return x.state_id === sid && x.name === name; })[0];
                S.state = String(sid); S.district = made ? String(made.id) : ""; S.q = "";
                var q = $("locSearch"); if (q) q.value = "";
                render();
            }
        });
    }

    function addBlock(districtId, onAdded) {
        if (!S.districts.length) { window.notify("Add a district first.", "warning"); return; }
        var d0 = districtId ? districtById(districtId) : (S.district ? districtById(Number(S.district)) : null);
        if (!d0) {   // the list shows a single district (e.g. after a search): use that one
            var inView = uniq(filtered(buildRows()).filter(function (r) { return r.district; }).map(function (r) { return String(r.district.id); }));
            if (inView.length === 1) d0 = districtById(Number(inView[0]));
        }
        var sid = d0 ? d0.state_id : (S.state ? Number(S.state) : S.states.slice().sort(byName)[0].id);
        var did = d0 ? d0.id : (districtsOf(sid)[0] || {}).id;
        openModal({
            title: "Add Block", saveText: "Add Block",
            body: '<div class="form-row"><div class="form-group"><label>State <span class="req">*</span></label><select id="locState">' + stateOptions(sid) + "</select></div>" +
                  '<div class="form-group"><label>District <span class="req">*</span></label><select id="locDistrict">' + districtOptions(sid, did) + "</select></div></div>" +
                  '<div class="form-group"><label>Block name <span class="req">*</span></label><input id="locName" type="text" placeholder="e.g. 271701-GANGAKHED">' +
                  '<div class="field-hint">Write it exactly as Vinoba\'s Block Status Report does, code and name. Field Review finds each block\'s Vinoba data by this name.</div></div>',
            onOpen: function () {
                $("locState").addEventListener("change", function () { $("locDistrict").innerHTML = districtOptions(Number(this.value), null); });
            },
            onSave: async function () {
                var dId = Number($("locDistrict").value), name = val("locName");
                if (!dId) { window.notify("Pick a district - add one first if the state has none.", "warning"); return true; }
                if (!name) { window.notify("Write the block's name.", "warning"); return true; }
                if (!(await checkName("block", name, { districtId: dId }, "Add"))) return true;
                var res = await db().from("blocks").insert({ name: name, district_id: dId });
                if (res.error) throw res.error;
                window.notify("Block \"" + name + "\" added to " + (districtById(dId) || {}).name + ".", "success");
                await show(true);
                if (onAdded) onAdded(name, dId);
                // stay open with the same district picked: blocks are usually added several at a time
                var inp = $("locName"); if (inp) { inp.value = ""; inp.focus(); }
                return true;
            }
        });
    }

    /* ---------------- rename (with everything that points at the old name) ---------------- */
    function employeePatches(field, from, to) {
        var key = field === "Block" ? blockKey(from) : norm(from);
        var out = [];
        S.emps.forEach(function (p) {
            var list = splitMulti(p.raw[field]);
            var hit = list.some(function (x) { return (field === "Block" ? blockKey(x) : norm(x)) === key; });
            if (!hit) return;
            var next = uniq(list.map(function (x) { return (field === "Block" ? blockKey(x) : norm(x)) === key ? to : x; })).join("; ");
            var ch = {}; ch[field] = next;
            out.push({ id: p.id, name: p.name, before: p.raw, changed: ch });
        });
        return out;
    }

    /* Division of each person who holds one of these districts, worked out again from the list. */
    function divisionPatches(districtNames, divisionByDistrict) {
        var keys = districtNames.map(norm), out = [];
        S.emps.forEach(function (p) {
            if (!p.dKeys.some(function (k) { return keys.indexOf(k) >= 0; })) return;
            var divs = uniq(p.districts.map(function (n) {
                var k = norm(n);
                if (divisionByDistrict[k] != null) return divisionByDistrict[k];
                var d = S.districts.filter(function (x) { return norm(x.name) === k; })[0];
                return d ? tidy(d.division) : "";
            }).filter(Boolean)).join("; ");
            if (norm(divs) === norm(splitMulti(p.raw.Division).join("; "))) return;
            out.push({ id: p.id, name: p.name, before: p.raw, changed: { Division: divs } });
        });
        return out;
    }

    function mergePatches(a, b) {
        var by = {};
        a.concat(b).forEach(function (p) {
            if (!by[p.id]) by[p.id] = { id: p.id, name: p.name, before: p.before, changed: {} };
            Object.keys(p.changed).forEach(function (k) { by[p.id].changed[k] = p.changed[k]; });
        });
        return Object.keys(by).map(function (k) { return by[k]; });
    }

    function missingTable(err) { return err && (err.code === "42P01" || err.code === "PGRST205" || /does not exist|schema cache/i.test(err.message || "")); }

    /* Field Review rows that hold a district or block name in plain text. */
    async function renameInFieldReview(kind, from, to, problems) {
        // Assignments (read by Field Review until it reads the Employees page instead)
        var col = kind === "district" ? "assigned_districts" : "assigned_blocks";
        var cmp = kind === "district" ? norm : blockKey;
        try {
            var rows = await fetchAll("assignments", "id," + col);
            for (var i = 0; i < rows.length; i++) {
                var arr = rows[i][col] || [];
                if (!arr.some(function (x) { return cmp(x) === cmp(from); })) continue;
                var next = uniq(arr.map(function (x) { return cmp(x) === cmp(from) ? to : x; }));
                var upd = {}; upd[col] = next; upd.updated_at = new Date().toISOString();
                var r = await db().from("assignments").update(upd).eq("id", rows[i].id);
                if (r.error) problems.push("assignments " + rows[i].id + ": " + r.error.message);
            }
        } catch (err) { if (!missingTable(err)) problems.push("assignments: " + friendly(err)); }
        if (kind !== "district") return;

        // Target and plan tables, matched on the district name
        var tables = ["academic_targets", "district_targets", "g1_g2_g3_target_sheet", "qy_targets"];
        for (var t = 0; t < tables.length; t++) {
            var res = await db().from(tables[t]).update({ district: to }).eq("district", from);
            if (res.error && !missingTable(res.error)) problems.push(tables[t] + ": " + res.error.message);
        }
        // Completed exams: the key starts with the district name, so it moves with it
        try {
            var done = await db().from("academic_exam_done").select("exam_key,district").eq("district", from);
            if (done.error) throw done.error;
            var oldK = norm(from) + "|", newK = norm(to) + "|";
            for (var j = 0; j < (done.data || []).length; j++) {
                var row = done.data[j], key = String(row.exam_key || "");
                var nk = key.indexOf(oldK) === 0 ? newK + key.slice(oldK.length) : key;
                var u = await db().from("academic_exam_done").update({ district: to, exam_key: nk }).eq("exam_key", key);
                if (u.error) problems.push("academic_exam_done: " + u.error.message);
            }
        } catch (err) { if (!missingTable(err)) problems.push("academic_exam_done: " + friendly(err)); }
    }

    async function writeEmployees(patches) {
        if (!patches.length) return { done: [], failed: [] };
        if (!window.olfPatchEmployees) throw new Error("app.js is older than this tab - reload the page.");
        return window.olfPatchEmployees(patches, "locations-tab");
    }

    async function finish(what, empResult, problems) {
        await show(true);
        var failed = (empResult && empResult.failed) || [];
        if (problems.length || failed.length) {
            await window.showAppAlert({ title: what + " - some records were not updated", type: "warning",
                message: "The list itself is changed. These could not be updated; fix them by hand or ask Claude:",
                list: problems.concat(failed).slice(0, 15) });
        } else {
            var n = empResult ? empResult.done.length : 0;
            window.notify(what + (n ? " · " + n + " Employees record" + (n === 1 ? "" : "s") + " updated" : "") + ".", "success");
        }
    }

    function editState(id) {
        var st = stateById(id); if (!st) return;
        var users = holders("State", st.name), dcount = districtsOf(id).length;
        openModal({
            title: "Rename State", saveText: "Save",
            body: '<div class="form-group"><label>State name <span class="req">*</span></label><input id="locName" type="text" value="' + esc(st.name) + '">' +
                  '<div class="field-hint">' + dcount + " district" + (dcount === 1 ? "" : "s") + " · held by " + users.length + " Employees record" + (users.length === 1 ? "" : "s") + ". A rename changes those records too.</div></div>",
            onDelete: function () { closeModal(); deleteState(id); },
            onSave: async function () {
                var name = val("locName");
                if (!name) { window.notify("Write the state's name.", "warning"); return true; }
                if (name === st.name) return;
                if (!(await checkName("state", name, { excludeId: id }, "Rename"))) return true;
                var patches = employeePatches("State", st.name, name);
                if (!(await confirmRename("state", st.name, name, patches, []))) return true;
                var r = await db().from("states").update({ name: name }).eq("id", id);
                if (r.error) throw r.error;
                var er = await writeEmployees(patches);
                await finish("State renamed to \"" + name + "\"", er, []);
            }
        });
    }

    function editDistrict(id) {
        var d = districtById(id); if (!d) return;
        var users = holders("District", d.name), bcount = blocksOf(id).length, st = stateById(d.state_id);
        openModal({
            title: "Edit District", saveText: "Save",
            body: '<div class="form-row"><div class="form-group"><label>State</label><input type="text" value="' + esc(st ? st.name : "") + '" disabled></div>' +
                  '<div class="form-group"><label>Division <span class="req">*</span></label><div id="locDivWrap">' + divisionField(d.state_id, d.division) + "</div></div></div>" +
                  '<div class="form-group"><label>District name <span class="req">*</span></label><input id="locName" type="text" value="' + esc(d.name) + '">' +
                  '<div class="field-hint">' + bcount + " block" + (bcount === 1 ? "" : "s") + " · held by " + users.length + " Employees record" + (users.length === 1 ? "" : "s") +
                  ". A rename changes those records and Field Review's assignments, targets and completed exams too.</div></div>",
            onOpen: function () { wireDivision(null); },
            onDelete: function () { closeModal(); deleteDistrict(id); },
            onSave: async function () {
                var name = val("locName"), division = chosenDivision();
                if (!name) { window.notify("Write the district's name.", "warning"); return true; }
                if (!division) { window.notify("Pick or write the division.", "warning"); return true; }
                var renamed = name !== d.name, divChanged = norm(division) !== norm(d.division);
                if (!renamed && !divChanged) return;
                if (divChanged && $("locDivSel").value === "__new" && !(await checkName("division", division, { stateId: d.state_id }, "Use"))) return true;
                if (renamed && !(await checkName("district", name, { excludeId: id }, "Rename"))) return true;

                var patches = renamed ? employeePatches("District", d.name, name) : [];
                if (divChanged) {
                    // Each holder's Division is worked out again from the districts they hold
                    var map = {}; map[norm(d.name)] = division; map[norm(name)] = division;
                    patches = mergePatches(patches, divisionPatches([d.name], map));
                }
                var fr = renamed ? ["Field Review assignments, targets and completed exams that use \"" + d.name + "\""] : [];
                if (!(await confirmRename("district", d.name, name, patches, fr, divChanged ? division : null))) return true;

                var upd = {}; if (renamed) upd.name = name; if (divChanged) upd.division = division;
                var r = await db().from("districts").update(upd).eq("id", id);
                if (r.error) throw r.error;
                var problems = [];
                if (renamed) await renameInFieldReview("district", d.name, name, problems);
                var er = await writeEmployees(patches);
                await finish(renamed ? "District renamed to \"" + name + "\"" : "Division changed to \"" + division + "\"", er, problems);
            }
        });
    }

    function editBlock(id) {
        var b = blockById(id); if (!b) return;
        var d = districtById(b.district_id), users = holders("Block", b.name);
        openModal({
            title: "Rename Block", saveText: "Save",
            body: '<div class="form-group"><label>District</label><input type="text" value="' + esc(d ? d.name : "") + '" disabled></div>' +
                  '<div class="form-group"><label>Block name <span class="req">*</span></label><input id="locName" type="text" value="' + esc(b.name) + '">' +
                  '<div class="field-hint">Listed on ' + users.length + " Employees record" + (users.length === 1 ? "" : "s") +
                  ". Keep it exactly as Vinoba's Block Status Report writes it, or Field Review loses this block's data.</div></div>",
            onDelete: function () { closeModal(); deleteBlock(id); },
            onSave: async function () {
                var name = val("locName");
                if (!name) { window.notify("Write the block's name.", "warning"); return true; }
                if (name === b.name) return;
                if (!(await checkName("block", name, { excludeId: id, districtId: b.district_id }, "Rename"))) return true;
                var patches = employeePatches("Block", b.name, name);
                if (!(await confirmRename("block", b.name, name, patches, ["Field Review assignments that list \"" + b.name + "\""]))) return true;
                var r = await db().from("blocks").update({ name: name }).eq("id", id);
                if (r.error) throw r.error;
                var problems = [];
                await renameInFieldReview("block", b.name, name, problems);
                var er = await writeEmployees(patches);
                await finish("Block renamed to \"" + name + "\"", er, problems);
            }
        });
    }

    function confirmRename(kind, from, to, patches, extra, newDivision) {
        var lines = patches.map(function (p) {
            return p.name + " (" + p.id + ")" + (p.changed.Division != null && kind === "district" ? " - division too" : "");
        });
        var head = from !== to ? "\"" + from + "\" becomes \"" + to + "\"" : "Division becomes \"" + newDivision + "\"";
        if (from !== to && newDivision) head += ", division \"" + newDivision + "\"";
        return window.showAppConfirm({
            title: "Change this " + kind + "?", type: "warning",
            message: head + ".\n\n" + (patches.length ? patches.length + " Employees record" + (patches.length === 1 ? " changes" : "s change") + " with it" : "No Employees record holds it") +
                     (extra.length ? ", and " + extra.join(", ") : "") + ". Every change goes to the audit log.",
            list: lines.slice(0, 25).concat(lines.length > 25 ? ["…and " + (lines.length - 25) + " more"] : []),
            confirmText: "Change", cancelText: "Go back"
        });
    }

    /* ---------------- delete ---------------- */
    async function refuse(title, message, people) {
        await window.showAppAlert({ title: title, type: "error", message: message,
            list: people.slice(0, 20).map(function (p) { return personLine(p, false); }) });
    }

    async function deleteBlock(id) {
        var b = blockById(id); if (!b) return;
        var users = holders("Block", b.name);
        if (users.length) return refuse("Can't delete \"" + b.name + "\"", "It is still listed on these Employees records. Take it off them first.", users);
        var ok = await window.showAppConfirm({ title: "Delete block?", type: "error",
            message: "\"" + b.name + "\" will be removed from the list. Field Review will no longer show its Vinoba data under " + ((districtById(b.district_id) || {}).name || "its district") + ".",
            confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        var r = await db().from("blocks").delete().eq("id", id);
        if (r.error) { window.notify(friendly(r.error), "error"); return; }
        window.notify("Block deleted.", "success");
        show(true);
    }

    async function deleteDistrict(id) {
        var d = districtById(id); if (!d) return;
        var bs = blocksOf(id);
        if (bs.length) {
            await window.showAppAlert({ title: "Can't delete \"" + d.name + "\"", type: "error",
                message: "It still has " + bs.length + " block" + (bs.length === 1 ? "" : "s") + ". Delete them first." });
            return;
        }
        var users = holders("District", d.name);
        if (users.length) return refuse("Can't delete \"" + d.name + "\"", "It is still listed on these Employees records. Take it off them first.", users);
        var ok = await window.showAppConfirm({ title: "Delete district?", type: "error",
            message: "\"" + d.name + "\" will be removed from the list.", confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        var r = await db().from("districts").delete().eq("id", id);
        if (r.error) { window.notify(friendly(r.error), "error"); return; }
        if (S.district === String(id)) S.district = "";
        window.notify("District deleted.", "success");
        show(true);
    }

    async function deleteState(id) {
        var st = stateById(id); if (!st) return;
        var ds = districtsOf(id);
        if (ds.length) {
            await window.showAppAlert({ title: "Can't delete \"" + st.name + "\"", type: "error",
                message: "It still has " + ds.length + " district" + (ds.length === 1 ? "" : "s") + ". Delete them first." });
            return;
        }
        var users = holders("State", st.name);
        if (users.length) return refuse("Can't delete \"" + st.name + "\"", "It is still listed on these Employees records. Take it off them first.", users);
        var ok = await window.showAppConfirm({ title: "Delete state?", type: "error",
            message: "\"" + st.name + "\" will be removed from the list.", confirmText: "Delete", cancelText: "Cancel" });
        if (!ok) return;
        var r = await db().from("states").delete().eq("id", id);
        if (r.error) { window.notify(friendly(r.error), "error"); return; }
        if (S.state === String(id)) S.state = "";
        window.notify("State deleted.", "success");
        show(true);
    }

    /* ---------------- people pop-up ---------------- */
    function showPeople(key) {
        var rows = buildRows(), r = rows.filter(function (x) { return key[0] === "b" ? x.block && "b" + x.block.id === key : !x.block && x.district && "d" + x.district.id === key; })[0];
        if (!r && key[0] === "d") {
            var d = districtById(Number(key.slice(1)));
            if (d) r = { district: d, block: null, people: peopleForDistrict(d) };
        }
        if (!r) return;
        var order = { PO: 1, PM: 2, DM: 3, COO: 4 };
        var list = r.people.slice().sort(function (a, b) { return (order[a.role] || 9) - (order[b.role] || 9) || a.name.localeCompare(b.name); })
            .map(function (p) { return personLine(p, !!r.block && !p.bKeys.length); });
        window.showAppAlert({ title: r.block ? r.block.name : r.district.name, type: "info",
            message: (r.block ? (r.district ? r.district.name + " · " : "") : "District · ") + list.length + (list.length === 1 ? " person covers it." : " people cover it."),
            list: list });
    }

    /* ---------------- Excel ---------------- */
    function getXLSX() {
        if (window.XLSX) return Promise.resolve(window.XLSX);
        return new Promise(function (res, rej) {
            var s = document.createElement("script");
            s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
            s.onload = function () { res(window.XLSX); };
            s.onerror = function () { rej(new Error("Could not load the Excel library.")); };
            document.head.appendChild(s);
        });
    }
    async function download() {
        try {
            var XLSX = await getXLSX();
            var rows = filtered(buildRows());
            var aoa = [["State", "Division", "District", "Block", "People", "Has PO", "Who covers it"]];
            rows.forEach(function (r) {
                aoa.push([r.state.name, r.district ? r.district.division || "" : "", r.district ? r.district.name : "", r.block ? r.block.name : "",
                    r.people.length, r.block ? (r.hasPO ? "Yes" : "No") : "",
                    r.people.map(function (p) { return personLine(p, !!r.block && !p.bKeys.length); }).join("; ")]);
            });
            var ws = XLSX.utils.aoa_to_sheet(aoa);
            ws["!cols"] = [{ wch: 16 }, { wch: 22 }, { wch: 22 }, { wch: 30 }, { wch: 8 }, { wch: 8 }, { wch: 80 }];
            var wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Locations");
            XLSX.writeFile(wb, "OLF_Locations_" + new Date().toISOString().slice(0, 10) + ".xlsx");
        } catch (err) { window.notify(friendly(err), "error"); }
    }


    /* =====================================================================
       THE LOCATION PICKER in the Add / Edit Employee form
       ---------------------------------------------------------------------
       app.js puts an empty #empGeoPicker in the form with four hidden inputs
       (State, Division, District, Block) and calls mountPicker(). Places are
       ticked from the list above, never typed:
         - districts are offered for the ticked states; ticking a district
           ticks its state;
         - blocks are grouped under the ticked districts; leaving a
           district's blocks unticked means the whole district;
         - Division is worked out from the districts.
       A name already on the record that is not in the list is shown in red
       and has to be taken off (or added under Locations by IT Admin) before
       the record can be saved - see pickerProblems().
       ===================================================================== */
    var P = null;

    function pickerOrderDistricts(names) {
        var order = {}; S.states.slice().sort(byName).forEach(function (s, i) { order[s.id] = i; });
        return names.slice().sort(function (a, b) {
            var da = findDistrict(a), dbb = findDistrict(b);
            return ((da ? order[da.state_id] : 99) - (dbb ? order[dbb.state_id] : 99)) || a.localeCompare(b);
        });
    }
    function findState(n) { var k = norm(n); return S.states.filter(function (s) { return norm(s.name) === k; })[0] || null; }
    function findDistrict(n) { var k = norm(n); return S.districts.filter(function (d) { return norm(d.name) === k; })[0] || null; }
    function findBlock(n) { var k = blockKey(n); return S.blocks.filter(function (b) { return blockKey(b.name) === k; })[0] || null; }

    async function mountPicker(host, data) {
        if (!host) return;
        data = data || {};
        P = { host: host, sel: { State: [], District: [], Block: [] }, unknown: [], keepDivision: tidy(data.Division),
              hadDistricts: splitMulti(data.District).length > 0, dq: "", open: {}, ready: false };
        host.innerHTML = '<div class="geo-loading"><span class="emp-spin" aria-hidden="true"></span>Loading the list of places…</div>';
        await load(false);
        if (!P || P.host !== host) return;
        if (S.error) { host.innerHTML = '<div class="geo-warn">Could not load the list of places: ' + esc(S.error) + "</div>"; return; }
        // what the record holds now, in the list's own spelling
        splitMulti(data.State).forEach(function (n) { var s = findState(n); if (s) addSel("State", s.name); else P.unknown.push({ field: "State", name: n }); });
        splitMulti(data.District).forEach(function (n) { var d = findDistrict(n); if (d) addSel("District", d.name); else P.unknown.push({ field: "District", name: n }); });
        splitMulti(data.Block).forEach(function (n) { var b = findBlock(n); if (b) addSel("Block", b.name); else P.unknown.push({ field: "Block", name: n }); });
        // a district brings its state; a block brings its district
        P.sel.Block.forEach(function (n) { var b = findBlock(n), d = b && districtById(b.district_id); if (d) addSel("District", d.name); });
        P.sel.District.forEach(function (n) { var d = findDistrict(n), s = d && stateById(d.state_id); if (s) addSel("State", s.name); });
        P.ready = true;
        // groups start open for a handful of districts, closed for a big list
        if (P.sel.District.length <= 3) P.sel.District.forEach(function (n) { P.open[norm(n)] = true; });
        drawPicker();
        writeHidden();
    }

    function addSel(field, name) { if (P.sel[field].map(norm).indexOf(norm(name)) < 0) P.sel[field].push(name); }
    function dropSel(field, name) { P.sel[field] = P.sel[field].filter(function (x) { return norm(x) !== norm(name); }); }
    function hasSel(field, name) { return P.sel[field].map(norm).indexOf(norm(name)) >= 0; }

    function toggle(field, name) {
        if (field === "State") {
            if (hasSel("State", name)) {
                dropSel("State", name);
                var st = findState(name);
                P.sel.District.slice().forEach(function (dn) { var d = findDistrict(dn); if (d && st && d.state_id === st.id) toggleDistrictOff(dn); });
            } else addSel("State", name);
        } else if (field === "District") {
            if (hasSel("District", name)) toggleDistrictOff(name);
            else {
                addSel("District", name);
                var d = findDistrict(name), s = d && stateById(d.state_id);
                if (s) addSel("State", s.name);
                P.open[norm(name)] = P.sel.District.length <= 3;
            }
        } else {
            if (hasSel("Block", name)) dropSel("Block", name); else addSel("Block", name);
        }
        drawPicker(); writeHidden();
    }
    function toggleDistrictOff(name) {
        dropSel("District", name);
        var d = findDistrict(name);
        if (d) blocksOf(d.id).forEach(function (b) { dropSel("Block", b.name); });
    }

    function divisionNow() {
        // no district ticked: a record that never had one keeps its Division as it was; one whose districts were all taken off loses it
        if (!P.sel.District.length) return P.hadDistricts ? "" : P.keepDivision;
        return uniq(pickerOrderDistricts(P.sel.District).map(function (n) { var d = findDistrict(n); return d ? tidy(d.division) : ""; }).filter(Boolean)).join("; ");
    }

    function writeHidden() {
        if (!P || !P.ready) return;
        var states = S.states.slice().sort(byName).map(function (s) { return s.name; }).filter(function (n) { return hasSel("State", n); });
        var dists = pickerOrderDistricts(P.sel.District);
        var blocks = [];
        dists.forEach(function (dn) { var d = findDistrict(dn); if (d) blocksOf(d.id).forEach(function (b) { if (hasSel("Block", b.name)) blocks.push(b.name); }); });
        // names not in the list stay on the record until they are taken off (and block the save)
        function plus(field, list) { return list.concat(P.unknown.filter(function (u) { return u.field === field; }).map(function (u) { return u.name; })); }
        set("State", plus("State", states).join("; "));
        set("District", plus("District", dists).join("; "));
        set("Block", plus("Block", blocks).join("; "));
        set("Division", divisionNow());
        function set(k, v) { var el = document.getElementById("field__" + k); if (el) el.value = v; }
    }

    function chip(field, name, on, extra) {
        return '<button type="button" class="geo-chip' + (on ? " is-on" : "") + '" data-geo="' + field + '" data-v="' + esc(name) + '" aria-pressed="' + (on ? "true" : "false") + '">' +
            '<span class="geo-tick" aria-hidden="true"></span>' + esc(name) + (extra || "") + "</button>";
    }

    function drawPicker() {
        if (!P || !P.host) return;
        var it = isIT();
        var states = S.states.slice().sort(byName);
        var chosenStates = states.filter(function (s) { return hasSel("State", s.name); });
        var pool = (chosenStates.length ? chosenStates : states);
        var dq = norm(P.dq);
        var html = "";

        if (P.unknown.length) {
            html += '<div class="geo-warn"><b>Not in the list of places</b> - take these off, or ask IT Admin to add them under Locations:' +
                '<div class="geo-chips">' + P.unknown.map(function (u, i) {
                    return '<button type="button" class="geo-chip geo-chip--bad" data-geo-unknown="' + i + '" title="Take it off">' + esc(u.field) + ": " + esc(u.name) + ' <span aria-hidden="true">✕</span></button>';
                }).join("") + "</div></div>";
        }

        // State
        html += '<div class="geo-sec"><div class="geo-head"><span class="geo-title">State</span><span class="geo-count">' + chosenStates.length + " ticked</span>" +
            (it ? '<button type="button" class="geo-new" data-geo-new="state">+ New state</button>' : "") + "</div>" +
            '<div class="geo-chips">' + states.map(function (s) { return chip("State", s.name, hasSel("State", s.name)); }).join("") + "</div></div>";

        // District
        var dCount = P.sel.District.length;
        html += '<div class="geo-sec"><div class="geo-head"><span class="geo-title">District</span><span class="geo-count">' + dCount + " ticked</span>" +
            '<input type="text" class="geo-search" data-geo-search placeholder="Find a district…" value="' + esc(P.dq) + '">' +
            (it ? '<button type="button" class="geo-new" data-geo-new="district">+ New district</button>' : "") + "</div>" +
            '<div class="geo-scroll">' + pool.map(function (s) {
                var ds = districtsOf(s.id).filter(function (d) { return !dq || norm(d.name).indexOf(dq) >= 0 || hasSel("District", d.name); });
                if (!ds.length) return "";
                return (pool.length > 1 ? '<div class="geo-sub">' + esc(s.name) + "</div>" : "") +
                    '<div class="geo-chips">' + ds.map(function (d) { return chip("District", d.name, hasSel("District", d.name)); }).join("") + "</div>";
            }).join("") + "</div></div>";

        // Block, grouped by the ticked districts
        var dists = pickerOrderDistricts(P.sel.District).map(findDistrict).filter(Boolean);
        html += '<div class="geo-sec"><div class="geo-head"><span class="geo-title">Block</span><span class="geo-count">' + P.sel.Block.length + " ticked</span>" +
            (it && dists.length ? '<button type="button" class="geo-new" data-geo-new="block">+ New block</button>' : "") + "</div>";
        if (!dists.length) html += '<div class="geo-empty">Tick a district first.</div>';
        else html += dists.map(function (d) {
            var bs = blocksOf(d.id), n = bs.filter(function (b) { return hasSel("Block", b.name); }).length;
            var open = !!P.open[norm(d.name)];
            var status = !bs.length ? "no blocks in the list yet" : n === 0 ? "whole district" : n + " of " + bs.length;
            return '<div class="geo-group' + (open ? " is-open" : "") + '">' +
                '<div class="geo-group-head"><button type="button" class="geo-fold" data-geo-fold="' + esc(d.name) + '" aria-expanded="' + open + '">' +
                '<span class="geo-caret" aria-hidden="true"></span>' + esc(d.name) + '<span class="geo-status' + (n === 0 ? " is-whole" : "") + '">' + status + "</span></button>" +
                (bs.length ? '<button type="button" class="geo-mini" data-geo-all="' + esc(d.name) + '">All</button><button type="button" class="geo-mini" data-geo-none="' + esc(d.name) + '">None</button>' : "") +
                "</div>" + (open ? '<div class="geo-chips">' + bs.map(function (b) { return chip("Block", b.name, hasSel("Block", b.name)); }).join("") + "</div>" : "") + "</div>";
        }).join("");
        html += '<div class="geo-hint">Leave a district\'s blocks unticked when the person covers the whole district.</div></div>';

        // Division
        var dv = divisionNow();
        html += '<div class="geo-division"><span class="geo-title">Division</span><span class="geo-division-val">' + (dv ? esc(dv) : '<span class="loc-muted">—</span>') + "</span>" +
            '<span class="geo-hint">' + (P.sel.District.length ? "from the ticked districts" : "tick a district to fill this in") + "</span></div>";

        if (!it) html += '<div class="geo-hint">A place missing from the list? IT Admin adds it under Employees › Locations.</div>';

        var keepFocus = document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute("data-geo-search");
        P.host.innerHTML = html;
        if (keepFocus) { var sb = P.host.querySelector("[data-geo-search]"); if (sb) { sb.focus(); sb.setSelectionRange(sb.value.length, sb.value.length); } }
        if (!P.host.dataset.geoWired) { P.host.dataset.geoWired = "1"; wirePicker(P.host); }
    }

    function wirePicker(host) {
        host.addEventListener("click", function (e) {
            if (!P || P.host !== host) return;
            var el;
            if ((el = e.target.closest("[data-geo]"))) { toggle(el.dataset.geo, el.dataset.v); return; }
            if ((el = e.target.closest("[data-geo-fold]"))) { var k = norm(el.dataset.geoFold); P.open[k] = !P.open[k]; drawPicker(); return; }
            if ((el = e.target.closest("[data-geo-all]")) || (el = e.target.closest("[data-geo-none]"))) {
                var all = el.hasAttribute("data-geo-all"), d = findDistrict(all ? el.dataset.geoAll : el.dataset.geoNone);
                if (d) blocksOf(d.id).forEach(function (b) { if (all) addSel("Block", b.name); else dropSel("Block", b.name); });
                if (d && all) P.open[norm(d.name)] = true;
                drawPicker(); writeHidden(); return;
            }
            if ((el = e.target.closest("[data-geo-unknown]"))) { P.unknown.splice(Number(el.dataset.geoUnknown), 1); drawPicker(); writeHidden(); return; }
            if ((el = e.target.closest("[data-geo-new]")) && isIT()) {
                var kind = el.dataset.geoNew;
                if (kind === "state") addState(function (name) { reloadPicker(function () { addSel("State", name); }); });
                else if (kind === "district") {
                    var s0 = S.states.filter(function (s) { return hasSel("State", s.name); })[0];
                    addDistrict(s0 ? s0.id : null, function (name) { reloadPicker(function () { var d = findDistrict(name); addSel("District", name); if (d) { var s = stateById(d.state_id); if (s) addSel("State", s.name); P.open[norm(name)] = true; } }); });
                } else {
                    var d0 = findDistrict(pickerOrderDistricts(P.sel.District)[0] || "");
                    addBlock(d0 ? d0.id : null, function (name, dId) { reloadPicker(function () { var d = districtById(dId); if (d) { addSel("District", d.name); P.open[norm(d.name)] = true; var s = stateById(d.state_id); if (s) addSel("State", s.name); } addSel("Block", name); }); });
                }
            }
        });
        host.addEventListener("input", function (e) {
            if (!P || P.host !== host || !e.target.hasAttribute("data-geo-search")) return;
            P.dq = e.target.value; drawPicker();
        });
        host.addEventListener("keydown", function (e) {   // Enter in the search box must not save the form
            if (e.key === "Enter" && e.target.hasAttribute("data-geo-search")) e.preventDefault();
        });
    }

    function reloadPicker(then) {
        if (!P) return;
        if (then) then();
        drawPicker(); writeHidden();
    }

    /* Names still on the record that are not in the list - app.js refuses to save while there are any. */
    function pickerProblems() {
        if (!P || !P.ready || !document.body.contains(P.host)) return [];
        return P.unknown.map(function (u) { return u.field + " \"" + u.name + "\" is not in the list of places"; });
    }

    /* =====================================================================
       CHECKING AN EMPLOYEES EXCEL UPLOAD
       app.js calls master() once per upload, then checkRow(row) for each row.
       Names are put into the list's own spelling (capitals and spaces);
       a name that is not in the list stops the upload with a suggestion.
       When the row gives districts but no Division, Division is filled in.
       ===================================================================== */
    function suggest(name, pool) {
        var best = null, bs = 0;
        pool.forEach(function (x) { var s = similarity(name, x); if (s > bs) { bs = s; best = x; } });
        return bs >= 0.6 ? best : null;
    }
    function isClear(v) { return String(v).trim().toUpperCase() === "#CLEAR"; }

    function checkRow(row) {
        var errors = [], fixed = {};
        var lists = {
            State:    S.states.map(function (s) { return s.name; }),
            Division: uniq(S.districts.map(function (d) { return tidy(d.division); }).filter(Boolean)),
            District: S.districts.map(function (d) { return d.name; }),
            Block:    S.blocks.map(function (b) { return b.name; })
        };
        ["State", "Division", "District", "Block"].forEach(function (f) {
            var v = row[f];
            if (v == null || String(v).trim() === "" || isClear(v)) return;
            var out = [];
            splitMulti(v).forEach(function (n) {
                var hit = f === "Block" ? findBlock(n) : f === "District" ? findDistrict(n) : f === "State" ? findState(n)
                        : (lists.Division.filter(function (x) { return norm(x) === norm(n); })[0] ? { name: lists.Division.filter(function (x) { return norm(x) === norm(n); })[0] } : null);
                if (hit) { out.push(hit.name); return; }
                var s = suggest(n, lists[f]);
                errors.push(f + " \"" + n + "\" is not in Locations" + (s ? " (did you mean \"" + s + "\"?)" : ""));
            });
            fixed[f] = uniq(out).join("; ");
        });
        // blocks must sit in the row's districts, when the row gives districts
        if (fixed.District && fixed.Block) {
            var dk = splitMulti(fixed.District).map(norm);
            splitMulti(fixed.Block).forEach(function (n) {
                var b = findBlock(n), d = b && districtById(b.district_id);
                if (d && dk.indexOf(norm(d.name)) < 0) errors.push("Block \"" + n + "\" is in " + d.name + ", which is not in this row's District");
            });
        }
        // a district brings its state and division when those cells are empty
        if (fixed.District && !errors.length) {
            var ds = splitMulti(fixed.District).map(findDistrict).filter(Boolean);
            if (!fixed.Division && (row.Division == null || String(row.Division).trim() === ""))
                fixed.Division = uniq(ds.map(function (d) { return tidy(d.division); }).filter(Boolean)).join("; ");
            if (!fixed.State && (row.State == null || String(row.State).trim() === ""))
                fixed.State = uniq(ds.map(function (d) { var s = stateById(d.state_id); return s ? s.name : ""; }).filter(Boolean)).join("; ");
        }
        return { errors: errors, fixed: fixed };
    }

    async function master() {
        await load(false);
        if (S.error) throw new Error("Could not load the list of places: " + S.error);
        return { checkRow: checkRow };
    }

    /* =====================================================================
       THE FIELD TEAM FOR FIELD REVIEW
       ---------------------------------------------------------------------
       Field Review (pos-review.js) and its Admin tools (pos.js) read the
       field team from here instead of their old assignments table. Each
       person comes back in the shape that table had, so nothing downstream
       changes:
         { emp_id, name, email, designation, assigned_districts,
           assigned_blocks, status: "active" }
       Who is in it: Active staff in Program Implementation with at least
       one district. Designation comes from Dept - "Program Implementation"
       = PO, "... PM" = PM, "... Div" = DM, "... COO" = COO.
       A person with districts and no blocks covers the whole district, so
       they are given every block of those districts.
       ===================================================================== */
    async function fieldTeam(force) {
        await load(!!force);
        if (S.error) throw new Error(S.error);
        return S.emps.filter(function (p) { return p.active && p.role && p.districts.length; }).map(function (p) {
            var ds = uniq(p.districts.map(function (n) { var d = findDistrict(n); return d ? d.name : n; }));
            var bs = uniq(p.blocks.map(function (n) { var b = findBlock(n); return b ? b.name : n; }));
            var whole = !bs.length;
            if (whole) ds.forEach(function (n) { var d = findDistrict(n); if (d) blocksOf(d.id).forEach(function (b) { bs.push(b.name); }); });
            return {
                id: "emp:" + p.id, emp_id: p.id, name: p.name, email: tidy(p.raw.Email),
                designation: p.role, assigned_districts: ds, assigned_blocks: uniq(bs),
                status: "active", whole_district: whole, source: "employees"
            };
        });
    }

    /* The Employees list changed (app.js calls this after every employee save) */
    function invalidate() { S.at = 0; }

    /* ---------------- wiring ---------------- */
    function init() {
        var page = document.querySelector(".employees-page");
        if (!page || page.dataset.locWired) return;
        page.dataset.locWired = "1";
        S.q = ""; S.noPO = false;

        document.querySelectorAll("[data-emp-tab]").forEach(function (b) {
            b.addEventListener("click", function () { setTab(b.dataset.empTab); });
        });
        var q = $("locSearch");
        if (q) q.addEventListener("input", function () { S.q = q.value; render(); });
        var sf = $("locStateFilter");
        if (sf) sf.addEventListener("change", function () { S.state = sf.value; S.district = ""; render(); });
        var df = $("locDistrictFilter");
        if (df) df.addEventListener("change", function () { S.district = df.value; render(); });
        var np = $("locNoPO");
        if (np) np.addEventListener("change", function () { S.noPO = np.checked; render(); });
        var dl = $("locDownloadBtn");
        if (dl) dl.addEventListener("click", download);
        document.querySelectorAll("[data-loc-add]").forEach(function (b) {
            b.addEventListener("click", function () {
                if (!isIT()) return;
                var k = b.dataset.locAdd;
                if (k === "state") addState(); else if (k === "district") addDistrict(); else addBlock();
            });
        });
        var tbody = $("locTbody");
        if (tbody) tbody.addEventListener("click", function (e) {
            var el = e.target.closest("[data-act]");
            if (!el) return;
            var act = el.dataset.act, id = Number(el.dataset.id);
            if (act === "people") { showPeople(el.dataset.key); return; }
            if (!isIT()) return;
            if (act === "edit-state") editState(id);
            else if (act === "edit-district") editDistrict(id);
            else if (act === "edit-block") editBlock(id);
            else if (act === "del-block") deleteBlock(id);
            else if (act === "del-district") deleteDistrict(id);
            else if (act === "del-state") deleteState(id);
            else if (act === "add-block") addBlock(id);
        });

        $("locModalClose").addEventListener("click", closeModal);
        $("locModalCancel").addEventListener("click", closeModal);
        $("locModalSave").addEventListener("click", function () { runModal(M.onSave); });
        $("locModalDelete").addEventListener("click", function () { if (M.onDelete) M.onDelete(); });
        $("locModalBody").addEventListener("keydown", function (e) {
            if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); runModal(M.onSave); }
        });
        $("locModal").addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

        setTab("people");
    }

    window.EmpLocations = {
        init: init,
        show: function () { setTab("locations"); },
        reload: function () { return show(true); },
        mountPicker: mountPicker,
        fieldTeam: fieldTeam,
        invalidate: invalidate,
        pickerProblems: pickerProblems,
        master: master,
        // exposed for testing
        _similarity: similarity,
        _lookAlikes: lookAlikes
    };
})();
