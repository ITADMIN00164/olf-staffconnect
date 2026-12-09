/* award-manage.js - the Award Management view of the Test tab.

   A copy of the one on the POM page, kept apart from pom.js so the two can be
   changed separately: everything lives inside this function, the handlers its
   markup calls are prefixed awm, and its elements carry awm ids. It reads and
   writes the award records in the database. Only a picture upload still goes
   to the old Apps Script service, because the pictures stay in Google Drive. */
(function () {

const API_URL =
  "https://script.google.com/macros/s/AKfycbxTITLCE-CwfLLW9p5nwf7Tziy2xNj7oQtsctbVmG8C4toadIGq5x63qR4w17ZluZXt/exec";

const VERIFIER_COLLECTION = "verifier";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBmqPjry4Jz0WbETT8ZS6VJX6m-tdhyEFI",
  authDomain: "olf-staff-connect-b1d54.firebaseapp.com",
  projectId: "olf-staff-connect-b1d54",
  storageBucket: "olf-staff-connect-b1d54.firebasestorage.app",
  messagingSenderId: "820294263204",
  appId: "1:820294263204:web:6eef8a42bdad524debe131"
};

const AWARDED_BY_OPTIONS = [
  "DIET Officer", "Cluster", "Block Extension Officer", "Extension Officer",
  "District Education Officer", "Block Education Officer", "Headmaster",
  "Dy. CEO", "CEO", "Dy. Collector", "Collector", "MLA", "MP",
  "Edu. Minister", "Chief Minister", "Prime Minister", "President", "Governor","Additional Tribal Commissioner","Additional Collector / Project Officer","Project Officer","Assistant Project officer", "Commissioner", "AO"
];

const UPLOAD_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>';
const EYE_SVG    = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const PENCIL_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
const CHECK_SVG  = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
const SAVE_SVG   = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
const X_SVG      = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

// ── State ──
let currentRecords = [];
let allMonths = [];
let monthCache = {};
let selectedMonth = "";
let isVerifier = false;
let dirty = false;          // unsaved edits in the open month
let resolvedEmail = "";     // email resolved via Firebase Auth fallback
const LOCK_MSG = "This record is locked after verification. Please contact admin if you want to edit it again.";

function currentUser() {
  const u = window.__olfUser;
  return (u && (u.email || u.name)) || resolvedEmail || "";
}

// ===============================
// DATABASE (Supabase)
// The records live in public.award_records, not in the Google Sheet. Only the
// image upload still goes to the old Apps Script service, because the pictures
// stay in Google Drive.
// ===============================
const SB_URL = "https://rpnxpkwcpsbxswnowuhx.supabase.co";
const SB_KEY = "sb_publishable_60Ynb6EZ6Qc2GHrdqERwpw_dUdH3dKD";
let hasRejected = false;      // true once the rejected column is seen on a row

function sbHeaders(extra) {
  return Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY }, extra || {});
}

async function sbGet(path) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: sbHeaders() });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function sbSend(method, path, body) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method,
    headers: sbHeaders({ "Content-Type": "application/json", Prefer: "return=representation" }),
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// A database row, in the shape the rest of this file was written for.
// The level (Block / District / Cluster) belongs to the category, not to the award's
// name: "Post of the Month, Block Level" + POM becomes "Post of the Month" and
// "Block Level - POM". A life-skill award is a district-level one. Safe to run on
// a row that is already split.
function splitAward(name, category) {
  let award = String(name || "").trim();
  let cat = String(category || "").trim();
  if (cat.includes(" - ")) return { awardName: award, awardCategory: cat };
  if (cat === "LIFESKILL") return { awardName: award, awardCategory: "District Level - LIFESKILL" };
  const m = award.match(/[,\s-]*\b(Block|District|Cluster) Level\s*$/i);
  if (cat === "POM" && m) {
    const level = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    award = award.slice(0, m.index).trim();
    cat = level + " Level - POM";
  }
  return { awardName: award, awardCategory: cat };
}

function toRec(row) {
  if ("rejected" in row) hasRejected = true;
  return {
    id: row.id,
    month: row.month_label,
    districtName: row.district_name,
    fullName: row.full_name || "",
    mobile: row.mobile || "",
    email: row.email || "",
    schoolName: row.school_name || "",
    community: row.community || "",
    circleName: row.circle_name || "",
    blockName: row.block_name || "",
    pmName: row.pm_name || "",
    ...splitAward(row.award_name, row.award_category),
    postLink: row.post_url || "",
    postScore: row.post_score,
    awarded: row.awarded ? "Yes" : "No",
    awardedBy: row.awarded_by || "",
    awardedDate: row.awarded_date || "",
    folderLink: row.image_url || "",
    uploadedBy: row.uploaded_by || "",
    verified: row.rejected ? "Rejected" : (row.verified ? "Yes" : ""),
    verifiedBy: row.verified_by || "",
    description: row.description || "",
    late: ""
  };
}

const ORDER = "order=full_name.asc,award_name.asc,id.asc";

// Records are grouped by Award Category, in this order, so one kind of award always sits together.
// A category not listed here comes after these, A-Z; a record with no category comes last.
// Inside a category the order from the table stays: Full Name, then award, then id.
const AWM_CATEGORY_ORDER = [
  "District Level - POM", "Block Level - POM", "District Level - LIFESKILL", "District Level - Academics",
  "Top Clusters", "Nanhe Sitare (NS)", "Shikshan Utsav (SU)", "Coffee With CEO", "Other"
].map(c => c.toLowerCase());
function categoryRank(r) {
  const c = String(r.awardCategory || "").trim().toLowerCase();
  if (!c) return [2, ""];
  const i = AWM_CATEGORY_ORDER.indexOf(c);
  return i === -1 ? [1, c] : [0, String(i).padStart(3, "0")];
}
function sortByCategory(recs) {
  return recs.map((r, i) => ({ r, i, k: categoryRank(r) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1].localeCompare(b.k[1]) || a.i - b.i)
    .map(x => x.r);
}

async function dbDistrictRows(district) {
  const rows = await sbGet(`award_records?district_name=eq.${encodeURIComponent(district)}&select=*&${ORDER}`);
  return sortByCategory(rows.map(toRec));
}

async function dbMonthRows(district, month) {
  const rows = await sbGet(
    `award_records?district_name=eq.${encodeURIComponent(district)}` +
    `&month_label=eq.${encodeURIComponent(month)}&select=*&${ORDER}`
  );
  return sortByCategory(rows.map(toRec));
}

// Every change is written down: who, what, when.
function dbLog(id, action, note) {
  sbSend("POST", "award_record_events", {
    record_id: id, action, by_email: currentUser() || null,
    by_name: nameFromEmail(currentUser()) || null, note: note || null
  }).catch(e => console.warn("Could not log the change:", e));
}

// Where a decision (verified, rejected, or neither) is kept. The rejected
// column is added by sql/award-records-rejected.sql.
function decisionFields(verified) {
  const f = { verified: verified === "Yes", verified_by: verified ? currentUser() : null };
  if (hasRejected || verified === "Rejected") f.rejected = verified === "Rejected";
  return f;
}

// What a saved row holds. Saving submits it again, so any decision is cleared.
function savedFields(r) {
  return Object.assign({
    awarded: true,
    awarded_by: r.awardedBy || null,
    awarded_date: r.awardedDate || null,
    image_url: r.folderLink || null,
    drive_file_id: driveId(r.folderLink) || null,
    uploaded_by: r.uploadedBy || null,
    description: r.description || null,
    updated_at: new Date().toISOString()
  }, { verified: false, verified_by: null }, hasRejected ? { rejected: false } : {});
}

// The write is refused for a verified row, whatever this page believes: the
// filter is applied by the database, so a stale page cannot overwrite one.
async function dbSaveRows(rows) {
  const locked = [];
  await Promise.all(rows.map(async r => {
    const done = await sbSend("PATCH", `award_records?id=eq.${r.id}&verified=eq.false`, savedFields(r));
    if (!done.length) locked.push(r.fullName || "a record");
    else dbLog(r.id, "saved");
  }));
  return { success: true, locked };
}

// Taking an award back clears what was entered. The row stays: it is the post
// that existed. The picture is left in Drive.
async function dbErase(r) {
  const cleared = Object.assign({
    awarded: false, awarded_by: null, awarded_date: null, image_url: null,
    drive_file_id: null, uploaded_by: null, description: null,
    verified: false, verified_by: null, updated_at: new Date().toISOString()
  }, hasRejected ? { rejected: false } : {});
  const done = await sbSend("PATCH", `award_records?id=eq.${r.id}&verified=eq.false`, cleared);
  if (!done.length) throw new Error("This record is verified and locked.");
  dbLog(r.id, "erased");
  return {};
}

// Verify, reject or unlock: the one change a verifier makes.
async function dbDecide(r, action) {
  const fields = decisionFields(r.verified);
  fields.updated_at = new Date().toISOString();
  const done = await sbSend("PATCH", `award_records?id=eq.${r.id}`, fields);
  if (!done.length) throw new Error("Record not found.");
  dbLog(r.id, action);
}

// ===============================
// UI: loader, toasts, modal (no browser popups)
// ===============================
function showLoader() { document.getElementById("awmLoader").classList.add("open"); }
function hideLoader() { document.getElementById("awmLoader").classList.remove("open"); }

function showToast(message, type = "success") {
  // Inside the page the toast box (#awmToasts) sat under the app's top bar (only a thin red
  // edge showed), so error messages were never readable. Toasts now go in one box on
  // <body>; award.css places it just below the top bar, above everything.
  let wrap = document.getElementById("awmToastsBody");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "awmToastsBody";
    document.body.appendChild(wrap);
  }
  const t = document.createElement("div");
  t.className = "pom-toast " + type;
  t.textContent = message;
  wrap.appendChild(t);
  const ms = type === "error" ? 7000 : 3000;   // errors stay long enough to read
  setTimeout(() => { t.classList.add("hide"); setTimeout(() => t.remove(), 300); }, ms);
}

function showModal({ title, message, buttons }) {
  return new Promise(resolve => {
    const overlay = document.getElementById("awmModal");
    document.getElementById("awmModalTitle").textContent = title || "";
    document.getElementById("awmModalMsg").textContent = message || "";
    const actions = document.getElementById("awmModalActions");
    actions.innerHTML = "";
    buttons.forEach(b => {
      const el = document.createElement("button");
      el.className = "pmbtn " + (b.variant || "cancel");
      el.textContent = b.label;
      el.onclick = () => { overlay.classList.remove("open"); resolve(b.value); };
      actions.appendChild(el);
    });
    overlay.classList.add("open");
  });
}

function confirmOverride() {
  return showModal({
    title: "Replace the image?",
    message: "The current image will be deleted from Drive.",
    buttons: [
      { label: "Cancel", value: false, variant: "cancel" },
      { label: "Replace", value: true, variant: "danger" }
    ]
  });
}

function confirmUnsaved() {
  return showModal({
    title: "Unsaved changes",
    message: "You have unsaved changes. They’ll be lost if you leave without saving.",
    buttons: [
      { label: "Cancel", value: "cancel", variant: "cancel" },
      { label: "Discard", value: "discard", variant: "danger" },
      { label: "Save & Leave", value: "save", variant: "primary" }
    ]
  });
}

