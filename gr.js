/* ============================================================
   gr.js — GR's & Circulars module for OLF Staff Connect
   ------------------------------------------------------------
   Loaded as a plain <script> (like calendar.js / smartgoal.js).
   Exposes window.GRCirculars.mount(), called by the router in
   app.js after pages/gr.html is injected into #pageContent.

   OPTIMISTIC UI DESIGN
   --------------------
   Every click updates the screen instantly from the in-memory
   cache (allRecords). Network work happens in the background:
     • Upload  -> record appears at once in "My uploads" with an
                  "Uploading…" chip; the file is pushed to Drive
                  in the background; on success the local record
                  is swapped for the server one; on failure the
                  row shows Retry / Discard.
     • Validate/Reject -> status chip flips immediately; the
                  write syncs in the background and reverts (with
                  a toast) only if the server rejects it.
     • Refresh -> stale-while-revalidate: current data stays on
                  screen while fresh data loads, then re-renders.
   Validated records are LOCKED (no further actions).
   ============================================================ */
(function () {
    "use strict";

    /* ====================================================
       CONFIG — set this to your deployed Apps Script URL
       (Deploy > Manage deployments > Web app > /exec URL)
    ==================================================== */
    const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxSfjU4yDl38EaBderQ28qrhp5LKJT4z5Wam1pDJycdVxZPtOsDFJPLE0sKdwIyP9O7/exec";

    /* ====================================================
       STATE → DISTRICTS  (OLF's operational districts)
       Base list: MH 27 · MH-ATC 1 · MH-MC 8 · CG 11 · BR 1 · MP 2  =  50
       PLUS every district recorded on the Employees tab (active staff) -
       see EMPLOYEE DISTRICTS below. A district added to an employee there
       shows up here on the next visit, with no code change.

       ONE list drives both the upload dropdowns and the Analytics table,
       so a district can never be uploadable but missing from analytics,
       or listed in analytics but not uploadable.
    ==================================================== */
    const STATE_LABELS = {
        MH: "Maharashtra",
        MH_ATC: "Maharashtra - ATC",
        MH_MC: "Maharashtra - MC",
        MP: "Madhya Pradesh",
        CG: "Chhattisgarh",
        BR: "Bihar"
    };
    // Compact labels for the State column (saves horizontal space). Full name shows on hover.
    const STATE_SHORT = { MH: "MH", MH_ATC: "MH-ATC", MH_MC: "MH-MC", MP: "MP", CG: "CG", BR: "BR" };
    function stateShort(code) { return STATE_SHORT[code] || code || "—"; }
    function stateCell(code) { return `<span title="${escHtml(STATE_LABELS[code] || code || "")}">${escHtml(stateShort(code))}</span>`; }

    // Type is rendered as a single initial (G / C) so the column stays narrow.
    // The full name is still available on hover.
    function isGrType(type) { return String(type || "").toLowerCase() === "gr"; }
    function typeCell(type) {
        if (!type) return `<span class="gr-muted">—</span>`;
        const gr = isGrType(type);
        return `<span class="gr-type gr-type--${gr ? "gr" : "circ"} gr-type--initial" title="${escHtml(gr ? "Government Resolution (GR)" : "Circular")}">${gr ? "G" : "C"}</span>`;
    }

    // Validator remark cell — an icon button that opens the shared popup,
    // so the remark never eats table width. Validators get a writable cell
    // on the Dashboard (including on locked, already-validated rows); the
    // Upload tab is always read-only.
    function remarkCell(r, editable) {
        const has = !!r.validatorRemark;
        if (editable) {
            return `<button type="button" class="gr-desc-btn${has ? "" : " gr-desc-btn--empty"}" data-act="remark-edit" data-id="${escHtml(r.recordId)}" title="${has ? "View / edit validator remark" : "Add a validator remark"}">${has ? grIc("chat") : grIc("edit")}</button>`;
        }
        return has
            ? `<button type="button" class="gr-desc-btn" data-act="remark" data-desc="${escHtml(r.validatorRemark)}" title="View validator remark">${grIc("chat")}</button>`
            : `<span class="gr-muted">—</span>`;
    }

    const STATE_DISTRICTS = {
        MH: [
            "Ahilyanagar", "Amravati", "Bhandara", "Bid", "Buldhana",
            "Chandrapur", "Dharashiv", "Gadchiroli", "Hingoli", "Jalgaon",
            "Jalna", "Latur", "Nagpur", "Nanded", "Nandurbar", "Nashik",
            "Palghar", "Pune", "Raigarh MH", "Ratnagiri", "Kolhapur",
            "Solapur", "Satara", "Thane", "Wardha", "Washim", "Yavatmal"
        ],
        MH_ATC: [
            "Nagpur - ATC"
        ],
        MH_MC: [
            "Amravati - MC", "KDMC", "Pune MC", "PCMC", "Sangli - MC",
            "Mumbai Suburban", "Nagpur - MC", "Nashik - MC"
        ],
        CG: [
            "Bastar", "Dantewada", "Dhamtari", "Durg", "Gariaband",
            "Janjgir - Champa", "Jashpur", "Raigarh", "Raipur",
            "Rajnandgaon", "Sukma"
        ],
        BR: [
            "Begusarai"
        ],
        MP: [
            "Balaghat", "Seoni"
        ]
    };

    /* ====================================================
       DISTRICT NAMES - ONE NAME PER PLACE
       The same district can reach this page under more than one name:
       an older spelling ("Beed"), a renamed district ("Ahmednagar"), or
       the name the Employees tab uses ("Thane-ZP" for "Thane"). Every
       record is shown, filtered and counted under ONE name, so a place
       never splits into two rows or two dropdown entries.

       The Employees tab decides that name (see EMPLOYEE DISTRICTS below).
       Whenever it names a district differently from this page, the page
       switches to the Employees name and every older upload saved under
       the old name is shown and counted under the new one - in the
       Dashboard, My uploads, Summary, Analytics and the Excel download.
       The Google Sheet rows themselves are not rewritten.

       Keyed by community, because the same word can mean different
       districts in different states - Chhattisgarh has "Raigarh" while
       Maharashtra has "Raigarh MH", and those must never be conflated.
    ==================================================== */
    const RETIRED_DISTRICT_NAMES = {
        MH: {
            "Beed": "Bid",                 // earlier spelling
            "Raigad": "Raigarh MH",        // earlier spelling
            "Raigarh": "Raigarh MH",       // as the Employees tab may type it
            "Ahmednagar": "Ahilyanagar",   // renamed district
            "Osmanabad": "Dharashiv"       // renamed district
        },
        MH_MC: {
            // Short forms vs full names of the same corporation. Hyphens,
            // spaces and capitals are ignored, so "Pimpri-Chinchwad MC" matches too.
            "Pimpri Chinchwad - MC": "PCMC",
            "Pimpri Chinchwad": "PCMC",
            "Pimpri Chinchwad Municipal Corporation": "PCMC",
            "Kalyan Dombivli - MC": "KDMC",
            "Kalyan Dombivali - MC": "KDMC",
            "Kalyan Dombivli": "KDMC",
            "Kalyan Dombivli Municipal Corporation": "KDMC"
        },
        CG: {
            "Janjgir-Champa": "Janjgir - Champa"   // spacing differs
        }
    };

    // Districts that now sit under a different community.
    const MOVED_DISTRICTS = {
        "Mumbai Suburban": { from: "MH", to: "MH_MC" }
    };

    // Comparison key: case, spaces, hyphens and other punctuation ignored.
    function districtKey(s) {
        return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]/g, "")
            .replace(/municipalcorporation/g, "mc");   // "Nagpur Municipal Corporation" = "Nagpur - MC"
    }
    // The key without a Zilla Parishad tag, so "Thane-ZP" and "Thane" meet.
    // Only ZP is dropped: MC and ATC are different bodies, never merged.
    function coreKey(s) {
        return districtKey(s)
            .replace(/^(zillaparishad|zp)(?=.)/, "")
            .replace(/(?<=.)(zillaparishad|zp)$/, "");
    }

    // community -> Map(key of the old name -> the name it is shown under)
    const DISTRICT_ALIASES = Object.create(null);
    Object.keys(RETIRED_DISTRICT_NAMES).forEach(c => {
        const m = DISTRICT_ALIASES[c] = new Map();
        Object.keys(RETIRED_DISTRICT_NAMES[c]).forEach(o => m.set(districtKey(o), RETIRED_DISTRICT_NAMES[c][o]));
    });
    const MOVED_BY_KEY = new Map(Object.keys(MOVED_DISTRICTS).map(n => [districtKey(n), MOVED_DISTRICTS[n]]));

    /** Records `from` as another name of `to` in a community. True if that is new. */
    function setDistrictAlias(c, from, to) {
        const k = districtKey(from);
        if (!k || k === districtKey(to)) return false;
        const m = DISTRICT_ALIASES[c] || (DISTRICT_ALIASES[c] = new Map());
        if (m.get(k) === to) return false;
        m.set(k, to);
        return true;
    }

    /** Shows district `from` as `to` from now on, old records included. */
    function renameDistrict(c, from, to) {
        const list = STATE_DISTRICTS[c] || [];
        const i = list.indexOf(from);
        if (i >= 0) list[i] = to;
        const m = DISTRICT_ALIASES[c] || (DISTRICT_ALIASES[c] = new Map());
        m.forEach((v, k) => { if (v === from) m.set(k, to); });   // older names follow along
        m.delete(districtKey(to));                                  // the new name is not an alias of anything
        m.set(districtKey(from), to);
        const sf = SHORT_FORMS[c] || (SHORT_FORMS[c] = new Map());
        sf.forEach((v, k) => { if (v === from) sf.set(k, to); });
        if (isShortForm(from)) sf.set(districtKey(from), to);
    }

    /**
     * Maps whatever is stored on a record to the (community, district) it
     * is shown under. Returns the input unchanged when no rule applies.
     */
    function canonicalDistrict(state, district) {
        let st = state || "";
        let d = String(district == null ? "" : district).replace(/\s+/g, " ").trim();
        if (!d) return { state: st, district: d };

        const moved = MOVED_BY_KEY.get(districtKey(d));
        if (moved && st === moved.from) st = moved.to;

        const m = DISTRICT_ALIASES[st];
        const aliased = m && m.get(districtKey(d));
        if (aliased) d = aliased;

        // Same place, different typing ("thane-zp ") -> the list's spelling.
        const k = districtKey(d);
        const listed = (STATE_DISTRICTS[st] || []).find(x => districtKey(x) === k);
        return { state: st, district: listed || d };
    }

    /**
     * Brings every record in memory onto the one-name-per-place rule.
     * Cheap and idempotent, so each render calls it first; only the
     * on-screen copy changes, never what is sent to the server.
     */
    function normalizeRecords() {
        for (const r of allRecords) {
            if (!r || !r.district) continue;
            const c = canonicalDistrict(r.state, r.district);
            if (c.district !== r.district) r.district = c.district;
            if (c.state !== r.state) r.state = c.state;
        }
    }

    /* ====================================================
       EMPLOYEE DISTRICTS
       Reads every district the Employees tab records for active staff
       (State, Division and District all filled in), through
       window.olfGeography() in app.js - the reader the Awards page uses.

       For each one:
         - already on this page under the same name (case, spaces and
           hyphens aside): nothing changes;
         - on this page under another name - an older spelling, or the
           same place with a ZP tag ("Thane" / "Thane-ZP"): the page
           switches to the Employees name, and old uploads follow it;
         - not on this page at all: added.
       If the Employees tab spells one place two ways, the first spelling
       (A-Z) is used and the other is folded into it.

       Nothing is ever removed: a district stays in the dropdowns and in
       Analytics even when nobody is currently posted there.

       The directory records only "Maharashtra", so a NEW Maharashtra
       district is put in a community by its name: "ATC" -> MH-ATC;
       "MC", Municipal, Corporation, KDMC, PCMC, BMC -> MH-MC; else MH.
       A state the page does not know yet gets its own community.
    ==================================================== */
    const STATE_NAME_TO_CODE = {
        "maharashtra": "MH", "mh": "MH",
        "chhattisgarh": "CG", "chattisgarh": "CG", "cg": "CG",
        "bihar": "BR", "br": "BR",
        "madhya pradesh": "MP", "mp": "MP"
    };
    const MH_FAMILY = ["MH", "MH_ATC", "MH_MC"];

    // "Maharashtra", "MH", or a label this page itself uses ("Maharashtra - MC").
    function stateCodeFor(stateName) {
        const n = String(stateName || "").toLowerCase().replace(/\s+/g, " ").trim();
        if (STATE_NAME_TO_CODE[n]) return STATE_NAME_TO_CODE[n];
        const k = districtKey(n);
        return Object.keys(STATE_LABELS).find(c =>
            districtKey(STATE_LABELS[c]) === k || districtKey(c) === k) || "";
    }

    function mhCommunityFor(name) {
        if (/\batc\b/i.test(name)) return "MH_ATC";
        if (/(\bmc\b|municipal|corporation|\bkdmc\b|\bpcmc\b|\bbmc\b)/i.test(name)) return "MH_MC";
        return "MH";
    }

    // The district already on the page that `name` refers to, if any.
    // Exact and known-alias matches are tried before ZP-tag matches.
    function findListedDistrict(communities, name) {
        const k = districtKey(name), ck = coreKey(name);
        const ini = initialsKey(name), tokens = wordKeys(name);
        for (const pass of [1, 2, 3]) {
            for (const c of communities) {
                const aliasTo = DISTRICT_ALIASES[c] && DISTRICT_ALIASES[c].get(k);
                for (const e of (STATE_DISTRICTS[c] || [])) {
                    const hit = pass === 1 ? (districtKey(e) === k || e === aliasTo)
                        : pass === 2 ? (ck && coreKey(e) === ck)
                        : shortFormsOf(c, e).some(sk => ini === sk || tokens.indexOf(sk) >= 0);
                    if (hit) return { c, e };
                }
            }
        }
        return null;
    }

    /* Short forms. A listed name in capitals ("KDMC", "PCMC") is the same
       place as a name that either spells it out - the initials of
       "Pimpri Chinchwad - MC" or "Kalyan Dombivli Municipal Corporation"
       are PCMC and KDMC - or carries it as a word ("Thane - KDMC"). */
    function isShortForm(e) { return /^[A-Z]{3,6}$/.test(String(e || "").trim()); }
    // community -> Map(short-form key -> the name it is now shown under), kept
    // when a short form is renamed, so "Kalyan Dombivli - MC" still finds
    // "Thane - KDMC" after KDMC took that name.
    const SHORT_FORMS = Object.create(null);
    function shortFormsOf(c, e) {
        const out = isShortForm(e) ? [districtKey(e)] : [];
        const m = SHORT_FORMS[c];
        if (m) m.forEach((v, k) => { if (v === e) out.push(k); });
        return out;
    }
    function wordKeys(name) {
        return String(name || "").split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w.toLowerCase());
    }
    function initialsKey(name) {
        // A word already in capitals ("MC") counts whole; any other word gives its first letter.
        return String(name || "").split(/[^A-Za-z0-9]+/).filter(Boolean)
            .map(w => /^[A-Z]{2,}$/.test(w) ? w.toLowerCase() : w[0].toLowerCase()).join("");
    }

    /** Applies the directory's districts. Returns true if anything changed. */
    function mergeEmployeeDistricts(tree) {
        let changed = false;
        const owned = new Set();   // "community::key" of entries an Employees name already decided

        (tree || []).forEach(stateNode => {
            const stateName = String((stateNode && stateNode.name) || "").replace(/\s+/g, " ").trim();
            if (!stateName) return;
            let code = stateCodeFor(stateName);
            if (!code) {
                // A state not configured here yet: its own community, keyed by its name.
                code = stateName;
                if (!STATE_LABELS[code]) { STATE_LABELS[code] = stateName; changed = true; }
            }
            const family = MH_FAMILY.indexOf(code) >= 0 ? MH_FAMILY : [code];

            (stateNode.divisions || []).forEach(div => {
                (div.districts || []).forEach(raw => {
                    const name = String(raw || "").replace(/\s+/g, " ").trim();
                    if (!name) return;

                    const hit = findListedDistrict(family, name);
                    if (hit) {
                        if (owned.has(hit.c + "::" + districtKey(hit.e))) {
                            // A second spelling of a place already decided: fold it in.
                            if (setDistrictAlias(hit.c, name, hit.e)) changed = true;
                            return;
                        }
                        if (districtKey(hit.e) !== districtKey(name)) {
                            renameDistrict(hit.c, hit.e, name);
                            changed = true;
                            owned.add(hit.c + "::" + districtKey(name));
                        } else {
                            owned.add(hit.c + "::" + districtKey(hit.e));
                        }
                        return;
                    }

                    const target = code === "MH" ? mhCommunityFor(name) : code;
                    (STATE_DISTRICTS[target] = STATE_DISTRICTS[target] || []).push(name);
                    if (!STATE_LABELS[target]) STATE_LABELS[target] = target;
                    owned.add(target + "::" + districtKey(name));
                    changed = true;
                });
            });
        });
        if (changed) Object.keys(STATE_DISTRICTS).forEach(c => STATE_DISTRICTS[c].sort(cmpStr));
        return changed;
    }

    /**
     * Reads the directory (cached for a minute by app.js) and, if it
     * changes anything, refreshes the dropdowns in place - keeping what
     * the member has already picked - and redraws the tab on screen.
     */
    function loadEmployeeDistricts() {
        if (typeof window.olfGeography !== "function") return;
        window.olfGeography()
            .then(tree => {
                if (!mergeEmployeeDistricts(tree)) return;
                normalizeRecords();
                refreshLocationSelects();
                rerenderAll();
            })
            .catch(err => console.warn("[GR] could not read districts from Employees", err));
    }

    function refreshLocationSelects() {
        [["grUpState", "grUpDistrict", false], ["grDashState", "grDashDistrict", true]]
            .forEach(([sId, dId, includeAll]) => {
                const s = document.getElementById(sId);
                const d = document.getElementById(dId);
                if (!s || !d) return;
                const keepState = s.value, keepDist = d.value;
                fillStateSelect(s, { includeAll });
                if (keepState) s.value = keepState;
                fillDistrictSelect(d, s.value, { includeAll });
                if (keepDist) d.value = canonicalDistrict(s.value, keepDist).district;
            });

        // Filters already chosen keep working under a renamed district.
        const renameAll = (list, states) => [...new Set(list.map(n => {
            for (const c of (states.length ? states : Object.keys(STATE_DISTRICTS))) {
                const out = canonicalDistrict(c, n).district;
                if (out !== n) return out;
            }
            return n;
        }))];
        sumDistricts = renameAll(sumDistricts, sumStates);
        anDistricts = renameAll(anDistricts, anStates);
        if (myColFilters.district) myColFilters.district = renameAll([myColFilters.district], [])[0];

        ["grSumStateMS", "grSumDistrictMS", "grAnDistrictMS"].forEach(id => {
            const w = document.getElementById(id);
            if (w) renderMultiSelect(w);
        });
    }

    /* ====================================================
       ANALYTICS DISTRICT SOURCE
       The Analytics tab reads STATE_DISTRICTS above — the same list the
       upload form offers — so every district a member can pick gets a
       row, even at zero.

       A district that appears in the data but NOT in that list is still
       shown, flagged "not in upload list". That is not an error state: it
       means an older record was saved under a name the form no longer
       offers (for instance the earlier spellings Beed, Raigad or
       Janjgir-Champa), and the row in the sheet is worth correcting.
    ==================================================== */

    /* ====================================================
       SMALL HELPERS
    ==================================================== */

    function notify(msg, type = "info") {
        if (typeof window.notify === "function") return window.notify(msg, type);
        console.log(`[${type}] ${msg}`);
    }
    function appAlert(opts) {
        if (typeof window.showAppAlert === "function") return window.showAppAlert(opts);
        alert(`${opts.title || ""}\n${opts.message || ""}`);
        return Promise.resolve(true);
    }
    function appConfirm(opts) {
        if (typeof window.showAppConfirm === "function") return window.showAppConfirm(opts);
        return Promise.resolve(window.confirm(opts.message || "Are you sure?"));
    }

    function escHtml(str) {
        return String(str == null ? "" : str)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    // "2026-07-15" -> "2026-07"
    function monthKeyFromDate(dateStr) {
        if (!dateStr) return "";
        return String(dateStr).slice(0, 7);
    }

    // "2026-07" -> "July 2026"
    function monthLabel(key) {
        if (!key || key.length < 7) return key || "";
        const [y, m] = key.split("-");
        const names = ["", "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"];
        return `${names[parseInt(m, 10)] || m} ${y}`;
    }

    /* toLocaleDateString / toLocaleString build a fresh Intl formatter on
       every call, which costs about a millisecond each. Across a table of
       rows that alone was most of the render time, so the formatters are
       built once and the results memoised - the same handful of dates
       repeats across hundreds of rows. */
    const DATE_FMT = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit", month: "short", year: "numeric"
    });
    const DATETIME_FMT = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
    const dateMemo = new Map();
    const dateTimeMemo = new Map();

    function fmtDate(dateStr) {
        if (!dateStr) return "—";
        const key = String(dateStr);
        const hit = dateMemo.get(key);
        if (hit !== undefined) return hit;
        const d = new Date(key.length <= 10 ? `${key}T00:00:00` : key);
        const out = isNaN(d) ? escHtml(key) : DATE_FMT.format(d);
        if (dateMemo.size < 4000) dateMemo.set(key, out);
        return out;
    }

    function fmtDateTime(val) {
        if (!val) return "—";
        const key = String(val);
        const hit = dateTimeMemo.get(key);
        if (hit !== undefined) return hit;
        const d = new Date(key);
        const out = isNaN(d) ? escHtml(key) : DATETIME_FMT.format(d);
        if (dateTimeMemo.size < 4000) dateTimeMemo.set(key, out);
        return out;
    }

    function fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result).split(",")[1] || "");
            r.onerror = () => reject(new Error("Could not read the selected file"));
            r.readAsDataURL(file);
        });
    }

    // Plain string comparison instead of localeCompare: these are ISO
    // date / timestamp strings, so the result is identical and it runs
    // an order of magnitude faster across a full year of records.
    function cmpStr(a, b) {
        const x = String(a == null ? "" : a);
        const y = String(b == null ? "" : b);
        return x < y ? -1 : (x > y ? 1 : 0);
    }

    function isLocal(record) {
        return String(record.recordId || "").indexOf("local-") === 0;
    }

    /* ====================================================
       APPS SCRIPT API
       POST as text/plain (no custom headers) so the browser
       skips the CORS preflight; Apps Script returns JSON.
    ==================================================== */

    async function api(payload, opts = {}) {
        if (!WEB_APP_URL || WEB_APP_URL.indexOf("PASTE_YOUR") === 0) {
            throw new Error("Backend not configured yet. Set WEB_APP_URL at the top of gr.js to your Apps Script /exec URL.");
        }
        // Optional timeout: without one a slow/hung Apps Script request never
        // settles and the row stays stuck on "uploading" forever. With it, the
        // upload flips to a visible "failed" state the user can act on.
        let res, _timer = null, _ctrl = null;
        if (opts.timeoutMs && typeof AbortController !== "undefined") {
            _ctrl = new AbortController();
            _timer = setTimeout(() => _ctrl.abort(), opts.timeoutMs);
        }
        try {
            res = await fetch(WEB_APP_URL, {
                method: "POST",
                body: JSON.stringify(payload),
                redirect: "follow",
                signal: _ctrl ? _ctrl.signal : undefined
            });
        } catch (e) {
            if (e && e.name === "AbortError") {
                const te = new Error("The upload took too long and was stopped. It may not have saved — tap Refresh Data to check before retrying.");
                te.code = "timeout";
                throw te;
            }
            // A phone that has been idle drops its warm connection to Google,
            // so the first request after a pause often fails outright. That is
            // a transient condition, and the caller retries it.
            const ne = new Error("Could not reach the server — this is usually a temporary network blip. Please try again.");
            ne.code = "network";
            throw ne;
        } finally {
            if (_timer) clearTimeout(_timer);
        }
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); }
        catch (e) { throw new Error("Unexpected response from the server."); }
        if (!data || data.ok !== true) {
            throw new Error((data && data.error) || "The request could not be completed.");
        }
        return data;
    }

    /* ====================================================
       UPLOAD SIZE LIMITS
       The payload is base64, which inflates a file by a third, and it
       has to travel up a rural mobile uplink. Measured against a weak
       link (~30 KB/s) a 2 MB PDF takes about 90 s and a 5 MB one cannot
       finish inside the request timeout at all. So: 2 MB is the
       comfortable ceiling, 4 MB the normal limit.

       Over 4 MB (up to 10 MB) a file is let through ONLY from a laptop /
       desktop, and only after a live check of the server and the upload
       speed passes (see checkLargeUpload). The server itself is not the
       limit: on 30 Nov 2026 test files of 6, 10 and 15 MB all saved, in
       18, 20 and 33 seconds, over a good office connection.
    ==================================================== */
    const FILE_SOFT_LIMIT = 2 * 1024 * 1024;   // above this: allowed, but warned
    const FILE_HARD_LIMIT = 4 * 1024 * 1024;   // above this: laptop + passed checks only
    const FILE_MAX_LIMIT = 10 * 1024 * 1024;   // above this: refused, always
    const LARGE_FILE_MSG = "This selected file is more than 4 MB. To upload it, please use a laptop with a better internet connection, at a time when the server is less busy.";

    function fmtBytes(n) {
        if (!n && n !== 0) return "";
        const mb = n / (1024 * 1024);
        if (mb >= 1) return mb.toFixed(mb >= 10 ? 0 : 1) + " MB";
        return Math.max(1, Math.round(n / 1024)) + " KB";
    }

    /* ====================================================
       CAN THIS UPLOAD ACTUALLY SUCCEED?
       Asked BEFORE anything is sent. A field member on a 2G signal
       cannot push a 3 MB payload up in the time available, and finding
       that out after a three-minute wait is the worst possible outcome.
       So we measure what we can and refuse up front when it is hopeless.


       navigator.connection is available on Android Chrome (which is what
       the field team uses); on iOS it is absent, in which case we do not
       pretend to know and simply allow the attempt.
    ==================================================== */
    // Conservative real-world uplink capacity in KB/s by effective type.
    // These are the numbers that hold up on a weak rural signal, not
    // best-case tower figures — being optimistic here defeats the point.
    const UPLINK_KBPS = { "slow-2g": 8, "2g": 20, "3g": 90, "4g": 350 };
    const UPLOAD_TIMEOUT_MS = 180000;
    // A cleared large file gets a longer window: 10 MB is ~13 MB on the wire.
    const LARGE_UPLOAD_TIMEOUT_MS = 300000;
    function uploadTimeoutFor(sizeBytes) {
        return sizeBytes > FILE_HARD_LIMIT ? LARGE_UPLOAD_TIMEOUT_MS : UPLOAD_TIMEOUT_MS;
    }

    function connectionInfo() {
        const c = navigator.connection || navigator.mozConnection ||
                  navigator.webkitConnection || null;
        return {
            online: navigator.onLine !== false,
            effectiveType: (c && c.effectiveType) ? String(c.effectiveType) : "",
            downlink: (c && typeof c.downlink === "number") ? c.downlink : null,
            rtt: (c && typeof c.rtt === "number") ? c.rtt : null,
            saveData: !!(c && c.saveData),
            deviceMemory: (typeof navigator.deviceMemory === "number") ? navigator.deviceMemory : null,
            cores: (typeof navigator.hardwareConcurrency === "number") ? navigator.hardwareConcurrency : null
        };
    }

    function isLowEndDevice(info) {
        // <= 1 GB reported RAM, or a single/dual core CPU, is the profile of
        // the cheap handsets in the field. Such a phone is also the most
        // likely to have its browser tab evicted mid-upload.
        return (info.deviceMemory !== null && info.deviceMemory <= 1) ||
               (info.cores !== null && info.cores <= 2);
    }

    /**
     * "impossible" -> refuse, and say so plainly.
     * "slow"       -> allow, but warn it will take a while.
     * "ok" / "unknown" -> proceed quietly.
     */
    function assessUpload(sizeBytes) {
        const info = connectionInfo();
        if (!info.online) return { verdict: "impossible", reason: "offline", info };

        const kbs = UPLINK_KBPS[info.effectiveType];
        if (!kbs) {
            // No Network Information API (iOS, some desktops). Don't guess.
            return { verdict: "unknown", info };
        }
        const payloadKb = (sizeBytes * 4 / 3) / 1024;
        const secs = payloadKb / kbs;
        // Refuse anything that cannot finish inside the request window —
        // with a margin, because throughput on a weak link only gets worse.
        if (secs > (uploadTimeoutFor(sizeBytes) / 1000) * 0.8) {
            return { verdict: "impossible", reason: "too-slow", secs, info };
        }
        if (secs > 45) return { verdict: "slow", secs, info };
        return { verdict: "ok", secs, info };
    }

    function connectionLabel(info) {
        const names = {
            "slow-2g": "a very slow 2G connection", "2g": "a 2G connection",
            "3g": "a 3G connection", "4g": "a 4G connection"
        };
        return names[info.effectiveType] || "your current connection";
    }

    /* ====================================================
       FILES OVER 4 MB: DEVICE + SERVER + SPEED CHECK
       Run the moment such a file is picked. It is allowed only when
       all three pass:
         1. Device — a laptop or desktop. Phones and tablets are refused:
            a mobile uplink cannot carry it reliably, and a phone browser
            is the most likely to drop the tab halfway through.
         2. Server — a plain 'checkUpload' call must come back quickly.
            A slow answer means Apps Script is busy right now.
         3. Speed — a 1.5 MB dummy block is sent with a second
            'checkUpload' call and timed against the plain one. The server
            reads it and throws it away, so the test creates nothing.
            From that speed we estimate the real upload, and it must fit
            well inside the request window.
       Nothing is uploaded until the check passes, so a refused file is
       never half-sent and never lost — the member is told why and what
       to do instead.
    ==================================================== */
    const LARGE_PROBE_BYTES = 1536 * 1024;   // 1.5 MB speed-test block
    const LARGE_SERVER_SLOW_MS = 8000;       // plain check slower than this = server busy
    const LARGE_MIN_MBPS = 1;                // below 1 Mbit/s upload: refuse
    const LARGE_MAX_EST_SECS = 120;          // estimated send + save must fit in 2 minutes
    const LARGE_CHECK_FRESH_MS = 10 * 60 * 1000;   // a pass older than this is re-checked

    function isDesktopDevice() {
        const ua = navigator.userAgent || "";
        if (navigator.userAgentData && navigator.userAgentData.mobile === true) return false;
        if (/Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini|Silk|Kindle/i.test(ua)) return false;
        // iPadOS reports itself as a Mac; a real Mac has no touch screen.
        if (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1) return false;
        // A laptop or desktop has a mouse or trackpad.
        try {
            if (window.matchMedia && !window.matchMedia("(any-pointer: fine)").matches) return false;
        } catch (e) {}
        return true;
    }

    async function timedCheckCall(padBytes) {
        const payload = { action: "checkUpload", clientUploadId: "speedtest-" + Date.now() };
        if (padBytes) payload.pad = "A".repeat(padBytes);
        const t0 = performance.now();
        await api(payload, { timeoutMs: padBytes ? 45000 : 20000 });
        return performance.now() - t0;
    }

    /**
     * Resolves { ok, reason, mbps, fast, serverMs, estSecs }. Never throws.
     */
    async function checkLargeUpload(sizeBytes) {
        const out = { ok: false, reason: "", mbps: null, fast: false, serverMs: null, estSecs: null };
        try {
            if (sizeBytes > FILE_MAX_LIMIT) {
                out.reason = "It is " + fmtBytes(sizeBytes) + "; nothing over 10 MB can be uploaded.";
                return out;
            }

            // 1. Device
            if (!isDesktopDevice()) {
                out.reason = "You are on a phone or tablet. Files over 4 MB can only be uploaded from a laptop or desktop.";
                return out;
            }
            const info = connectionInfo();
            if (!info.online) {
                out.reason = "This computer has no internet connection right now.";
                return out;
            }
            if (info.saveData) {
                out.reason = "Data Saver is switched on in this browser, which slows uploads down. Turn it off, then choose the file again.";
                return out;
            }
            if (info.effectiveType && info.effectiveType !== "4g") {
                out.reason = "This computer is on " + connectionLabel(info) + ", which is too slow for a file this size.";
                return out;
            }

            // 2. Server: how quickly does it answer right now? The first call
            // can include a cold start, so a slow first answer gets one more
            // try before the server is called busy.
            let serverMs = null;
            for (let i = 0; i < 2; i++) {
                try {
                    const ms = await timedCheckCall(0);
                    serverMs = serverMs === null ? ms : Math.min(serverMs, ms);
                    if (serverMs <= LARGE_SERVER_SLOW_MS) break;
                } catch (e) { /* one more try */ }
            }
            if (serverMs === null) {
                out.reason = "The server could not be reached just now.";
                return out;
            }
            out.serverMs = Math.round(serverMs);
            if (serverMs > LARGE_SERVER_SLOW_MS) {
                out.reason = "The server is busy right now — it took " + (serverMs / 1000).toFixed(1) +
                    " seconds to answer a simple check (normally about 3).";
                return out;
            }

            // 3. Upload speed
            let probeMs;
            try {
                probeMs = await timedCheckCall(LARGE_PROBE_BYTES);
            } catch (e) {
                out.reason = (e && e.code === "timeout")
                    ? "Your upload speed is too slow — a 1.5 MB speed test did not finish in 45 seconds."
                    : "The internet connection dropped during the speed test.";
                return out;
            }
            // The server's own time varies by a second or two between calls,
            // so a test that came back about as fast as the plain check simply
            // means the link is fast.
            const rawSend = probeMs - serverMs;
            out.fast = rawSend < 400;
            const sendMs = Math.max(rawSend, 400);
            const bytesPerSec = LARGE_PROBE_BYTES / (sendMs / 1000);
            out.mbps = Math.round(bytesPerSec * 8 / 1e5) / 10;
            const wireBytes = sizeBytes * 4 / 3;                              // base64 on the wire
            const saveSecs = serverMs / 1000 + 2 * sizeBytes / (1024 * 1024); // measured: ~2 s per MB into Drive
            out.estSecs = Math.round(wireBytes / bytesPerSec + saveSecs);
            if (out.mbps < LARGE_MIN_MBPS || out.estSecs > LARGE_MAX_EST_SECS) {
                out.reason = "Your upload speed is about " + out.mbps + " Mbps, so this " + fmtBytes(sizeBytes) +
                    " file would need about " + out.estSecs + " seconds — too long to be safe.";
                return out;
            }
            out.ok = true;
            return out;
        } catch (e) {
            out.ok = false;
            out.reason = "The check could not be completed (" + ((e && e.message) || "unknown error") + ").";
            return out;
        }
    }

    function setUploadBtnChecking(on) {
        const b = document.getElementById("grUploadBtn");
        if (!b) return;
        if (on) {
            if (b.dataset.idleHtml == null) b.dataset.idleHtml = b.innerHTML;
            b.disabled = true;
            b.setAttribute("aria-busy", "true");
            b.textContent = "Checking file…";
        } else if (b.dataset.idleHtml != null) {
            b.innerHTML = b.dataset.idleHtml;
            delete b.dataset.idleHtml;
            b.disabled = false;
            b.removeAttribute("aria-busy");
        }
    }

    /**
     * Runs the over-4 MB check for the picked file and applies the verdict
     * to the form: either it is cleared for upload, or it is taken off the
     * form with the reason. A newer pick (or a reset) makes it stale, and
     * a stale result is ignored.
     */
    function startLargeCheck(entry, onDone) {
        const seq = ++largeCheckSeq;
        entry.largeStatus = "checking";
        setUploadBtnChecking(true);

        const hintEl = document.getElementById("grUpFileHint");
        const setHint = (cls, txt) => {
            if (!hintEl) return;
            hintEl.className = "gr-file-hint gr-file-hint--" + cls;
            hintEl.textContent = txt;
        };
        setHint("warn", "This file is " + fmtBytes(entry.file.size) + " — over 4 MB. Checking this device, your internet speed and the server before allowing it (takes about 10 seconds)…");

        checkLargeUpload(entry.file.size).then(res => {
            if (seq !== largeCheckSeq || pickedFile !== entry) return;   // superseded
            setUploadBtnChecking(false);
            entry.largeCheck = res;
            entry.largeCheckedAt = Date.now();

            if (res.ok) {
                entry.largeStatus = "ok";
                setHint("ok", "Checks passed: laptop/desktop · upload speed " +
                    (res.fast ? "good" : "about " + res.mbps + " Mbps") +
                    " · server answered in " + (res.serverMs / 1000).toFixed(1) + " s. This " +
                    fmtBytes(entry.file.size) + " file can be uploaded — it should take about " +
                    Math.max(20, res.estSecs) + " seconds. Keep this page open until it finishes.");
                if (onDone) onDone(true);
                return;
            }

            entry.largeStatus = "refused";
            pickedFile = null;
            const fileInput = document.getElementById("grUpFile");
            const fileNameEl = document.getElementById("grUpFileName");
            if (fileInput) fileInput.value = "";
            if (fileNameEl) fileNameEl.textContent = "No file chosen";
            setHint("err", LARGE_FILE_MSG + " Reason: " + res.reason);
            appAlert({
                title: "File is more than 4 MB",
                type: "warning",
                message: LARGE_FILE_MSG + "\n\nWhy it was stopped: " + res.reason +
                    "\n\nNothing has been uploaded, so nothing is lost. You can also re-scan the document in Document or Black & White mode — that usually brings it under 4 MB, and then it uploads from any device."
            });
            if (onDone) onDone(false);
        });
    }

    /* ====================================================
       SERVER-SIDE VERIFICATION
       The only way to know whether a document really reached the sheet is
       to ask. Used whenever the outcome is ambiguous, so the member is
       never told 'saved' on a guess — and never told 'not saved' for
       something that actually saved (which is what creates duplicates).
       Needs Code.gs v7 or later; if the endpoint is missing we report
       'cannot confirm' rather than inventing an answer.
    ==================================================== */
    async function verifyUploadSaved(clientUploadId) {
        if (!clientUploadId) return { known: false, error: "no id" };
        try {
            const data = await api(
                { action: "checkUpload", clientUploadId },
                { timeoutMs: 30000 }
            );
            return { known: true, exists: !!data.exists, record: data.record || null };
        } catch (e) {
            return { known: false, error: (e && e.message) || "" };
        }
    }

    /* ====================================================
       ATTEMPT JOURNAL
       Written to localStorage BEFORE the upload starts, so if the phone
       kills the tab mid-upload there is still a record that the attempt
       happened. On the next visit each unsettled entry is checked against
       the server and the member is told, per document, whether it saved.
       Metadata only — a few hundred bytes, no file bytes.
    ==================================================== */
    const LS_ATTEMPTS = "olf_gr_attempts_v1";
    let orphanAttempts = [];   // attempts confirmed NOT saved, or unconfirmable

    function readAttempts() {
        try {
            const raw = localStorage.getItem(LS_ATTEMPTS);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (e) { return []; }
    }
    function writeAttempts(list) {
        try { localStorage.setItem(LS_ATTEMPTS, JSON.stringify(list.slice(-40))); }
        catch (e) {}
    }
    function journalAdd(entry) {
        const list = readAttempts().filter(a => a.clientUploadId !== entry.clientUploadId);
        list.push(entry);
        writeAttempts(list);
    }
    function journalRemove(clientUploadId) {
        writeAttempts(readAttempts().filter(a => a.clientUploadId !== clientUploadId));
    }

    /**
     * Runs once per mount. Every journalled attempt that never got a
     * confirmed outcome is checked against the sheet:
     *   saved      -> drop it, the record is in the list already
     *   not saved  -> keep it and tell the member, by name, to re-upload
     *   no answer  -> keep it and say we could not confirm (do NOT re-upload
     *                 yet, or you risk a duplicate)
     */
    async function reconcileAttempts() {
        const list = readAttempts();
        if (!list.length) return;

        const stillOpen = [];
        const orphans = [];
        for (const a of list) {
            // An attempt still in flight in THIS session isn't orphaned.
            if (pendingUploads[a.localId]) { stillOpen.push(a); continue; }
            const v = await verifyUploadSaved(a.clientUploadId);
            if (v.known && v.exists) continue;                 // saved: forget it
            if (v.known) orphans.push({ ...a, state: "not-saved" });
            else         orphans.push({ ...a, state: "unconfirmed" });
            stillOpen.push(a);
        }
        writeAttempts(stillOpen);
        orphanAttempts = orphans;
        renderSyncBanner();
    }

    async function clearOrphanAttempts() {
        const confirmed = await appConfirm({
            title: "Remove this warning?",
            type: "warning",
            message: "Only do this once you have uploaded these documents again. The warning will not come back.",
            confirmText: "Remove warning",
            cancelText: "Keep it"
        });
        if (!confirmed) return;
        orphanAttempts.forEach(a => journalRemove(a.clientUploadId));
        orphanAttempts = [];
        renderSyncBanner();
    }

    /* ====================================================
       BLOCKING UPLOAD OVERLAY
       The page is blurred and unclickable from the moment Upload is
       tapped until the server has confirmed the record. This is
       deliberate: the old optimistic row looked saved immediately, and on
       a phone the member would wander off mid-upload and lose it. Now the
       only way to see a success message is for the backend to have
       actually written the row.
    ==================================================== */
    let busyTimer = null;
    let busyStartedAt = 0;
    let busyRetryId = null;   // which upload the 'Try again' button retries

    function grBusyEl(id) { return document.getElementById(id); }

    function grBusyShow(fileName, sizeBytes) {
        const ov = grBusyEl("grBusyOverlay");
        if (!ov) return;
        const isLarge = sizeBytes > FILE_SOFT_LIMIT;

        const set = (id, txt) => { const el = grBusyEl(id); if (el) el.textContent = txt; };
        const show = (id, on) => { const el = grBusyEl(id); if (el) el.style.display = on ? "" : "none"; };

        show("grBusySpin", true);
        show("grBusyIcon", false);
        show("grBusyBar", true);
        show("grBusyWarn", true);

        if (sizeBytes > FILE_HARD_LIMIT) {
            set("grBusyTitle", "Large file — uploading…");
            set("grBusyMsg", "This file is over 4 MB, so it can take a minute or two. Keep this page open and do not let the laptop sleep until it finishes.");
        } else if (isLarge) {
            set("grBusyTitle", "Large file — uploading…");
            set("grBusyMsg", "This file is over 2 MB, so it will take longer on a mobile network. Please wait until it finishes — do not close this page.");
        } else {
            set("grBusyTitle", "Your file is being uploaded…");
            set("grBusyMsg", "Please wait. The record is saved only once the server confirms it.");
        }

        const fileEl = grBusyEl("grBusyFile");
        if (fileEl) {
            fileEl.innerHTML = "<b>" + escHtml(fileName || "file") + "</b>" +
                (sizeBytes ? " · " + escHtml(fmtBytes(sizeBytes)) : "");
        }

        const acts = grBusyEl("grBusyActions");
        if (acts) acts.classList.remove("show");

        busyStartedAt = Date.now();
        set("grBusyElapsed", "0s elapsed");
        if (busyTimer) clearInterval(busyTimer);
        busyTimer = setInterval(() => {
            const s = Math.round((Date.now() - busyStartedAt) / 1000);
            set("grBusyElapsed", s + "s elapsed");
        }, 1000);

        ov.classList.add("open");
    }

    // Progress note while the retry loop is working through attempts.
    function grBusyNote(txt) {
        const el = grBusyEl("grBusyMsg");
        if (el) el.textContent = txt;
    }

    function grBusyStopTimer() {
        if (busyTimer) { clearInterval(busyTimer); busyTimer = null; }
    }

    // Confirmed saved. This is the ONLY place a success message appears.
    function grBusySuccess() {
        grBusyStopTimer();
        const set = (id, txt) => { const el = grBusyEl(id); if (el) el.textContent = txt; };
        const show = (id, on) => { const el = grBusyEl(id); if (el) el.style.display = on ? "" : "none"; };
        show("grBusySpin", false);
        show("grBusyBar", false);
        show("grBusyWarn", false);
        const ic = grBusyEl("grBusyIcon");
        if (ic) {
            ic.className = "gr-busy-icon gr-busy-icon--ok";
            ic.innerHTML = grIc("check");
            ic.style.display = "";
        }
        set("grBusyTitle", "Upload successful");
        set("grBusyMsg", "Saved to the server and recorded. It is now visible in your uploads.");
        const secs = Math.round((Date.now() - busyStartedAt) / 1000);
        set("grBusyElapsed", "Took " + secs + "s");
        setTimeout(grBusyHide, 1600);   // let them read it, then get out of the way
    }

    // Not saved. Stays open until dismissed, so it cannot be missed.
    function grBusyFailed(reason, localId) {
        grBusyStopTimer();
        const set = (id, txt) => { const el = grBusyEl(id); if (el) el.textContent = txt; };
        const show = (id, on) => { const el = grBusyEl(id); if (el) el.style.display = on ? "" : "none"; };
        show("grBusySpin", false);
        show("grBusyBar", false);
        show("grBusyWarn", false);
        const ic = grBusyEl("grBusyIcon");
        if (ic) {
            ic.className = "gr-busy-icon gr-busy-icon--fail";
            ic.innerHTML = grIc("alert");
            ic.style.display = "";
        }
        set("grBusyTitle", "NOT saved — please re-upload");
        set("grBusyMsg", "This document did not reach the server, so it has NOT been saved. " + (reason || ""));
        set("grBusyElapsed", "");
        busyRetryId = localId || null;
        const acts = grBusyEl("grBusyActions");
        if (acts) acts.classList.add("show");
    }

    // Neither confirmed nor refused: the server could not be reached to
    // check. Saying either 'saved' or 'not saved' here would be a lie, and
    // a wrong 'not saved' is what makes members upload duplicates.
    function grBusyUnconfirmed(localId) {
        grBusyStopTimer();
        const set = (id, txt) => { const el = grBusyEl(id); if (el) el.textContent = txt; };
        const show = (id, on) => { const el = grBusyEl(id); if (el) el.style.display = on ? "" : "none"; };
        show("grBusySpin", false);
        show("grBusyBar", false);
        show("grBusyWarn", false);
        const ic = grBusyEl("grBusyIcon");
        if (ic) {
            ic.className = "gr-busy-icon gr-busy-icon--warn";
            ic.innerHTML = grIc("question");
            ic.style.display = "";
        }
        set("grBusyTitle", "Could not confirm — do not re-upload yet");
        set("grBusyMsg", "The network dropped before we could check whether this saved. Tap Refresh Data once you have signal and look for it in your uploads. Only upload it again if it is missing — otherwise you will create a duplicate.");
        set("grBusyElapsed", "");
        busyRetryId = localId || null;
        const acts = grBusyEl("grBusyActions");
        if (acts) acts.classList.add("show");
    }

    function grBusyHide() {
        grBusyStopTimer();
        const ov = grBusyEl("grBusyOverlay");
        if (ov) ov.classList.remove("open");
        busyRetryId = null;
    }

    function wireBusyOverlay() {
        const closeBtn = grBusyEl("grBusyClose");
        const retryBtn = grBusyEl("grBusyRetry");
        if (closeBtn && !closeBtn.dataset.wired) {
            closeBtn.dataset.wired = "1";
            closeBtn.addEventListener("click", grBusyHide);
        }
        if (retryBtn && !retryBtn.dataset.wired) {
            retryBtn.dataset.wired = "1";
            retryBtn.addEventListener("click", () => {
                const id = busyRetryId;
                grBusyHide();
                if (id) performUpload(id);
            });
        }
    }

    /* ====================================================
       MODULE STATE (survives page navigation — gr.js is a
       plain script, so background syncs keep running even
       if the user leaves the page; render functions all
       bail out safely if the DOM is gone)
    ==================================================== */
    let user = { email: "", displayName: "", isValidator: false };
    console.log("Gr.js loaded")
    let allRecords = [];                       // in-memory cache (server + optimistic)
    let recordsLoaded = false;                 // first successful fetch done?
    const pendingUploads = Object.create(null); // localId -> { file, meta } for retry
    const sessionMyIds = new Set();            // ids uploaded in this session (My-uploads safety net)

    // "My uploads" (Upload tab) — clickable stat filter + per-column filters
    let myStatFilter = "all";                  // all | validated | not_validated
    let myColFilters = { type: "", district: "", state: "", status: "", title: "" };

    // Detailed dashboard — clickable stat filter (state/district/month come from the filter bar)
    let dashStatFilter = "all";                 // all | validated | not_validated

    // The file chosen in the upload form, with its bytes already read.
    // { file, base64, error, promise } — see the change handler in wireUploadForm().
    let pickedFile = null;
    // Bumped on every new pick / reset so a slow over-4 MB check that
    // finishes late cannot act on a file that is no longer chosen.
    let largeCheckSeq = 0;

    /* ----------------------------------------------------------
       SPEED
       1. The last known records live in localStorage, so the table
          paints immediately on a cold load instead of waiting for
          Apps Script.
       2. A tiny "ver" call then tells us whether anything actually
          changed; the full list is only downloaded when it did.
       3. Rows render in windows, so a year of data (1000-1500 rows)
          never builds 20k DOM nodes at once.
    ---------------------------------------------------------- */
    const LS_KEY = "olf_gr_cache_v1";
    const LS_MAX_AGE = 7 * 24 * 60 * 60 * 1000;   // a week-old cache is still fine as a first paint
    const VER_MIN_GAP = 45000;                    // don't re-check the version more often than this
    const ROW_PAGE = 50;                          // rows added per window

    let dataVersion = "";
    let lastCheckAt = 0;
    let persistTimer = null;

    let dashRows = [], dashShown = 0;   // Dashboard windowing
    let myRows = [], myShown = 0;       // My uploads windowing

    // Paint from the previous session's data, if we still have it.
    function loadFromLocal() {
        try {
            const raw = localStorage.getItem(LS_KEY);
            if (!raw) return false;
            const box = JSON.parse(raw);
            if (!box || !Array.isArray(box.records) || !box.records.length) return false;
            if (Date.now() - (box.savedAt || 0) > LS_MAX_AGE) return false;
            allRecords = box.records;
            dataVersion = box.version || "";
            recordsLoaded = true;
            return true;
        } catch (e) {
            return false;
        }
    }

    // Throttled, and only ever stores server-confirmed records — an
    // in-flight upload must not come back to life after a refresh.
    function persistLocal() {
        if (persistTimer) return;
        persistTimer = setTimeout(() => {
            persistTimer = null;
            try {
                const clean = allRecords
                    .filter(r => !r._sync && !isLocal(r))
                    .map(r => {
                        const c = { ...r };
                        delete c._sync;
                        delete c._syncError;
                        return c;
                    });
                localStorage.setItem(LS_KEY, JSON.stringify({
                    version: dataVersion, savedAt: Date.now(), records: clean
                }));
            } catch (e) {
                // Out of quota or private mode — drop the cache and carry on.
                try { localStorage.removeItem(LS_KEY); } catch (e2) {}
            }
        }, 1200);
    }

    /* ====================================================
       MOUNT — called by the router after gr.html is injected
    ==================================================== */
    const GRCirculars = {
        mount() {
            const u = window.GR_CIRCULAR_USER || window.__olfUser || {};
            user = {
                email: (u.email || "").toLowerCase(),
                displayName: u.displayName || u.email || "Unknown",
                isValidator: !!u.isValidator
            };

            const root = document.getElementById("grPage");
            if (!root) return;

            applyRoleVisibility();
            wireTabs();
            wireTopRefresh();
            wireUploadForm();
            wireMyUploadsFilters();
            wireDashboardFilters();
            wireSummaryFilters();
            wireAnalyticsFilters();
            wireBusyOverlay();
            loadEmployeeDistricts();

            const who = document.getElementById("grWhoAmI");
            if (who) {
                who.innerHTML = `Signed in as <strong>${escHtml(user.email)}</strong>` +
                    (user.isValidator ? ` <span class="gr-badge gr-badge--val">Validator</span>` : "");
            }

            // Instant paint from memory, or from the stored copy on a cold
            // load, then check the server quietly in the background.
            if (!allRecords.length) loadFromLocal();
            refreshMonthOptions();
            renderMyUploads();
            renderSyncBanner();

            // Warn before closing the tab while any upload is still unsynced,
            // so an in-flight or failed upload isn't silently lost.
            if (!window.__grUnloadGuard) {
                window.__grUnloadGuard = true;
                window.addEventListener("beforeunload", (e) => {
                    if (unsyncedRecords().length) { e.preventDefault(); e.returnValue = ""; }
                });
            }
            const _banner = document.getElementById("grSyncBanner");
            if (_banner && !_banner.dataset.wired) {
                _banner.dataset.wired = "1";
                _banner.addEventListener("click", (e) => {
                    if (e.target.closest('[data-act="clearOrphans"]')) {
                        clearOrphanAttempts();
                        return;
                    }
                    if (e.target.closest('[data-act="gotoUpload"]')) {
                        const t = document.querySelector('#grPage .gr-tab[data-tab="upload"]');
                        if (t) t.click();
                    }
                });
            }

            syncRecords();
            // Settle anything left unfinished by a previous visit (a killed
            // tab, a phone that went to sleep) and report it accurately.
            reconcileAttempts();
        }
    };

    /* ====================================================
       ROLE-BASED VISIBILITY
       All three tabs are open to every member: Upload, Dashboard
       and Summary are all readable by anyone. What is restricted
       is the ability to ACT on a record — validating, rejecting and
       writing a remark stay validator-only. That is enforced in
       three places, so a non-validator has no route to a write:
         • detailedRowHtml() renders "View only" instead of the
           validate / reject buttons;
         • remarkCell() renders a read-only remark icon rather
           than the editable one;
         • handleValidation() and editRemark() both refuse outright
           if called anyway.
       The Summary tab is read-only by nature — it has no actions.
    ==================================================== */
    function applyRoleVisibility() {
        // Nothing to hide at the tab level any more. Kept as the single
        // place to put page-level role rules if they are ever needed,
        // and it tags the page so CSS can react to the role.
        const root = document.getElementById("grPage");
        if (root) root.classList.toggle("gr-role-validator", !!user.isValidator);
    }
    window.GRCirculars = GRCirculars;

    /* ====================================================
       TABS — pure client-side, render from cache instantly
    ==================================================== */
    function wireTabs() {
        const tabs = document.querySelectorAll("#grPage .gr-tab");
        tabs.forEach(tab => {
            tab.addEventListener("click", () => {
                const target = tab.dataset.tab;
                tabs.forEach(t => {
                    const on = t === tab;
                    t.classList.toggle("active", on);
                    t.setAttribute("aria-selected", on ? "true" : "false");
                    t.setAttribute("tabindex", on ? "0" : "-1");
                });
                document.querySelectorAll("#grPage .gr-panel").forEach(p => {
                    p.classList.toggle("active", p.dataset.panel === target);
                });
                if (target === "detailed") renderDetailed();
                if (target === "summary") renderSummary();
                if (target === "analytics") renderAnalytics();
                if (target === "upload") renderMyUploads();
            });
            // Keyboard: Left / Right / Home / End move between tabs (WAI-ARIA tabs pattern).
            tab.addEventListener("keydown", (e) => {
                const list = Array.from(tabs);
                const i = list.indexOf(tab);
                let next = -1;
                if (e.key === "ArrowRight") next = (i + 1) % list.length;
                else if (e.key === "ArrowLeft") next = (i - 1 + list.length) % list.length;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = list.length - 1;
                if (next < 0) return;
                e.preventDefault();
                list[next].focus();
                list[next].click();
            });
        });
    }

    /* ====================================================
       TOP "REFRESH DATA" BUTTON
       Stale-while-revalidate: the page keeps showing what it
       has; new data re-renders when it lands. `nocache: true`
       asks the backend to skip its CacheService read cache.
    ==================================================== */
    function wireTopRefresh() {
        const btn = document.getElementById("grRefreshAll");
        if (btn) btn.addEventListener("click", () => syncRecords({ force: true }));
    }

    function setRefreshBusy(busy) {
        const btn = document.getElementById("grRefreshAll");
        if (!btn) return;
        btn.classList.toggle("busy", busy);
        btn.disabled = busy;
    }

    /* ====================================================
       STATE / DISTRICT DROPDOWN HELPERS
    ==================================================== */
    function fillStateSelect(sel, { includeAll = false } = {}) {
        let html = includeAll
            ? `<option value="">All states</option>`
            : `<option value="" disabled selected>Select state…</option>`;
        Object.keys(STATE_LABELS).forEach(code => {
            html += `<option value="${code}">${escHtml(STATE_LABELS[code])}</option>`;
        });
        sel.innerHTML = html;
    }

    function fillDistrictSelect(sel, stateCode, { includeAll = false } = {}) {
        if (!stateCode) {
            sel.innerHTML = includeAll
                ? `<option value="">All districts</option>`
                : `<option value="" disabled selected>Select state first…</option>`;
            sel.disabled = !includeAll;
            return;
        }
        const list = STATE_DISTRICTS[stateCode] || [];
        let html = includeAll
            ? `<option value="">All districts</option>`
            : `<option value="" disabled selected>Select district…</option>`;
        list.forEach(d => { html += `<option value="${escHtml(d)}">${escHtml(d)}</option>`; });
        sel.innerHTML = html;
        sel.disabled = false;
    }

    /* ====================================================
       UPLOAD FORM (hidden until "+ Add New" is clicked)
    ==================================================== */
    function wireUploadForm() {
        const stateSel = document.getElementById("grUpState");
        const distSel = document.getElementById("grUpDistrict");
        if (!stateSel || !distSel) return;

        fillStateSelect(stateSel);
        fillDistrictSelect(distSel, "");

        stateSel.addEventListener("change", () => {
            fillDistrictSelect(distSel, stateSel.value);
        });

        // File-name display. NOTE: this must live here in gr.js —
        // inline <script> tags inside pages/*.html never execute,
        // because scripts injected via innerHTML are ignored.
        const fileInput = document.getElementById("grUpFile");
        const fileNameEl = document.getElementById("grUpFileName");
        if (fileInput && fileNameEl) {
            fileInput.addEventListener("change", () => {
                const f = (fileInput.files && fileInput.files[0]) || null;
                fileNameEl.textContent = f ? f.name : "No file chosen";

                // Check the size the moment it is picked, not at submit time, so
                // nobody fills in the whole form only to be refused at the end.
                const hintEl = document.getElementById("grUpFileHint");
                const setHint = (cls, txt) => {
                    if (!hintEl) return;
                    hintEl.className = "gr-file-hint gr-file-hint--" + cls;
                    hintEl.textContent = txt;
                };
                // Any check still running belongs to the previous file.
                largeCheckSeq++;
                setUploadBtnChecking(false);

                if (f && f.size > FILE_MAX_LIMIT) {
                    fileInput.value = "";
                    fileNameEl.textContent = "No file chosen";
                    pickedFile = null;
                    setHint("err", "This PDF is " + fmtBytes(f.size) + " — too large to upload (the limit is 10 MB, and over 4 MB only from a laptop). Please re-scan it in Document or Black & White mode, which usually makes it much smaller, then choose it again.");
                    appAlert({
                        title: "File is too large",
                        type: "error",
                        message: "\"" + f.name + "\" is " + fmtBytes(f.size) + ". Nothing over 10 MB can be uploaded.\n\nPlease re-scan the document in Document or Black & White mode (not Colour/Photo) and choose it again — that usually brings it under 1 MB."
                    });
                    return;
                }
                // Over 4 MB: allowed only after the device / server / speed
                // check passes. It starts below, once the bytes are being read.
                const isLargeFile = !!(f && f.size > FILE_HARD_LIMIT);

                // Beyond size: can this connection actually carry it?
                const pre = f ? assessUpload(f.size) : null;
                if (isLargeFile) {
                    // The hint is set by startLargeCheck().
                } else if (pre && pre.verdict === "impossible") {
                    setHint("err", pre.reason === "offline"
                        ? "You have no internet connection right now, so this cannot be uploaded. Connect first, then try again."
                        : "Upload is not possible on " + connectionLabel(pre.info) + ": a " + fmtBytes(f.size) +
                          " file would need about " + Math.round(pre.secs) + " seconds and will fail. Move to a better signal, or re-scan the document smaller.");
                } else if (f && f.size > FILE_SOFT_LIMIT) {
                    setHint("warn", "Large file (" + fmtBytes(f.size) + "). This will still upload, but it may take a minute or more on a mobile network — keep the page open until it finishes.");
                } else if (pre && pre.verdict === "slow") {
                    setHint("warn", "Your connection is slow (" + connectionLabel(pre.info) + "). This should still work but may take around " + Math.round(pre.secs) + " seconds — keep the page open.");
                } else if (f) {
                    setHint("info", "Good size (" + fmtBytes(f.size) + ").");
                } else {
                    setHint("info", "PDF up to 4 MB (up to 10 MB from a laptop with good internet). Under 2 MB uploads fastest — scan in Document or Black & White mode to keep it small.");
                }

                // A picked file is only a REFERENCE to something on disk. If the
                // form then sits open for a few minutes (screen locked, tab in the
                // background), Android can release that reference and the read at
                // upload time fails. So grab the bytes right now, while the handle
                // is certainly still good, and reuse them later.
                pickedFile = null;
                if (!f) return;
                const entry = {
                    file: f,
                    base64: null,   // filled in when the read below resolves
                    error: ""
                };
                pickedFile = entry;
                entry.promise = fileToBase64(f)
                    .then(b64 => { entry.base64 = b64; return b64; })
                    .catch(err => {
                        entry.error = (err && err.message) || "Could not read the selected file";
                        return null;   // handled at upload time; never an unhandled rejection
                    });
                if (isLargeFile) startLargeCheck(entry);
            });
        }

        const addBtn = document.getElementById("grAddNewBtn");
        const cancelBtn = document.getElementById("grFormCancelBtn");
        const closeX = document.getElementById("grFormCloseX");
        const overlay = document.getElementById("grFormModalOverlay");
        if (addBtn) addBtn.addEventListener("click", () => toggleUploadForm(true));
        if (cancelBtn) cancelBtn.addEventListener("click", () => toggleUploadForm(false));
        if (closeX) closeX.addEventListener("click", () => toggleUploadForm(false));
        // Click on the dark backdrop (not the box itself) closes the popup.
        if (overlay) overlay.addEventListener("click", (e) => {
            if (e.target === overlay) toggleUploadForm(false);
        });
        // Escape closes the popup while it's open.
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && overlay && overlay.classList.contains("open")) {
                toggleUploadForm(false);
            }
        });

        const submitBtn = document.getElementById("grUploadBtn");
        if (submitBtn) submitBtn.addEventListener("click", (e) => { e.preventDefault(); submitUpload(); });

        // Description popup: close on Escape (the modal itself is created lazily in JS by openDescModal).
        document.addEventListener("keydown", (e) => {
            const o = document.getElementById("grDescModalOverlay");
            if (e.key === "Escape" && o && o.classList.contains("open")) closeDescModal();
        });
    }

    /* ====================================================
       MY UPLOADS — clickable stat cards + per-column filters
       All client-side / plain HTML controls, applied on top
       of the in-memory cache — no extra network calls.
    ==================================================== */
    function wireMyUploadsFilters() {
        const row = document.getElementById("grMyStatRow");
        if (row) {
            row.querySelectorAll(".gr-mystat").forEach(btn => {
                btn.addEventListener("click", () => {
                    myStatFilter = btn.dataset.filter;
                    row.querySelectorAll(".gr-mystat").forEach(b => {
                        b.classList.toggle("active", b === btn);
                        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
                    });
                    renderMyUploads();
                });
            });
        }

        const filterRow = document.getElementById("grMyFilterRow");
        if (!filterRow) return;
        filterRow.querySelectorAll(".gr-col-filter").forEach(sel => {
            sel.addEventListener("change", () => {
                myColFilters[sel.dataset.col] = sel.value;
                renderMyUploads();
            });
        });
        filterRow.querySelectorAll(".gr-col-filter-text").forEach(inp => {
            inp.addEventListener("input", () => {
                myColFilters[inp.dataset.col] = inp.value.trim().toLowerCase();
                renderMyUploads();
            });
        });
    }

    // Rebuilds the <option> lists for the dropdown column filters from
    // whatever values actually exist in the user's own records, so the
    // filters never offer choices that would return zero rows.
    function populateMyColumnFilterOptions(mine) {
        const distinct = (fn) => [...new Set(mine.map(fn).filter(Boolean))].sort();
        const fillSelect = (col, values, current) => {
            const sel = document.querySelector(`#grMyFilterRow .gr-col-filter[data-col="${col}"]`);
            if (!sel) return;
            let html = `<option value="">All</option>`;
            values.forEach(v => { html += `<option value="${escHtml(v)}" ${v === current ? "selected" : ""}>${escHtml(v)}</option>`; });
            sel.innerHTML = html;
        };
        fillSelect("type", distinct(r => r.type), myColFilters.type);
        fillSelect("district", distinct(r => r.district), myColFilters.district);
        fillSelect("state", distinct(r => STATE_LABELS[r.state] || r.state), myColFilters.state);
        fillSelect("status", ["Validated", "Pending", "Rejected"], myColFilters.status);
    }

    function applyMyFilters(mine) {
        return mine.filter(r => {
            const status = (r.status || "Pending");
            if (myStatFilter === "validated" && status.toLowerCase() !== "validated") return false;
            if (myStatFilter === "not_validated" && status.toLowerCase() === "validated") return false;

            if (myColFilters.type && r.type !== myColFilters.type) return false;
            if (myColFilters.district && r.district !== myColFilters.district) return false;
            if (myColFilters.state && (STATE_LABELS[r.state] || r.state) !== myColFilters.state) return false;
            if (myColFilters.status && status !== myColFilters.status) return false;
            if (myColFilters.title && !String(r.title || "").toLowerCase().includes(myColFilters.title)) return false;
            return true;
        });
    }

    function toggleUploadForm(show) {
        const overlay = document.getElementById("grFormModalOverlay");
        if (!overlay) return;
        overlay.classList.toggle("open", show);
        if (show) {
            const title = document.getElementById("grUpTitle");
            if (title) setTimeout(() => title.focus(), 50);
            // Re-open the connection to Apps Script now, while the form is being
            // filled in, so the upload itself doesn't pay the cold-start cost of
            // a fresh TLS handshake + redirect hop. Cheap (a few bytes) and
            // entirely best-effort — a failure here changes nothing.
            try { api({ action: "ver" }).catch(() => {}); } catch (e) {}
        }
    }

    /* ====================================================
       OPTIMISTIC UPLOAD
       The record appears in the UI immediately; the file is
       read + sent to Drive in the background. Failures leave
       a Retry / Discard row instead of losing the entry.
    ==================================================== */
    function submitUpload() {
        const type = (document.querySelector("#grPage input[name='grType']:checked") || {}).value;
        const state = document.getElementById("grUpState").value;
        const district = document.getElementById("grUpDistrict").value;
        const title = document.getElementById("grUpTitle").value.trim();
        const description = document.getElementById("grUpDesc").value.trim();
        const docDate = document.getElementById("grUpDate").value;
        const fileInput = document.getElementById("grUpFile");
        const file = fileInput.files && fileInput.files[0];

        const errors = [];
        if (!type) errors.push("Choose whether this is a GR or a Circular.");
        if (!state) errors.push("Select a state.");
        if (!district) errors.push("Select a district.");
        if (!title) errors.push("Enter a title.");
        if (!docDate) errors.push("Enter the date of the GR / Circular.");
        if (!file) errors.push("Choose a file to upload.");
        // Safety net: the pick-time check is the real gate, but never let an
        // oversized file through even if the input was set some other way.
        if (file && file.size > FILE_MAX_LIMIT) {
            errors.push("The file is " + fmtBytes(file.size) + " — the maximum is 10 MB. Please re-scan it smaller.");
        } else if (file && file.size > FILE_HARD_LIMIT) {
            // Over 4 MB: only a file that passed the device / server / speed check.
            const pf = (pickedFile && pickedFile.file === file) ? pickedFile : null;
            if (pf && pf.largeStatus === "checking") {
                appAlert({
                    title: "Still checking the file",
                    type: "info",
                    message: "This file is over 4 MB, so the device, internet speed and server are being checked first. It takes about 10 seconds — press Upload again once the check under the file box says it passed."
                });
                return;
            }
            if (pf && pf.largeStatus === "ok" && Date.now() - (pf.largeCheckedAt || 0) > LARGE_CHECK_FRESH_MS) {
                // Passed, but long ago — the connection may have changed since.
                appAlert({
                    title: "Re-checking the connection",
                    type: "info",
                    message: "The speed check for this large file was done more than 10 minutes ago, so it is being run again. Press Upload once it passes."
                });
                startLargeCheck(pf);
                return;
            }
            if (!pf || pf.largeStatus !== "ok") errors.push(LARGE_FILE_MSG);
        }

        if (errors.length) {
            appAlert({ title: "Please complete the form", type: "warning", list: errors });
            return;
        }

        // --- Pre-flight: is this even possible right now? -----------------
        // Refusing here is kinder than a three-minute wait that ends in
        // failure, and it stops the member believing the document is safe.
        const pre = assessUpload(file.size);
        if (pre.verdict === "impossible") {
            appAlert({
                title: "Upload is not possible right now",
                type: "error",
                message: pre.reason === "offline"
                    ? "Your device has no internet connection, so this document cannot be sent to the server.\n\nNothing has been saved. Please connect to a network and upload it again."
                    : "You are on " + connectionLabel(pre.info) + ", and a " + fmtBytes(file.size) +
                      " file needs roughly " + Math.round(pre.secs) + " seconds to upload — more than the connection will hold.\n\nNothing has been saved. Please either move to a place with better signal, or re-scan the document in Document / Black & White mode to make it smaller, then upload again."
            });
            return;
        }
        if (pre.verdict !== "ok" && isLowEndDevice(pre.info)) {
            console.warn("Low-end device on a slow link — upload may struggle.", pre.info);
        }

        // --- Optimistic insert: visible instantly ---
        const localId = "local-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
        const nowIso = new Date().toISOString();
        const optimistic = {
            srNo: "",
            recordId: localId,
            type, title, description, docDate,
            state,
            stateLabel: STATE_LABELS[state] || state,
            district,
            uploadedBy: user.displayName,
            uploadedByEmail: user.email,
            uploadTimestamp: nowIso,
            status: "Pending",
            validatedBy: "",
            validatedTimestamp: "",
            fileName: file.name,
            fileUrl: "",
            _sync: "uploading",
            _syncError: ""
        };
        allRecords.unshift(optimistic);
        sessionMyIds.add(localId);
        pendingUploads[localId] = {
            file,
            // Bytes captured when the file was picked (see wireUploadForm).
            // Survives the OS releasing the file handle while the form was open.
            picked: (pickedFile && pickedFile.file === file) ? pickedFile : null,
            meta: {
                action: "upload",
                // Stable across retries so the backend can dedup and never
                // create a duplicate file/row for the same upload attempt.
                clientUploadId: localId,
                type,
                state,
                stateLabel: STATE_LABELS[state] || state,
                district,
                title,
                description,
                docDate,
                uploadedBy: user.email,
                uploadedByName: user.displayName
            }
        };

        // Journalled BEFORE the upload starts, so that even if the phone
        // kills this tab mid-flight, the next visit can tell the member
        // exactly what happened to this document.
        journalAdd({
            clientUploadId: localId,
            localId,
            title, type, district, docDate,
            fileName: file.name,
            sizeBytes: file.size || 0,
            startedAt: new Date().toISOString()
        });

        toggleUploadForm(false);
        resetUploadForm();
        refreshMonthOptions();
        rerenderAll();

        performUpload(localId); // background, not awaited
    }

    async function performUpload(localId) {
        const p = pendingUploads[localId];
        if (!p) return;

        // Blur and lock the page for the whole attempt. Nothing else can be
        // touched until the server has either confirmed or refused.
        grBusyShow(p.file.name, p.file.size || 0);

        setSync(localId, "uploading", "");
        renderMyUploads();

        // --- 1. Get the file's bytes -------------------------------------
        // Prefer the copy taken when the file was picked; only fall back to
        // reading from disk if that isn't available.
        let fileBase64 = null;
        if (p.picked) {
            try { await p.picked.promise; } catch (e) {}
            if (p.picked.base64) fileBase64 = p.picked.base64;
        }
        if (fileBase64 == null) {
            try {
                fileBase64 = await fileToBase64(p.file);
            } catch (readErr) {
                const msg = "The phone released the file while the form was open. Please choose the file again and re-upload.";
                console.error(readErr);
                setSync(localId, "failed", msg);
                grBusyFailed(msg, localId);
                notify("NOT saved — " + msg, "error");
                refreshMonthOptions();
                rerenderAll();
                return;
            }
        }

        // --- 2. Send it, retrying transient failures ----------------------
        // A phone that has been idle loses its warm connection to Google, so
        // the first attempt after a pause can fail instantly. The backoff is
        // deliberately generous: a rural link often needs several seconds to
        // come back, and a too-quick retry just fails again.
        // This cannot create a duplicate: the backend dedups on
        // clientUploadId, which is identical across every attempt.
        const MAX_TRIES = 3;
        const BACKOFF = [2000, 5000];   // after attempt 1, then after attempt 2
        let lastErr = null;
        for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
            try {
                const data = await api({
                    ...p.meta,
                    fileBase64,
                    fileName: p.file.name,
                    mimeType: p.file.type || "application/octet-stream"
                }, { timeoutMs: uploadTimeoutFor(p.file.size || 0) });

                if (data.version) dataVersion = String(data.version);

                // A success reply WITHOUT a record is not proof of anything.
                // Claiming success here is exactly how a row could show as
                // uploaded and then vanish on refresh, so verify instead.
                if (!data.record) {
                    grBusyNote("Confirming with the server…");
                    const v = await verifyUploadSaved(p.meta.clientUploadId);
                    if (v.known && v.exists && v.record) {
                        adoptSavedRecord(localId, v.record);
                        grBusySuccess();
                        refreshMonthOptions();
                        rerenderAll();
                        return;
                    }
                    if (!v.known) {
                        setSync(localId, "unknown", "The server accepted the upload but it could not be confirmed.");
                        grBusyUnconfirmed(localId);
                        refreshMonthOptions();
                        rerenderAll();
                        return;
                    }
                    // Verified absent: it genuinely did not save.
                    const miss = "The server replied but the record was not written. Please upload it again.";
                    setSync(localId, "failed", miss);
                    grBusyFailed(miss, localId);
                    refreshMonthOptions();
                    rerenderAll();
                    return;
                }

                // Confirmed: a real server record came back.
                adoptSavedRecord(localId, data.record);
                grBusySuccess();
                refreshMonthOptions();
                rerenderAll();
                return;
            } catch (err) {
                lastErr = err;
                // A timeout may mean the file DID save and only the reply was
                // lost, so re-sending blindly wastes another 3 minutes of the
                // member's data. Stop and tell them to refresh and check.
                if (err && err.code === "timeout") break;
                if (attempt < MAX_TRIES) {
                    const wait = BACKOFF[attempt - 1] || 5000;
                    grBusyNote("Connection problem — trying again (attempt " + (attempt + 1) + " of " + MAX_TRIES + ")…");
                    setSync(localId, "uploading", "Retrying " + (attempt + 1) + "/" + MAX_TRIES + "…");
                    renderMyUploads();
                    await new Promise(r => setTimeout(r, wait));
                }
            }
        }

        // --- 3. Out of attempts: find out what actually happened ----------
        // Never guess. A dropped connection can hide a save that DID happen
        // (the request completed, only the reply was lost), and telling the
        // member 'not saved' in that case is what produces duplicates.
        console.error(lastErr);
        const reason = (lastErr && lastErr.message) || "Unknown error.";

        grBusyNote("Checking with the server whether it saved…");
        let v = await verifyUploadSaved(p.meta.clientUploadId);
        // After a timeout the server may still be finishing the write — a big
        // file takes 20-30 s to land in Drive — so 'not there yet' is checked
        // once more before anyone is told it did not save.
        if (lastErr && lastErr.code === "timeout" && v.known && !v.exists) {
            grBusyNote("Not on the server yet — checking once more in 20 seconds…");
            await new Promise(r => setTimeout(r, 20000));
            v = await verifyUploadSaved(p.meta.clientUploadId);
        }

        if (v.known && v.exists && v.record) {
            // It did save after all.
            adoptSavedRecord(localId, v.record);
            grBusySuccess();
            notify("Saved (the reply was lost, but the record is on the server)", "success");
            refreshMonthOptions();
            rerenderAll();
            return;
        }

        if (!v.known) {
            setSync(localId, "unknown", reason + " We also could not reach the server to check whether it saved.");
            grBusyUnconfirmed(localId);
            notify("Could not confirm whether this saved — do not re-upload yet.", "error");
            refreshMonthOptions();
            rerenderAll();
            return;
        }

        // Verified: definitely not in the backend.
        setSync(localId, "failed", reason);
        grBusyFailed(reason, localId);
        notify("NOT saved — " + reason, "error");
        refreshMonthOptions();
        rerenderAll();
    }

    /**
     * Swap the local placeholder for the confirmed server record. Only
     * called once the backend has been shown to hold it — which is what
     * makes it safe to persist and to stop journalling.
     */
    function adoptSavedRecord(localId, record) {
        const idx = allRecords.findIndex(r => String(r.recordId) === String(localId));
        sessionMyIds.add(String(record.recordId));
        if (idx >= 0) allRecords[idx] = record;
        else allRecords.unshift(record);
        delete pendingUploads[localId];
        sessionMyIds.delete(localId);
        journalRemove(localId);          // settled: no orphan warning needed
        orphanAttempts = orphanAttempts.filter(a => a.clientUploadId !== localId);
        persistLocal();
    }

    function setSync(recordId, state, msg) {
        const rec = allRecords.find(r => String(r.recordId) === String(recordId));
        if (rec) { rec._sync = state; rec._syncError = msg || ""; }
    }

    function resetUploadForm() {
        document.querySelectorAll("#grPage input[name='grType']").forEach(r => r.checked = false);
        const state = document.getElementById("grUpState");
        const dist = document.getElementById("grUpDistrict");
        if (state) state.value = "";
        if (dist) fillDistrictSelect(dist, "");
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal("grUpTitle", "");
        setVal("grUpDesc", "");
        setVal("grUpDate", "");
        setVal("grUpFile", "");
        // The in-flight upload keeps its own reference to the old entry,
        // so dropping this one never disturbs a pending send.
        pickedFile = null;
        largeCheckSeq++;                 // any running over-4 MB check is now stale
        setUploadBtnChecking(false);
        const fn = document.getElementById("grUpFileName");
        if (fn) fn.textContent = "No file chosen";
        const fh = document.getElementById("grUpFileHint");
        if (fh) {
            fh.className = "gr-file-hint gr-file-hint--info";
            fh.textContent = "PDF up to 4 MB (up to 10 MB from a laptop with good internet). Under 2 MB uploads fastest — scan in Document or Black & White mode to keep it small.";
        }
    }

    /* ====================================================
       DATA LOADING (stale-while-revalidate)
       Never blanks the screen once data has loaded — new
       results simply re-render when they arrive. Optimistic
       and in-flight records are preserved across merges.
    ==================================================== */
    /**
     * The cheap path: ask only whether the data changed. A "ver" reply is
     * a few bytes against a payload that reaches ~1.5 MB at a full year of
     * records, so an unchanged dataset costs one tiny round trip and the
     * screen never blanks. Falls back to a full load on any doubt.
     */
    async function syncRecords({ force = false } = {}) {
        if (force) {
            lastCheckAt = Date.now();
            return loadRecords({ nocache: true });
        }
        if (!allRecords.length || !dataVersion) return loadRecords();
        if (Date.now() - lastCheckAt < VER_MIN_GAP) return;   // just checked

        lastCheckAt = Date.now();
        try {
            const data = await api({ action: "ver" });
            if (data.version && String(data.version) === String(dataVersion)) return;
        } catch (err) {
            // Older backend without the "ver" action, or a blip: just reload.
            console.warn("Version check failed, falling back to a full load.", err);
        }
        return loadRecords();
    }

    async function loadRecords({ nocache = false } = {}) {
        const firstLoad = !recordsLoaded;
        if (firstLoad) {
            setLoadingBody("grMyBody", 11, "Loading your uploads…");
            setLoadingBody("grDetailedBody", 13, "Loading records…");
        }
        setRefreshBusy(true);
        try {
            const data = await api({ action: "list", nocache: !!nocache });
            mergeServerRecords(Array.isArray(data.records) ? data.records : []);
            recordsLoaded = true;
            if (data.version) dataVersion = String(data.version);
            persistLocal();
            refreshMonthOptions();
            rerenderAll();
        } catch (err) {
            console.error(err);
            if (firstLoad) {
                setEmptyBody("grMyBody", 11, "alert", err.message);
                setEmptyBody("grDetailedBody", 13, "alert", err.message);
            } else {
                notify("Refresh failed: " + err.message, "error");
            }
        } finally {
            setRefreshBusy(false);
        }
    }

    // Server list wins, except for records with a sync in flight
    // (uploading / failed / saving) — those keep their local copy
    // so the user's pending work never flickers away.
    function mergeServerRecords(server) {
        const inflight = new Map(
            allRecords.filter(r => r._sync).map(r => [String(r.recordId), r])
        );
        const merged = server.map(r => inflight.get(String(r.recordId)) || r);
        const serverIds = new Set(server.map(r => String(r.recordId)));
        const extras = [...inflight.values()].filter(r => !serverIds.has(String(r.recordId)));
        allRecords = [...extras, ...merged];
    }

    function refreshMonthOptions() {
        const months = [...new Set(allRecords.map(r => monthKeyFromDate(r.docDate)).filter(Boolean))]
            .sort().reverse();

        ["grDashMonth", "grSumMonth"].forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const prev = sel.value;
            const prevWasSet = sel.dataset.touched === "1";
            // "All months" is the default (Select All) — selected unless
            // the person already chose something specific themselves.
            let html = `<option value="" ${prevWasSet && prev ? "" : "selected"}>All months</option>`;
            months.forEach(m => {
                html += `<option value="${m}" ${m === prev ? "selected" : ""}>${escHtml(monthLabel(m))}</option>`;
            });
            sel.innerHTML = html;
            if (!sel.dataset.wiredTouch) {
                sel.dataset.wiredTouch = "1";
                sel.addEventListener("change", () => { sel.dataset.touched = "1"; });
            }
        });
        refreshValidatorOptions();
    }

    // Populates the Summary page's "Validator" filter with the distinct
    // validator EMAILS found in the data (validatedBy is always the email —
    // it's exactly what's sent to the backend when a record is validated).
    // Hidden entirely when there's zero or one validator — nothing to pick
    // between. Defaults to "All validators" (Select All).
    function refreshValidatorOptions() {
        const sel = document.getElementById("grSumValidator");
        const wrap = document.getElementById("grSumValidatorWrap");
        if (!sel || !wrap) return;

        const emails = [...new Set(
            allRecords
                .filter(r => (r.status || "").toLowerCase() === "validated" && r.validatedBy)
                .map(r => String(r.validatedBy).toLowerCase())
        )].sort();

        if (emails.length <= 1) {
            wrap.style.display = "none";
            sel.innerHTML = `<option value="">All validators</option>`;
            return;
        }

        wrap.style.display = "flex";
        const prev = sel.value;
        let html = `<option value="">All validators</option>`;
        emails.forEach(email => {
            html += `<option value="${escHtml(email)}" ${email === prev ? "selected" : ""}>${escHtml(email)}</option>`;
        });
        sel.innerHTML = html;
    }

    /* ====================================================
       UNSYNCED-UPLOAD VISIBILITY
       A record is "unsynced" until the backend confirms it: it is still
       uploading, it failed, or it is a local-only optimistic row. These
       exist only in this browser — nobody else can see them and they are
       not in the sheet yet. Surface that plainly so an upload can't look
       saved when it isn't.
    ==================================================== */
    function unsyncedRecords() {
        return allRecords.filter(r => r._sync === "uploading" || r._sync === "failed" ||
                                      r._sync === "unknown" || isLocal(r));
    }

    function renderSyncBanner() {
        const el = document.getElementById("grSyncBanner");
        if (!el) return;
        const list = unsyncedRecords();

        // Documents from an earlier visit that were never confirmed. These are
        // the ones that used to disappear without a word — now they are named.
        const notSaved = orphanAttempts.filter(a => a.state === "not-saved");
        const unconf   = orphanAttempts.filter(a => a.state === "unconfirmed");

        if (!list.length && !orphanAttempts.length) {
            el.style.display = "none"; el.innerHTML = ""; return;
        }

        const parts = [];
        const failed = list.filter(r => r._sync === "failed").length;
        const unknown = list.filter(r => r._sync === "unknown").length;
        const busy = list.length - failed - unknown;
        if (busy)    parts.push(busy + " upload" + (busy > 1 ? "s" : "") + " still sending");
        if (failed)  parts.push(failed + " did NOT save");
        if (unknown) parts.push(unknown + " could not be confirmed");

        let extra = "";
        if (notSaved.length) {
            const names = notSaved.map(a => a.title || a.fileName).slice(0, 3).join(", ");
            extra += " Earlier document" + (notSaved.length > 1 ? "s" : "") + " that did NOT reach the server: " +
                     names + (notSaved.length > 3 ? " and " + (notSaved.length - 3) + " more" : "") +
                     ". Please upload " + (notSaved.length > 1 ? "them" : "it") + " again.";
        }
        if (unconf.length) {
            extra += " " + unconf.length + " earlier upload" + (unconf.length > 1 ? "s" : "") +
                     " could not be confirmed — tap Refresh Data and check your list before re-uploading.";
        }

        const bad = failed || unknown || orphanAttempts.length;
        // Join the clauses into one readable sentence rather than running
        // them together, since this banner is the main thing a worried
        // member reads.
        let head = parts.join(", ");
        if (head) head += (busy && !bad) ? " — keep this page open until it finishes." : ".";
        const msg = (head + extra).trim();

        el.className = "gr-banner " + (bad ? "gr-banner--fail" : "gr-banner--busy");
        el.innerHTML =
            '<span class="gr-banner-ic">' + grIc("alert") + '</span>' +
            '<span class="gr-banner-msg">' + escHtml(msg) + '</span>' +
            '<button type="button" class="gr-banner-btn" data-act="gotoUpload">View</button>' +
            (orphanAttempts.length
                ? '<button type="button" class="gr-banner-btn" data-act="clearOrphans">Done — remove</button>'
                : '');
        el.style.display = "flex";
    }

    // Re-render everything that's currently on screen.
    function rerenderAll() {
        renderSyncBanner();
        renderMyUploads();
        const active = document.querySelector("#grPage .gr-tab.active");
        if (!active) return;
        if (active.dataset.tab === "detailed") renderDetailed();
        if (active.dataset.tab === "summary") renderSummary();
        if (active.dataset.tab === "analytics") renderAnalytics();
    }

    /* ====================================================
       "MY UPLOADS" LIST (Upload tab)
       Shows only the signed-in user's records.
    ==================================================== */
    function myRecords() {
        const email = user.email;
        return allRecords.filter(r =>
            sessionMyIds.has(String(r.recordId)) ||
            (r.uploadedByEmail && String(r.uploadedByEmail).toLowerCase() === email) ||
            (!r.uploadedByEmail && String(r.uploadedBy || "").toLowerCase() === email)
        ).sort((a, b) => cmpStr(b.uploadTimestamp, a.uploadTimestamp));
    }

    function renderMyUploads() {
        normalizeRecords();
        const body = document.getElementById("grMyBody");
        if (!body) return;

        if (!recordsLoaded && allRecords.length === 0) return; // initial loading row stays

        const mine = myRecords();

        // Stat cards always reflect the FULL set of the user's uploads,
        // regardless of the column filters currently applied.
        const validatedCount = mine.filter(r => (r.status || "").toLowerCase() === "validated").length;
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt("grMyStatTotal", mine.length);
        setTxt("grMyStatValidated", validatedCount);
        setTxt("grMyStatPending", mine.length - validatedCount);

        populateMyColumnFilterOptions(mine);
        const shown = applyMyFilters(mine);

        const meta = document.getElementById("grMyMeta");
        if (meta) {
            meta.textContent = mine.length
                ? `${shown.length} of ${mine.length} upload${mine.length === 1 ? "" : "s"} shown`
                : "";
        }

        if (!mine.length) {
            setEmptyBody("grMyBody", 11, "folder", "You haven't uploaded any GRs / Circulars yet. Click “+ Add New GR / Circular” to get started.");
            return;
        }
        if (!shown.length) {
            setEmptyBody("grMyBody", 11, "inbox", "No uploads match the current filters.");
            return;
        }

        const wrap = tableWrap("upload");
        const prevTop = wrap ? wrap.scrollTop : 0;
        const keep = Math.max(ROW_PAGE, myShown);   // keep what the user already scrolled through

        myRows = shown;
        myShown = 0;
        body.innerHTML = "";
        wireMyRowActions();
        wireLazyScroll("upload");
        appendMyRows(keep);
        restoreScroll(wrap, prevTop);
    }

    function appendMyRows(count) {
        const body = document.getElementById("grMyBody");
        if (!body) return;
        const next = myRows.slice(myShown, myShown + (count || ROW_PAGE));
        if (!next.length) return;
        body.insertAdjacentHTML("beforeend",
            next.map((r, i) => myRowHtml(r, myShown + i + 1)).join(""));
        myShown += next.length;
    }

    // One delegated listener per table instead of one per button — rows
    // are appended in windows, so per-row wiring would stack duplicates.
    function wireMyRowActions() {
        const body = document.getElementById("grMyBody");
        if (!body || body.dataset.wired === "1") return;
        body.dataset.wired = "1";
        body.addEventListener("click", (e) => {
            const btn = e.target.closest("button[data-act]");
            if (!btn) return;
            const act = btn.dataset.act;
            if (act === "retry") performUpload(btn.dataset.id);
            else if (act === "discard") discardFailedUpload(btn.dataset.id);
            else if (act === "remark") openDescModal(btn.dataset.desc || "", "Validator remark");
            else if (act === "why") openDescModal(btn.dataset.desc || "Upload failed", "Why the upload failed");
        });
    }

    /* Writing scrollTop straight after an insert forces a synchronous
       layout and blocks the frame. When there is nothing to restore
       (the common case - the list is at the top) skip it entirely,
       otherwise let the browser lay out first and restore on the next
       frame. */
    function restoreScroll(wrap, top) {
        if (!wrap || !top) return;
        requestAnimationFrame(() => { wrap.scrollTop = top; });
    }

    function tableWrap(panel) {
        return document.querySelector(`#grPage .gr-panel[data-panel="${panel}"] .gr-table-wrap`);
    }

    // Adds the next window of rows as the user nears the bottom.
    function wireLazyScroll(panel) {
        const wrap = tableWrap(panel);
        if (!wrap || wrap.dataset.lazy === "1") return;
        wrap.dataset.lazy = "1";
        wrap.addEventListener("scroll", () => {
            if (wrap.scrollTop + wrap.clientHeight < wrap.scrollHeight - 260) return;
            if (panel === "detailed") appendDetailedRows(); else appendMyRows();
        });
    }

    function myRowHtml(r, sr) {
        let fileCell;
        if (r._sync === "uploading") {
            fileCell = `<span class="gr-sync gr-sync--busy">${grIc("hourglass")} Uploading…</span>`;
        } else if (r._sync === "failed") {
            fileCell = `<button type="button" class="gr-sync gr-sync--fail" data-act="why" data-desc="${escHtml(r._syncError || "Upload failed")}" title="Tap to see why" style="font:inherit;font-size:11px;font-weight:700;border:0;cursor:pointer;">${grIc("alert")} NOT saved</button>`;
        } else if (r._sync === "unknown") {
            fileCell = `<button type="button" class="gr-sync gr-sync--unknown" data-act="why" data-desc="${escHtml(r._syncError || "Could not confirm")}" title="Tap to see why" style="font:inherit;font-size:11px;font-weight:700;border:0;cursor:pointer;">? Unconfirmed</button>`;
        } else if (r.fileUrl) {
            fileCell = `<a href="${escHtml(r.fileUrl)}" target="_blank" rel="noopener" class="gr-file-link gr-file-icon" title="Open file">${grIc("file")}</a>`;
        } else {
            fileCell = "—";
        }

        let actionCell = `<span class="gr-muted">—</span>`;
        if (r._sync === "failed" || r._sync === "unknown") {
            actionCell = `
                <div class="gr-row-actions">
                    <button class="gr-btn-mini gr-btn-retry" data-act="retry" data-id="${escHtml(r.recordId)}">${grIc("retry")} Retry</button>
                    <button class="gr-btn-mini gr-btn-discard" data-act="discard" data-id="${escHtml(r.recordId)}">${grIc("x")}</button>
                </div>`;
        } else if (r._sync === "uploading") {
            actionCell = `<span class="gr-muted">…</span>`;
        }

        return `
        <tr>
            <td>${sr}</td>
            <td>${typeCell(r.type)}</td>
            <td class="gr-td-title">${escHtml(r.title)}</td>
            <td class="gr-td-date">${fmtDate(r.docDate)}</td>
            <td>${escHtml(r.district)}</td>
            <td>${stateCell(r.state)}</td>
            <td>${fileCell}</td>
            <td>${statusChip(r.status)}</td>
            <td class="gr-td-icon">${remarkCell(r, false)}</td>
            <td><div class="gr-ts">${fmtDateTime(r.uploadTimestamp)}</div></td>
            <td>${actionCell}</td>
        </tr>`;
    }

    async function discardFailedUpload(localId) {
        const confirmed = await appConfirm({
            title: "Discard this upload?",
            type: "warning",
            message: "This entry never reached the server. Discard it? You can upload it again later.",
            confirmText: "Discard",
            cancelText: "Keep"
        });
        if (!confirmed) return;
        allRecords = allRecords.filter(r => String(r.recordId) !== String(localId));
        delete pendingUploads[localId];
        sessionMyIds.delete(localId);
        journalRemove(localId);
        refreshMonthOptions();
        rerenderAll();
    }

    /* ====================================================
       DETAILED DASHBOARD (rows + validate / reject)
    ==================================================== */
    function wireDashboardFilters() {
        const stateSel = document.getElementById("grDashState");
        const distSel = document.getElementById("grDashDistrict");
        const monthSel = document.getElementById("grDashMonth");
        if (!stateSel || !distSel || !monthSel) return;

        fillStateSelect(stateSel, { includeAll: true });
        fillDistrictSelect(distSel, "", { includeAll: true });

        stateSel.addEventListener("change", () => {
            fillDistrictSelect(distSel, stateSel.value, { includeAll: true });
            renderDetailed();
        });
        distSel.addEventListener("change", renderDetailed);
        monthSel.addEventListener("change", renderDetailed);

        const statRow = document.getElementById("grDashStatRow");
        if (statRow) {
            statRow.querySelectorAll(".gr-mystat").forEach(btn => {
                btn.addEventListener("click", () => {
                    dashStatFilter = btn.dataset.filter;
                    statRow.querySelectorAll(".gr-mystat").forEach(b => {
                        b.classList.toggle("active", b === btn);
                        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
                    });
                    renderDetailed();
                });
            });
        }
    }

    function currentDetailedFilters() {
        return {
            state: document.getElementById("grDashState").value,
            district: document.getElementById("grDashDistrict").value,
            month: document.getElementById("grDashMonth").value
        };
    }

    function filterRecords({ state, district, month }) {
        return allRecords.filter(r => {
            if (month && monthKeyFromDate(r.docDate) !== month) return false;
            if (state && r.state !== state) return false;
            if (district && r.district !== district) return false;
            return true;
        });
    }

    // Validated records float to the top (most recently validated first);
    // everything else follows, most recent document date first. This is
    // the default view a validator sees the moment they open the tab.
    function sortDetailedRows(rows) {
        return [...rows].sort((a, b) => {
            const av = (a.status || "").toLowerCase() === "validated";
            const bv = (b.status || "").toLowerCase() === "validated";
            if (av && bv) return cmpStr(b.validatedTimestamp, a.validatedTimestamp);
            if (av !== bv) return av ? -1 : 1;
            return cmpStr(b.docDate, a.docDate);
        });
    }

    function renderDetailed() {
        normalizeRecords();
        const body = document.getElementById("grDetailedBody");
        if (!body) return;

        const f = currentDetailedFilters(); // f.month === "" means "All months"
        const baseRows = filterRecords(f);

        // Stat cards reflect state/district/month filters, but NOT the
        // Validated / Not-validated toggle itself (so counts stay stable
        // while switching between the two).
        const validatedCount = baseRows.filter(r => (r.status || "").toLowerCase() === "validated").length;
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt("grDashStatTotal", baseRows.length);
        setTxt("grDashStatValidated", validatedCount);
        setTxt("grDashStatPending", baseRows.length - validatedCount);

        const rows = sortDetailedRows(
            baseRows.filter(r => {
                const isVal = (r.status || "").toLowerCase() === "validated";
                if (dashStatFilter === "validated") return isVal;
                if (dashStatFilter === "not_validated") return !isVal;
                return true;
            })
        );

        updateDetailedMeta(rows.length);

        if (!rows.length) {
            setEmptyBody("grDetailedBody", 13, "inbox", "No GRs / Circulars found for this selection.");
            return;
        }

        const wrap = tableWrap("detailed");
        const prevTop = wrap ? wrap.scrollTop : 0;
        const keep = Math.max(ROW_PAGE, dashShown);

        dashRows = rows;
        dashShown = 0;
        body.innerHTML = "";
        wireRowActions();
        wireLazyScroll("detailed");
        appendDetailedRows(keep);
        restoreScroll(wrap, prevTop);
    }

    function appendDetailedRows(count) {
        const body = document.getElementById("grDetailedBody");
        if (!body) return;
        const next = dashRows.slice(dashShown, dashShown + (count || ROW_PAGE));
        if (!next.length) return;
        body.insertAdjacentHTML("beforeend",
            next.map((r, i) => detailedRowHtml(r, dashShown + i + 1)).join(""));
        dashShown += next.length;
    }

    function statusChip(status) {
        const s = (status || "Pending").toLowerCase();
        if (s === "validated") return `<span class="gr-chip gr-chip--ok gr-chip--icon" title="Validated">${grIc("check")}</span>`;
        if (s === "rejected") return `<span class="gr-chip gr-chip--rej gr-chip--icon" title="Rejected">${grIc("x")}</span>`;
        return `<span class="gr-chip gr-chip--pend gr-chip--icon" title="Pending">●</span>`;
    }

    function detailedRowHtml(r, sr) {
        const s = (r.status || "Pending").toLowerCase();
        const syncing = r._sync === "uploading" || r._sync === "failed" ||
                        r._sync === "unknown" || isLocal(r);

        let actionCell;
        if (syncing) {
            actionCell = `<span class="gr-muted">${r._sync === "failed" ? "NOT saved" :
                (r._sync === "unknown" ? "Unconfirmed" : "Syncing…")}</span>`;
        } else if (!user.isValidator) {
            actionCell = `<span class="gr-muted">View only</span>`;
        } else if (s === "validated") {
            // Locked forever — no buttons at all.
            actionCell = `<span class="gr-locked gr-locked--icon" title="Locked">${grIc("lock")}</span>`;
        } else if (s === "rejected") {
            // A rejected record can still be validated later.
            actionCell = `
                <div class="gr-row-actions">
                    <button class="gr-btn-ok gr-btn-icon" data-act="validate" data-id="${escHtml(r.recordId)}" title="Validate">${grIc("check")}</button>
                </div>`;
        } else {
            actionCell = `
                <div class="gr-row-actions">
                    <button class="gr-btn-ok gr-btn-icon" data-act="validate" data-id="${escHtml(r.recordId)}" title="Validate">${grIc("check")}</button>
                    <button class="gr-btn-rej gr-btn-icon" data-act="reject" data-id="${escHtml(r.recordId)}" title="Reject">${grIc("x")}</button>
                </div>`;
        }

        let fileCell;
        if (r._sync === "uploading") fileCell = `<span class="gr-sync gr-sync--busy">${grIc("hourglass")}</span>`;
        else if (r._sync === "failed") fileCell = `<span class="gr-sync gr-sync--fail">${grIc("alert")}</span>`;
        else if (r._sync === "unknown") fileCell = `<span class="gr-sync gr-sync--unknown">?</span>`;
        else fileCell = r.fileUrl
            ? `<a href="${escHtml(r.fileUrl)}" target="_blank" rel="noopener" class="gr-file-link gr-file-icon" title="Open file">${grIc("file")}</a>`
            : "—";

        return `
        <tr>
            <td>${sr}</td>
            <td>${typeCell(r.type)}</td>
            <td class="gr-td-title">${escHtml(r.title)}</td>
            <td class="gr-td-icon">${r.description ? `<button type="button" class="gr-desc-btn" data-act="desc" data-desc="${escHtml(r.description)}" title="View description">${grIc("file")}</button>` : `<span class="gr-muted">—</span>`}</td>
            <td class="gr-td-date">${fmtDate(r.docDate)}</td>
            <td>${escHtml(r.district)}</td>
            <td>${stateCell(r.state)}</td>
            <td>${fileCell}</td>
            <td>
                <div class="gr-uploaded">${escHtml(r.uploadedBy || "—")}</div>
                <div class="gr-ts">${fmtDateTime(r.uploadTimestamp)}</div>
            </td>
            <td>${statusChip(r.status)}</td>
            <td>
                ${r.validatedBy ? `<div class="gr-uploaded">${escHtml(r.validatedByName || r.validatedBy)}</div>
                <div class="gr-ts">${fmtDateTime(r.validatedTimestamp)}</div>` : `<span class="gr-muted">—</span>`}
            </td>
            <td class="gr-td-icon">${remarkCell(r, user.isValidator && !syncing)}</td>
            <td>${actionCell}</td>
        </tr>`;
    }

    function wireRowActions() {
        const body = document.getElementById("grDetailedBody");
        if (!body || body.dataset.wired === "1") return;
        body.dataset.wired = "1";
        body.addEventListener("click", (e) => {
            const btn = e.target.closest("button[data-act]");
            if (!btn) return;
            const act = btn.dataset.act;
            if (act === "desc") {
                openDescModal(btn.dataset.desc || "", "Description");
            } else if (act === "remark") {
                openDescModal(btn.dataset.desc || "", "Validator remark");
            } else if (act === "remark-edit") {
                editRemark(btn.dataset.id);
            } else {
                handleValidation(act, btn.dataset.id);
            }
        });
    }

    // Description popup. The modal is created in JS the first time it's needed, so it works even if
    // the page HTML wasn't refreshed — it only relies on the pre-existing .gr-modal-* styles.
    function ensureDescModal() {
        let overlay = document.getElementById("grDescModalOverlay");
        if (overlay) return overlay;
        overlay = document.createElement("div");
        overlay.className = "gr-modal-overlay";
        overlay.id = "grDescModalOverlay";
        // Static markup only (no user data) — the description text is injected later via textContent.
        overlay.innerHTML =
            '<div class="gr-modal-box" role="dialog" aria-modal="true" style="width:560px">' +
            '<div class="gr-modal-header"><div><h2 id="grDescHeading">Description</h2></div>' +
            '<button class="gr-modal-close" id="grDescCloseX" type="button">\u2715</button></div>' +
            '<div class="gr-modal-body"><p id="grDescText" style="font-size:14px;line-height:1.6;color:#1f2937;white-space:pre-wrap;word-break:break-word;margin:0;"></p></div>' +
            '</div>';
        (document.getElementById("grPage") || document.body).appendChild(overlay);
        overlay.querySelector("#grDescCloseX").addEventListener("click", closeDescModal);
        overlay.addEventListener("click", (e) => { if (e.target === overlay) closeDescModal(); });
        return overlay;
    }
    // content set via textContent (never innerHTML) so it's safe for any text.
    function openDescModal(text, heading) {
        const overlay = ensureDescModal();
        const head = overlay.querySelector("#grDescHeading");
        if (head) head.textContent = heading || "Description";
        const body = overlay.querySelector("#grDescText");
        if (body) body.textContent = (text == null || text === "") ? "—" : text;
        overlay.classList.add("open");
    }
    function closeDescModal() {
        const overlay = document.getElementById("grDescModalOverlay");
        if (overlay) overlay.classList.remove("open");
    }

    /* ====================================================
       REMARK PROMPT
       There is no prompt-with-input helper in app.js, so this is a
       small confirm dialog with a textarea. Resolves to the remark
       string (possibly "") on confirm, or null when cancelled.
    ==================================================== */
    function ensureRemarkModal() {
        let overlay = document.getElementById("grRemarkOverlay");
        if (overlay) return overlay;
        overlay = document.createElement("div");
        overlay.className = "gr-modal-overlay";
        overlay.id = "grRemarkOverlay";
        // Static markup only — all text is set later via textContent.
        overlay.innerHTML =
            '<div class="gr-modal-box gr-modal-box--sm" role="dialog" aria-modal="true">' +
            '<div class="gr-modal-header"><div><h2 id="grRemarkTitle"></h2>' +
            '<p id="grRemarkMsg"></p></div>' +
            '<button class="gr-modal-close" id="grRemarkCloseX" type="button">✕</button></div>' +
            '<div class="gr-modal-body"><div class="gr-field">' +
            '<label for="grRemarkText">Remark <span class="gr-muted">(optional)</span></label>' +
            '<textarea id="grRemarkText" placeholder="Add a note for the person who uploaded this…"></textarea>' +
            '</div></div>' +
            '<div class="gr-modal-footer">' +
            '<button class="gr-btn-secondary" id="grRemarkCancel" type="button">Cancel</button>' +
            '<button class="gr-btn-primary" id="grRemarkOk" type="button"></button>' +
            '</div></div>';
        (document.getElementById("grPage") || document.body).appendChild(overlay);
        return overlay;
    }

    function askRemark(opts) {
        return new Promise(resolve => {
            const overlay = ensureRemarkModal();
            overlay.querySelector("#grRemarkTitle").textContent = opts.title || "Please confirm";
            overlay.querySelector("#grRemarkMsg").textContent = opts.message || "";
            const ta = overlay.querySelector("#grRemarkText");
            ta.value = opts.value || "";
            const okBtn = overlay.querySelector("#grRemarkOk");
            okBtn.textContent = opts.confirmText || "Confirm";
            okBtn.classList.toggle("gr-btn-danger", !!opts.danger);
            overlay.classList.add("open");
            setTimeout(() => ta.focus(), 60);

            let done = false;
            const finish = (val) => {
                if (done) return;
                done = true;
                overlay.classList.remove("open");
                document.removeEventListener("keydown", onKey);
                resolve(val);
            };
            const onKey = (e) => { if (e.key === "Escape") finish(null); };
            // Assigned (not added) so repeat opens never stack listeners.
            okBtn.onclick = () => finish(ta.value.trim());
            overlay.querySelector("#grRemarkCancel").onclick = () => finish(null);
            overlay.querySelector("#grRemarkCloseX").onclick = () => finish(null);
            overlay.onclick = (e) => { if (e.target === overlay) finish(null); };
            document.addEventListener("keydown", onKey);
        });
    }

    /* ====================================================
       EDIT A REMARK ON ITS OWN
       Separate from validate / reject so a validator can add or
       correct a remark at any time — including on a validated row,
       which stays locked for status changes.
    ==================================================== */
    async function editRemark(recordId) {
        if (!user.isValidator) {
            appAlert({ title: "Not allowed", type: "error", message: "Only validators can add remarks." });
            return;
        }
        const idx = allRecords.findIndex(r => String(r.recordId) === String(recordId));
        if (idx < 0) return;
        const rec = allRecords[idx];
        if (isLocal(rec) || rec._sync === "uploading" || rec._sync === "failed" ||
            rec._sync === "unknown") {
            appAlert({
                title: "Not synced yet",
                type: "warning",
                message: "This record hasn't reached the server yet. Add the remark once the upload finishes."
            });
            return;
        }

        const next = await askRemark({
            title: "Validator remark",
            message: "Visible to the person who uploaded this GR / Circular.",
            confirmText: "Save remark",
            value: rec.validatorRemark || ""
        });
        if (next === null) return;                                  // cancelled
        if (next === String(rec.validatorRemark || "")) return;     // unchanged

        const prev = { ...rec };
        allRecords[idx] = { ...rec, validatorRemark: next, _sync: "saving" };
        rerenderAll();

        try {
            const data = await api({
                action: "remark",
                recordId,
                remark: next,
                validatedBy: user.email,
                validatedByName: user.displayName
            });
            if (data.version) dataVersion = String(data.version);
            const i2 = allRecords.findIndex(r => String(r.recordId) === String(recordId));
            if (i2 >= 0) allRecords[i2] = data.record ? data.record : { ...allRecords[i2], _sync: "" };
            persistLocal();
            notify("Remark saved", "success");
        } catch (err) {
            console.error(err);
            const i2 = allRecords.findIndex(r => String(r.recordId) === String(recordId));
            if (i2 >= 0) allRecords[i2] = prev;   // put the old remark back
            notify(err.message, "error");
        }
        rerenderAll();
    }

    /* ====================================================
       OPTIMISTIC VALIDATE / REJECT
       The chip flips the instant the validator confirms;
       the write syncs in the background and reverts only
       if the server refuses (e.g. record already locked).
    ==================================================== */
    async function handleValidation(act, recordId) {
        if (!user.isValidator) {
            appAlert({ title: "Not allowed", type: "error", message: "Only validators can validate or reject records." });
            return;
        }

        const idx = allRecords.findIndex(r => String(r.recordId) === String(recordId));
        if (idx < 0) return;
        if ((allRecords[idx].status || "").toLowerCase() === "validated") return; // locked

        const isReject = act === "reject";
        const remark = await askRemark({
            title: isReject ? "Reject this record?" : "Mark as validated?",
            message: isReject
                ? "This marks the record as not validated on the Vinoba app. Add a remark so the person who uploaded it knows why."
                : "Confirm this GR / Circular is validated and uploaded on the Vinoba app. Once validated, the record is locked and cannot be changed.",
            confirmText: isReject ? "Reject" : "Validate",
            danger: isReject
        });
        if (remark === null) return;   // cancelled

        // --- Optimistic flip: instant on screen ---
        // validatedBy is kept as the EMAIL here (matching exactly what's
        // sent to the backend below), so the Summary validator filter
        // works the instant a validation happens, before the sync even
        // completes. validatedByName is only for the friendlier on-screen
        // label in the Detailed table.
        const prev = { ...allRecords[idx] };
        allRecords[idx] = {
            ...prev,
            status: isReject ? "Rejected" : "Validated",
            validatedBy: user.email,
            validatedByName: user.displayName || user.email,
            validatedTimestamp: new Date().toISOString(),
            validatorRemark: remark,
            _sync: "saving"
        };
        rerenderAll();

        try {
            const data = await api({
                action: isReject ? "reject" : "validate",
                recordId,
                validatedBy: user.email,
                validatedByName: user.displayName,
                remark
            });
            if (data.version) dataVersion = String(data.version);
            const i2 = allRecords.findIndex(r => String(r.recordId) === String(recordId));
            if (i2 >= 0) {
                allRecords[i2] = data.record ? data.record : { ...allRecords[i2], _sync: "" };
            }
            persistLocal();
        } catch (err) {
            console.error(err);
            // Revert to the previous state and tell the user why.
            const i2 = allRecords.findIndex(r => String(r.recordId) === String(recordId));
            if (i2 >= 0) allRecords[i2] = prev;
            notify(err.message, "error");
        }
        rerenderAll();
    }

    function updateDetailedMeta(count) {
        const meta = document.getElementById("grDetailedMeta");
        if (meta) meta.textContent = count ? `${count} record${count === 1 ? "" : "s"}` : "";
    }

    /* ====================================================
       SUMMARY DASHBOARD (bar chart)
    ==================================================== */
    /* Status palette, used by both the cards and the bars so a colour
       always means the same thing:
         blue  = the whole pile          green = signed off
         amber = still waiting           red   = sent back
       Amber and red are the conventional warning/error pair already used
       by the status chips elsewhere on this page. */
    const GR_C = {
        total:          "#4f8ef7",
        validated:      "#16a34a",
        validatedOther: "#8fce9f",
        pending:        "#f59e0b",
        rejected:       "#dc2626"
    };

    // Most bar groups we can show side by side and still read them.
    const SUM_MAX = 6;
    let sumStates = [];      // [] = all communities, combined into one group
    let sumDistricts = [];   // [] = every district of the chosen communities

    function wireSummaryFilters() {
        const stateWrap = document.getElementById("grSumStateMS");
        const distWrap = document.getElementById("grSumDistrictMS");
        if (!stateWrap || !distWrap) return;

        buildMultiSelect(stateWrap, {
            allLabel: "All Communities",
            options: () => Object.keys(STATE_LABELS).map(c => ({ value: c, label: STATE_LABELS[c] })),
            selected: () => sumStates,
            onApply: (vals) => {
                sumStates = vals;
                // Districts only make sense inside a single community: with
                // none or several picked the bars are grouped by community,
                // so the district filter switches off and resets.
                if (sumStates.length === 1) {
                    const allowed = new Set(districtsForStates(sumStates));
                    sumDistricts = sumDistricts.filter(d => allowed.has(d));
                } else {
                    sumDistricts = [];
                }
                renderMultiSelect(distWrap);
                renderSummary();
            }
        });

        buildMultiSelect(distWrap, {
            allLabel: "All Districts",
            options: () => districtsForStates(sumStates).map(d => ({ value: d, label: d })),
            selected: () => sumDistricts,
            disabled: () => sumStates.length !== 1,
            disabledLabel: () => sumStates.length > 1
                ? "Grouped by community"
                : "Select one community first",
            onApply: (vals) => { sumDistricts = vals; renderSummary(); }
        });

        const monthSel = document.getElementById("grSumMonth");
        if (monthSel) monthSel.addEventListener("change", renderSummary);
        const validatorSel = document.getElementById("grSumValidator");
        if (validatorSel) validatorSel.addEventListener("change", renderSummary);
        const clearBtn = document.getElementById("grSumClear");
        if (clearBtn) clearBtn.addEventListener("click", clearSummaryFilters);
    }

    // Reset every Summary filter back to its default.
    function clearSummaryFilters() {
        sumStates = [];
        sumDistricts = [];
        const monthSel = document.getElementById("grSumMonth");
        if (monthSel) { monthSel.value = ""; monthSel.dataset.touched = ""; }
        const validatorSel = document.getElementById("grSumValidator");
        if (validatorSel) validatorSel.value = "";
        closeAllMultiSelects();
        renderMultiSelect(document.getElementById("grSumStateMS"));
        renderMultiSelect(document.getElementById("grSumDistrictMS"));
        renderSummary();
    }

    // Districts available for the current community selection (all of them
    // when nothing is selected), de-duplicated and sorted.
    function districtsForStates(states) {
        const codes = states.length ? states : Object.keys(STATE_DISTRICTS);
        const out = [];
        codes.forEach(c => (STATE_DISTRICTS[c] || []).forEach(d => {
            if (out.indexOf(d) < 0) out.push(d);
        }));
        return out.sort();
    }

    /* ====================================================
       CHECKBOX MULTI-SELECT (button + dropdown + Apply)
       Nothing checked means "all", combined into one group.
    ==================================================== */
    const msConfig = new WeakMap();

    function buildMultiSelect(wrap, cfg) {
        msConfig.set(wrap, cfg);
        wrap.innerHTML =
            '<button type="button" class="gr-ms-btn"><span class="gr-ms-label"></span>' +
            '<span class="gr-ms-caret">\u25be</span></button>' +
            '<div class="gr-ms-panel"><div class="gr-ms-list"></div>' +
            '<div class="gr-ms-foot"><span class="gr-ms-hint"></span>' +
            '<span class="gr-ms-foot-btns">' +
            '<button type="button" class="gr-ms-clear">Clear</button>' +
            '<button type="button" class="gr-ms-apply">Apply</button>' +
            '</span></div></div>';

        // Accessible name comes from the filter's visible label.
        const msBtn = wrap.querySelector(".gr-ms-btn");
        const msLbl = wrap.parentElement && wrap.parentElement.querySelector("label");
        msBtn.setAttribute("aria-haspopup", "true");
        msBtn.setAttribute("aria-expanded", "false");
        if (msLbl) msBtn.setAttribute("aria-label", msLbl.textContent.trim() + " filter");

        wrap.querySelector(".gr-ms-btn").addEventListener("click", (e) => {
            e.stopPropagation();
            if (wrap.classList.contains("gr-ms--off")) return;
            const wasOpen = wrap.classList.contains("open");
            closeAllMultiSelects();
            if (!wasOpen) {
                renderMultiSelect(wrap);   // repaint from live state before showing
                wrap.classList.add("open");
                e.currentTarget.setAttribute("aria-expanded", "true");
            }
        });
        // Clicks inside the panel must not bubble to the document closer.
        wrap.querySelector(".gr-ms-panel").addEventListener("click", (e) => e.stopPropagation());
        wrap.querySelector(".gr-ms-apply").addEventListener("click", () => {
            // "Select All" ticked means everything, combined into one group,
            // which is exactly what an empty selection already represents.
            const all = wrap.querySelector(".gr-ms-allbox");
            const vals = (all && all.checked)
                ? []
                : Array.from(wrap.querySelectorAll(".gr-ms-opt:not(.gr-ms-all) input:checked")).map(i => i.value);
            wrap.classList.remove("open");
            const c = msConfig.get(wrap);
            if (c) c.onApply(vals);
            renderMultiSelect(wrap);
        });
        // Clear = back to "everything, combined", applied straight away.
        wrap.querySelector(".gr-ms-clear").addEventListener("click", () => {
            wrap.classList.remove("open");
            const c = msConfig.get(wrap);
            if (c) c.onApply([]);
            renderMultiSelect(wrap);
        });

        if (!document.body.dataset.grMsWired) {
            document.body.dataset.grMsWired = "1";
            document.addEventListener("click", closeAllMultiSelects);
        }
        renderMultiSelect(wrap);
    }

    function closeAllMultiSelects() {
        document.querySelectorAll("#grPage .gr-ms.open").forEach(w => {
            w.classList.remove("open");
            const b = w.querySelector(".gr-ms-btn");
            if (b) b.setAttribute("aria-expanded", "false");
        });
    }

    function renderMultiSelect(wrap) {
        const cfg = msConfig.get(wrap);
        if (!cfg) return;
        const opts = cfg.options();
        const sel = cfg.selected();
        const off = typeof cfg.disabled === "function" && cfg.disabled();

        const btn = wrap.querySelector(".gr-ms-btn");
        wrap.classList.toggle("gr-ms--off", !!off);
        if (off) wrap.classList.remove("open");
        if (btn) {
            btn.disabled = !!off;
            btn.setAttribute("aria-expanded", wrap.classList.contains("open") ? "true" : "false");
        }

        const labelEl = wrap.querySelector(".gr-ms-label");
        if (labelEl) {
            const first = opts.filter(o => o.value === sel[0])[0];
            labelEl.textContent = off
                ? (typeof cfg.disabledLabel === "function" ? cfg.disabledLabel() : cfg.allLabel)
                : (!sel.length
                    ? cfg.allLabel
                    : (sel.length === 1 ? (first ? first.label : sel[0]) : sel.length + " selected"));
        }
        if (off) return;   // nothing to paint inside a closed, disabled control

        const list = wrap.querySelector(".gr-ms-list");
        if (!list) return;
        const allTicked = !sel.length;
        list.innerHTML = opts.length
            ? ('<label class="gr-ms-opt gr-ms-all"><input type="checkbox" class="gr-ms-allbox"' +
               (allTicked ? " checked" : "") + '><span>Select All</span></label><div class="gr-ms-sep"></div>' +
               opts.map(o =>
                   '<label class="gr-ms-opt"><input type="checkbox" value="' + escHtml(o.value) + '"' +
                   (allTicked || sel.indexOf(o.value) >= 0 ? " checked" : "") + '><span>' + escHtml(o.label) + '</span></label>'
               ).join(""))
            : '<div class="gr-ms-none">No options</div>';

        const hint = wrap.querySelector(".gr-ms-hint");
        const allBox = list.querySelector(".gr-ms-allbox");
        const boxes = Array.from(list.querySelectorAll(".gr-ms-opt:not(.gr-ms-all) input"));

        // With "Select All" ticked the individual rows are shown ticked but
        // locked. Otherwise they are free until SUM_MAX of them are ticked,
        // so the chart never gets more groups than it can render legibly.
        const cap = (typeof cfg.max === "number") ? cfg.max : SUM_MAX;
        const sync = () => {
            const all = !!(allBox && allBox.checked);
            const n = boxes.filter(b => b.checked).length;
            boxes.forEach(b => { b.disabled = all || (!b.checked && n >= cap); });
            if (hint) {
                hint.textContent = all
                    ? "All, combined into one group"
                    : (n >= cap ? "Maximum " + cap + " at a time"
                                    : (n ? n + " selected" : "Nothing ticked = all, combined"));
            }
        };
        if (allBox) {
            allBox.addEventListener("change", () => {
                // Ticking "Select All" shows every row ticked; unticking it
                // hands control back with a clean slate.
                boxes.forEach(b => { b.checked = allBox.checked; });
                sync();
            });
        }
        boxes.forEach(b => b.addEventListener("change", () => {
            if (allBox) allBox.checked = false;
            sync();
        }));
        sync();
    }


    // What each bar group represents: the chosen districts if any, else the
    // chosen communities, else everything rolled into a single group.
    function summaryGroups() {
        if (sumDistricts.length) {
            return sumDistricts.slice(0, SUM_MAX).map(d => ({
                label: d,
                match: r => r.district === d && (!sumStates.length || sumStates.indexOf(r.state) >= 0)
            }));
        }
        if (sumStates.length) {
            return sumStates.slice(0, SUM_MAX).map(c => ({
                label: STATE_LABELS[c] || c,
                match: r => r.state === c
            }));
        }
        return [{ label: "All communities", match: () => true }];
    }

    /* ====================================================
       SUMMARY DASHBOARD
       One screen that answers "where do GR & Circular uploads stand?"
         1. KPI strip       — total, validated, pending, rejected,
                              median time to validate
         2. Validated by validator   |  Status overview (donut + by type)
         3. Monthly trend            |  By community / district
         4. Top uploaders            |  Pending queue age
       Every panel follows the Community / District / Month filters,
       except the monthly trend, which always shows every month and
       highlights the chosen one (click a month column to filter by it).
       The Validator filter narrows the validator panel and splits
       "validated" into "by this validator" and "by others".
       Everything is plain HTML/CSS (no chart library), so it renders
       instantly and inherits the page's fonts.
    ==================================================== */
    const GR_T = { gr: "#4f46e5", circ: "#0891b2" };   // type colours: GR / Circular

    function sxPct(n, d) { return d ? Math.round((n / d) * 100) : 0; }
    function sxInt(n) { return Number(n || 0).toLocaleString("en-IN"); }

    // "validated" / "rejected" / everything else counts as pending.
    function sxStatus(r) {
        const s = String(r.status || "").toLowerCase();
        return s === "validated" ? "val" : (s === "rejected" ? "rej" : "pend");
    }
    function sxMs(v) {
        if (!v) return null;
        const t = new Date(v).getTime();
        return isNaN(t) ? null : t;
    }
    function sxDuration(ms) {
        if (ms == null) return "—";
        const h = ms / 36e5;
        if (h < 1) return Math.max(1, Math.round(ms / 6e4)) + " min";
        if (h < 48) return Number(h.toFixed(h < 10 ? 1 : 0)) + " hrs";
        const d = h / 24;
        return Number(d.toFixed(d < 10 ? 1 : 0)) + " days";
    }
    // "2026-08" -> "Aug ’26"
    function sxShortMonth(key) {
        const names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const [y, m] = String(key).split("-");
        return (names[parseInt(m, 10)] || m) + " ’" + String(y).slice(2);
    }
    function sxTitleCase(s) {
        return String(s || "").replace(/\b([a-z])/g, c => c.toUpperCase());
    }
    // Friendly name for a person: a saved display name if there is one,
    // else the part of the email before the @.
    function sxPersonName(email, names) {
        for (let i = 0; i < names.length; i++) {
            const n = String(names[i] || "").trim();
            if (n && n.indexOf("@") < 0) return sxTitleCase(n);
        }
        return String(email || "—").split("@")[0];
    }

    let sxPanelSeq = 0;
    function sxPanel(title, meta, body, cls) {
        const id = "grSxH" + (++sxPanelSeq);
        return `
            <section class="gr-sx-panel ${cls || ""}" aria-labelledby="${id}">
                <header class="gr-sx-head">
                    <h3 id="${id}">${title}</h3>
                    ${meta ? `<span class="gr-sx-meta">${meta}</span>` : ""}
                </header>
                ${body}
            </section>`;
    }
    function sxEmpty(msg) {
        return `<div class="gr-sx-empty">${escHtml(msg)}</div>`;
    }

    function renderSummary() {
        normalizeRecords();
        const wrap = document.getElementById("grSummaryWrap");
        if (!wrap) return;

        const monthSel = document.getElementById("grSumMonth");
        const month = monthSel ? monthSel.value : "";   // "" = all months
        const validatorSel = document.getElementById("grSumValidator");
        const validator = validatorSel ? validatorSel.value.toLowerCase() : "";

        const groups = summaryGroups();
        const scoped = allRecords.filter(r => groups.some(g => g.match(r)));   // all months
        const pool = scoped.filter(r => !month || monthKeyFromDate(r.docDate) === month);

        wrap.innerHTML = `
            <div class="gr-sx">
                ${sxKpis(pool, validator)}
                <div class="gr-sx-row">
                    ${sxValidators(pool, validator, month)}
                    ${sxStatusPanel(pool, groups, validator)}
                </div>
                <div class="gr-sx-row">
                    ${sxTrend(scoped, month)}
                    ${sxBreakdown(pool)}
                </div>
                <div class="gr-sx-row gr-sx-row--even">
                    ${sxUploaders(pool)}
                    ${sxAgeing(pool)}
                </div>
            </div>`;

        // Click a month column in the trend to filter the whole page by it
        // (click the highlighted month again to go back to all months).
        if (!wrap.dataset.sxWired) {
            wrap.dataset.sxWired = "1";
            wrap.addEventListener("click", (e) => {
                const col = e.target.closest("[data-sx-month]");
                if (!col) return;
                const sel = document.getElementById("grSumMonth");
                if (!sel) return;
                const m = col.dataset.sxMonth;
                sel.value = sel.value === m ? "" : m;
                sel.dataset.touched = sel.value ? "1" : "";
                renderSummary();
                const again = wrap.querySelector(`[data-sx-month="${m}"]`);
                if (again && e.detail === 0) again.focus();   // keep keyboard focus in place
            });
            // Month columns are role="button": Enter / Space activate them.
            wrap.addEventListener("keydown", (e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                const col = e.target.closest("[data-sx-month]");
                if (!col) return;
                e.preventDefault();
                col.click();
            });
        }
    }

    /* ---------- 1. KPI strip ---------- */
    function sxKpis(pool, validator) {
        let gr = 0, circ = 0, val = 0, pend = 0, rej = 0, mine = 0, oldest = null;
        const turn = [];
        pool.forEach(r => {
            if (isGrType(r.type)) gr += 1; else circ += 1;
            const k = sxStatus(r);
            if (k === "val") {
                val += 1;
                if (validator && String(r.validatedBy || "").toLowerCase() === validator) mine += 1;
                const a = sxMs(r.uploadTimestamp), b = sxMs(r.validatedTimestamp);
                if (a != null && b != null && b >= a) turn.push(b - a);
            } else if (k === "rej") {
                rej += 1;
            } else {
                pend += 1;
                const a = sxMs(r.uploadTimestamp);
                if (a != null && (oldest == null || a < oldest)) oldest = a;
            }
        });
        const total = pool.length;
        turn.sort((a, b) => a - b);
        const mid = turn.length >> 1;
        const median = !turn.length ? null
            : (turn.length % 2 ? turn[mid] : (turn[mid - 1] + turn[mid]) / 2);
        const oldestDays = oldest == null ? null : Math.floor((Date.now() - oldest) / 864e5);

        const card = (label, value, color, chip, bar, sub) => `
            <div class="gr-sx-kpi" style="--c:${color}">
                <div class="gr-sx-kpi-top">
                    <span class="gr-sx-kpi-label">${label}</span>
                    ${chip ? `<span class="gr-sx-chip">${chip}</span>` : ""}
                </div>
                <div class="gr-sx-kpi-val">${value}</div>
                <div class="gr-sx-kpi-bar">${bar}</div>
                <div class="gr-sx-kpi-sub">${sub}</div>
            </div>`;
        const fill = p => `<i style="width:${p}%;background:var(--c)"></i>`;

        const vName = validator
            ? sxPersonName(validator, allRecords.filter(r => String(r.validatedBy || "").toLowerCase() === validator).map(r => r.validatedByName))
            : "";

        return `
            <div class="gr-sx-kpis">
                ${card("Total uploaded", sxInt(total), GR_C.total, "",
                    `<i style="width:${sxPct(gr, total)}%;background:${GR_T.gr}"></i><i style="width:${sxPct(circ, total) || 0}%;background:${GR_T.circ}"></i>`,
                    `<span class="gr-sx-dot" style="background:${GR_T.gr}"></span><b>${sxInt(gr)}</b> GRs
                     <span class="gr-sx-dot" style="background:${GR_T.circ}"></span><b>${sxInt(circ)}</b> Circulars`)}
                ${card("Validated", sxInt(val), GR_C.validated, sxPct(val, total) + "%", fill(sxPct(val, total)),
                    validator ? `<b>${sxInt(mine)}</b> by ${escHtml(vName)}` : "of all uploads, signed off")}
                ${card("Pending", sxInt(pend), GR_C.pending, sxPct(pend, total) + "%", fill(sxPct(pend, total)),
                    pend ? (oldestDays == null ? "waiting for a validator"
                                               : `oldest waiting <b>${oldestDays} day${oldestDays === 1 ? "" : "s"}</b>`)
                         : "nothing waiting")}
                ${card("Rejected", sxInt(rej), GR_C.rejected, sxPct(rej, total) + "%", fill(sxPct(rej, total)),
                    "sent back with a remark")}
                ${card("Time to validate", sxDuration(median), "#7c3aed", "", "",
                    turn.length ? `median, upload → validated <span class="gr-sx-muted">(${sxInt(turn.length)})</span>` : "no validations yet")}
            </div>`;
    }

    /* ---------- 2a. Validated by validator ---------- */
    function sxValidators(pool, validator, month) {
        const byV = Object.create(null);
        let allVal = 0;
        pool.forEach(r => {
            const email = String(r.validatedBy || "").trim().toLowerCase();
            const k = sxStatus(r);
            if (k === "val") allVal += 1;
            if (!email || k === "pend") return;
            if (validator && email !== validator) return;
            const v = byV[email] || (byV[email] = { email, names: [], gr: 0, circ: 0, rej: 0 });
            v.names.push(r.validatedByName);
            if (k === "rej") v.rej += 1;
            else if (isGrType(r.type)) v.gr += 1;
            else v.circ += 1;
        });

        const list = Object.keys(byV).map(k => byV[k])
            .map(v => ({ ...v, name: sxPersonName(v.email, v.names), total: v.gr + v.circ }))
            .filter(v => v.total > 0)
            .sort((a, b) => (b.total - a.total) || cmpStr(a.name, b.name));

        const meta = list.length
            ? `${list.length} validator${list.length === 1 ? "" : "s"} · ${month ? escHtml(monthLabel(month)) : "all months"}`
            : "";
        if (!list.length) return sxPanel("Validated by validator", meta, sxEmpty("No validations for the selected filters."));

        const max = Math.max(1, ...list.map(v => v.total));
        const rows = list.map((v, i) => {
            const tip = `${v.name} (${v.email}) — ${v.gr} GRs, ${v.circ} Circulars validated` +
                        (v.rej ? `, ${v.rej} rejected` : "");
            return `
                <div class="gr-sx-vrow" title="${escHtml(tip)}">
                    <span class="gr-sx-rank${i < 3 ? " gr-sx-rank--top" : ""}">${i + 1}</span>
                    <div class="gr-sx-who">
                        <b>${escHtml(v.name)}</b>
                        <small>${v.rej ? `<span class="gr-sx-rej">${sxInt(v.rej)} rejected</span>` : escHtml(v.email)}</small>
                    </div>
                    <div class="gr-sx-track">
                        <div class="gr-sx-stack" style="width:${Math.max(2, (v.total / max) * 100)}%">
                            ${v.gr ? `<i style="flex:${v.gr};background:${GR_T.gr}"></i>` : ""}
                            ${v.circ ? `<i style="flex:${v.circ};background:${GR_T.circ}"></i>` : ""}
                        </div>
                    </div>
                    <span class="gr-sx-num" style="color:${GR_T.gr}">${sxInt(v.gr)}</span>
                    <span class="gr-sx-num" style="color:${GR_T.circ}">${sxInt(v.circ)}</span>
                    <span class="gr-sx-total">${sxInt(v.total)}<small>${sxPct(v.total, allVal)}%</small></span>
                </div>`;
        }).join("");

        return sxPanel("Validated by validator", meta, `
            <div class="gr-sx-vhead">
                <span>#</span><span>Validator</span>
                <span class="gr-sx-legend-inline">
                    <span><i style="background:${GR_T.gr}"></i>GRs</span>
                    <span><i style="background:${GR_T.circ}"></i>Circulars</span>
                </span>
                <span class="r">GRs</span><span class="r">Circ.</span><span class="r">Total</span>
            </div>
            <div class="gr-sx-vlist">${rows}</div>`, "gr-sx-panel--validators");
    }

    /* ---------- 2b. Status overview ---------- */
    function sxStatusPanel(pool, groups, validator) {
        const isMine = r => validator && String(r.validatedBy || "").toLowerCase() === validator;
        const tally = rows => {
            const t = { n: rows.length, val: 0, vOth: 0, pend: 0, rej: 0 };
            rows.forEach(r => {
                const k = sxStatus(r);
                if (k === "val") { if (!validator || isMine(r)) t.val += 1; else t.vOth += 1; }
                else t[k] += 1;
            });
            return t;
        };
        const segDefs = [
            { k: "val",  color: GR_C.validated,      label: validator ? "Validated by selected" : "Validated" },
            { k: "vOth", color: GR_C.validatedOther, label: "Validated by others" },
            { k: "pend", color: GR_C.pending,        label: "Pending" },
            { k: "rej",  color: GR_C.rejected,       label: "Rejected" }
        ].filter(s => validator || s.k !== "vOth");

        const all = tally(pool);
        if (!all.n) return sxPanel("Status overview", "", sxEmpty("Nothing uploaded for the selected filters."));

        // Donut: a conic gradient, one arc per status.
        let acc = 0;
        const stops = segDefs.map(s => {
            const from = acc; acc += (all[s.k] / all.n) * 100;
            return `${s.color} ${from}% ${acc}%`;
        }).join(",");
        const doneRate = sxPct(all.val + all.vOth, all.n);

        const legend = segDefs.map(s => `
            <li><i style="background:${s.color}"></i><span>${s.label}</span>
                <b>${sxInt(all[s.k])}</b><small>${sxPct(all[s.k], all.n)}%</small></li>`).join("");

        // One 100% bar per type, per group (communities / districts picked).
        const typeBar = (label, color, t) => {
            const segs = segDefs.filter(s => t[s.k] > 0).map(s => {
                const p = (t[s.k] / t.n) * 100;
                return `<i style="flex:${t[s.k]};background:${s.color}" title="${escHtml(label)}: ${t[s.k]} ${s.label.toLowerCase()} (${Math.round(p)}%)">${p >= 9 ? sxInt(t[s.k]) : ""}</i>`;
            }).join("");
            return `
                <div class="gr-sx-trow">
                    <span class="gr-sx-tlabel"><span class="gr-sx-dot" style="background:${color}"></span>${label}</span>
                    <div class="gr-sx-tbar">${t.n ? segs : `<em>none</em>`}</div>
                    <span class="gr-sx-tnum">${sxInt(t.n)}</span>
                </div>`;
        };
        const typeRows = groups.map(g => {
            const rows = pool.filter(g.match);
            return `
                ${groups.length > 1 ? `<div class="gr-sx-tgroup">${escHtml(g.label)}</div>` : ""}
                ${typeBar("GRs", GR_T.gr, tally(rows.filter(r => isGrType(r.type))))}
                ${typeBar("Circulars", GR_T.circ, tally(rows.filter(r => !isGrType(r.type))))}`;
        }).join("");

        return sxPanel("Status overview", `${sxInt(all.n)} records`, `
            <div class="gr-sx-donutwrap">
                <div class="gr-sx-donut" style="background:conic-gradient(${stops})" role="img"
                     aria-label="${escHtml(`${doneRate}% validated. ` + segDefs.map(s => `${s.label}: ${all[s.k]}`).join(", "))}">
                    <div class="gr-sx-donut-hole"><b>${doneRate}%</b><span>validated</span></div>
                </div>
                <ul class="gr-sx-dlegend">${legend}</ul>
            </div>
            <div class="gr-sx-sub">By type</div>
            <div class="gr-sx-types">${typeRows}</div>`);
    }

    /* ---------- 3a. Monthly trend (by the GR / Circular date) ---------- */
    function sxTrend(scoped, month) {
        const byM = Object.create(null);
        let undated = 0;
        scoped.forEach(r => {
            const m = monthKeyFromDate(r.docDate);
            if (!m) { undated += 1; return; }
            const t = byM[m] || (byM[m] = { n: 0, val: 0, pend: 0, rej: 0, gr: 0, circ: 0 });
            t.n += 1; t[sxStatus(r)] += 1;
            if (isGrType(r.type)) t.gr += 1; else t.circ += 1;
        });
        const keys = Object.keys(byM).sort().slice(-12);
        const meta = `by GR / Circular date · last ${keys.length} month${keys.length === 1 ? "" : "s"}` +
                     (undated ? ` · ${undated} undated` : "");
        if (!keys.length) return sxPanel("Monthly trend", "", sxEmpty("No dated records yet."));

        const H = 150;
        const max = Math.max(1, ...keys.map(k => byM[k].n));
        const cols = keys.map(k => {
            const t = byM[k];
            const h = Math.max(3, Math.round((t.n / max) * H));
            const seg = (n, c) => n ? `<i style="flex:${n};background:${c}"></i>` : "";
            const tip = `${monthLabel(k)} — ${t.n} uploaded (${t.gr} GRs, ${t.circ} Circulars): ` +
                        `${t.val} validated, ${t.pend} pending, ${t.rej} rejected. Click to filter.`;
            const cls = month ? (k === month ? " is-on" : " is-dim") : "";
            return `
                <div class="gr-sx-mcol${cls}" data-sx-month="${escHtml(k)}" title="${escHtml(tip)}"
                     role="button" tabindex="0" aria-pressed="${k === month ? "true" : "false"}" aria-label="${escHtml(tip)}">
                    <span class="gr-sx-mnum">${sxInt(t.n)}</span>
                    <div class="gr-sx-mbar" style="height:${h}px">
                        ${seg(t.rej, GR_C.rejected)}${seg(t.pend, GR_C.pending)}${seg(t.val, GR_C.validated)}
                    </div>
                    <span class="gr-sx-mlabel">${escHtml(sxShortMonth(k))}</span>
                    <span class="gr-sx-mrate">${sxPct(t.val, t.n)}%</span>
                </div>`;
        }).join("");

        return sxPanel("Monthly trend", meta, `
            <div class="gr-sx-months" style="--h:${H}px">${cols}</div>
            <div class="gr-sx-foot">
                <span><i style="background:${GR_C.validated}"></i>Validated</span>
                <span><i style="background:${GR_C.pending}"></i>Pending</span>
                <span><i style="background:${GR_C.rejected}"></i>Rejected</span>
                <span class="gr-sx-muted">% under each month = validated share · click a month to filter</span>
            </div>`);
    }

    /* ---------- 3b. By community, or by district inside one community ---------- */
    function sxBreakdown(pool) {
        let title, rows;
        const tally = recs => {
            const t = { n: recs.length, gr: 0, circ: 0, val: 0, pend: 0, rej: 0 };
            recs.forEach(r => { t[sxStatus(r)] += 1; if (isGrType(r.type)) t.gr += 1; else t.circ += 1; });
            return t;
        };
        if (sumStates.length === 1) {
            const code = sumStates[0];
            title = `By district — ${escHtml(STATE_LABELS[code] || code)}`;
            const names = sumDistricts.length ? sumDistricts.slice() : (STATE_DISTRICTS[code] || []).slice();
            // Keep any district present in the data but missing from the master list.
            pool.forEach(r => { if (r.district && names.indexOf(r.district) < 0 && !sumDistricts.length) names.push(r.district); });
            rows = names.map(d => ({ label: d, t: tally(pool.filter(r => r.district === d)) }));
        } else {
            title = "By community";
            const codes = sumStates.length ? sumStates : Object.keys(STATE_LABELS);
            rows = codes.map(c => ({ label: STATE_LABELS[c] || c, t: tally(pool.filter(r => r.state === c)) }));
        }
        rows.sort((a, b) => (b.t.n - a.t.n) || cmpStr(a.label, b.label));
        const zero = rows.filter(r => !r.t.n).length;

        const body = rows.map(({ label, t }) => {
            const rate = sxPct(t.val, t.n);
            return `
                <tr class="${t.n ? "" : "is-zero"}">
                    <td class="gr-sx-bname" title="${escHtml(label)}">${escHtml(label)}</td>
                    <td class="r"><b>${sxInt(t.n)}</b></td>
                    <td class="r" style="color:${GR_T.gr}">${sxInt(t.gr)}</td>
                    <td class="r" style="color:${GR_T.circ}">${sxInt(t.circ)}</td>
                    <td>
                        ${t.n ? `<div class="gr-sx-rate"><div class="gr-sx-rate-bar"><i style="width:${rate}%"></i></div><span>${rate}%</span></div>`
                              : `<span class="gr-sx-muted">no uploads</span>`}
                    </td>
                    <td class="r">${t.pend ? `<span class="gr-sx-pill gr-sx-pill--pend">${sxInt(t.pend)}</span>` : `<span class="gr-sx-muted">0</span>`}</td>
                    <td class="r">${t.rej ? `<span class="gr-sx-pill gr-sx-pill--rej">${sxInt(t.rej)}</span>` : `<span class="gr-sx-muted">0</span>`}</td>
                </tr>`;
        }).join("");

        return sxPanel(title, zero ? `${zero} with no uploads` : `${rows.length} listed`, `
            <div class="gr-sx-tablewrap">
                <table class="gr-sx-table">
                    <thead><tr>
                        <th>${sumStates.length === 1 ? "District" : "Community"}</th>
                        <th class="r">Total</th><th class="r">GRs</th><th class="r">Circ.</th>
                        <th>Validated</th><th class="r">Pending</th><th class="r">Rejected</th>
                    </tr></thead>
                    <tbody>${body}</tbody>
                </table>
            </div>`);
    }

    /* ---------- 4a. Top uploaders ---------- */
    function sxUploaders(pool) {
        const byU = Object.create(null);
        pool.forEach(r => {
            const key = String(r.uploadedByEmail || r.uploadedBy || "").trim().toLowerCase();
            if (!key) return;
            const u = byU[key] || (byU[key] = { key, names: [], gr: 0, circ: 0, val: 0, n: 0 });
            u.names.push(r.uploadedBy);
            u.n += 1;
            if (isGrType(r.type)) u.gr += 1; else u.circ += 1;
            if (sxStatus(r) === "val") u.val += 1;
        });
        const list = Object.keys(byU).map(k => byU[k])
            .map(u => ({ ...u, name: sxPersonName(u.key, u.names) }))
            .sort((a, b) => (b.n - a.n) || cmpStr(a.name, b.name));
        if (!list.length) return sxPanel("Top uploaders", "", sxEmpty("No uploads for the selected filters."));

        const top = list.slice(0, 8);
        const max = Math.max(1, top[0].n);
        const rows = top.map((u, i) => `
            <div class="gr-sx-urow" title="${escHtml(`${u.name} — ${u.n} uploaded (${u.gr} GRs, ${u.circ} Circulars), ${u.val} validated`)}">
                <span class="gr-sx-rank${i < 3 ? " gr-sx-rank--top" : ""}">${i + 1}</span>
                <b class="gr-sx-uname">${escHtml(u.name)}</b>
                <div class="gr-sx-track">
                    <div class="gr-sx-stack" style="width:${Math.max(2, (u.n / max) * 100)}%">
                        ${u.gr ? `<i style="flex:${u.gr};background:${GR_T.gr}"></i>` : ""}
                        ${u.circ ? `<i style="flex:${u.circ};background:${GR_T.circ}"></i>` : ""}
                    </div>
                </div>
                <span class="gr-sx-total">${sxInt(u.n)}<small>${sxPct(u.val, u.n)}% validated</small></span>
            </div>`).join("");

        return sxPanel("Top uploaders",
            `${list.length} people uploaded${list.length > 8 ? " · top 8 shown" : ""}`,
            `<div class="gr-sx-ulist">${rows}</div>`);
    }

    /* ---------- 4b. Pending queue age (since upload) ---------- */
    function sxAgeing(pool) {
        const now = Date.now();
        const pend = pool.filter(r => sxStatus(r) === "pend");
        if (!pend.length) {
            return sxPanel("Pending queue", "", `
                <div class="gr-sx-allclear"><span>${grIc("check")}</span>Nothing is waiting for validation.</div>`);
        }
        const buckets = [
            { label: "Under 2 days", max: 2,        color: "#fcd34d" },
            { label: "2 – 7 days",   max: 7,        color: "#f59e0b" },
            { label: "1 – 2 weeks",  max: 14,       color: "#ea580c" },
            { label: "2 – 4 weeks",  max: 30,       color: "#dc2626" },
            { label: "Over a month", max: Infinity, color: "#991b1b" }
        ].map(b => ({ ...b, n: 0 }));
        let unknown = 0;
        const aged = [];
        pend.forEach(r => {
            const t = sxMs(r.uploadTimestamp);
            if (t == null) { unknown += 1; return; }
            const days = (now - t) / 864e5;
            aged.push({ r, days });
            for (let i = 0; i < buckets.length; i++) {
                if (days < buckets[i].max) { buckets[i].n += 1; break; }
            }
        });
        const max = Math.max(1, ...buckets.map(b => b.n));
        const bars = buckets.map(b => `
            <div class="gr-sx-arow">
                <span>${b.label}</span>
                <div class="gr-sx-track"><div class="gr-sx-stack" style="width:${b.n ? Math.max(2, (b.n / max) * 100) : 0}%"><i style="flex:1;background:${b.color}"></i></div></div>
                <b>${sxInt(b.n)}</b>
            </div>`).join("");

        const oldest = aged.sort((a, b) => b.days - a.days).slice(0, 4).map(({ r, days }) => `
            <li title="${escHtml(r.title || "")}">
                <span class="gr-sx-tag" style="background:${isGrType(r.type) ? GR_T.gr : GR_T.circ}">${isGrType(r.type) ? "G" : "C"}</span>
                <span class="gr-sx-otitle">${escHtml(r.title || "(untitled)")}</span>
                <span class="gr-sx-odist">${escHtml(r.district || "")}</span>
                <b>${Math.floor(days)}d</b>
            </li>`).join("");

        return sxPanel("Pending queue", `${sxInt(pend.length)} waiting · age since upload${unknown ? ` · ${unknown} without upload time` : ""}`, `
            <div class="gr-sx-ages">${bars}</div>
            ${oldest ? `<div class="gr-sx-sub">Waiting longest</div><ul class="gr-sx-oldest">${oldest}</ul>` : ""}`);
    }


    /* ====================================================
       ANALYTICS TAB
       District x (GR / Circular) matrix. Every operational
       district gets a row, even at zero. Rows sort by total
       uploads (most first); zero-upload districts sink to the
       bottom in red. Community & district multi-selects reuse
       the shared control; both default to "all".
    ==================================================== */
    /* ----------------------------------------------------
       Columns the chooser can show or hide. District is not
       listed: it is the row label, so it is always present.
    ---------------------------------------------------- */
    // Total leads: it is what the table is ranked by, so it belongs beside
    // the district name rather than at the far end of the row.
    //
    // Widths are fixed pixels, not percentages. With table-layout:fixed a
    // percentage width stretches every number column on a wide screen, which
    // pushed the figures far from their headings and made the rows hard to
    // compare. Fixed widths keep the numbers in a tight, scannable block and
    // let the district name absorb the slack instead.
    const AN_COLUMNS = [
        { key: "total", label: "Total<br>Uploaded",      total: true,        group: "total", w: 116 },
        { key: "grUp",  label: "GRs<br>Uploaded",        pick: b => b.grUp,  isVal: false, group: "gr",   w: 100 },
        { key: "grVal", label: "GRs<br>Validated",       pick: b => b.grVal, isVal: true,  group: "gr",   w: 100 },
        { key: "cUp",   label: "Circulars<br>Uploaded",  pick: b => b.cUp,   isVal: false, group: "circ", w: 108 },
        { key: "cVal",  label: "Circulars<br>Validated", pick: b => b.cVal,  isVal: true,  group: "circ", w: 108 }
    ];
    // Plain labels for the chooser list (the table headings use <br>).
    const AN_COLUMN_LABELS = {
        grUp: "GRs Uploaded", grVal: "GRs Validated",
        cUp: "Circulars Uploaded", cVal: "Circulars Validated",
        total: "Total Uploaded"
    };

    /* ----------------------------------------------------
       UPLOAD-DATE RANGE
       Filters on when the document was UPLOADED (uploadTimestamp), not
       the date printed on the GR (docDate) — those are often months apart.

       uploadTimestamp is stored as UTC ISO. It is converted to the
       viewer's LOCAL calendar date before comparing, so "31 Aug" means
       31 August as the person reading the screen experiences it. Comparing
       the raw UTC string instead would push a late-evening IST upload into
       the following day.
    ---------------------------------------------------- */
    function uploadDateKey(record) {
        const ts = record && record.uploadTimestamp;
        if (!ts) return "";
        const d = new Date(ts);
        if (isNaN(d.getTime())) return "";
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return d.getFullYear() + "-" + m + "-" + day;
    }

    let anFrom = "";       // "" = no lower bound (YYYY-MM-DD)
    let anTo = "";         // "" = no upper bound
    let anCols = [];       // [] = show every column
    // Snapshot of the last render, so the Excel export is guaranteed to
    // match the screen instead of recomputing and possibly diverging.
    let anLastView = null;

    let anStates = [];      // [] = all communities
    let anDistricts = [];   // [] = all districts of the chosen communities

    // Master districts for the chosen communities (all when none chosen),
    // de-duplicated and alpha-sorted for the filter dropdown.
    function analyticsDistrictsForStates(states) {
        const codes = states.length ? states : Object.keys(STATE_DISTRICTS);
        const out = [];
        codes.forEach(c => (STATE_DISTRICTS[c] || []).forEach(d => {
            if (out.indexOf(d) < 0) out.push(d);
        }));
        return out.sort(cmpStr);
    }

    // One tab per community, plus All. Each carries its upload count, so a
    // community with nothing uploaded is obvious before you even open it.
    function renderAnalyticsTabs() {
        const wrap = document.getElementById("grAnTabs");
        if (!wrap) return;

        // Counted exactly the way the table counts, so a tab number can
        // never disagree with the total shown inside it: retired names are
        // mapped first, and anything outside the master 50 is left out of
        // both (it is reported separately in the meta line instead).
        const master = Object.create(null);
        Object.keys(STATE_DISTRICTS).forEach(c => {
            master[c] = new Set(STATE_DISTRICTS[c]);
        });

        const counts = Object.create(null);
        let grand = 0;
        allRecords.forEach(r => {
            if (!r.district) return;
            const c = canonicalDistrict(r.state, r.district);
            if (!master[c.state] || !master[c.state].has(c.district)) return;
            counts[c.state] = (counts[c.state] || 0) + 1;
            grand += 1;
        });

        const active = anStates.length === 1 ? anStates[0] : "";
        const tabs = [{ code: "", label: "All Communities", n: grand }].concat(
            Object.keys(STATE_LABELS).map(c => ({
                code: c, label: STATE_LABELS[c], n: counts[c] || 0
            }))
        );

        wrap.innerHTML = tabs.map(t =>
            '<button type="button" class="gr-an-tab' + (t.code === active ? " active" : "") +
            '" data-comm="' + escHtml(t.code) + '" role="tab" aria-selected="' + (t.code === active ? "true" : "false") + '">' +
            escHtml(t.label) +
            '<span class="gr-an-tab-count' + (t.n ? "" : " gr-an-tab-count--zero") + '">' + t.n + "</span>" +
            "</button>"
        ).join("");

        if (!wrap.dataset.wired) {
            wrap.dataset.wired = "1";
            wrap.addEventListener("click", (e) => {
                const btn = e.target.closest(".gr-an-tab");
                if (!btn) return;
                const code = btn.dataset.comm;
                anStates = code ? [code] : [];
                anDistricts = [];   // districts belong to a community; start clean
                closeAllMultiSelects();
                renderMultiSelect(document.getElementById("grAnDistrictMS"));
                renderAnalytics();
            });
        }
    }

    function wireAnalyticsFilters() {
        const distWrap = document.getElementById("grAnDistrictMS");
        if (!distWrap) return;

        renderAnalyticsTabs();

        buildMultiSelect(distWrap, {
            allLabel: "All Districts",
            max: Infinity,
            options: () => analyticsDistrictsForStates(anStates).map(d => ({ value: d, label: d })),
            selected: () => anDistricts,
            onApply: (vals) => { anDistricts = vals; renderAnalytics(); }
        });

        // Columns: nothing ticked means all, which is the same default the
        // other multi-selects on this page use.
        const colsWrap = document.getElementById("grAnColsMS");
        if (colsWrap) {
            buildMultiSelect(colsWrap, {
                allLabel: "All Columns",
                max: Infinity,
                options: () => AN_COLUMNS.map(c => ({ value: c.key, label: AN_COLUMN_LABELS[c.key] })),
                selected: () => anCols,
                onApply: (vals) => { anCols = vals; renderAnalytics(); }
            });
        }

        const fromEl = document.getElementById("grAnFrom");
        const toEl = document.getElementById("grAnTo");
        if (fromEl) fromEl.addEventListener("change", () => {
            anFrom = fromEl.value;
            syncAnDateStyles();
            renderAnalytics();
        });
        if (toEl) toEl.addEventListener("change", () => {
            anTo = toEl.value;
            syncAnDateStyles();
            renderAnalytics();
        });

        const clearBtn = document.getElementById("grAnClear");
        if (clearBtn) clearBtn.addEventListener("click", clearAnalyticsFilters);
        const exportBtn = document.getElementById("grAnExport");
        if (exportBtn) exportBtn.addEventListener("click", exportAnalyticsExcel);
    }

    // Highlight a date box once it holds a value, so a filtered view never
    // looks like the full picture.
    function syncAnDateStyles() {
        [["grAnFrom", anFrom], ["grAnTo", anTo]].forEach(([id, val]) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle("gr-date-set", !!val);
        });
    }

    // True when this record's upload date sits inside the chosen range.
    // Returns null when the record has no usable upload date at all, so the
    // caller can report those instead of quietly dropping them.
    function anInDateRange(record) {
        if (!anFrom && !anTo) return true;
        const key = uploadDateKey(record);
        if (!key) return null;              // no upload date recorded
        if (anFrom && key < anFrom) return false;
        if (anTo && key > anTo) return false;
        return true;
    }

    function clearAnalyticsFilters() {
        anStates = [];
        anDistricts = [];
        anFrom = "";
        anTo = "";
        anCols = [];
        const f = document.getElementById("grAnFrom"); if (f) f.value = "";
        const t = document.getElementById("grAnTo");   if (t) t.value = "";
        syncAnDateStyles();
        closeAllMultiSelects();
        renderMultiSelect(document.getElementById("grAnDistrictMS"));
        renderMultiSelect(document.getElementById("grAnColsMS"));
        renderAnalytics();
    }

    function anBlankBucket() { return { grUp: 0, grVal: 0, cUp: 0, cVal: 0 }; }
    function anAddRecord(bucket, r) {
        const validated = String(r.status || "").toLowerCase() === "validated";
        if (isGrType(r.type)) { bucket.grUp += 1; if (validated) bucket.grVal += 1; }
        else                  { bucket.cUp  += 1; if (validated) bucket.cVal  += 1; }
    }

    // A cell that dims a plain zero, greens a positive validated count,
    // and leaves uploaded counts in the default ink.
    function anNumCell(n, isVal, extra) {
        let cls = n === 0 ? "gr-an-num gr-an-zero-num"
                          : (isVal ? "gr-an-num gr-an-val" : "gr-an-num");
        if (extra) cls += " " + extra;
        return "<td class=\"" + cls + "\">" + n + "</td>";
    }

    /**
     * The Total cell, with a faint bar behind the figure scaled against the
     * biggest total on screen. Reading the ranking becomes a glance rather
     * than a comparison of digits.
     */
    function anTotalCell(total, max, extra) {
        const cls = "gr-an-total" + (extra ? " " + extra : "");
        return "<td class=\"" + cls + "\">" + total + "</td>";
    }

    /**
     * A share bar drawn across the district column, scaled against the
     * largest total in the current view.
     *
     * It lives here rather than in the Total cell for a practical reason:
     * the number columns are deliberately narrow, so a bar inside one is
     * only ~100px and reads as decoration. The district column is the wide
     * one, so the same bar becomes genuinely comparable there \u2014 and it puts
     * that otherwise empty space to use.
     */
    function anShareBar(total, max) {
        if (!(max > 0) || !(total > 0)) return "";
        const pct = Math.max(1.5, (total / max) * 100);
        return '<span class="gr-an-dbar" style="width:' + pct.toFixed(1) + '%"></span>';
    }

    // The columns currently on show, in their fixed order. Nothing ticked
    // in the chooser means all of them.
    function anVisibleColumns() {
        const picked = anCols.length
            ? AN_COLUMNS.filter(c => anCols.indexOf(c.key) >= 0)
            : AN_COLUMNS.slice();
        // Mark where one group ends and the next begins, so GRs and
        // Circulars read as two blocks rather than four loose columns.
        let prev = null;
        return picked.map(c => {
            const sep = prev !== null && c.group !== prev;
            prev = c.group;
            return Object.assign({}, c, { sep });
        });
    }

    // The number columns take fixed widths; the district column is left
    // unsized so it absorbs whatever space is left over. The table's
    // min-width is recomputed from the visible columns, so hiding some
    // tightens the table instead of leaving a stretched, empty layout.
    const AN_DISTRICT_MIN = 250;

    function anRenderHead(cols) {
        const colgroup = document.getElementById("grAnCols");
        const head = document.getElementById("grAnHead");
        const table = document.querySelector("#grPage table.gr-an-table");

        if (colgroup) {
            colgroup.innerHTML =
                '<col>' +   // district: unsized, takes the remainder
                cols.map(c => '<col style="width:' + c.w + 'px">').join("");
        }
        if (head) {
            head.innerHTML =
                '<th class="gr-an-dcol">District</th>' +
                cols.map(c => {
                    const cls = [c.total ? "gr-an-totcol" : "", c.sep ? "gr-an-gsep" : ""]
                        .filter(Boolean).join(" ");
                    return "<th" + (cls ? ' class="' + cls + '"' : "") + ">" + c.label + "</th>";
                }).join("");
        }
        if (table) {
            const need = AN_DISTRICT_MIN + cols.reduce((a, c) => a + c.w, 0);
            table.style.minWidth = need + "px";
        }
    }

    function renderAnalytics() {
        normalizeRecords();
        renderAnalyticsTabs();   // counts move as records arrive
        const body = document.getElementById("grAnBody");
        const foot = document.getElementById("grAnFoot");
        const meta = document.getElementById("grAnMeta");
        if (!body) return;

        const cols = anVisibleColumns();
        anRenderHead(cols);
        const span = cols.length + 1;

        const commCodes = anStates.length ? anStates : Object.keys(STATE_DISTRICTS);
        const commSet = new Set(commCodes);
        const distFilter = anDistricts.length ? new Set(anDistricts) : null;

        // Community-scoped key so identical district names in two
        // communities never collide. State codes never contain "::".
        const key = (state, dist) => state + "::" + dist;
        const masterKeys = new Set();
        const rows = [];
        const byKey = new Map();

        commCodes.forEach(code => {
            (STATE_DISTRICTS[code] || []).forEach(dist => {
                const k = key(code, dist);
                masterKeys.add(k);
                if (distFilter && !distFilter.has(dist)) return;
                const row = { state: code, district: dist, bucket: anBlankBucket() };
                rows.push(row);
                byKey.set(k, row);
            });
        });

        // Fold in every record, mapping retired names onto the master
        // district first so those uploads land in the right row instead of
        // creating a row outside the 50.
        //
        // A record that STILL does not match after mapping is counted in
        // `unmapped` and surfaced in the meta line. It is deliberately not
        // given a row (the table is strictly the master 50) but it is never
        // silently dropped either — otherwise the totals here would quietly
        // disagree with the sheet.
        let unmapped = 0;
        let noUploadDate = 0;
        const unmappedNames = new Set();
        allRecords.forEach(r => {
            const inRange = anInDateRange(r);
            if (inRange === false) return;          // outside the chosen dates
            if (inRange === null) { noUploadDate += 1; return; }
            const c = canonicalDistrict(r.state, r.district);
            if (!commSet.has(c.state)) return;
            const k = key(c.state, c.district);
            const row = byKey.get(k);
            if (!row) {
                // In the master list but filtered out of this view: not a problem.
                if (masterKeys.has(k)) return;
                if (distFilter && !distFilter.has(c.district)) return;
                unmapped += 1;
                unmappedNames.add((STATE_SHORT[c.state] || c.state) + " / " + (c.district || "(blank)"));
                return;
            }
            anAddRecord(row.bucket, r);
        });

        // Sort: most uploads first; zero-upload districts drop to the
        // bottom, alpha-sorted; ties broken by community then name.
        rows.forEach(row => { row.total = row.bucket.grUp + row.bucket.cUp; });
        rows.sort((a, b) => {
            if ((a.total === 0) !== (b.total === 0)) return a.total === 0 ? 1 : -1;
            if (b.total !== a.total) return b.total - a.total;
            const c = cmpStr(stateShort(a.state), stateShort(b.state));
            return c || cmpStr(a.district, b.district);
        });

        if (!rows.length) {
            body.innerHTML = "<tr><td colspan=\"" + span + "\" class=\"gr-empty-cell\">" +
                grEmptyHtml("inbox", "No districts match these filters.") + "</td></tr>";
            if (foot) foot.innerHTML = "";
            if (meta) meta.textContent = "";
            anLastView = null;   // nothing to export
            return;
        }

        let rank = 0, zeroCount = 0;
        const tot = anBlankBucket();
        // Bars are scaled against the largest total in THIS view, so the
        // comparison stays meaningful after filtering.
        const maxTotal = rows.reduce((m, r) => Math.max(m, r.total), 0);
        body.innerHTML = rows.map(row => {
            const b = row.bucket;
            // Totals always accumulate every metric, whether or not its
            // column is on show, so hiding a column never changes the
            // ranking or the footer of the columns that remain.
            tot.grUp += b.grUp; tot.grVal += b.grVal; tot.cUp += b.cUp; tot.cVal += b.cVal;
            const zero = row.total === 0;
            if (zero) zeroCount += 1;
            const rankCell = zero ? "" : "<span class=\"gr-an-rank\">" + (++rank) + "</span>";
            return "" +
                "<tr class=\"" + (zero ? "gr-an-zero" : "") + "\">" +
                    "<td>" + anShareBar(row.total, maxTotal) + rankCell +
                        "<span class=\"gr-an-dname\">" + escHtml(row.district) + "</span>" +
                        "<div class=\"gr-an-comm\">" + escHtml(STATE_LABELS[row.state] || row.state) + "</div>" +
                    "</td>" +
                    cols.map(c => c.total
                        ? anTotalCell(row.total, maxTotal, c.sep ? "gr-an-gsep" : "")
                        : anNumCell(c.pick(b), c.isVal, c.sep ? "gr-an-gsep" : "")).join("") +
                "</tr>";
        }).join("");

        if (foot) {
            foot.innerHTML =
                "<tr>" +
                    "<td>Total \u00b7 " + rows.length + " districts</td>" +
                    cols.map(c => {
                        const sep = c.sep ? " gr-an-gsep" : "";
                        return c.total
                            ? "<td class=\"gr-an-total" + sep + "\">" + (tot.grUp + tot.cUp) + "</td>"
                            : "<td class=\"gr-an-fnum" + sep + "\">" + c.pick(tot) + "</td>";
                    }).join("") +
                "</tr>";
        }

        const scope = anStates.length
            ? anStates.map(c => STATE_LABELS[c] || c).join(", ")
            : "All communities";
        // Spell the active range out, so a reduced count is never a
        // mystery to whoever is looking at the screen.
        let range = "";
        if (anFrom && anTo)      range = " \u00b7 uploaded " + fmtDate(anFrom) + " to " + fmtDate(anTo);
        else if (anFrom)         range = " \u00b7 uploaded from " + fmtDate(anFrom);
        else if (anTo)           range = " \u00b7 uploaded up to " + fmtDate(anTo);
        const grandUp = tot.grUp + tot.cUp;

        anLastView = {
            rows, cols, scope,
            districts: anDistricts.length ? anDistricts.join(", ") : "All districts",
            from: anFrom, to: anTo,
            tot: { grUp: tot.grUp, grVal: tot.grVal, cUp: tot.cUp, cVal: tot.cVal },
            unmapped, unmappedNames: [...unmappedNames].sort(), noUploadDate
        };

        if (meta) {
            const dLbl = rows.length === 1 ? " district" : " districts";
            const uLbl = grandUp === 1 ? " upload" : " uploads";
            let html = escHtml(scope + range + " \u2014 " + rows.length + dLbl + ", " + grandUp + uLbl +
                (zeroCount ? ", " + zeroCount + " with none yet" : ""));
            // Only ever shown when the sheet holds a district outside the
            // master 50 that no mapping rule covers. Normally absent.
            if (unmapped) {
                const list = [...unmappedNames].sort().join(", ");
                html += ' <span class="gr-an-warn" title="These uploads are not counted in the table above, because their district is not one of the 50. Correct the district in the sheet, or tell me to add a mapping rule.">' + grIc("alert") + ' ' +
                        unmapped + " upload" + (unmapped === 1 ? "" : "s") +
                        " not counted — unknown district: " + escHtml(list) + "</span>";
            }
            // Records that carry no upload date cannot be placed in a range,
            // so they are left out while a date filter is on — said plainly
            // rather than silently.
            if (noUploadDate) {
                html += ' <span class="gr-an-warn" title="These records have no upload timestamp in the sheet, so they cannot be matched against a date range. Clear the dates to include them.">' + grIc("alert") + ' ' +
                        noUploadDate + " record" + (noUploadDate === 1 ? "" : "s") +
                        " skipped — no upload date recorded</span>";
            }
            meta.innerHTML = html;
        }
    }

    /* ====================================================
       XLSX WRITER (no external library)
       An .xlsx is a ZIP of XML parts. At this size compression buys
       nothing, so entries are STORED uncompressed and no deflate
       implementation is needed. Deliberately not a CDN library: this page
       is used on weak rural connections where a large script at page load
       is a real cost, and an export must keep working offline.
    ==================================================== */
    let GR_CRC_TABLE = null;
    function grCrcTable() {
        if (GR_CRC_TABLE) return GR_CRC_TABLE;
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            t[n] = c >>> 0;
        }
        GR_CRC_TABLE = t;
        return t;
    }
    function grCrc32(buf) {
        const t = grCrcTable();
        let c = 0xFFFFFFFF;
        for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function grUtf8(str) {
        return new TextEncoder().encode(str);
    }

    /* A ZIP with STORED (uncompressed) entries. An .xlsx is just a ZIP, and at
       this size compression buys nothing while deflate would need a library. */
    function grZipStore(files) {
        const chunks = [];
        const central = [];
        let offset = 0;

        const u16 = (n) => [n & 0xFF, (n >>> 8) & 0xFF];
        const u32 = (n) => [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF];

        // Fixed DOS timestamp keeps the output byte-identical run to run.
        const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

        files.forEach(f => {
            const name = grUtf8(f.name);
            const data = f.data;
            const crc = grCrc32(data);

            const local = [].concat(
                u32(0x04034b50), u16(20), u16(0x0800), u16(0),
                u16(dosTime), u16(dosDate),
                u32(crc), u32(data.length), u32(data.length),
                u16(name.length), u16(0)
            );
            chunks.push(new Uint8Array(local), name, data);

            central.push([].concat(
                u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
                u16(dosTime), u16(dosDate),
                u32(crc), u32(data.length), u32(data.length),
                u16(name.length), u16(0), u16(0),
                u16(0), u16(0), u32(0),
                u32(offset)
            ));
            central.push(name);

            offset += local.length + name.length + data.length;
        });

        const cdParts = [];
        let cdSize = 0;
        central.forEach(p => {
            const arr = (p instanceof Uint8Array) ? p : new Uint8Array(p);
            cdParts.push(arr);
            cdSize += arr.length;
        });

        const eocd = new Uint8Array([].concat(
            u32(0x06054b50), u16(0), u16(0),
            u16(files.length), u16(files.length),
            u32(cdSize), u32(offset), u16(0)
        ));

        const all = chunks.concat(cdParts, [eocd]);
        const total = all.reduce((n, a) => n + a.length, 0);
        const out = new Uint8Array(total);
        let p = 0;
        all.forEach(a => { out.set(a, p); p += a.length; });
        return out;
    }

    function grXmlEsc(s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;").replace(/'/g, "&apos;")
            // Control characters are illegal in XML and would corrupt the file.
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
    }

    function grColName(i) {
        let s = "";
        i += 1;
        while (i > 0) {
            const r = (i - 1) % 26;
            s = String.fromCharCode(65 + r) + s;
            i = Math.floor((i - 1) / 26);
        }
        return s;
    }

    /**
     * rows: array of arrays. A cell is either a number, or a string, or
     * { v, bold } for a styled string.
     */
    function grBuildXlsx(sheetName, rows) {
        const safeSheet = String(sheetName || "Sheet1")
            .replace(/[\[\]\*\?\/\\:]/g, "-").slice(0, 31) || "Sheet1";

        const sheetRows = rows.map((row, ri) => {
            const cells = row.map((cell, ci) => {
                const ref = grColName(ci) + (ri + 1);
                const isNum = (typeof cell === "number" && isFinite(cell));
                const obj = (cell && typeof cell === "object") ? cell : null;
                const style = (obj && obj.bold) ? ' s="1"' : "";
                if (isNum) return '<c r="' + ref + '"' + style + '><v>' + cell + "</v></c>";
                const text = obj ? obj.v : cell;
                if (text === "" || text == null) return '<c r="' + ref + '"' + style + "/>";
                if (typeof text === "number") return '<c r="' + ref + '"' + style + '><v>' + text + "</v></c>";
                return '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' +
                       grXmlEsc(text) + "</t></is></c>";
            }).join("");
            return '<row r="' + (ri + 1) + '">' + cells + "</row>";
        }).join("");

        const sheet =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
            '<sheetData>' + sheetRows + '</sheetData></worksheet>';

        const workbook =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
            '<sheets><sheet name="' + grXmlEsc(safeSheet) + '" sheetId="1" r:id="rId1"/></sheets>' +
            '</workbook>';

        const wbRels =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
            '</Relationships>';

        // Two styles: default, and bold (used for headings and the total row).
        const styles =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
            '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
            '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
            '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
            '<borders count="1"><border/></borders>' +
            '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
            '<cellXfs count="2">' +
            '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
            '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
            '</cellXfs>' +
            '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
            '</styleSheet>';

        const rels =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
            '</Relationships>';

        const contentTypes =
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/>' +
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
            '</Types>';

        return grZipStore([
            { name: "[Content_Types].xml", data: grUtf8(contentTypes) },
            { name: "_rels/.rels", data: grUtf8(rels) },
            { name: "xl/workbook.xml", data: grUtf8(workbook) },
            { name: "xl/_rels/workbook.xml.rels", data: grUtf8(wbRels) },
            { name: "xl/styles.xml", data: grUtf8(styles) },
            { name: "xl/worksheets/sheet1.xml", data: grUtf8(sheet) }
        ]);
    }

    /* ====================================================
       EXPORT THE ANALYTICS VIEW
       Uses the snapshot taken by the last render, so the file always
       matches what is on screen — same tab, districts, dates, columns
       and sort order — rather than re-deriving it and risking a drift.
    ==================================================== */
    function exportAnalyticsExcel() {
        const v = anLastView;
        if (!v || !v.rows.length) {
            notify("Nothing to export for the current filters.", "error");
            return;
        }

        const B = (t) => ({ v: t, bold: true });
        const out = [];
        out.push([B("GR & Circulars — District Analytics")]);
        out.push([]);
        out.push([B("Community"), v.scope]);
        out.push([B("Districts"), v.districts]);
        out.push([B("Uploaded from"), v.from || "(no limit)"]);
        out.push([B("Uploaded to"), v.to || "(no limit)"]);
        out.push([B("Columns"), v.cols.map(c => AN_COLUMN_LABELS[c.key]).join(", ")]);
        out.push([B("Generated"), new Date().toLocaleString("en-IN")]);
        out.push([B("Generated by"), user.email || "(unknown)"]);
        out.push([]);

        // Community gets its own column here: in a spreadsheet people sort
        // and pivot, and the on-screen two-line cell would not survive that.
        out.push([B("Rank"), B("District"), B("Community")]
            .concat(v.cols.map(c => B(AN_COLUMN_LABELS[c.key]))));

        let rank = 0;
        v.rows.forEach(row => {
            const b = row.bucket;
            const rk = row.total === 0 ? "" : (++rank);
            out.push([rk, row.district, STATE_LABELS[row.state] || row.state]
                .concat(v.cols.map(c => c.total ? row.total : c.pick(b))));
        });

        out.push([B(""), B("Total · " + v.rows.length + " districts"), B("")]
            .concat(v.cols.map(c => c.total
                ? B(v.tot.grUp + v.tot.cUp)
                : B(c.pick(v.tot)))));

        // Carry the same caveats the screen shows, so a downloaded file is
        // never read as a complete picture when it is not.
        if (v.unmapped || v.noUploadDate) {
            out.push([]);
            out.push([B("Not included in the figures above")]);
            if (v.unmapped) {
                out.push(["Uploads under a district outside the master list", v.unmapped]);
                out.push(["Those districts", v.unmappedNames.join(", ")]);
            }
            if (v.noUploadDate) {
                out.push(["Records with no upload date (excluded by the date filter)", v.noUploadDate]);
            }
        }

        const bytes = grBuildXlsx("District Analytics", out);
        const stamp = new Date().toISOString().slice(0, 10);
        const scopeTag = (v.scope === "All communities" ? "All" : v.scope)
            .replace(/[^A-Za-z0-9\- ]/g, "").replace(/\s+/g, "-").slice(0, 40);
        grDownloadBlob(bytes, "GR-Circular-Analytics_" + scopeTag + "_" + stamp + ".xlsx");
        notify("Excel downloaded — " + v.rows.length + " districts.", "success");
    }

    function grDownloadBlob(bytes, filename) {
        const blob = new Blob([bytes], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        // Revoked on a timer: revoking immediately can cancel the download
        // in some browsers before it has started reading the blob.
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 2000);
    }

    /* ====================================================
       SHARED RENDER HELPERS
    ==================================================== */
    /* Small drawn pictures used instead of emoji. */
const GR_IC = {
  upload:   '<path d="M12 15V5m0 0 4 4m-4-4-4 4M5 19h14"/>',
  download: '<path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14"/>',
  list:     '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  chart:    '<path d="M5 20V11M12 20V5M19 20v-7"/>',
  trend:    '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  chat:     '<path d="M4 5h16v11H9l-5 4z"/>',
  edit:     '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  file:     '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  folder:   '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  inbox:    '<path d="M4 13l2.5-7.5A2 2 0 0 1 8.4 4h7.2a2 2 0 0 1 1.9 1.5L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4.5A1.5 1.5 0 0 1 10 14.5a2 2 0 0 0 4 0 1.5 1.5 0 0 1 1.5-1.5H20"/>',
  alert:    '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  hourglass:'<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  lock:     '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check:    '<path d="m5 12.5 4.500 4.500L19 7.500"/>',
  x:        '<path d="m7 7 10 10M17 7 7 17"/>',
  retry:    '<path d="M20 11a8 8 0 1 0-2.300 5.700M20 4v7h-7"/>',
  clear:    '<path d="M4 4v6h6M4.500 10a8 8 0 1 1-.5 4"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9a2.500 2.500 0 0 1 5 .5c0 1.500-2.500 2-2.500 3.500M12 17v.01"/>'
};
function grIc(name) {
  return '<svg class="gr-i" viewBox="0 0 24 24" aria-hidden="true">' + (GR_IC[name] || "") + "</svg>";
}

function grEmptyHtml(icon, msg) {
        return `<div class="gr-empty"><div class="gr-empty-icon">${GR_IC[icon] ? grIc(icon) : icon}</div>${escHtml(msg)}</div>`;
    }
    function setEmptyBody(tbodyId, colspan, icon, msg) {
        const b = document.getElementById(tbodyId);
        if (b) b.innerHTML = `<tr><td colspan="${colspan}" class="gr-empty-cell">${grEmptyHtml(icon, msg)}</td></tr>`;
    }
    function setLoadingBody(tbodyId, colspan, msg) {
        setEmptyBody(tbodyId, colspan, "hourglass", msg);
    }

})();