// ===============================
// VERIFIER STATUS (Firestore)
// ===============================
async function loadVerifierStatus() {
  try {
    const [appMod, fsMod, authMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js"),
      import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js")
    ]);
    const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);

    // Resolve the signed-in email: prefer window.__olfUser, else wait for Auth state.
    let email = currentUser();
    if (!email) {
      const auth = authMod.getAuth(app);
      email = await new Promise(resolve => {
        if (auth.currentUser) return resolve(auth.currentUser.email || "");
        const unsub = authMod.onAuthStateChanged(auth, u => { unsub(); resolve(u ? (u.email || "") : ""); });
        setTimeout(() => resolve(auth.currentUser ? (auth.currentUser.email || "") : ""), 3000);
      });
      resolvedEmail = email;
    }

    const db = fsMod.getFirestore(app);
    const snap = await fsMod.getDocs(fsMod.collection(db, VERIFIER_COLLECTION));
    const me = (email || "").trim().toLowerCase();
    isVerifier = snap.docs.some(d => String(d.data().Email || "").trim().toLowerCase() === me);
  } catch (e) {
    console.error("Verifier check failed:", e);
    isVerifier = false;
  }
}

// ===============================
// LOAD FILTERS (district only)
// ===============================
async function loadFilters() {
  // Re-query by id each time: initAwardManageUI replaces the <select> (to rebind its
  // change handler), so a cached reference would point at a detached element.
  const dd0 = document.getElementById("awmDistrict");
  if (dd0) { dd0.disabled = true; dd0.innerHTML = '<option>Loading districts…</option>'; }
  try {
    // One small read: every district and month that has records.
    const rows = await sbGet("award_month_summary?select=district_name,month_label");
    const months = Array.from(new Set(rows.map(r => r.month_label)));
    const districts = Array.from(new Set(rows.map(r => r.district_name)))
      .sort((a, b) => a.localeCompare(b));

    // Month order used by every page: labels that are not a month
    // (e.g. "Pending 2025-26") come first, in name order; real months
    // follow in calendar order.
    allMonths = months.sort(function (a, b) {
      function key(x) {
        var p = String(x || "").split("-");
        var mi = MONTHS[p[0]], yr = parseInt(p[1], 10);
        return (mi == null || isNaN(yr)) ? -1 : yr * 12 + mi;
      }
      var ka = key(a), kb = key(b);
      if (ka === -1 && kb === -1) return String(a).localeCompare(String(b));
      return ka - kb;
    });
    const dd = document.getElementById("awmDistrict");
    if (dd) {
      dd.innerHTML =
        '<option value="">Select District</option>' +
        districts.map(d => `<option value="${d}">${d}</option>`).join("");
      dd.disabled = false;
    }
  } catch (e) {
    console.error(e);
    const dd = document.getElementById("awmDistrict");
    if (dd) { dd.innerHTML = '<option value="">Failed to load — reopen page</option>'; dd.disabled = false; }
    showToast("Failed to load districts.", "error");
  }
}

// Re-pull one month from the database (authoritative) and refresh the cache.
async function refetchMonth(month) {
  const district = document.getElementById("awmDistrict").value;
  const seq = loadSeq;
  const rows = await dbMonthRows(district, month);
  if (seq !== loadSeq) return;              // the district changed while this was loading
  monthCache[month] = rows;
}

// Pull the current month's authoritative records WITHOUT touching the cache.
// Used by every mutating action to check the live situation before acting, so a
// stale page can't verify/edit/erase something that changed underneath it.
async function getFreshRecords() {
  const district = document.getElementById("awmDistrict").value;
  return dbMonthRows(district, selectedMonth);
}

// ===============================
// LOAD DISTRICT SUMMARY
// ===============================
let loadSeq = 0;               // counts district loads, so a slow answer for an earlier choice is dropped

async function loadDistrictSummary() {
  const district = document.getElementById("awmDistrict").value;
  const seq = ++loadSeq;

  monthCache = {};
  selectedMonth = "";
  currentRecords = [];
  dirty = false;
  resetDetail("Select a month above to view records");

  const body = document.getElementById("awmMonthBody");
  showList();

  if (!district) {
    body.innerHTML = `<tr><td colspan="8" class="pom-msg">Select a District to begin</td></tr>`;
    return;
  }

  body.innerHTML = `<tr><td colspan="8" class="pom-msg">Loading…</td></tr>`;
  showLoader();

  try {
    const rows = await dbDistrictRows(district);
    if (seq !== loadSeq) return;            // another district was chosen meanwhile
    allMonths.forEach(m => { monthCache[m] = []; });
    rows.forEach(r => { (monthCache[r.month] || (monthCache[r.month] = [])).push(r); });
    renderMonthTable();
  } catch (e) {
    if (seq !== loadSeq) return;
    console.error(e);
    body.innerHTML = `<tr><td colspan="8" class="pom-msg error">Failed to load months. Try again.</td></tr>`;
    showToast("Failed to load months.", "error");
  } finally {
    if (seq === loadSeq) hideLoader();
  }
}

// ===============================
// MONTH SUMMARY TABLE
// ===============================
const MONTHS = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };

// The last day of a month as "2026-05-31". Dates are compared as text, never as Date objects: a date
// read as midnight UTC is already later than local midnight east of Greenwich (India), which made a
// post awarded on the last day of its month count as late.
function monthEndStr(label) {
  const [mon, yr] = String(label).split("-");
  const mi = MONTHS[mon];
  if (mi == null || !yr) return "";
  return new Date(Date.UTC(Number(yr), mi + 1, 0)).toISOString().slice(0, 10);
}

function isLate(record, month) {
  if (record.awarded !== "Yes") return false;
  const d = formatDate(record.awardedDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return false;
  const end = monthEndStr(month);
  return end ? d > end : false;
}

function counts(records, month) {
  const total = records.length;
  const late = records.filter(r => isLate(r, month)).length;
  const awarded = records.filter(r => r.awarded === "Yes" && !isLate(r, month)).length;
  const verified = records.filter(r => r.verified === "Yes").length;
  const totalAwarded = awarded + late;
  return { total, awarded, late, verified, totalAwarded, pending: total - awarded - late };
}

function renderMonthTable() {
  const body = document.getElementById("awmMonthBody");
  const months = allMonths.filter(m => (monthCache[m] || []).length);

  if (!months.length) {
    body.innerHTML = `<tr><td colspan="8" class="pom-msg">No records for this district.</td></tr>`;
    return;
  }

  body.innerHTML = months.map(m => {
    const c = counts(monthCache[m], m);
    return `
      <tr class="month-row" data-month="${m}">
        <td class="m-name">${m}</td>
        <td>${c.total}</td>
        <td class="ok">${c.awarded}</td>
        <td class="late">${c.late}</td>
        <td class="warn">${c.pending}</td>
        <td class="tot-aw">${c.totalAwarded}</td>
        <td class="vok">${c.verified}</td>
        <td class="chev">›</td>
      </tr>`;
  }).join("");

  body.querySelectorAll(".month-row").forEach(row =>
    row.addEventListener("click", () => selectMonth(row.dataset.month))
  );
}

function updateMonthRow(month) {
  const row = document.querySelector(`.month-row[data-month="${month}"]`);
  if (!row) return;
  const c = counts(monthCache[month] || currentRecords, month);
  row.children[1].textContent = c.total;
  row.children[2].textContent = c.awarded;
  row.children[3].textContent = c.late;
  row.children[4].textContent = c.pending;
  row.children[5].textContent = c.totalAwarded;
  row.children[6].textContent = c.verified;
}

// ===============================
// VIEW TOGGLE + unsaved guard
// ===============================
function showList() {
  document.getElementById("awmDetailWrap").style.display = "none";
  document.getElementById("awmListView").style.display = "flex";
  document.querySelectorAll(".month-row").forEach(r => r.classList.remove("active"));
  selectedMonth = "";
  window.scrollTo(0, 0);
}

async function handleBack() {
  if (dirty) {
    const choice = await confirmUnsaved();
    if (choice === "cancel") return;
    if (choice === "save") { await saveRecords(); }
    // "discard" or after save → fall through and leave
  }
  dirty = false;
  showList();
}

async function refreshRecords() {
  if (!selectedMonth) return;
  if (dirty) {
    const choice = await showModal({
      title: "Refresh records?",
      message: "Refreshing will discard your unsaved changes and load the latest data.",
      buttons: [
        { label: "Cancel", value: "cancel", variant: "cancel" },
        { label: "Discard & Refresh", value: "go", variant: "danger" }
      ]
    });
    if (choice !== "go") return;
  }
  showLoader();
  try {
    await refetchMonth(selectedMonth);
    currentRecords = monthCache[selectedMonth] || [];
    markExisting(currentRecords);
    dirty = false;
    renderTable();
    updateMonthRow(selectedMonth);
    showToast("Records refreshed.");
  } catch (e) {
    console.error(e);
    showToast("Failed to refresh records.", "error");
  } finally {
    hideLoader();
  }
}

function syncDetailSelects() {
  // Populate detail district dropdown from the list view district
  const listDistrict = document.getElementById("awmDistrict");
  const detailDistrict = document.getElementById("awmDetailDistrict");
  if (!detailDistrict || !listDistrict) return;

  // Copy all options from list-view select into detail select
  detailDistrict.innerHTML = listDistrict.innerHTML;
  detailDistrict.value = listDistrict.value;

  // Populate month dropdown from available months (those with records)
  const detailMonth = document.getElementById("awmDetailMonth");
  if (!detailMonth) return;
  const availMonths = allMonths.filter(m => (monthCache[m] || []).length);
  detailMonth.innerHTML = availMonths
    .map(m => `<option value="${m}">${m}</option>`)
    .join("");
  detailMonth.value = selectedMonth;
}

function selectMonth(month) {
  selectedMonth = month;
  currentRecords = monthCache[month] || [];
  markExisting(currentRecords);
  dirty = false;
  resetFilters();
  document.querySelectorAll(".month-row").forEach(r =>
    r.classList.toggle("active", r.dataset.month === month)
  );
  document.getElementById("awmListView").style.display = "none";
  document.getElementById("awmDetailWrap").style.display = "flex";
  window.scrollTo(0, 0);
  syncDetailSelects();
  renderTable();
}

// True when a record has a saved entry in Awarded Data. A record merged from
// getRecords has only default values when it ISN'T there, so any non-default
// app-owned field means it exists.
function recInAwardedData(r) {
  return !!(
    r.awarded === "Yes" || r.awardedBy || r.awardedDate ||
    r.folderLink || r.uploadedBy || r.description || r.verified === "Yes"
  );
}

// Stable identity for matching the same row across a fresh re-fetch.
function recKey(r) {
  return String(r.id || "");
}

// Snapshot which records currently have a saved entry in Awarded Data, and reset
// their per-row dirty flag. Used to decide when flipping a row to "No" should
// delete its saved data.
function markExisting(records) {
  (records || []).forEach(r => {
    r._existed = recInAwardedData(r);
    r._dirty = false;   // freshly loaded from the server ⇒ in sync
  });
}

// ===============================
// ROW COMPLETENESS (mandatory: Awarded=Yes + Awarded By + Date + Image + Description)
// ===============================
function rowHasBy(r)   { return !!(r.awardedBy && String(r.awardedBy).trim()); }
function rowHasDate(r) { return /^\d{4}-\d{2}-\d{2}$/.test(formatDate(r.awardedDate) || ""); }
function rowHasImg(r)  { return !!r.folderLink; }
function rowHasDesc(r) { return !!String(r.description || "").trim(); }

// A row is "complete" (all mandatory fields present) and thus saveable on its own.
function rowComplete(r) {
  return r.awarded === "Yes" && rowHasBy(r) && rowHasDate(r) && rowHasImg(r) && rowHasDesc(r);
}

// A row the user is actively awarding but hasn't finished — blocks "Save All".
function rowIncompleteYes(r) {
  return r.verified !== "Yes" && r.awarded === "Yes" && !rowComplete(r);
}

// List the mandatory fields still missing on a Yes row (for error messages).
function rowMissingFields(r) {
  const missing = [];
  if (!rowHasBy(r))   missing.push("Awarded By");
  if (!rowHasDate(r)) missing.push("Date");
  if (!rowHasImg(r))  missing.push("Image");
  if (!rowHasDesc(r)) missing.push("Description");
  return missing;
}

// Keep the global `dirty` flag in sync with per-row `_dirty` markers.
function recomputeDirty() {
  dirty = (currentRecords || []).some(r => r._dirty);
}

// ===============================
// DETAIL TABLE
// ===============================
function awardedByOptions(value) {
  const opts = AWARDED_BY_OPTIONS.includes(value) || !value
    ? AWARDED_BY_OPTIONS
    : [value, ...AWARDED_BY_OPTIONS];
  return `<option value="">— Select —</option>` +
    opts.map(o => `<option value="${o}" ${o === value ? "selected" : ""}>${o}</option>`).join("");
}

function nameFromEmail(emailOrName) {
  if (!emailOrName) return "";
  // If it already looks like a plain name (no @), return as-is
  if (!emailOrName.includes("@")) return emailOrName;
  const local = emailOrName.split("@")[0];                // e.g. "onkar.kale"
  return local.split(/[._-]/).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}

function renderImageCell(index, justUploaded, locked) {
  const rec = currentRecords[index];
  const has = !!rec.folderLink;
  let uploadCtl;
  if (isVerifier)      uploadCtl = "";           // verifier is view-only — no upload
  else if (locked)     uploadCtl = `<button class="icon-btn" disabled title="${LOCK_MSG}">${UPLOAD_SVG}</button>`;
  else                 uploadCtl = `<label class="icon-btn" title="Upload image">${UPLOAD_SVG}
         <input type="file" accept="image/*" style="display:none" onchange="awmUploadImage(${index}, this.files[0])">
       </label>`;
  const uploaderName = nameFromEmail(rec.uploadedBy || "");
  return `
    ${uploadCtl}
    <button class="icon-btn" title="View image" ${has ? "" : "disabled"} onclick="awmViewImage(${index})">${EYE_SVG}</button>
    ${justUploaded ? '<span class="img-status ok">Uploaded</span>' : ""}
    ${uploaderName ? `<span class="cell-sublabel" title="${rec.uploadedBy}">${uploaderName}</span>` : ""}`;
}

function renderDescCell(index, locked) {
  const has = !!String(currentRecords[index].description || "").trim();
  let editCtl;
  if (isVerifier)      editCtl = "";             // verifier is view-only — no edit
  else if (locked)     editCtl = `<button class="icon-btn" disabled title="${LOCK_MSG}">${PENCIL_SVG}</button>`;
  else                 editCtl = `<button class="icon-btn" title="Write description" onclick="awmEditDescription(${index})">${PENCIL_SVG}</button>`;
  return `${editCtl}<button class="icon-btn" title="View description" ${has ? "" : "disabled"} onclick="awmViewDescription(${index})">${EYE_SVG}</button>`;
}

function renderVerifyCell(index) {
  const r = currentRecords[index];
  const who = (email) => {
    const n = nameFromEmail(email || "");
    return n ? `<span class="cell-sublabel" title="${email}">${n}</span>` : "";
  };

  if (r.verified === "Yes")
    return `<span class="verified-badge">${CHECK_SVG} Verified</span>${who(r.verifiedBy)}`;
  if (r.verified === "Rejected")
    return `<span class="rejected-badge">${X_SVG} Rejected</span>${who(r.verifiedBy)}`;

  // Pending: only meaningful once the record is actually in Awarded Data
  // (awarded = Yes with an uploaded image).
  const submitted = r.awarded === "Yes" && r.folderLink;
  if (!submitted)
    return isVerifier ? `<span class="verify-na" title="Nothing to verify">—</span>` : "";

  if (isVerifier) {
    const sub = nameFromEmail(r.uploadedBy || "");
    const tip = sub ? `Submitted by ${sub} — verify or reject` : "Verify or reject";
    return `<span class="vr-actions" title="${tip}">`
      + `<button class="vr-btn approve" title="Verify" onclick="awmVerifyRecord(${index})">${CHECK_SVG}</button>`
      + `<button class="vr-btn reject" title="Reject" onclick="awmRejectRecord(${index})">${X_SVG}</button>`
      + `</span>`;
  }
  // Data-entry user: show the submitted status.
  return `<span class="submitted-badge">Submitted</span>${who(r.uploadedBy)}`;
}

// Per-row Save control.
//  • Awarded = Yes: solid ("ready") when all mandatory fields are filled; outlined
//    while something's missing (clicking explains what); "Saved" once persisted
//    with no pending edits. Editing a saved row flips it back to a Save button.
//  • Awarded = No on a row that was previously saved: a red Save button that, on
//    click, confirms erasing that user's saved data. Rows never saved show nothing.
function renderRowSaveCell(index) {
  const r = currentRecords[index];
  if (isVerifier)           return "";          // verifier is view-only — cannot save
  if (r.verified === "Yes") return "";          // verified → locked (rejected rows stay editable)

  if (r.awarded !== "Yes") {
    // Only offer an action if there is saved data to erase and the user changed it.
    if (r._existed && r._dirty) {
      return `<button class="rowsave-btn danger" title="Erase this user's saved data" onclick="awmSaveSingleRecord(${index})">${SAVE_SVG}Save</button>`;
    }
    return "";                                  // nothing awarded, nothing to save/erase
  }

  const complete = rowComplete(r);
  if (complete && r._existed && !r._dirty) {
    if (r.verified === "Rejected") return "";   // rejected & untouched → edit to resubmit (status shown in Verify column)
    return `<span class="rowsave-saved" title="This record is saved">${CHECK_SVG} Saved</span>`;
  }
  const cls = complete ? "rowsave-btn ready" : "rowsave-btn";
  const title = complete
    ? "Save this record"
    : "Fill Awarded By, Date, Image and Description, then save";
  return `<button class="${cls}" title="${title}" onclick="awmSaveSingleRecord(${index})">${SAVE_SVG}Save</button>`;
}

// Re-render just one row's Save cell (used after inline edits, without a full table redraw).
function refreshRowControls(index) {
  const cell = document.getElementById("rowsave-" + index);
  if (cell) cell.innerHTML = renderRowSaveCell(index);
}

// Show the "Save All Changes" bar only when there is something to commit:
// at least one complete-but-unsaved row, or a previously-saved row flipped to "No".
function updateSaveAllBar() {
  const bar = document.getElementById("awmSaveBar");
  if (!bar) return;
  if (isVerifier) { bar.style.display = "none"; return; }   // verifier is view-only
  const recs = currentRecords || [];
  const anyUnsavedComplete = recs.some(r => r.verified !== "Yes" && rowComplete(r) && (r._dirty || !r._existed));
  const anyPendingDelete   = recs.some(r => r._existed && r.awarded === "No" && r.verified !== "Yes");
  bar.style.display = (anyUnsavedComplete || anyPendingDelete) ? "block" : "none";
}

// ===============================
// FILTERS, in the column headings, as in a spreadsheet.
// A funnel in a heading opens a list of that column's values to tick (the Name
// heading opens a search box). Each list offers only what the other filters leave,
// with how many records each value has. A row keeps its place in currentRecords
// whatever is shown, so every handler still finds it by index.
// ===============================
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function recStatus(r) {
  return r.verified === "Yes" ? "Verified" : r.verified === "Rejected" ? "Rejected" : "Not verified yet";
}

const AWM_BLANK = "(blank)";
const AWM_COLS = {
  q:        { label: "Name" },                                   // a search, not a list
  award:    { label: "Award",      get: r => r.awardName },
  category: { label: "Category",   get: r => r.awardCategory },
  awarded:  { label: "Awarded",    get: r => r.awarded },
  by:       { label: "Awarded By", get: r => r.awardedBy },
  status:   { label: "Verify",     get: recStatus }
};
const AWM_LISTS = ["award", "category", "awarded", "by", "status"];
const AWM_STATUS_ORDER = ["Verified", "Not verified yet", "Rejected"];
const FUNNEL_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z"/></svg>';

function blankFilter() { return { q: "", award: [], category: [], awarded: [], by: [], status: [] }; }
let awmFilter = blankFilter();
let awmPopOpenedAt = 0;            // when it opened, so the scroll that opening can cause does not close it
let awmPopKey = "";                 // the heading whose list is open, "" when none

// The status tab above the table: "" shows every record, else only "verify", "verified", "pending" or "rejected".
let awmTab = "";

function resetFilters() {
  awmFilter = blankFilter();
  awmTab = "";
  closeFilterPop();
}

function filtersActive() {
  return !!awmTab || !!awmFilter.q.trim() || AWM_LISTS.some(k => awmFilter[k].length);
}

function colValue(key, r) {
  return String(AWM_COLS[key].get(r) || "") || AWM_BLANK;
}

// Does a record pass every filter except, perhaps, one (the one whose list is being worked out)?
function recPasses(r, except) {
  if (awmTab && tabOf(r) !== awmTab) return false;
  const q = awmFilter.q.trim().toLowerCase();
  if (q && except !== "q") {
    const hay = [r.fullName, r.mobile, r.schoolName, r.blockName, r.community].join(" ").toLowerCase();
    if (hay.indexOf(q) === -1) return false;
  }
  return AWM_LISTS.every(k => k === except || !awmFilter[k].length || awmFilter[k].indexOf(colValue(k, r)) !== -1);
}

// The values a heading can offer, each with the number of records that have it.
function filterOptions(key) {
  const count = {};
  currentRecords.forEach(r => {
    if (!recPasses(r, key)) return;
    const v = colValue(key, r);
    count[v] = (count[v] || 0) + 1;
  });
  const names = Object.keys(count);
  names.sort((a, b) => {
    if (a === AWM_BLANK) return 1;
    if (b === AWM_BLANK) return -1;
    if (key === "status") return AWM_STATUS_ORDER.indexOf(a) - AWM_STATUS_ORDER.indexOf(b);
    return a.localeCompare(b);
  });
  return names.map(n => ({ value: n, count: count[n] }));
}

function popEl() {
  let pop = document.getElementById("awmFpop");
  if (pop) return pop;
  pop = document.createElement("div");
  pop.id = "awmFpop";
  pop.className = "awm-pop";
  pop.hidden = true;
  const wrap = document.getElementById("awmDetailWrap");
  (wrap || document.body).appendChild(pop);

  let timer = null;
  pop.addEventListener("input", function (e) {
    if (e.target.matches("[data-fq]")) {
      awmFilter.q = e.target.value;
      clearTimeout(timer);
      timer = setTimeout(renderTable, 150);
    } else if (e.target.matches("[data-fsearch]")) {
      const t = e.target.value.trim().toLowerCase();
      pop.querySelectorAll(".awm-pop-item").forEach(l => {
        l.hidden = !!t && l.textContent.toLowerCase().indexOf(t) === -1;
      });
    }
  });
  pop.addEventListener("change", function (e) {
    if (!e.target.matches("[data-fv]")) return;
    const sel = awmFilter[awmPopKey];
    const v = e.target.value;
    const i = sel.indexOf(v);
    if (e.target.checked && i === -1) sel.push(v);
    if (!e.target.checked && i !== -1) sel.splice(i, 1);
    renderTable();
  });
  pop.addEventListener("click", function (e) {
    if (e.target.closest("[data-fclear]")) {
      if (awmPopKey === "q") awmFilter.q = "";
      else awmFilter[awmPopKey] = [];
      renderTable();
    }
  });
  pop.addEventListener("keydown", function (e) { if (e.key === "Escape") closeFilterPop(); });
  return pop;
}

function closeFilterPop() {
  awmPopKey = "";
  const pop = document.getElementById("awmFpop");
  if (pop) pop.hidden = true;
  document.querySelectorAll(".awm-fbtn.is-open").forEach(b => b.classList.remove("is-open"));
}

// Draw the open list (again, after a choice has changed what the others offer).
function renderFilterPop() {
  const pop = popEl();
  const key = awmPopKey;
  if (!key) { pop.hidden = true; return; }
  const col = AWM_COLS[key];
  let body;
  if (key === "q") {
    body = '<input type="search" data-fq placeholder="Name, mobile, school or block" autocomplete="off" value="' + esc(awmFilter.q) + '">';
  } else {
    const opts = filterOptions(key);
    const sel = awmFilter[key];
    const searchBox = opts.length > 7
      ? '<input type="search" data-fsearch placeholder="Search" autocomplete="off">' : "";
    body = searchBox + '<div class="awm-pop-list">' +
      (opts.length ? opts.map(o =>
        '<label class="awm-pop-item"><input type="checkbox" data-fv value="' + esc(o.value) + '"' +
        (sel.indexOf(o.value) !== -1 ? " checked" : "") + '><span>' + esc(o.value) +
        '</span><em>' + o.count + "</em></label>").join("")
        : '<p class="awm-pop-none">Nothing to choose from</p>') + "</div>";
  }
  const listBox = pop.querySelector(".awm-pop-list");
  const listTop = listBox ? listBox.scrollTop : 0;
  const typing = pop.contains(document.activeElement) && document.activeElement.matches("input[type=search]");
  const keepSearch = typing ? document.activeElement.value : null;
  const wasFocus = typing ? document.activeElement.getAttribute("data-fq") !== null ? "q" : "s" : "";
  pop.innerHTML = '<div class="awm-pop-head"><b>' + col.label + '</b>' +
    '<button type="button" data-fclear>Clear</button></div>' + body;
  // typing in a box must not lose its place when the list is drawn again
  if (wasFocus) {
    const box = pop.querySelector(wasFocus === "q" ? "[data-fq]" : "[data-fsearch]");
    if (box) { if (keepSearch !== null) box.value = keepSearch; box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
    if (wasFocus === "s") pop.dispatchEvent(new Event("input"));
  }
  const newList = pop.querySelector(".awm-pop-list");
  if (newList) newList.scrollTop = listTop;
  pop.hidden = false;
}

function openFilterPop(key, btn) {
  if (awmPopKey === key) { closeFilterPop(); return; }
  closeFilterPop();
  awmPopKey = key;
  btn.classList.add("is-open");
  renderFilterPop();
  const pop = popEl();
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth || 240;
  pop.style.left = Math.max(8, Math.min(r.left - 8, window.innerWidth - w - 12)) + "px";
  pop.style.top = (r.bottom + 6) + "px";
  const first = pop.querySelector("[data-fq], [data-fsearch], [data-fv]");
  if (first) first.focus({ preventScroll: true });
  awmPopOpenedAt = Date.now();
}

/* Where a record stands: verified, rejected, awarded and waiting to be verified,
   or not awarded yet. Counted for the chips above the table and used for each
   row's coloured edge. */
function recState(r) {
  if (r.verified === "Yes") return "verified";
  if (r.verified === "Rejected") return "rejected";
  if (r._dirty) return "unsaved";
  return r.awarded === "Yes" ? "saved" : "pending";
}

/* The tab a record belongs to: verified, rejected, awarded and waiting to be verified
   ("verify", saved or not), or not awarded yet ("pending"). */
function tabOf(r) {
  if (r.verified === "Yes") return "verified";
  if (r.verified === "Rejected") return "rejected";
  return r.awarded === "Yes" ? "verify" : "pending";
}

// The status tabs in the middle of the bar. Each shows only its records; clicking the open one shows all again.
// The counts are of the whole month, whatever the column filters are.
function statusTabs() {
  const n = { verify: 0, verified: 0, pending: 0, rejected: 0 };
  currentRecords.forEach(r => { n[tabOf(r)] += 1; });
  const tabs = [
    ["verify", "saved", "to verify"], ["verified", "verified", "Verified"], ["pending", "pending", "Pending"]
  ];
  if (n.rejected || awmTab === "rejected") tabs.push(["rejected", "rejected", "Rejected"]);
  return '<div class="awm-tabs" role="tablist">' + tabs.map(([key, cls, label]) => {
    const on = awmTab === key;
    return '<button type="button" role="tab" aria-selected="' + on + '" data-tab="' + key + '"' +
      ' class="awm-chip awm-tab is-' + cls + (on ? " is-active" : "") + '"' + (n[key] || on ? "" : " disabled") +
      ' title="' + (on ? "Showing only these — click again to show all" : "Show only these records") + '">' +
      n[key] + " " + label + "</button>";
  }).join("") + "</div>";
}

// The funnels in the headings and the line above the table; both follow the filters.
function renderFilterBar() {
  const strip = document.getElementById("awmFilters");
  if (strip) {
    strip.hidden = !currentRecords.length;
    const shown = currentRecords.filter(r => recPasses(r)).length;
    const left = filtersActive()
      ? 'Showing <b>' + shown + '</b> of ' + currentRecords.length + ' records' +
        '<button type="button" class="awm-f-clear" id="awmFclear">Clear filters</button>'
      : '<b>' + currentRecords.length + '</b> record' + (currentRecords.length === 1 ? "" : "s");
    strip.innerHTML = '<div class="awm-f-left">' + left + '</div>' + statusTabs() + '<div class="awm-f-right"></div>';
    const clear = document.getElementById("awmFclear");
    if (clear) clear.addEventListener("click", function () { resetFilters(); renderTable(); });
    strip.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", function () {
      const key = b.getAttribute("data-tab");
      awmTab = awmTab === key ? "" : key;
      closeFilterPop();
      renderTable();
    }));
  }

  document.querySelectorAll(".awm-fbtn").forEach(b => {
    if (!b.dataset.ready) {
      b.dataset.ready = "1";
      b.innerHTML = FUNNEL_SVG;
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        openFilterPop(b.getAttribute("data-fcol"), b);
      });
    }
    const k = b.getAttribute("data-fcol");
    const on = k === "q" ? !!awmFilter.q.trim() : awmFilter[k].length > 0;
    b.classList.toggle("is-on", on);
    b.title = on ? "Filtered — click to change" : "Filter " + AWM_COLS[k].label;
  });

  // A tick that the other filters have since ruled out cannot stay ticked.
  AWM_LISTS.forEach(k => {
    if (!awmFilter[k].length) return;
    const have = filterOptions(k).map(o => o.value);
    awmFilter[k] = awmFilter[k].filter(v => have.indexOf(v) !== -1);
  });
  if (awmPopKey) renderFilterPop();
}

if (!window.__awmFilterOutside) {
  window.__awmFilterOutside = true;
  document.addEventListener("click", function (e) {
    if (!awmPopKey) return;
    if (e.target.closest && (e.target.closest("#awmFpop") || e.target.closest(".awm-fbtn"))) return;
    closeFilterPop();
  });
  window.addEventListener("resize", function () { closeFilterPop(); });
  window.addEventListener("scroll", function (e) {
    if (e.target && e.target.closest && e.target.closest("#awmFpop")) return;   // the list scrolling is fine
    if (Date.now() - awmPopOpenedAt < 400) return;
    closeFilterPop();
  }, true);
}

function renderTable() {
  const tbody = document.getElementById("awmTableBody");
  try { if (typeof window.awmBulkRefresh === "function") window.awmBulkRefresh(); } catch (e) { /* the admin tool is optional */ }

  if (!currentRecords || currentRecords.length === 0) {
    renderFilterBar();
    resetDetail("No Records Found");
    return;
  }

  renderFilterBar();
  if (!currentRecords.some(r => recPasses(r))) {
    resetDetail("No records match these filters");
    return;
  }

  tbody.innerHTML = currentRecords.map((r, i) => {
    if (!recPasses(r)) return "";
    const locked   = r.verified === "Yes";       // verified → locked for the user
    const viewOnly = locked || isVerifier;        // editing controls disabled (verified row, or verifier)
    const dis = viewOnly ? "disabled" : "";
    const lt  = locked ? `title="${LOCK_MSG}"` : (isVerifier ? `title="View only — verifier access"` : "");
    return `
    <tr class="${[locked ? "locked-row" : "", "rec-" + recState(r)].filter(Boolean).join(" ")}" ${lt}>
      <td class="name-cell" id="namecell-${i}">${renderNameCell(i)}</td>
      <td class="award-col">${r.awardName || ""}</td>
      <td class="award-col">${r.awardCategory || ""}</td>
      <td>
        <select class="award-select" ${dis} ${lt} onchange="awmUpdateField(${i},'awarded',this.value)">
          <option value="No"  ${r.awarded === "No"  ? "selected" : ""}>No</option>
          <option value="Yes" ${r.awarded === "Yes" ? "selected" : ""}>Yes</option>
        </select>
      </td>
      <td>
        <select class="award-select" ${dis} ${lt} onchange="awmUpdateField(${i},'awardedBy',this.value)">
          ${awardedByOptions(r.awardedBy || "")}
        </select>
      </td>
      <td ${lt}><input type="date" class="award-input date-compact" ${dis} value="${formatDate(r.awardedDate)}" onchange="awmUpdateField(${i},'awardedDate',this.value)"></td>
      <td class="img-cell" id="imgcell-${i}">${renderImageCell(i, false, viewOnly)}</td>
      <td class="img-cell" id="desccell-${i}">${renderDescCell(i, viewOnly)}</td>
      <td class="col-center" id="rowsave-${i}">${renderRowSaveCell(i)}</td>
      <td class="verify-cell col-center" id="verify-${i}">${renderVerifyCell(i)}</td>
      <td class="col-center" id="unlock-${i}">${(locked || r.verified === "Rejected") && isVerifier ? `<button class="unlock-btn" onclick="awmUnlockRecord(${i})">Unlock</button>` : ""}</td>
    </tr>`;
  }).join("");

  updateSaveAllBar();
}

// ===============================
// MISSING DETAILS
// Lists made by hand (SU, NS, Coffee With CEO, ...) often come without the contact
// and place details the POM sheets carry. A record that lacks any of them shows a
// small link under the name; the window it opens fills the blanks only. A value
// already in the table is shown there but not changed, so nothing an upload brought
// is overwritten. Post link and Post score are asked for on POM awards only.
// Saving writes straight to award_records; it does not touch the award itself
// (Awarded, Date, Image, Description) or its verification.
// ===============================
const DETAIL_FIELDS = [
  { key: "fullName",   col: "full_name",   label: "Full Name" },
  { key: "mobile",    col: "mobile",      label: "Mobile number", type: "tel",   ph: "10-digit mobile" },
  { key: "email",      col: "email",       label: "Email",         type: "email", ph: "name@example.com" },
  { key: "schoolName", col: "school_name", label: "School name" },
  { key: "circleName", col: "circle_name", label: "Circle name" },
  { key: "blockName",  col: "block_name",  label: "Block Name" },
  { key: "pmName",     col: "pm_name",     label: "PM Name" },
  { key: "postLink",   col: "post_url",    label: "Post link URL", type: "url",    ph: "https://", postOnly: true },
  { key: "postScore",  col: "post_score",  label: "Post score",    type: "number", postOnly: true }
];
const AWM_ADMIN_EMAIL = "itadmin@openlinksfoundation.org";

function isPostAward(r) { return /\bPOM\b/i.test(r.awardCategory || ""); }
function isClusterAward(r) { return /^top clusters?$/i.test(String(r.awardCategory || "").trim()); }
function blankVal(v) { return v === null || v === undefined || String(v).trim() === ""; }
function detailFieldsFor(r) { return DETAIL_FIELDS.filter(f => !f.postOnly || isPostAward(r)); }
function missingDetails(r) { return detailFieldsFor(r).filter(f => blankVal(r[f.key])); }
// Data-entry users fill them. A verifier's view is read-only, except for the IT admin.
function canAddDetails() {
  return !isVerifier || String(currentUser()).trim().toLowerCase() === AWM_ADMIN_EMAIL;
}

function renderNameCell(index) {
  const r = currentRecords[index];
  // Under the name: a teacher's mobile, school and block; for Top Clusters, the cluster head's mobile,
  // cluster (Circle name) and block, since a cluster award is for the cluster, not a school.
  const parts = isClusterAward(r) ? [r.mobile, r.circleName, r.blockName] : [r.mobile, r.schoolName, r.blockName];
  const sub = parts.filter(v => !blankVal(v)).map(esc).join(" · ");
  const miss = missingDetails(r);
  let note = "";
  if (miss.length) {
    // A small "!" beside the name; the full list of what is missing shows on hover.
    // Red when the person cannot be identified or reached (no Full Name or no Mobile number), yellow otherwise.
    const red = blankVal(r.fullName) || blankVal(r.mobile);
    const list = "Some details are missing: " + miss.map(f => f.label).join(", ");
    note = canAddDetails()
      ? `<button type="button" class="nc-missing${red ? " is-red" : ""}" title="${esc(list + " – click to add")}" aria-label="${esc(list + " – click to add")}" onclick="event.stopPropagation();awmAddDetails(${index})">!</button>`
      : `<span class="nc-missing is-static${red ? " is-red" : ""}" title="${esc(list)}" aria-label="${esc(list)}">!</span>`;
  }
  const name = blankVal(r.fullName) ? `<span class="nc-noname">Name not given</span>` : esc(r.fullName);
  return `<div class="nc-name">${name}${note}</div>${sub ? `<div class="nc-sub">${sub}</div>` : ""}`;
}

function ensureDetailsModal() {
  if (document.getElementById("awmDetailsModal")) return;
  const m = document.createElement("div");
  m.id = "awmDetailsModal";
  m.className = "pom-modal-overlay";
  m.innerHTML = '<div class="pom-modal-box awm-edit-box"><div class="pom-modal-title">Add missing details</div>' +
    '<p class="awm-edit-sub" id="awmDetailsSub"></p>' +
    '<div class="awm-edit-grid" id="awmDetailsGrid"></div>' +
    '<p class="awm-edit-err" id="awmDetailsErr"></p>' +
    '<div class="pom-modal-actions"><button type="button" id="awmDetailsCancel" class="pmbtn cancel">Cancel</button>' +
    '<button type="button" id="awmDetailsSave" class="pmbtn primary">Save details</button></div></div>';
  (document.getElementById("aw-view-award") || document.body).appendChild(m);
  m.addEventListener("click", e => { if (e.target === m) m.classList.remove("open"); });
  document.getElementById("awmDetailsCancel").addEventListener("click", () => m.classList.remove("open"));
}

// What was typed, checked. Answers { values: {column: value}, labels, error }.
function readDetailInputs(r) {
  const values = {}, labels = [];
  for (const f of missingDetails(r)) {
    const input = document.querySelector(`#awmDetailsGrid [data-dkey="${f.key}"]`);
    let v = input ? input.value.trim() : "";
    if (!v) continue;
    if (f.key === "mobile") {
      const digits = v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
      if (!/^\d{10}$/.test(digits)) return { error: "Mobile number should have 10 digits." };
      v = digits;
    } else if (f.key === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { error: "That email doesn't look right." };
      v = v.toLowerCase();
    } else if (f.key === "postLink") {
      if (!/^https?:\/\/\S+$/i.test(v)) return { error: "Post link should start with http:// or https://" };
    } else if (f.key === "postScore") {
      const n = Number(v);
      if (!isFinite(n)) return { error: "Post score should be a number." };
      v = n;
    }
    values[f.col] = v;
    labels.push(f.label);
  }
  if (!labels.length) return { error: "Fill at least one detail, or press Cancel." };
  return { values, labels };
}

window.awmAddDetails = function (index) {
  const r = currentRecords[index];
  if (!r || !canAddDetails()) return;
  ensureDetailsModal();
  const where = [r.awardName, r.awardCategory, r.districtName, r.month].filter(Boolean).map(esc).join(" · ");
  document.getElementById("awmDetailsSub").innerHTML =
    `<b>${esc(r.fullName || "")}</b>${where ? " — " + where : ""}<br>` +
    "Fill what you know and save. Anything left blank can be added later. Details already in the record are shown greyed out.";
  document.getElementById("awmDetailsGrid").innerHTML = detailFieldsFor(r).map(f => {
    const has = !blankVal(r[f.key]);
    const type = f.type === "number" ? "number" : f.type || "text";
    return `<label class="awm-ef${has ? " is-filled" : ""}"><span>${f.label}</span>` +
      `<input type="${type}" data-dkey="${f.key}" ${has ? "disabled" : ""} ` +
      `value="${has ? esc(r[f.key]) : ""}" placeholder="${has ? "" : esc(f.ph || "")}" ` +
      `${f.type === "number" ? 'step="any"' : ""} autocomplete="off"></label>`;
  }).join("");
  const err = document.getElementById("awmDetailsErr");
  err.textContent = "";
  const save = document.getElementById("awmDetailsSave");
  save.disabled = false;
  save.onclick = () => saveDetails(index);
  document.getElementById("awmDetailsModal").classList.add("open");
  const first = document.querySelector("#awmDetailsGrid input:not([disabled])");
  if (first) setTimeout(() => first.focus(), 50);
};

async function saveDetails(index) {
  const r = currentRecords[index];
  const err = document.getElementById("awmDetailsErr");
  const save = document.getElementById("awmDetailsSave");
  const typed = readDetailInputs(r);
  if (typed.error) { err.textContent = typed.error; return; }
  save.disabled = true;
  err.textContent = "Saving…";
  try {
    // Read the row again: someone may have filled a blank since this page loaded.
    // Only what is still blank in the table is written.
    const cols = DETAIL_FIELDS.map(f => f.col).join(",");
    const fresh = (await sbGet(`award_records?id=eq.${r.id}&select=id,${cols}`))[0];
    if (!fresh) throw new Error("This record is no longer in the table.");
    const patch = {}, added = [];
    DETAIL_FIELDS.forEach(f => {
      if (f.col in typed.values && blankVal(fresh[f.col])) { patch[f.col] = typed.values[f.col]; added.push(f.label); }
    });
    let row = fresh;
    if (added.length) {
      patch.updated_at = new Date().toISOString();
      const done = await sbSend("PATCH", `award_records?id=eq.${r.id}`, patch);
      if (!done.length) throw new Error("This record is no longer in the table.");
      row = done[0];
      dbLog(r.id, "details added", added.join(", "));
    }
    // Take what the table now holds, so the record matches it.
    DETAIL_FIELDS.forEach(f => {
      const v = row[f.col];
      r[f.key] = f.key === "postScore" ? v : (v == null ? "" : String(v));
    });
    document.getElementById("awmDetailsModal").classList.remove("open");
    const cell = document.getElementById("namecell-" + index);
    if (cell) cell.innerHTML = renderNameCell(index);
    const skipped = typed.labels.filter(l => added.indexOf(l) === -1);
    if (!added.length) showToast("Someone already added these details. The latest ones are now shown.", "error");
    else if (skipped.length) showToast(`Saved. ${skipped.join(", ")} had already been added by someone else and was kept.`);
    else showToast(missingDetails(r).length ? "Details saved. Some are still missing." : "Details saved.");
  } catch (e) {
    console.error("Saving details failed:", e);
    err.textContent = /no longer/.test(e.message || "") ? e.message : "Could not save. Check your connection and try again.";
    save.disabled = false;
  }
}

function resetDetail(msg) {
  document.getElementById("awmTableBody").innerHTML =
    `<tr><td colspan="11" style="text-align:center;color:#9ca3af;padding:28px;">${msg}</td></tr>`;
  updateSaveAllBar();
}

window.awmUpdateField = function (index, field, value) {
  currentRecords[index][field] = value;
  currentRecords[index]._dirty = true;
  dirty = true;
  if ((field === "awarded" || field === "awardedDate") && selectedMonth) updateMonthRow(selectedMonth);
  if (field === "awarded") renderFilterBar();   // the tab counts move; the row itself stays put until the table is drawn again
  refreshRowControls(index);
  updateSaveAllBar();
};

// ===============================
// IMAGE UPLOAD / VIEW
// ===============================
function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

// Phone photos are often 3-8 MB (12+ megapixels). Sent as base64 they grow by a third,
// and the Apps Script has to decode all of it before Drive even sees the file, so a
// raw photo can take 20-60 s on field mobile data. Here the picture is shrunk in the
// browser first (longest side IMG_MAX_SIDE px, JPEG) - usually to 200-500 KB, which
// is plenty for an award photo. Anything the browser can't decode (e.g. HEIC on
// Chrome), or that would come out bigger, is sent as it is.
const IMG_MAX_SIDE = 1600;
const IMG_QUALITY  = 0.82;
const IMG_SKIP_BELOW = 350 * 1024;          // already small → don't touch it

function loadImageEl(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload  = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); rej(e); };
    img.src = url;
  });
}

async function compressImage(file) {
  const original = { blob: file, mimeType: file.type || "image/jpeg",
                     ext: (file.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0] };
  try {
    if (!/^image\/(jpeg|png|webp|bmp)$/i.test(file.type || "")) return original;   // gif/svg/heic etc.
    if (file.size <= IMG_SKIP_BELOW) return original;
    const img = await loadImageEl(file);     // browsers apply the photo's EXIF rotation here
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    if (!w0 || !h0) return original;
    const scale = Math.min(1, IMG_MAX_SIDE / Math.max(w0, h0));
    const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";                  // PNG transparency → white, not black, in a JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", IMG_QUALITY));
    if (!blob || blob.size >= file.size) return original;
    return { blob, mimeType: "image/jpeg", ext: ".jpg" };
  } catch (e) {
    console.warn("Image not compressed, sending original:", e);
    return original;
  }
}

// Compress + base64 in one go. Returns { data (base64, no prefix), mimeType, ext }.
// If shrinking ever stalls (an odd file, a busy phone), give up after 15 s and send the original.
async function prepareImage(file) {
  const fallback = { blob: file, mimeType: file.type || "image/jpeg",
                     ext: (file.name.match(/\.[a-z0-9]+$/i) || [".jpg"])[0] };
  const c = await Promise.race([
    compressImage(file),
    new Promise(r => setTimeout(() => r(fallback), 15000))
  ]);
  const dataUrl = await fileToBase64(c.blob);
  return { data: dataUrl.split(",")[1], mimeType: c.mimeType, ext: c.ext };
}

// ---------------------------------------------------------------------------
// Sending an image to the Apps Script service (stores it in Google Drive).
//
// The script stores a photo in a few seconds, but on some browsers / networks
// its reply never reaches the page (seen Nov 2026: the file was in Drive in
// ~1.5 s and the script's run "Completed" in ~4 s, yet the row hung on
// "Uploading…" for minutes). So the page does not depend on that reply alone:
//
//   1. send the upload and wait for the reply as usual;
//   2. no reply after FIND_AFTER_MS → ask the script every FIND_EVERY_MS whether a
//      file with this upload's unique name has arrived (action=findUpload); if it
//      has, the upload is done — exactly as if the reply had come;
//   3. still not there after RESEND_AT_MS → send the same upload once more. The
//      script returns the existing file for a name it already has, so a re-send
//      can never make a second copy;
//   4. nothing after UPLOAD_LIMIT_MS → report a failure the user can retry.
//
// Steps 2-3 need the updated script (tools/pom-api/Upload.gs). Until it is
// deployed, findUpload gets the old "POM API Running" answer: no "found" field,
// so the page just waits for the normal reply and never re-sends.
// ---------------------------------------------------------------------------
const FIND_AFTER_MS   = 15000;
const FIND_EVERY_MS   = 4000;
const RESEND_AT_MS    = 40000;
const UPLOAD_LIMIT_MS = 90000;

// fetch → JSON, giving up after `ms`. A reply that isn't JSON (Google's HTML error
// page) is an error, not a hang.
async function fetchJsonWithin(url, opts, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, Object.assign({}, opts, { signal: ctl.signal }));
    const text = await res.text();
    try { return JSON.parse(text); }
    catch (e) { throw new Error("The image server sent an unexpected reply (HTTP " + res.status + ")"); }
  } catch (e) {
    if (e.name === "AbortError") throw new Error("no answer in " + Math.round(ms / 1000) + " s");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function postImage(payload) {
  const t0 = Date.now();
  const kb = Math.round(payload.data.length * 0.75 / 1024);
  const findUrl = API_URL + "?action=findUpload" +
    "&month="    + encodeURIComponent(payload.month || "") +
    "&district=" + encodeURIComponent(payload.district || "") +
    "&name="     + encodeURIComponent(payload.fileName || "");

  return new Promise((resolve, reject) => {
    let settled = false, canFind = false, resent = false, checking = false, lastError = null;
    let findTimer = null, limitTimer = null;

    const stop = () => { settled = true; clearTimeout(findTimer); clearTimeout(limitTimer); };
    const ok = (out, how) => {
      if (settled) return;
      stop();
      console.info(`[award] image upload done in ${Date.now() - t0} ms via ${how} (${kb} KB)`);
      resolve(out);
    };
    const fail = (err) => {
      if (settled) return;
      stop();
      console.warn("[award] image upload failed after " + (Date.now() - t0) + " ms:", err);
      reject(err);
    };

    const send = (label) => {
      fetchJsonWithin(API_URL, { method: "POST", body: JSON.stringify(payload) }, UPLOAD_LIMIT_MS)
        .then(out => {
          if (out && out.success) ok(out, label);
          else fail(new Error((out && out.error) || "Upload failed"));     // a real "no" from the script
        })
        .catch(err => {
          // Lost or broken reply: don't give up here - the "did it arrive?" checks
          // below decide. Remember why, for the message if everything fails.
          lastError = err;
          console.warn("[award] no usable reply to the " + label + ":", err.message || err);
        });
    };

    const check = async () => {
      if (settled) return;
      if (!checking) {
        checking = true;
        try {
          const out = await fetchJsonWithin(findUrl, {}, 10000);
          if (out && Object.prototype.hasOwnProperty.call(out, "found")) canFind = true;
          if (out && out.found === true) { ok({ success: true, id: out.id, url: out.url, recovered: true }, "arrival check"); return; }
        } catch (e) {
          console.warn("[award] arrival check failed:", e.message || e);   // try again next round
        } finally {
          checking = false;
        }
      }
      if (settled) return;
      if (canFind && !resent && Date.now() - t0 >= RESEND_AT_MS) {
        resent = true;
        console.warn("[award] image not in Drive yet - sending it once more");
        send("re-send");
      }
      findTimer = setTimeout(check, FIND_EVERY_MS);
    };

    send("upload");
    findTimer  = setTimeout(check, FIND_AFTER_MS);
    limitTimer = setTimeout(() => {
      const msg = lastError ? String(lastError.message || lastError) : "";
      const why = msg && !/^no answer/.test(msg) ? " (" + msg + ")" : "";
      fail(new Error("The image server didn't answer in " + UPLOAD_LIMIT_MS / 1000 + " s" + why));
    }, UPLOAD_LIMIT_MS + 2000);
  });
}

function driveId(url) {
  return (String(url || "").match(/[-\w]{25,}/) || [])[0] || "";
}

window.awmUploadImage = async function (index, file) {
  if (!file) return;
  const cell = document.getElementById("imgcell-" + index);
  const rec  = currentRecords[index];

  // Start shrinking the picture right away, while the server checks below run,
  // so the two waits overlap instead of adding up.
  const prepared = prepareImage(file);
  prepared.catch(() => {});                 // handled where it is awaited

  // Guard: this record may have been verified (locked) since the page loaded.
  // Check Awarded Data BEFORE uploading anything, so a stale page can't push a new
  // image to Drive for a locked record (which could never be saved anyway).
  cell.innerHTML = '<span class="img-status">Checking…</span>';
  let savedImg = "";                                  // the image the database holds for this record now
  try {
    const fresh = await getFreshRecords();
    const match = fresh.find(f => recKey(f) === recKey(rec));
    savedImg = (match && match.folderLink) || "";
    if (match && match.verified === "Yes") {          // verified elsewhere → locked
      adoptFreshInto(rec, match);
      if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
      recomputeDirty();
      renderTable();                                  // lock the row to match reality
      await showModal({
        title: "Record is locked",
        message: `This record was verified by ${nameFromEmail(match.verifiedBy) || "a verifier"} and is locked, so a new image can't be uploaded. The latest status is now shown.`,
        buttons: [{ label: "OK", value: true, variant: "primary" }]
      });
      return;
    }
  } catch (e) {
    console.error(e);
    cell.innerHTML = renderImageCell(index);
    showToast("Couldn't reach the server. Try again.", "error");
    return;
  }

  const existingUrl = rec.folderLink || savedImg;
  if (existingUrl) {
    const ok = await confirmOverride();
    if (!ok) { cell.innerHTML = renderImageCell(index); return; } // Cancel → keep old image
  }

  // The old picture is deleted from Drive once the new one is stored - unless another record
  // uses the same file (one picture can be shared by many), or we cannot tell. Keep it then.
  let deleteOld = true;
  const oldFile = driveId(existingUrl);
  if (oldFile) {
    try {
      const others = await sbGet("award_records?select=id&drive_file_id=eq." + encodeURIComponent(oldFile) +
        (rec.id ? "&id=neq." + encodeURIComponent(rec.id) : "") + "&limit=1");
      deleteOld = !others.length;
    } catch (e) { deleteOld = false; }
  }

  cell.innerHTML = '<span class="img-status">Uploading…</span>';
  // Show the seconds ticking, so a slow upload is visibly alive (and a stuck one is obvious).
  const upStart = Date.now();
  const tick = setInterval(() => {
    const s = cell.querySelector(".img-status");
    if (s) s.textContent = `Uploading… ${Math.round((Date.now() - upStart) / 1000)}s`;
  }, 1000);
  try {
    const img = await prepared;
    const safeName = (currentRecords[index].fullName || "image").replace(/[^\w]+/g, "_");

    const payload = {
      action: "uploadImage",
      month: selectedMonth.replace("-", " ").toUpperCase(),
      district: document.getElementById("awmDistrict").value,
      fileName: `${safeName}_${Date.now()}${img.ext}`,
      mimeType: img.mimeType,
      data: img.data,
      replaceId: (deleteOld && driveId(existingUrl)) || null   // the Apps Script deletes this file once the new one is stored
    };

    const out = await postImage(payload);
    clearInterval(tick);
    if (!out.success) throw new Error(out.error || "Upload failed");

    const wasDirty = !!currentRecords[index]._dirty;
    currentRecords[index].folderLink = out.url;
    currentRecords[index].uploadedBy = currentUser();
    currentRecords[index]._dirty = true;      // image is on Drive but NOT yet written to the record — user must Save

    // The old image is gone from Drive now. If the saved record pointed at it, write
    // the new link to the record straight away so it never points at a deleted file.
    // Only the image fields change; other unsaved edits still wait for Save.
    let linkSaved = false;
    if (savedImg) {
      try {
        const done = await sbSend("PATCH", `award_records?id=eq.${rec.id}&verified=eq.false`, {
          image_url: out.url,
          drive_file_id: driveId(out.url) || null,
          uploaded_by: currentUser() || null,
          updated_at: new Date().toISOString()
        });
        if (done.length) {
          linkSaved = true;
          dbLog(rec.id, "image replaced");
          // Nothing else pending → row stays "Saved". A rejected row keeps its Save
          // button, because saving is how it is sent back for verification.
          currentRecords[index]._dirty = wasDirty || currentRecords[index].verified === "Rejected";
        }
      } catch (e) {
        console.error("Could not write the new image link:", e);
      }
    }
    recomputeDirty();
    cell.innerHTML = renderImageCell(index, true, false);
    refreshRowControls(index);                // row shows Save (or "Saved" when nothing else is pending)
    updateSaveAllBar();

    if (payload.replaceId && out.deletedOld === false) {
      console.warn("Old image not deleted. replaceId:", payload.replaceId, "error:", out.deleteError);
      const reason = (out.deleteError || "unknown reason").replace(/^Exception:\s*/, "").slice(0, 150);
      showToast("Old image not deleted — " + reason, "error");
    } else if (savedImg && !linkSaved) {
      showToast("New image uploaded but not saved to the record yet — click Save.", "error");
    } else if (payload.replaceId) {
      showToast("Image replaced. The old image was deleted.");
    } else {
      showToast("Image uploaded.");
    }
  } catch (e) {
    clearInterval(tick);
    console.error(e);
    cell.innerHTML = renderImageCell(index) + '<span class="img-status error">Failed — retry</span>';
    showToast("Image upload failed: " + String((e && e.message) || e).slice(0, 140) + ". Please try again.", "error");
  }
};

// ===============================
// IMAGE VIEW
// ===============================

window.awmViewImage = function (index) {
  const url = currentRecords[index].folderLink;
  if (!url) return;
  const id    = driveId(url);
  const img   = document.getElementById("awmImgEl");
  const modal = document.getElementById("awmImgModal");
  const fb    = document.getElementById("awmImgFallback");
  const ld    = document.getElementById("awmImgLoading");

  // Reset modal state
  if (fb) fb.style.display = "none";
  if (ld) ld.style.display = "flex";
  img.style.display = "none";
  modal.classList.add("open");

  img.onload = function () {
    if (ld) ld.style.display = "none";
    img.style.display = "";
  };

  if (!id) { img.onerror = null; img.src = url; return; }

  // Drive image embedding is finicky and depends on each file's sharing, so we
  // try several forms in order. The last data source is the Apps Script proxy,
  // which returns the bytes itself (works even when the file isn't public).
  const steps = [
    () => { img.src = `https://lh3.googleusercontent.com/d/${id}=w1600`; },
    () => { img.src = `https://drive.google.com/thumbnail?id=${id}&sz=w1600`; },
    () => {
      // Server proxy (needs the getImage action in Code.gs). Returns a data URL.
      fetch(`${API_URL}?action=getImage&id=${encodeURIComponent(id)}`)
        .then(r => r.json())
        .then(out => { if (out && out.success && out.dataUrl) img.src = out.dataUrl; else advance(); })
        .catch(advance);
    },
    () => {
      // Everything failed → show a link instead of a broken icon.
      if (ld) ld.style.display = "none";
      img.style.display = "none";
      if (fb) {
        const a = fb.querySelector("a");
        if (a) a.href = `https://drive.google.com/file/d/${id}/view`;
        fb.style.display = "flex";
      }
    }
  ];

  let step = 0;
  function advance() {
    if (step >= steps.length) return;
    steps[step++]();
  }
  img.onerror = advance;   // each failed load moves to the next source
  advance();               // start with the first source
};

function closeImageModal() {
  document.getElementById("awmImgModal").classList.remove("open");
  const img = document.getElementById("awmImgEl");
  if (img) { img.onerror = null; img.onload = null; img.src = ""; img.style.display = ""; }
  const fb = document.getElementById("awmImgFallback");
  if (fb) fb.style.display = "none";
  const ld = document.getElementById("awmImgLoading");
  if (ld) ld.style.display = "none";
}

// ── Description: edit (popup textbox) + view ──
function showPrompt(title, value) {
  return new Promise(resolve => {
    const overlay = document.getElementById("awmPrompt");
    document.getElementById("awmPromptTitle").textContent = title;
    const ta = document.getElementById("awmPromptInput");
    ta.value = value || "";
    overlay.classList.add("open");
    setTimeout(() => ta.focus(), 50);
    const ok = document.getElementById("awmPromptOk");
    const cancel = document.getElementById("awmPromptCancel");
    const done = val => { overlay.classList.remove("open"); ok.onclick = null; cancel.onclick = null; resolve(val); };
    ok.onclick = () => done(ta.value);
    cancel.onclick = () => done(null);
  });
}

window.awmEditDescription = async function (index) {
  const text = await showPrompt("Description", currentRecords[index].description || "");
  if (text === null) return;               // Cancel → no change
  currentRecords[index].description = text;
  currentRecords[index]._dirty = true;
  dirty = true;
  const cell = document.getElementById("desccell-" + index);
  if (cell) cell.innerHTML = renderDescCell(index, currentRecords[index].verified === "Yes");
  refreshRowControls(index);
  updateSaveAllBar();
};

window.awmViewDescription = function (index) {
  showModal({
    title: "Description",
    message: currentRecords[index].description || "(no description)",
    buttons: [{ label: "Close", value: true, variant: "primary" }]
  });
};

// ===============================
// VERIFY / REJECT (verifier-only; persists immediately)
// Both record a verifier decision in Awarded Data (verified = "Yes" or "Rejected"),
// which is then visible to the data-entry user. Guards against a stale page: the
// user may have erased the record after this page loaded, so we re-pull
// authoritative data first and refuse to decide (never re-insert) anything no
// longer present in Awarded Data.
// ===============================
async function decideRecord(index, decision) {   // decision: "Yes" (verify) | "Rejected" (reject)
  if (!isVerifier) { showToast("You don't have verifier access.", "error"); return; }
  const verb = decision === "Yes" ? "Verifying" : "Rejecting";
  const done = decision === "Yes" ? "verified" : "rejected";

  const cell = document.getElementById("verify-" + index);
  if (cell) cell.innerHTML = `<span class="img-status">${verb}…</span>`;

  const rec = currentRecords[index];
  const me  = currentUser();

  try {
    // 1) Re-pull the month straight from the server (source of truth).
    const district = document.getElementById("awmDistrict").value;
    const freshArr = await getFreshRecords();
    const match = freshArr.find(f => recKey(f) === recKey(rec));

    // 2) No longer in Awarded Data → the user erased it. Do NOT re-insert.
    if (!match || !recInAwardedData(match)) {
      Object.assign(rec, {
        awarded: "No", awardedBy: "", awardedDate: "", folderLink: "",
        uploadedBy: "", description: "", verified: "", verifiedBy: "", late: ""
      });
      rec._existed = false; rec._dirty = false;
      if (selectedMonth) updateMonthRow(selectedMonth);
      renderTable();
      await showModal({
        title: "Record no longer available",
        message: `This record was deleted by the user, so it's no longer in Awarded Data and can't be ${done}.`,
        buttons: [{ label: "OK", value: true, variant: "primary" }]
      });
      return;
    }

    // 3) Still present → record the decision on the current (authoritative) record.
    const decided = { ...match, verified: decision, verifiedBy: me };
    decided.late = isLate(decided, selectedMonth) ? "Yes" : "No";

    await dbDecide(decided, decision === "Yes" ? "verified" : "rejected");

    // 4) Reflect the decision locally (adopt fresh data for this row).
    Object.assign(rec, decided);
    rec._existed = true; rec._dirty = false;
    if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
    renderTable();   // re-render so the row locks with its badge
    showToast(`Record ${done}.`);
  } catch (e) {
    console.error(e);
    if (cell) cell.innerHTML = renderVerifyCell(index);
    const unlockCell = document.getElementById("unlock-" + index);
    if (unlockCell) unlockCell.innerHTML = "";
    if (/rejected/i.test(String(e && e.message))) {
      showToast("Rejecting needs a one-time database update. Ask the admin to run award-records-rejected.sql.", "error");
    } else {
      showToast(`${decision === "Yes" ? "Verification" : "Rejection"} failed.`, "error");
    }
  }
}

window.awmVerifyRecord = (index) => decideRecord(index, "Yes");
window.awmRejectRecord = (index) => decideRecord(index, "Rejected");

// ===============================
// UNLOCK (verifier-only): reverts a verified record to pending (Submitted) so it
// becomes editable again. Re-checks Awarded Data first so it can't re-insert a
// record the user has since erased.
// ===============================
window.awmUnlockRecord = async function (index) {
  if (!isVerifier) { showToast("Only a verifier can unlock a record.", "error"); return; }

  const cell = document.getElementById("verify-" + index);
  if (cell) cell.innerHTML = '<span class="img-status">Unlocking…</span>';

  const rec = currentRecords[index];

  try {
    const fresh = await getFreshRecords();
    const match = fresh.find(f => recKey(f) === recKey(rec));

    // No longer in Awarded Data → the user erased it. Don't re-insert.
    if (!match || !recInAwardedData(match)) {
      Object.assign(rec, { awarded: "No", awardedBy: "", awardedDate: "", folderLink: "",
        uploadedBy: "", description: "", verified: "", verifiedBy: "", late: "" });
      rec._existed = false; rec._dirty = false;
      if (selectedMonth) updateMonthRow(selectedMonth);
      renderTable();
      await showModal({
        title: "Record no longer available",
        message: "This record was deleted by the user, so there's nothing to unlock.",
        buttons: [{ label: "OK", value: true, variant: "primary" }]
      });
      return;
    }

    // Still present → clear the decision (back to Submitted / pending).
    const reopened = { ...match, verified: "", verifiedBy: "" };
    await dbDecide(reopened, "unlocked");

    Object.assign(rec, reopened);
    rec._existed = true; rec._dirty = false;
    if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
    renderTable();   // re-render so the row unlocks
    showToast("Row unlocked.");
  } catch (e) {
    console.error(e);
    if (cell) cell.innerHTML = renderVerifyCell(index);
    showToast("Unlock failed.", "error");
  }
};

// ===============================
// SAVE ONE ROW (from the per-row Save button).
//  • Awarded = Yes → persist the row if every mandatory field is filled, else say
//    what's missing. Re-checks the whole row each time (so edits after a save are
//    re-validated before saving again).
//  • Awarded = No on a previously-saved row → confirm, then permanently erase that
//    user's saved award data.
// ===============================
// ===============================
// SAVE ONE ROW (from the per-row Save button).
//  • Awarded = Yes → persist the row if every mandatory field is filled, else say
//    what's missing. Saving (re)submits the record, so its status becomes
//    "Submitted" (clearing any prior Rejected decision).
//  • Awarded = No on a previously-saved row → confirm, then permanently erase.
// Every path first re-checks Awarded Data: if the record was verified underneath a
// stale page it refuses; if it was already erased it just syncs.
// ===============================
function adoptFreshInto(rec, fresh) {
  Object.assign(rec, fresh);
  rec._existed = recInAwardedData(fresh);
  rec._dirty = false;
}
async function refuseBecauseVerified(rec, fresh) {
  adoptFreshInto(rec, fresh);
  if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
  recomputeDirty();
  renderTable();
  await showModal({
    title: "Already verified",
    message: `This record was just verified by ${nameFromEmail(fresh.verifiedBy) || "a verifier"} and can no longer be changed. The latest status is now shown.`,
    buttons: [{ label: "OK", value: true, variant: "primary" }]
  });
}

window.awmSaveSingleRecord = async function (index) {
  const r = currentRecords[index];
  if (!r || isVerifier || r.verified === "Yes") return;   // verifier / verified → can't save here

  // --- Erase path: row was saved, now set to "No" ---
  if (r.awarded !== "Yes") {
    if (!r._existed || !r._dirty) return;       // only if there's saved data the user just un-awarded

    // Stale check before erasing.
    let fresh;
    try { fresh = await getFreshRecords(); }
    catch (e) { console.error(e); showToast("Couldn't reach the server. Try again.", "error"); return; }
    const match = fresh.find(f => recKey(f) === recKey(r));
    if (match && match.verified === "Yes") { await refuseBecauseVerified(r, match); return; }
    if (!match || !recInAwardedData(match)) {   // already gone → just sync
      Object.assign(r, { awarded: "No", awardedBy: "", awardedDate: "", folderLink: "",
        uploadedBy: "", description: "", verified: "", verifiedBy: "", late: "" });
      r._existed = false; r._dirty = false;
      if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
      recomputeDirty(); renderTable();
      showToast("This record was already removed.");
      return;
    }

    const who = r.fullName ? `${r.fullName}'s` : "this user's";
    const choice = await showModal({
      title: "Erase this record?",
      message: `${who} saved award data will be erased permanently. Do you want to perform this action?`,
      buttons: [
        { label: "No", value: "no", variant: "cancel" },
        { label: "Yes, erase", value: "yes", variant: "danger" }
      ]
    });
    if (choice !== "yes") return;

    const eCell = document.getElementById("rowsave-" + index);
    if (eCell) eCell.innerHTML = '<span class="img-status">Erasing…</span>';
    try {
      const out = await dbErase(r);

      r.awardedBy = ""; r.awardedDate = ""; r.folderLink = "";
      r.uploadedBy = ""; r.description = ""; r.verified = ""; r.verifiedBy = ""; r.late = "";
      r._existed = false; r._dirty = false;

      if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
      recomputeDirty();
      renderTable();
      showToast((r.fullName ? r.fullName + " — " : "") + "data erased permanently."
        + (out.imageDeleteFailed ? " (image file could not be removed)" : ""));
    } catch (e) {
      console.error(e);
      refreshRowControls(index);
      showToast("Failed to erase this record.", "error");
    }
    return;
  }

  // --- Save path: Awarded = Yes ---
  if (!rowComplete(r)) {
    showToast("Fill all mandatory fields for this record: " + rowMissingFields(r).join(", ") + ".", "error");
    return;
  }

  const cell = document.getElementById("rowsave-" + index);
  if (cell) cell.innerHTML = '<span class="img-status">Saving…</span>';

  try {
    // Stale check: did this record get verified underneath us?
    const fresh = await getFreshRecords();
    const match = fresh.find(f => recKey(f) === recKey(r));
    if (match && match.verified === "Yes") { await refuseBecauseVerified(r, match); return; }

    // Saving (re)submits → status becomes "Submitted" (clears any prior decision).
    r.verified = ""; r.verifiedBy = "";
    r.late = isLate(r, selectedMonth) ? "Yes" : "No";

    const out = await dbSaveRows([r]);
    if (out.locked && out.locked.length) {
      await showModal({ title: "Record is locked", message: LOCK_MSG,
        buttons: [{ label: "OK", value: true, variant: "primary" }] });
      refreshRowControls(index);
      return;
    }

    r._existed = true; r._dirty = false;
    if (selectedMonth) { monthCache[selectedMonth] = currentRecords; updateMonthRow(selectedMonth); }
    recomputeDirty();
    refreshRowControls(index);
    const vCell = document.getElementById("verify-" + index);
    if (vCell) vCell.innerHTML = renderVerifyCell(index);   // → "Submitted"
    updateSaveAllBar();
    showToast((r.fullName ? r.fullName + " — " : "") + "submitted successfully.");
  } catch (e) {
    console.error(e);
    refreshRowControls(index);
    showToast("Failed to save this record.", "error");
  }
};

// ===============================
// SAVE (only awarded = "Yes" rows). Returns true on success.
// Re-pulls the month afterwards so the saved state shows without a reload.
// ===============================
async function saveRecords() {
  // Guard: any row being awarded (Yes) that isn't fully filled blocks the whole
  // save. Rows left untouched ("No") are fine — they're simply skipped below.
  const incomplete = currentRecords.filter(rowIncompleteYes);
  if (incomplete.length) {
    const names = incomplete.map(r => r.fullName || "a record").slice(0, 4).join(", ");
    const extra = incomplete.length > 4 ? ` and ${incomplete.length - 4} more` : "";
    showToast(`Fill all mandatory fields (Awarded By, Date, Image, Description) for ${names}${extra} before saving.`, "error");
    return false;
  }

  // Complete awarded rows that aren't already verified. Saving them (re)submits
  // each, so their status becomes "Submitted" (any prior Rejected is cleared).
  const toSave = currentRecords
    .filter(r => r.awarded === "Yes" && r.verified !== "Yes")
    .map(r => ({ ...r, verified: "", verifiedBy: "", late: isLate(r, selectedMonth) ? "Yes" : "No" }));

  // Unlocked rows that already had saved data but are now set to "No" →
  // their data (and image) should be deleted from Awarded Data.
  const toDelete = currentRecords.filter(
    r => r._existed && r.awarded === "No" && r.verified !== "Yes"
  );

  if (!toSave.length && !toDelete.length) {
    showToast("No completely-filled records to save.", "info");
    return false;
  }

  // Stale check: re-pull Awarded Data and refuse if any row we're about to save or
  // delete was verified underneath this (possibly stale) page. Adopt the fresh
  // state for those rows so the page reflects reality, then abort.
  let freshAll;
  try { freshAll = await getFreshRecords(); }
  catch (e) { console.error(e); showToast("Couldn't reach the server. Try again.", "error"); return false; }
  const freshByKey = {};
  freshAll.forEach(f => { freshByKey[recKey(f)] = f; });
  const conflicts = [...toSave, ...toDelete].filter(r => {
    const f = freshByKey[recKey(r)];
    return f && f.verified === "Yes";           // became verified on the server
  });
  if (conflicts.length) {
    conflicts.forEach(r => {
      const local = currentRecords.find(c => recKey(c) === recKey(r));
      const f = freshByKey[recKey(r)];
      if (local && f) adoptFreshInto(local, f);
    });
    recomputeDirty();
    renderTable();
    const names = conflicts.map(r => r.fullName || "a record").slice(0, 4).join(", ");
    const extra = conflicts.length > 4 ? ` and ${conflicts.length - 4} more` : "";
    showToast(`These records were just verified and can no longer be changed: ${names}${extra}. The latest status is now shown.`, "error");
    return false;
  }

  // Confirm before committing. Complete rows get saved; rows flipped to "No" that
  // previously had saved data get permanently deleted.
  const saveCount = toSave.length;
  let confirmTitle, confirmMsg, confirmLabel, confirmVariant;
  if (toDelete.length) {
    const delNames = toDelete.map(r => r.fullName || "this record").join(", ");
    const parts = [];
    if (saveCount) {
      parts.push(`${saveCount} record${saveCount === 1 ? " is" : "s are"} filled completely and will be saved.`);
    }
    parts.push(
      `${toDelete.length} record${toDelete.length === 1 ? " was" : "s were"} set to "No" and ${toDelete.length === 1 ? "its" : "their"} saved data will be permanently deleted:\n${delNames}\n\nThis cannot be undone.`
    );
    confirmTitle = "Save changes?";
    confirmMsg = parts.join("\n\n");
    confirmLabel = saveCount ? "Save & Delete" : "Delete";
    confirmVariant = "danger";
  } else {
    confirmTitle = "Save changes?";
    confirmMsg = `${saveCount} record${saveCount === 1 ? " is" : "s are"} filled completely. Are you sure you want to save ${saveCount === 1 ? "it" : "them all"}?`;
    confirmLabel = "Save";
    confirmVariant = "primary";
  }
  const choice = await showModal({
    title: confirmTitle,
    message: confirmMsg,
    buttons: [
      { label: "Cancel", value: "cancel", variant: "cancel" },
      { label: confirmLabel, value: "go", variant: confirmVariant }
    ]
  });
  if (choice !== "go") return false;   // cancel → nothing saved or deleted

  const btn = document.getElementById("savePomBtn");
  btn.disabled = true;
  btn.innerText = "Saving...";
  showLoader();
  try {
    let imageDeleteFailed = false;

    // 1) Delete the flipped-to-"No" records (sheet row + image) first.
    if (toDelete.length) {
      await Promise.all(toDelete.map(dbErase));
    }

    // 2) Save the awarded ("Yes") records.
    let result = { success: true, locked: [] };
    if (toSave.length) {
      result = await dbSaveRows(toSave);
    }

    // 3) Pull fresh server truth → reflects immediately, no page reload.
    if (selectedMonth) {
      await refetchMonth(selectedMonth);
      currentRecords = monthCache[selectedMonth];
      markExisting(currentRecords);
      renderTable();
      updateMonthRow(selectedMonth);
    }
    dirty = false;

    if (result.locked && result.locked.length) {
      await showModal({
        title: "Some records are locked",
        message: `${LOCK_MSG}\n\nNot saved: ${result.locked.join(", ")}.`,
        buttons: [{ label: "OK", value: true, variant: "primary" }]
      });
    } else if (toDelete.length && toSave.length) {
      showToast("Changes saved and record data deleted.");
    } else if (toDelete.length) {
      showToast(toDelete.length === 1 ? "Record data deleted." : toDelete.length + " records deleted.");
    } else {
      showToast("Records saved successfully.");
    }

    if (imageDeleteFailed) {
      showToast("A record's image couldn't be deleted (check Drive permissions).", "error");
    }
    return true;
  } catch (e) {
    console.error(e);
    showToast("Failed to save changes.", "error");
    return false;
  } finally {
    btn.disabled = false;
    btn.innerText = "Save All Changes";
    hideLoader();
  }
}

// ===============================
// DATE FORMAT
// ===============================
function formatDate(value) {
  if (!value) return "";
  if (value.includes("/")) {
    const p = value.split("/");
    if (p.length === 3) return `${p[2]}-${p[1].padStart(2, "0")}-${p[0].padStart(2, "0")}`;
  }
  return value;
}


// ===============================
// INITIALIZER
// ===============================
// What award-admin.js (the IT admin's edit and delete tools) needs from this view.
window.awmApi = {
  records: function () { return currentRecords; },
  visible: function () { return currentRecords.filter(function (r) { return recPasses(r); }); },
  rerender: function () { renderTable(); },
  isDirty: function () { return dirty; },
  refresh: async function () {
    if (!selectedMonth) return;
    await refetchMonth(selectedMonth);
    currentRecords = monthCache[selectedMonth] || [];
    markExisting(currentRecords);
    dirty = false;
    renderTable();
    updateMonthRow(selectedMonth);
  },
  month: function () { return selectedMonth; },
  district: function () { return (document.getElementById("awmDistrict") || {}).value || ""; },
  hasRejected: function () { return hasRejected; },
  // One picture for many records (the IT admin's bulk verify): stored once in Drive.
  uploadSharedImage: async function (file, month, district) {
    const img = await prepareImage(file);
    const payload = {
      action: "uploadImage",
      month: String(month || "").replace("-", " ").toUpperCase(),
      district: district,
      fileName: "SU_shared_" + Date.now() + img.ext,
      mimeType: img.mimeType,
      data: img.data,
      replaceId: null
    };
    const out = await postImage(payload);
    if (!out.success) throw new Error(out.error || "Upload failed");
    return out.url;
  },
  showToast: showToast,
  showModal: showModal,
  showLoader: showLoader,
  hideLoader: hideLoader
};

// The page-wide "Refresh data" button (award.js) while Award Management is showing.
// An open month reloads like "Refresh Records" (unsaved edits are asked about first);
// the month list reloads the district list and the chosen district's months.
// Answers false when the user cancels.
window.awmRefreshAll = async function () {
  if (selectedMonth) {
    const wasDirty = dirty;
    await refreshRecords();
    return !(wasDirty && dirty);
  }
  const keep = (document.getElementById("awmDistrict") || {}).value || "";
  await loadFilters();
  const dd = document.getElementById("awmDistrict");
  if (keep && dd) {
    if (Array.from(dd.options).some(o => o.value === keep)) dd.value = keep;
    await loadDistrictSummary();
  }
  showToast("Data refreshed.");
  return true;
};

window.initAwardManageUI = function () {
  // A fresh page: nothing carried over from the last visit.
  currentRecords = [];
  allMonths = [];
  monthCache = {};
  selectedMonth = "";
  dirty = false;

  // Rebind the district <select> FIRST, then load — so loading + results
  // both target the final element (no detached-node race).
  const district = document.getElementById("awmDistrict");
  if (district) {
    const fresh = district.cloneNode(true);
    district.parentNode.replaceChild(fresh, district);
    fresh.addEventListener("change", loadDistrictSummary);
  }

  // The academic year runs June to May; the badge follows the date instead of staying on one year.
  const ay = document.querySelector(".awm-ay");
  if (ay) {
    const now = new Date();
    const y = now.getMonth() + 1 >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    ay.textContent = "AY " + y + "-" + String((y + 1) % 100).padStart(2, "0");
  }

  loadFilters();
  if (typeof window.awardAppendInit === "function") window.awardAppendInit();
  if (typeof window.awmAdminInit === "function") window.awmAdminInit();
  loadVerifierStatus().then(() => { if (selectedMonth) renderTable(); });

  const backBtn = document.getElementById("awmBackBtn");
  if (backBtn) {
    const fresh = backBtn.cloneNode(true);
    backBtn.parentNode.replaceChild(fresh, backBtn);
    fresh.addEventListener("click", handleBack);
  }

  const refreshBtn = document.getElementById("awmRefreshBtn");
  if (refreshBtn) {
    const fresh = refreshBtn.cloneNode(true);
    refreshBtn.parentNode.replaceChild(fresh, refreshBtn);
    fresh.addEventListener("click", refreshRecords);
  }

  const saveBtn = document.getElementById("savePomBtn");
  if (saveBtn) {
    const fresh = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(fresh, saveBtn);
    fresh.addEventListener("click", saveRecords);
  }

  // Detail view — district change: reload whole summary then re-enter month if possible
  const detailDistrictEl = document.getElementById("awmDetailDistrict");
  if (detailDistrictEl) {
    detailDistrictEl.addEventListener("change", async function () {
      if (dirty) {
        const choice = await confirmUnsaved();
        if (choice === "cancel") { this.value = document.getElementById("awmDistrict").value; return; }
        if (choice === "save") await saveRecords();
      }
      dirty = false;
      // Sync back to list-view select so loadDistrictSummary reads correct value
      const listDistrict = document.getElementById("awmDistrict");
      if (listDistrict) listDistrict.value = this.value;
      // Show list briefly while loading, then re-enter if months still exist
      showList();
      await loadDistrictSummary();
      // If current month still has records in new district, jump straight in
      const months = allMonths.filter(m => (monthCache[m] || []).length);
      if (months.length) {
        const target = months.includes(selectedMonth || "") ? selectedMonth : months[0];
        selectMonth(target || months[0]);
      }
      // else stays on list view
    });
  }

  // Detail view — month change: switch records inline, no back needed
  const detailMonthEl = document.getElementById("awmDetailMonth");
  if (detailMonthEl) {
    detailMonthEl.addEventListener("change", async function () {
      if (dirty) {
        const choice = await confirmUnsaved();
        if (choice === "cancel") { this.value = selectedMonth; return; }
        if (choice === "save") await saveRecords();
      }
      dirty = false;
      selectedMonth = this.value;
      currentRecords = monthCache[selectedMonth] || [];
      markExisting(currentRecords);
      resetFilters();
      document.querySelectorAll(".month-row").forEach(r =>
        r.classList.toggle("active", r.dataset.month === selectedMonth)
      );
      renderTable();
    });
  }

  const imgClose = document.getElementById("awmImgClose");
  if (imgClose) imgClose.addEventListener("click", closeImageModal);
  const imgModal = document.getElementById("awmImgModal");
  if (imgModal) imgModal.addEventListener("click", e => { if (e.target === imgModal) closeImageModal(); });

  // Init dashboard (uses shared allMonths + monthCache via shared state)

  // Init Event Management (its own tab; independent of the award data)
};
})();
