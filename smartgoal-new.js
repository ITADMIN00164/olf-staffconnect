/* OLF Staff Connect — SMART Goals / Review & Plan  ·  FRONTEND MODULE (smartgoal.js)
 * Ported from OLF_Plan_Tracker_v20.html. localStorage replaced by an Apps Script
 * (Google Sheets) backend over JSONP. Set CONFIG.GAS_WEB_APP_URL below after deploy.
 * Loaded as a plain <script> (like calendar.js); everything is wrapped in an IIFE
 * so it never collides with app.js / pom.js / calendar.js globals.
 */
(function () {
"use strict";

// ══════════════════════════════════════════════════
// DATA STORE
// ══════════════════════════════════════════════════
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKS = ['Week 1','Week 2','Week 3','Week 4','Week 5'];

function academicYearOptions() {
  // Start at the CURRENT academic year and go forward (no past years shown).
  const now = new Date();
  const startY = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
  const years = [];
  for (let y = startY; y <= startY + 10; y++) years.push(`June ${y} - May ${y+1}`);
  return years;
}
// Stored value stays the full "June 2026 - May 2027"; this is the SHORT label only.
function ayLabel(full) {
  const m = /June (\d{4}) - May (\d{4})/.exec(full || '');
  if (!m) return full || '';
  return `June ${m[1].slice(-2)} - May ${m[2].slice(-2)}`;
}
// Full current academic year string, e.g. "June 2026 - May 2027".
function currentAcademicYear() {
  const now = new Date();
  return deriveAcademicYear(MONTHS[now.getMonth()], now.getFullYear());
}
// Year <select>: option VALUE is the full string (so saved data still matches),
// LABEL is the short "June 26 - May 27". opts:{emptyLabel,includeEmpty,selectCurrent}
function populateYearSelect(id, opts) {
  opts = opts || {};
  const el = document.getElementById(id); if (!el) return;
  const cur = el.value;
  let html = '';
  if (opts.includeEmpty !== false) html += `<option value="">${opts.emptyLabel || 'All Academic Years'}</option>`;
  html += academicYearOptions().map(y => `<option value="${esc(y)}">${esc(ayLabel(y))}</option>`).join('');
  el.innerHTML = html;
  if (cur) el.value = cur;
  else if (opts.selectCurrent) el.value = currentAcademicYear();
}
// derive an academic year label from a calendar month name + calendar year
function deriveAcademicYear(monthName, calYear) {
  const idx = MONTHS.indexOf(monthName); // 0=Jan..11=Dec
  // June(5)..Dec(11) -> start of academic year is calYear; Jan(0)..May(4) -> start is calYear-1
  const startY = idx >= 5 ? calYear : calYear - 1;
  return `June ${startY} - May ${startY+1}`;
}
// "June 2026 - May 2027" -> "AY:2026-27"
function academicYearShort(yearStr) {
  const m = /June (\d{4}) - May (\d{4})/.exec(yearStr||'');
  if (!m) return yearStr||'';
  return `AY:${m[1]}-${m[2].slice(-2)}`;
}
// given academic year string + a month name, resolve the correct calendar year and return "Month YYYY"
function monthYearLabel(yearStr, monthName) {
  if (!monthName) return '';
  const m = /June (\d{4}) - May (\d{4})/.exec(yearStr||'');
  if (!m) return monthName;
  const idx = MONTHS.indexOf(monthName);
  const calYear = idx >= 5 ? parseInt(m[1],10) : parseInt(m[2],10);
  return `${monthName} ${calYear}`;
}

const DEFAULT = {
  settings: {
    depts: [],
    members: [],
    admins: [],
    goalNames: [],
    categories: []
  },
  goals: [],
  measures: [],
  tasks: [],
  reviews: [],
  uiPrefs: { hiddenPlanCols: [] }
};

let DB = JSON.parse(JSON.stringify(DEFAULT));

// ── MIGRATIONS (keep older saved data usable) ──
(function migrate() {
  let changed = false;
  if (!DB.settings) DB.settings = JSON.parse(JSON.stringify(DEFAULT.settings));
  if (!DB.settings.admins) { DB.settings.admins = JSON.parse(JSON.stringify(DEFAULT.settings.admins)); changed = true; }
  if (!DB.uiPrefs) { DB.uiPrefs = {hiddenPlanCols:[]}; changed = true; }
  // members: string[] -> {name,dept}[] -> ensure role + id
  if (DB.settings.members && DB.settings.members.length && typeof DB.settings.members[0] === 'string') {
    DB.settings.members = DB.settings.members.map(m => ({name:m, dept:'', role:'member'}));
    changed = true;
  }
  DB.settings.members = (DB.settings.members||[]).map(m => {
    const nm = {id: m.id || uid(), name: m.name, dept: m.dept||'', role: m.role || 'member'};
    if (!m.id || !m.role) changed = true;
    return nm;
  });
  DB.settings.admins = (DB.settings.admins||[]).map(a => {
    if (!a.id) changed = true;
    return {id: a.id || uid(), name: a.name, email: a.email||''};
  });
  // goals: old schema had period/target/subcat/desc, multi-member strings, no year/weightage
  DB.goals = (DB.goals||[]).map(g => {
    if (g.year && typeof g.weightage !== 'undefined') {
      if (typeof g.description === 'undefined') { g.description = ''; changed = true; }
      return g; // already migrated
    }
    changed = true;
    let year = g.year;
    if (!year && g.period) {
      const m = /([A-Za-z]+)-(\d{4})/.exec(g.period);
      if (m) year = deriveAcademicYear(m[1].length>3 ? m[1] : MONTHS.find(mm=>mm.startsWith(m[1]))||m[1], parseInt(m[2],10));
    }
    if (!year) year = academicYearOptions()[2];
    let member = g.member || '';
    if (member.includes('/')) member = member.split('/')[0].trim(); // pick first member; rest should be re-entered per-member
    return {
      id: g.id || uid(), year, dept: g.dept||'', member,
      goal: g.goal||'', weightage: g.weightage || 25, description: g.description || '',
      cat: g.cat||'', particulars: g.particulars || g.subcat || g.desc || '',
      maxScore: g.maxScore || 10
    };
  });
  // tasks: old schema had period text instead of year/month
  DB.tasks = (DB.tasks||[]).map(t => {
    if (t.year && t.month) return t;
    changed = true;
    let year = t.year, month = t.month;
    if (!month && t.period) {
      const m = /([A-Za-z]+)-(\d{4})/.exec(t.period);
      if (m) {
        const abbr = m[1];
        month = MONTHS.find(mm => mm.startsWith(abbr)) || abbr;
        year = deriveAcademicYear(month, parseInt(m[2],10));
      }
    }
    if (!month) month = 'May';
    if (!year) year = academicYearOptions()[2];
    return {
      id: t.id || uid(), year, month, week: t.week || 'Week 1',
      dept: t.dept||'', member: t.member||'',
      goal: t.goal||'', cat: t.cat||'', subcat: t.subcat||'', action: t.action||'',
      planned: t.planned||'Yes', plannedItems: t.plannedItems ?? '',
      est: t.est||0, tgtDate: t.tgtDate||'',
      compDate: t.compDate||'', actualHrs: t.actualHrs||0, actualItems: t.actualItems ?? '',
      status: t.status||'Planned', deviation: t.deviation||'', helpNeeded: t.helpNeeded||'', revisedTgtDate: t.revisedTgtDate||'',
      managerGrade: t.managerGrade||'', managerComment: t.managerComment||''
    };
  });
  // reviews: old schema items keyed by goalId with selfScore/mgrScore, no target/actual/remark/weightage
  DB.reviews = (DB.reviews||[]).map(r => {
    let year = r.year, month = r.month;
    if ((!year || !month) && r.period) {
      const m = /([A-Za-z]+)-(\d{4})/.exec(r.period);
      if (m) {
        if (!month) month = MONTHS.find(mm => mm.startsWith(m[1])) || m[1];
        if (!year) year = deriveAcademicYear(month, parseInt(m[2],10));
      }
    }
    if (!year) year = academicYearOptions()[2];
    if (!month) month = '';
    const items = (r.items||[]).map(i => {
      if (typeof i.memberScore !== 'undefined') return i;
      changed = true;
      const g = DB.goals.find(x=>x.id===i.goalId) || {};
      return {
        goalItemId: i.goalId, goal: i.goal||g.goal||'', weightage: g.weightage||25,
        cat: i.cat||g.cat||'', particulars: i.subcat||g.particulars||'',
        maxScore: i.maxScore||g.maxScore||10,
        target:'', actual:'', remark: i.remarks||'',
        memberScore: i.selfScore||0, mgrScore: i.mgrScore||0
      };
    });
    if (!r.year || !r.month) changed = true;
    return {id:r.id||uid(), year, month, dept:r.dept||'', member:r.member||'', reviewer:r.reviewer||'', date:r.date||'', remarks:r.remarks||'', sheetBLink:r.sheetBLink||'', helpNeeded:r.helpNeeded||'', areasOfImprovement:r.areasOfImprovement||'', items};
  });
  // one-time cleanup: remove IT OPs sample/legacy data from any previously saved browser data.
  // Data for other departments (e.g. Content/Communications) is left untouched.
  if (!DB._purgedITOpsV12) {
    const beforeG = DB.goals.length, beforeT = DB.tasks.length, beforeR = DB.reviews.length;
    DB.goals = DB.goals.filter(g => g.dept !== 'IT OPs');
    DB.tasks = DB.tasks.filter(t => t.dept !== 'IT OPs');
    DB.reviews = DB.reviews.filter(r => r.dept !== 'IT OPs');
    if (DB.goals.length !== beforeG || DB.tasks.length !== beforeT || DB.reviews.length !== beforeR) changed = true;
    DB._purgedITOpsV12 = true;
    changed = true;
  }
  if (changed) save();
})();

let currentDept = '';
let editingTaskId = null;
let editingGoalId = null;
let editingReviewId = null;

// ══════════════════════════════════════════════════
// ROLE SYSTEM  (will be replaced by Google Auth later)
// ══════════════════════════════════════════════════
const ROLES = { ADMIN:'admin', DEPT_HEAD:'dept_head', MEMBER:'member' };
let currentUser = { name:'Admin', dept:'', role: ROLES.ADMIN };

// ── WHO MAY DO WHAT ─────────────────────────────────────────────────────
// One rule for goals, monthly plans and reviews, all inside ONE department:
//   · a person controls their own work (and gives their own member score);
//   · a manager controls everyone BELOW them in the reporting chain: their direct
//     reports, those people's reports, and so on down;
//   · nobody controls someone above or beside them;
//   · an admin controls everyone.
// The chain is followed only through people of the same department, so a manager
// from another department has no say here.
function _lc(x) { return String(x == null ? '' : x).trim().toLowerCase(); }
function _myEmail() { return _lc(currentEmail); }
function memberRecordByName(name, dept) {
  var ms = (DB.settings && DB.settings.members) || [];
  var i;
  for (i = 0; i < ms.length; i++) { if (ms[i].name === name && (!dept || ms[i].dept === dept)) return ms[i]; }
  for (i = 0; i < ms.length; i++) { if (ms[i].name === name) return ms[i]; }
  return null;
}
// True when the signed-in person is above this member in the reporting chain, inside the department.
// Walks up the "Reporting manager" line in Employees, in any department, so a manager
// in another department (or in none of the HO departments) still manages their reportees.
function isBelowMe(memberName, dept) {
  var me = _myEmail();
  if (!me || !memberName || !dept) return false;
  var ms = (DB.settings && DB.settings.members) || [];
  var m = null, i;
  for (i = 0; i < ms.length; i++) { if (ms[i].name === memberName && ms[i].dept === dept) { m = ms[i]; break; } }
  if (!m || _lc(m.email) === me) return false;
  var mgr = _lc(m.managerEmail), seen = {};
  for (var hop = 0; mgr && hop < 20; hop++) {
    if (seen[mgr]) return false;
    if (mgr === me) return true;
    seen[mgr] = 1;
    mgr = hpManagerEmailOf(mgr);
  }
  return false;
}
// the reporting manager's email of anyone in Employees (whatever their department), or ''
function hpManagerEmailOf(email) {
  var e = _hpByEmail[_lc(email)];
  if (!e) {
    var ms = (DB.settings && DB.settings.members) || [];
    for (var i = 0; i < ms.length; i++) { if (_lc(ms[i].email) === _lc(email)) return _lc(ms[i].managerEmail); }
    return '';
  }
  var v = _lc(e.mgr); if (!v) return '';
  if (v.indexOf('@') > -1) return v;
  var n = _hpByName[v]; return n ? _lc(n.email) : '';
}
// The departments a non-admin works in: their own, plus every department with someone below them.
function myDepts() {
  var all = (DB.settings && DB.settings.depts) || [];
  if (currentUser.role === ROLES.ADMIN) return all.slice();
  var mine = {}; if (currentUser.dept) mine[currentUser.dept] = 1;
  myReportees().forEach(function (m) { if (m.dept) mine[m.dept] = 1; });
  return all.filter(function (d) { return mine[d]; });
}
// A non-admin who works in more than one department gets a dropdown of just those; with one, a plain label.
// opts.any = keep the first option ("All ...") for the Dashboard.
function hpDeptLock(sel, staticId, opts) {
  if (!sel) return;
  var w = sel.closest ? sel.closest('.sgp-f') : null, st = document.getElementById(staticId);
  if (currentUser.role === ROLES.ADMIN) { if (w) w.hidden = false; if (st) st.hidden = true; return; }
  var depts = myDepts(), any = !!(opts && opts.any);
  var want = (any && depts.length > 1 ? [''] : []).concat(depts).join('\u0001');
  var have = [].map.call(sel.options, function (o) { return o.value; }).join('\u0001');
  if (want !== have) {
    var first = any && depts.length > 1 ? '<option value="">' + esc((sel.options[0] && !sel.options[0].value) ? sel.options[0].textContent : 'All departments') + '</option>' : '';
    var cur = sel.value;
    sel.innerHTML = first + depts.map(function (d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
    sel.value = cur;
  }
  if ([].some.call(sel.options, function (o) { return o.value === sel.value; }) === false || (!sel.value && !any)) {
    sel.value = depts.indexOf(currentUser.dept) > -1 ? currentUser.dept : (depts[0] || '');
  }
  if (depts.length > 1) { if (w) w.hidden = false; if (st) st.hidden = true; return; }
  if (w) {
    if (!st) {
      st = document.createElement('div'); st.id = staticId; st.className = 'sgp-f';
      st.innerHTML = '<span>Department</span><div class="sgp-static"></div>';
      w.parentNode.insertBefore(st, w.nextSibling);
    }
    st.querySelector('.sgp-static').textContent = sel.value || '\u2014';
    w.hidden = true; st.hidden = false;
  }
}
// the people below the signed-in person (any department)
function myReportees() {
  return ((DB.settings && DB.settings.members) || []).filter(function (m) { return isBelowMe(m.name, m.dept); });
}
function amIManager() { return currentUser.role !== ROLES.ADMIN && myReportees().length > 0; }
// own work, or work of someone below me
function canControl(memberName, dept) {
  if (currentUser.role === ROLES.ADMIN) return true;
  if (memberName && currentUser.name && memberName === currentUser.name && (!dept || !currentUser.dept || dept === currentUser.dept)) return true;
  return isBelowMe(memberName, dept);
}

// What shows on the Dashboard: everything for an admin, otherwise your own work and the work of people below you.
function applyRoleFilter(items, type) {
  if (currentUser.role === ROLES.ADMIN) return items;
  return items.filter(function (i) { return canControl(i.member, i.dept); });
}

function canAccessSettings() { return currentUser.role === ROLES.ADMIN; }
// SMART Goals (add / edit / delete) and their Success Measures: own goals, or goals of people below me.
function canEditGoal(g) { return !!g && canControl(g.member, g.dept); }
// Monthly plan tasks: own tasks, or tasks of people below me.
function canEditTask(task) { return !!task && canControl(task.member, task.dept); }
// Review: the member score is the person's own; the manager score is for people above them.
function canEditMemberScore(r) {
  if (currentUser.role === ROLES.ADMIN) return true;
  return !!(r && currentUser.name && r.member === currentUser.name);
}
function canEditMgrScore(r) {
  if (!r) return false;
  if (currentUser.role === ROLES.ADMIN) return true;
  return isBelowMe(r.member, r.dept);
}
// A review is visible to: an admin, the person it is about, and people above them in the chain.
function canViewReview(r) {
  if (!r) return false;
  return canControl(r.member, r.dept);
}

function renderUserBadge() {
  const roleColors = { admin:'var(--brand)', dept_head:'var(--blue)', member:'var(--green)' };
  const roleLabels = { admin:'Admin', dept_head:'Dept Head', member:'Member' };
  document.getElementById('user-badge').innerHTML = `
    <span style="font-size:11px;color:var(--text3);margin-right:6px">${esc(currentUser.name)}</span>
    <span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:${roleColors[currentUser.role]}20;color:${roleColors[currentUser.role]};border:1px solid ${roleColors[currentUser.role]}40">${roleLabels[currentUser.role]}</span>
    <button onclick="openRoleSwitcher()" title="Switch role (testing only)" style="margin-left:8px;background:none;border:1px solid var(--border2);border-radius:var(--radius);padding:2px 7px;font-size:10px;color:var(--text3);cursor:pointer">⇄ Switch</button>
  `;
  document.getElementById('nav-tab-settings').style.display = canAccessSettings() ? '' : 'none';
  document.getElementById('nav-tab-reviews').style.display = '';
  if (currentUser.role !== ROLES.ADMIN) currentDept = currentUser.dept || '';
}

function openRoleSwitcher() { openModal('role-switcher-modal'); renderRoleSwitcher(); }
function renderRoleSwitcher() {
  const members = DB.settings.members;
  const admins = DB.settings.admins;
  const rows = [
    ...admins.map(a => ({label:`Admin — ${a.name}`, role:'admin', name:a.name, dept:''})),
    ...members.filter(m=>m.role==='dept_head').map(m => ({label:`Dept Head — ${m.name} (${m.dept||'no dept'})`, role:'dept_head', name:m.name, dept:m.dept})),
    ...members.filter(m=>m.role!=='dept_head').map(m => ({label:`Member — ${m.name} (${m.dept||'no dept'})`, role:'member', name:m.name, dept:m.dept}))
  ];
  document.getElementById('role-switcher-list').innerHTML = rows.map((r,i) => `
    <div onclick="switchRole(${i})" style="padding:10px 14px;border-radius:var(--radius);cursor:pointer;border:1px solid ${currentUser.name===r.name&&currentUser.role===r.role?'var(--brand)':'var(--border)'};background:${currentUser.name===r.name&&currentUser.role===r.role?'var(--brand-lt)':'var(--surface)'};margin-bottom:6px;transition:all .12s">
      <div style="font-size:13px;font-weight:600;color:var(--text)">${esc(r.label)}</div>
      <div style="font-size:11px;color:var(--text3);margin-top:2px">
        ${r.role==='admin'?'All depts · All members · Settings · Reviews':r.role==='dept_head'?`All tasks in ${r.dept} · Reviews`:`Own tasks only`}
      </div>
    </div>`).join('');
  window._roleSwitcherRows = rows;
}
function switchRole(idx) {
  const r = window._roleSwitcherRows[idx];
  var _mrec = memberRecordByName(r.name, r.dept);
  currentEmail = (_mrec && _mrec.email) ? _mrec.email : '';
  currentUser = {name:r.name, dept:r.dept, role:r.role};
  currentDept = r.role === 'dept_head' ? r.dept : '';
  closeModal('role-switcher-modal');
  renderUserBadge();
  renderSidebar();
  renderPage(getCurrentPageId());
  toast(`Viewing as: ${r.label}`);
}

function save() { saveUiPrefs(); saveSnapshot(); if (syncEnabled) syncDiff(); }

// ── HELPERS ──
function uid() { return 'id_' + Math.random().toString(36).slice(2,10); }
function memberNames() { return DB.settings.members.map(m => m.name); }

/* ── MEMBER RENAME CASCADE ──────────────────────────────────────────
   goals, tasks and reviews all store the member as a NAME STRING, not
   as a member id. Renaming somebody in Settings therefore used to
   orphan every one of their existing rows: the member row got the new
   name while the linked rows kept pointing at the old one.

   This rewrites the name in every place it is stored:
     goals.member, tasks.member,
     reviews.member, reviews.reviewer,
     members.manager_name   (the renamed person may manage others)

   It only touches the in-memory DB. syncDiff() then sees those rows as
   changed and queues each one through the normal outbox, so the writes
   are batched, retried, and reported by the usual save toast.

   Returns the number of rows changed. */
function cascadeMemberRename(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return 0;
    var touched = 0;

    (DB.goals || []).forEach(function (g) {
        if (g.member === oldName) { g.member = newName; touched++; }
    });
    (DB.tasks || []).forEach(function (t) {
        if (t.member === oldName) { t.member = newName; touched++; }
    });
    (DB.measures || []).forEach(function (m) {
        if (m.member === oldName) { m.member = newName; touched++; }
    });
    (DB.reviews || []).forEach(function (r) {
        var hit = false;
        if (r.member === oldName) { r.member = newName; hit = true; }
        // The renamed person may also be the reviewer on someone else's review.
        if (r.reviewer === oldName) { r.reviewer = newName; hit = true; }
        if (hit) touched++;
    });
    ((DB.settings && DB.settings.members) || []).forEach(function (m) {
        if (m.managerName === oldName) { m.managerName = newName; touched++; }
    });

    return touched;
}

/* One-off repair for renames made before the cascade existed (including
   ones made directly in the Supabase table editor, which the app never
   sees). Run from the browser console on the HO Plan & Review page:

     sgRenameMemberEverywhere('mahadevirathod.olf@gmail.com', 'Mahadevi Rathod')

   It rewrites the linked rows only - the members row itself is assumed
   to already carry the new name. */
window.sgRenameMemberEverywhere = function (oldName, newName) {
    var n = cascadeMemberRename(oldName, newName);
    if (!n) {
        try { toast('No linked records found for "' + oldName + '"'); } catch (e) {}
        return 0;
    }
    save();
    populateAllSelects(); renderSettings(); renderSidebar();
    try { renderDashboard(); renderSmartGoals(); renderPlan(); renderReviews(); } catch (e) {}
    try { toast('Renamed ' + n + ' linked record(s) to "' + newName + '"'); } catch (e) {}
    return n;
};
function membersInDept(dept) { return DB.settings.members.filter(m => !dept || m.dept === dept); }

function statusBadge(s) {
  const map = {Planned:'plan', Completed:'done','In Process':'ip', Pending:'pend','On Hold':'hold', Cancelled:'cancel'};
  return `<span class="badge badge-${map[s]||'hold'}">${s||'—'}</span>`;
}
function goalColor(g) {
  const map = {'Program Implementation':'gp-prog','Support and Help':'gp-supp','Roadmap Development':'gp-road','Team Monitoring':'gp-team'};
  return map[g] || 'gp-def';
}
function pctColor(p) { return p>=80?'#3F6B2A':p>=50?'#C07C0A':'#C0392B'; }
// ── Activity points: shown for reference only, NOT the score (the score comes from the goal's measures, see sgReviewMath) ──
//   points = max score x quantity x quality
//   quantity = actual / target, never more than 1 (no target: quantity counts as 1)
//   quality  = the manager's letter: A = 1, B = 0.6, C = 0.2, D = 0
// A review marked the old way (a typed manager score, no letter) keeps those marks.
var QUALITY = { A: 1, B: 0.6, C: 0.2, D: 0 };
var QUALITY_WORDS = { A: 'Excellent. Fully met, no problems.', B: 'Good. Met, with small problems.', C: 'Weak. Only partly met, or several problems.', D: 'Not met.' };
var HAS_MEASURES = true;
var HAS_SLA = true;           // false until sql/ho-plan-new-sla.sql has been run      // false until sql/ho-plan-new-measures.sql has been run (the database tells us on load)
function sgR1(v) { return Math.round(v * 10) / 10; }
// A plain number from a saved value, or null. Text such as "5 tasks" (old reviews) is not a number here.
function sgPure(v) {
  if (v === '' || v == null) return null;
  var t = String(v).trim();
  return /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null;
}
function sgQty(target, actual) {
  if (!(target > 0)) return 1;
  return Math.min((actual == null ? 0 : actual) / target, 1);
}
// The target a review line is measured against: the one it was rated against, otherwise the goal's current one.
function rvTargetOf(i) {
  var snap = sgPure(i.target);
  if (i.quality && snap != null) return snap;
  var g = DB.goals.find(function (x) { return x.id === i.goalItemId; });
  if (g && sgPure(g.target) != null) return sgPure(g.target);
  return snap;
}
// Marks earned by one review line, or null while it has not been rated.
function sgItemPoints(i) {
  var max = parseFloat(i.maxScore) || 0;
  if (i.quality && QUALITY[i.quality] != null) return max * sgQty(rvTargetOf(i), sgPure(i.actual)) * QUALITY[i.quality];
  if (sgScoreEntered(i.mgrScore)) return parseFloat(i.mgrScore) || 0;
  return null;
}
// The activities of a review, added up per goal. Shown for reference only: it is not the score.
function sgActivityMath(items) {
  var rows = [], exact = 0, wTotal = 0, rated = false;
  groupByGoal(items || []).forEach(function (grp) {
    var gMax = 0, gPts = 0, gMem = 0;
    grp.rows.forEach(function (x) {
      gMax += parseFloat(x.maxScore) || 0;
      gMem += parseFloat(x.memberScore) || 0;
      var p = sgItemPoints(x); if (p != null) { gPts += p; rated = true; }
    });
    var w = parseFloat(grp.weightage) || 0, share = gMax > 0 ? gPts / gMax : 0;
    exact += share * w; wTotal += w;
    rows.push({ grp: grp, gMax: gMax, gPts: gPts, gMem: gMem, w: w, share: share, perf: share * w });
  });
  return { rows: rows, exact: exact, total: Math.round(exact), wTotal: wTotal, rated: rated };
}

// ── THE SCORE: goals are scored on their measures only ──
//   a goal's result = its measures' achieved added up / their max scores added up
//   goal points     = result x the goal's weightage
//   Performance     = all the goals' points added up, out of 100
// An achieved above its max counts as the max. A measure not filled in counts as 0 once any measure in the review is filled.
// A goal with no measures cannot earn points. Activities do not change the score; they are kept for reference.
var HAS_GOAL_MEASURES = true;   // false until sql/ho-plan-new-goal-measures.sql has been run (the database tells us on load)
function sgMeasuresOf(year, dept, member, goal) {
  return (DB.measures || []).filter(function (m) { return m.year === year && m.dept === dept && m.member === member && m.goal === goal; })
    .sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); });
}
function sgMeasureGot(m) {
  if (!sgScoreEntered(m.achieved)) return null;
  var a = parseFloat(m.achieved), mx = parseFloat(m.maxScore) || 0;
  if (isNaN(a)) return null;
  return Math.max(0, Math.min(a, mx));
}
// The whole review: the goals' results from their measures, the goal points and the total.
// items are the review's activity lines (they say which goals the review has, and each goal's weightage).
function sgReviewMath(items, measures) {
  var rows = [], exact = 0, wTotal = 0, rated = false, act = sgActivityMath(items);
  measures = measures || [];
  groupByGoal(items || []).forEach(function (grp, gi) {
    var ms = measures.filter(function (m) { return m.goal === grp.goal; });
    var mMax = 0, mAch = 0, any = false;
    ms.forEach(function (m) {
      mMax += parseFloat(m.maxScore) || 0;
      var got = sgMeasureGot(m); if (got != null) { any = true; rated = true; mAch += got; }
    });
    var w = parseFloat(grp.weightage) || 0, share = mMax > 0 ? mAch / mMax : 0;
    exact += share * w; wTotal += w;
    rows.push({ grp: grp, ms: ms, mMax: mMax, mAch: mAch, rated: any, hasMeasures: ms.length > 0, w: w, share: share, perf: share * w, act: act.rows[gi] });
  });
  return { rows: rows, exact: exact, total: Math.round(exact), wTotal: wTotal, rated: rated, act: act };
}
function scoreClass(sc,mx) { const r=mx>0?sc/mx:0; return r>=.8?'score-hi':r>=.5?'score-mid':'score-lo'; }

// ═══════════════════ PHASE 0 — shared correctness helpers ═══════════════════
// Academic-year month order (June → May). MONTHS stays calendar-order.
const AY_MONTHS = ['June','July','August','September','October','November','December','January','February','March','April','May'];
function ayPrevMonth(m){ var i = AY_MONTHS.indexOf(m); return i > 0 ? AY_MONTHS[i-1] : null; } // June has no previous within the AY

// A score is "entered" only if it's a real value (null/''/NaN = not entered).
// Post-migration, an untouched score is NULL and a manager-entered 0 counts.
function sgScoreEntered(v){ return v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && isNaN(v)); }
function sgReadScore(raw){ var t = (raw == null ? '' : String(raw)).trim(); if (t === '') return null; var n = Number(t); return isNaN(n) ? null : n; } // blank → null, else number (incl 0)

// Dates: compare in IST, whole days only. Handles ISO (…Z), 'YYYY-MM-DD' and
// 'YYYY-MM-DD HH:MM:SS' consistently by reading the IST wall-clock calendar day.
function sgIstYMD(sv){ if(!sv) return null; var d=new Date(sv); if(isNaN(d.getTime())) return null; var ist=new Date(d.getTime()+5.5*3600000); return [ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()]; }
function sgIstTodayYMD(){ var ist=new Date(Date.now()+5.5*3600000); return [ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()]; }
function sgDaysLate(tgt, comp){ var a=sgIstYMD(tgt), b=sgIstYMD(comp); if(!a||!b) return null; return Math.round((Date.UTC(b[0],b[1],b[2]) - Date.UTC(a[0],a[1],a[2]))/86400000); } // +ve = completed late
function isTaskOverdue(t){ if(!t||!t.tgtDate) return false; var st=String(t.status||''); if(st==='Completed'||st==='Cancelled') return false; var tg=sgIstYMD(t.tgtDate); if(!tg) return false; var td=sgIstTodayYMD(); return Date.UTC(tg[0],tg[1],tg[2]) < Date.UTC(td[0],td[1],td[2]); }

// Single source of truth for a review's weighted performance + status.
// The same maths as the Reviews tab (sgReviewMath), so the dashboard numbers always match.
function computeReviewPerformance(review){
  var items = (review && review.items) || [], m = sgReviewMath(items, review && review.measures);
  var filled = items.some(function(i){ return sgScoreEntered(i.memberScore) || sgPure(i.actual) != null || !!i.quality; });
  return { performance: m.total, status: m.rated ? 'scored' : (filled ? 'awaiting' : 'draft') };
}

// Plan-side rollup helpers (used by Plan Overview + Member Effectiveness later).
function computeHoursVariance(tasks){
  var est=0, act=0; (tasks||[]).forEach(function(t){ est+=parseFloat(t.est)||0; act+=parseFloat(t.actualHrs)||0; });
  return { estTotal: est, actualTotal: act, variancePct: est>0 ? Math.round((act-est)/est*100) : null };
}
function computeItemsCompletion(tasks){
  var pl=0, ac=0; (tasks||[]).forEach(function(t){ var p=parseFloat(t.plannedItems); if(!isNaN(p)) pl+=p; var a=parseFloat(t.actualItems); if(!isNaN(a)) ac+=a; });
  return { plannedTotal: pl, actualTotal: ac, ratioPct: pl>0 ? Math.round(ac/pl*100) : null };
}
// ═════════════════════════════════════════════════════════════════════════
// Render the Sheet B link callout as "🔗 Sheet B Link - Click Here". "Click Here" is the link when the
// value is a URL — a value without a scheme (e.g. "docs.google.com/…") is treated as https; a non-http
// scheme (javascript:, data:, …) is not linked and the raw value is shown instead so it can't inject.
function sgSheetBLinkHtml(raw) {
  const v = (raw==null?'':String(raw)).trim();
  if (!v) return '';
  const hasScheme = /^[a-z][a-z0-9+.\-]*:/i.test(v);
  const clickable = !hasScheme || /^https?:\/\//i.test(v);
  const href = hasScheme ? v : ('https://' + v);
  const linkPart = clickable
    ? `<a href="${esc(href)}" target="_blank" rel="noopener" style="color:var(--blue);font-weight:600">Click Here</a>`
    : `<span style="word-break:break-all">${esc(v)}</span>`;
  return `<p style="font-size:12px;color:var(--text2);margin:0;padding:8px 12px;background:var(--surface2);border-radius:var(--radius);border-left:3px solid var(--blue)">${sgIc('link')} <span style="font-weight:600;color:var(--text)">Sheet B Link</span> - ${linkPart}</p>`;
}
// Render the overall-remark callout as "📝 Overall Performance - <what the user entered>".
function sgOverallHtml(remarks) {
  const v = (remarks==null?'':String(remarks)).trim();
  if (!v) return '';
  return `<p style="font-size:12px;color:var(--text2);margin:0;padding:8px 12px;background:var(--surface2);border-radius:var(--radius);border-left:3px solid var(--brand);overflow-wrap:anywhere;word-break:break-word">${sgIc('note')} <span style="font-weight:600;color:var(--text)">Overall Performance</span> - ${esc(v)}</p>`;
}
function formatDate(d) { if(!d) return '—'; const dt=new Date(d); if(isNaN(dt)) return d; const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return `${String(dt.getDate()).padStart(2,'0')}-${mo[dt.getMonth()]}-${String(dt.getFullYear()).slice(-2)}`; }
/* Small drawn pictures, used instead of emoji anywhere this page needs an icon. */
var SG_IC = {
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  note: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  alert: '<path d="M12 4 2.500 20h19z"/><path d="M12 10v4.500M12 17.500v.01"/>',
  chart: '<path d="M5 20V11M12 20V5M19 20v-7"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.500 1.500M9.500 3h5"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 2.800 2.800L16 9.500"/>',
  x: '<path d="m7 7 10 10M17 7 7 17"/>',
  building: '<rect x="5" y="3" width="10" height="18" rx="1.500"/><path d="M15 9h4v12h-4M9 7h2M9 11h2M9 15h2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 21c0-4 3.500-6.500 7.500-6.500s7.500 2.500 7.500 6.500"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.500"/><path d="M4 10h16M8.500 3v4M15.500 3v4"/>',
  clipboard: '<rect x="5" y="4.500" width="14" height="16.500" rx="2"/><path d="M9 4.500v-1h6v1M9 11h6M9 15h4"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.500 6.500 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  eye: '<path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  save: '<path d="M5 3h11l4 4v14H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9a2.500 2.500 0 0 1 5 .5c0 1.500-2.500 2-2.500 3.500M12 17v.01"/>',
  block: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',
  download: '<path d="M12 4v10m0 0 4-4m-4 4-4-4M5 19h14"/>',
  columns: '<rect x="3.500" y="4" width="17" height="16" rx="2"/><path d="M9.500 4v16M15 4v16"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.300 5.700M20 4v7h-7"/>'
};
function sgIc(name) {
  return '<svg class="sg-i" viewBox="0 0 24 24" aria-hidden="true">' + (SG_IC[name] || '') + '</svg>';
}

function esc(s) { return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
// safe to embed inside a single-quoted JS string literal that itself sits inside an HTML onclick="..." attribute
function escJs(s) { return esc(String(s??'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/[\r\n]+/g,' ')); }
function toast(msg) { const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2500); }

// groups a flat list of goal-items (or review-items) by SMART Goal name, preserving weightage
function groupByGoal(items) {
  const order = []; const map = {};
  items.forEach(it => {
    const key = it.goal;
    if (!map[key]) { map[key] = []; order.push(key); }
    map[key].push(it);
  });
  return order.map(k => ({ goal:k, weightage: map[k][0].weightage || 0, rows: map[k] }));
}

function refreshDataLists() {
  var fill = function (id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; };   // the page may not be on screen
  fill('members-list', memberNames().map(m=>`<option value="${esc(m)}">`).join(''));
  fill('goalnames-list', DB.settings.goalNames.map(g=>`<option value="${esc(g)}">`).join(''));
  fill('cats-list', DB.settings.categories.map(c=>`<option value="${esc(c)}">`).join(''));
}

function populateSelect(id, items, emptyLabel='Select…') {
  const el=document.getElementById(id); if(!el) return;
  const cur=el.value;
  el.innerHTML=`<option value="">${emptyLabel}</option>`+items.map(i=>`<option value="${esc(i)}">${esc(i)}</option>`).join('');
  if(cur) el.value=cur;
}

function populateAllSelects() {
  refreshDataLists();
  const {depts} = DB.settings, members = memberNames(), years = academicYearOptions();
  populateSelect('global-dept', depts, 'All Departments');

  sgFillYearSelect();
  populateSelect('sg-dept-filter', depts, 'Select Department…');
  setSgMemberOptions();

  mpFillYearMonth();
  populateSelect('mp-week', WEEKS, 'All Weeks');
  populateSelect('mp-dept', depts, 'Department…');
  // mp-goal & mp-member are scoped to the selected department + role
  refreshMpDeptScopedDropdowns();

  rvFillYearMonth();
  populateSelect('rv-dept', depts, 'All Depts');
  populateSelect('rv-member', members, 'Select Member…');

  populateYearSelect('tf-year', {emptyLabel:'Select…'});
  populateSelect('tf-month', MONTHS, 'Select…');
  populateSelect('tf-week', WEEKS, 'Select…');
  populateSelect('tf-dept', depts, 'Select Department…');

  populateYearSelect('gf-year', {emptyLabel:'Select…'});
  populateSelect('gf-dept', depts, 'Select…');

  populateYearSelect('rf-year', {emptyLabel:'Select…'});
  populateSelect('rf-month', MONTHS, 'Select…');
  populateSelect('rf-dept', depts, 'Select…');

  populateYearSelect('dash-year-filter', {emptyLabel:'All Academic Years', selectCurrent:true});
  populateSelect('dash-month-filter', MONTHS, 'All Months');
  populateSelect('dash-week-filter', WEEKS, 'All Weeks');
  populateSelect('dash-dept-filter', depts, 'All Departments');
}

// People the signed-in person may work on in a department: an admin, everyone;
// anyone else, themselves and the people below them in the chain (only in their own department).
function scopedMemberNames(dept) {
  if (currentUser.role === ROLES.ADMIN) return membersInDept(dept).map(function(m){return m.name;});
  var out = [];
  membersInDept(dept).forEach(function (m) { if (canControl(m.name, m.dept) && out.indexOf(m.name) < 0) out.push(m.name); });
  return out;
}
// Same people for the Reviews tab.
function reviewScopedMemberNames(dept) { return scopedMemberNames(dept); }
// member records of those people (for the Dashboard tables)
function scopedMembers(dept) {
  var names = scopedMemberNames(dept);
  return ((DB.settings && DB.settings.members) || []).filter(function (m) { return m.dept === dept && names.indexOf(m.name) > -1; });
}

// Monthly Plan: SMART Goal + Member dropdowns follow the selected department.
// The plan is view-open — EVERY role (members included) can pick any member of
// the selected department and view their plan. A member viewing a teammate sees
// read-only rows; viewing their own rows, they're editable. That edit gate is
// enforced per task by canEditTask(), not by hiding names here.
function refreshMpDeptScopedDropdowns() {
  const deptEl = document.getElementById('mp-dept'); if (!deptEl) return;
  const dept = deptEl.value || '';
  const goalPool = DB.goals.filter(function(g){ return !dept || g.dept === dept; });
  populateSelect('mp-goal', [...new Set(goalPool.map(function(g){return g.goal;}))], 'All SMART Goals');
  populateSelect('mp-member', membersInDept(dept).map(function(m){return m.name;}), 'All Members');
}
function onMpDeptChange() { mpPerson = ''; var w = document.getElementById('mp-week'); if (w) w.value = ''; refreshMpDeptScopedDropdowns(); renderPlan(); }

// Auto-populate the landing state of filters: current AY, current month, and
// (for non-admins) the user's own department. Only fills EMPTY fields, so it
// never overrides a selection the user already made.
function applyFilterDefaults() {
  const nowMonth = MONTHS[new Date().getMonth()];
  const ay = currentAcademicYear();
  const isAdmin = currentUser.role === ROLES.ADMIN;
  const myDept = currentUser.dept || (isAdmin ? '' : (myDepts()[0] || ''));

  ['sg-year-filter','mp-year','rv-year','dash-year-filter'].forEach(function(id){
    const el = document.getElementById(id); if (el && !el.value) el.value = ay;
  });
  ['mp-month','rv-month','dash-month-filter'].forEach(function(id){
    const el = document.getElementById(id); if (el && !el.value) el.value = nowMonth;
  });
  if (!isAdmin && myDept) {
    if (!currentDept) currentDept = myDept;
    var _isMgr = amIManager();
    ['global-dept','mp-dept','sg-dept-filter','rv-dept','dash-dept-filter'].forEach(function(id){
      if (id === 'rv-dept' && _isMgr) return; // manager: keep review dept open for cross-dept reportees
      const el = document.getElementById(id); if (el && !el.value) el.value = myDept;
    });
  }
  // Dependent, dept-scoped dropdowns
  if (typeof setSgMemberOptions === 'function') setSgMemberOptions();
  const rvDept = (document.getElementById('rv-dept') || {}).value || '';
  if (document.getElementById('rv-member')) populateSelect('rv-member', reviewScopedMemberNames(rvDept), 'Select Member…');
  refreshMpDeptScopedDropdowns();
  // Monthly Plan opens on the signed-in person's own plan. Done once per visit to the
  // page (marked on the dropdown itself), so choosing "All Members" afterwards is never
  // undone by Refresh or the background reload.
  const mpMem = document.getElementById('mp-member');
  if (mpMem && !isAdmin && !mpMem.dataset.selfDefault && !mpMem.value &&
      [...mpMem.options].some(function(o){ return o.value === currentUser.name; })) {
    mpMem.value = currentUser.name;
    mpMem.dataset.selfDefault = '1';
  }
  // The Monthly Plan opens on All weeks; the week chips narrow it down.
}

function populateTaskMemberDropdown() {
  const dept = document.getElementById('tf-dept').value;
  const el = document.getElementById('tf-member');
  const curVal = el.value;
  const filtered = scopedMemberNames(dept);
  el.innerHTML = `<option value="">Select Member…</option>` + filtered.map(n => `<option value="${esc(n)}"${n===curVal?' selected':''}>${esc(n)}</option>`).join('');
}

function populateGoalMemberDropdown() {
  const dept = document.getElementById('gf-dept').value;
  const el = document.getElementById('gf-member');
  const curVal = el.value;
  const filtered = scopedMemberNames(dept);
  el.innerHTML = `<option value="">Select…</option>` + filtered.map(n => `<option value="${esc(n)}"${n===curVal?' selected':''}>${esc(n)}</option>`).join('');
}

function populateReviewMemberDropdown() {
  // reviews-scoped so a Manager editing a reportee's review sees a valid option
  const dept = document.getElementById('rf-dept').value;
  const el = document.getElementById('rf-member');
  const curVal = el.value;
  const filtered = reviewScopedMemberNames(dept);
  el.innerHTML = `<option value="">Select…</option>` + filtered.map(n => `<option value="${esc(n)}"${n===curVal?' selected':''}>${esc(n)}</option>`).join('');
}

// SMART Goal options available for a given dept+member (used in Add Task modal)
// SMART Goal dropdown in Add Task is strictly scoped to the selected Dept + Member —
// since SMART Goals are individual per member, we never fall back to a global/org-wide list.
function populateTaskGoalDropdown() {
  const dept = document.getElementById('tf-dept').value;
  const member = document.getElementById('tf-member').value;
  const el = document.getElementById('tf-goal');
  const cur = el.value;
  if (!dept || !member) {
    el.innerHTML = `<option value="">Choose a person first</option>`;
    populateCatDropdown();
    return;
  }
  const yr = document.getElementById('tf-year').value;
  const goals = DB.goals.filter(g => g.dept===dept && g.member===member && (!yr || g.year===yr));
  const names = [...new Set(goals.map(g=>g.goal))];
  if (!names.length) {
    el.innerHTML = `<option value="">No goals yet. Add them in SMART Goals first</option>`;
    populateCatDropdown();
    return;
  }
  el.innerHTML = `<option value="">Select…</option>` + names.map(n=>`<option value="${esc(n)}"${n===cur?' selected':''}>${esc(n)}</option>`).join('');
  populateCatDropdown();
}

// Activity dropdown is likewise scoped to the selected Dept + Member + SMART Goal only.
function populateCatDropdown() {
  const dept = document.getElementById('tf-dept').value;
  const member = document.getElementById('tf-member').value;
  const goal = document.getElementById('tf-goal').value;
  const el = document.getElementById('tf-cat');
  if (!dept || !member || !goal) {
    el.innerHTML = `<option value="">Choose a goal first</option>`;
    return;
  }
  const yr = document.getElementById('tf-year').value;
  const goals = DB.goals.filter(g => g.dept===dept && g.member===member && g.goal===goal && (!yr || g.year===yr));
  const cats = [...new Set(goals.map(g=>g.cat))];
  if (!cats.length) {
    el.innerHTML = `<option value="">No activities found</option>`;
    return;
  }
  const keep = el.value;
  el.innerHTML = `<option value="">Select…</option>` + cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  if (keep && cats.indexOf(keep) > -1) el.value = keep;
}

// ── GLOBAL DEPT CHANGE ──
function changeDept() {
  currentDept = document.getElementById('global-dept').value;
  const deptLabel = currentDept ? `— ${esc(currentDept)}` : '';
  document.getElementById('dash-dept-label').textContent = `Overview ${deptLabel}`;
  document.getElementById('sg-dept-label').textContent = `Define goals per member ${deptLabel}`;
  document.getElementById('mp-dept-label').textContent = `Week-wise task tracking ${deptLabel}`;
  document.getElementById('rv-dept-label').textContent = `Score each SMART Goal item ${deptLabel}`;
  const ddf = document.getElementById('dash-dept-filter'); if (ddf) ddf.value = currentDept;
  renderPage(getCurrentPageId());
}

function getCurrentPageId() {
  const active = document.querySelector('.page.active');
  return active.id.replace('page-','');
}

// ── PAGE NAV ──
// ── Motion helpers ──
function hpReducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
// the highlight that glides under the page tabs
function hpGlide() {
  var box = document.querySelector('#sgHero .nav-tabs'); if (!box) return;
  var act = box.querySelector('.nav-tab.active'); if (!act || !act.offsetWidth) return;
  var g = box.querySelector('.hp-glider');
  if (!g) { g = document.createElement('span'); g.className = 'hp-glider'; g.setAttribute('aria-hidden', 'true'); box.insertBefore(g, box.firstChild); g.style.transition = 'none'; }
  g.style.width = act.offsetWidth + 'px'; g.style.height = act.offsetHeight + 'px';
  g.style.transform = 'translate(' + act.offsetLeft + 'px,' + act.offsetTop + 'px)';
  if (g.style.transition === 'none') requestAnimationFrame(function () { requestAnimationFrame(function () { g.style.transition = ''; }); });
}
// numbers climb to their value
function hpCountUp(scope) {
  if (hpReducedMotion() || !scope) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.db-tile b, .mp-tile b, .rv-big b, .sgp-mt b'), function (el) {
    var n = el.firstChild; if (!n || n.nodeType !== 3) return;
    var m = /^(\D*?)(-?\d+(?:\.\d+)?)([\s\S]*)$/.exec(n.nodeValue); if (!m) return;
    var end = parseFloat(m[2]); if (!isFinite(end) || Math.abs(end) < 2) return;
    var dec = (m[2].split('.')[1] || '').length, t0 = null, dur = 750;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min((ts - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      n.nodeValue = m[1] + (end * e).toFixed(dec) + m[3];
      if (p < 1) requestAnimationFrame(step); else n.nodeValue = m[1] + m[2] + m[3];
    }
    n.nodeValue = m[1] + (0).toFixed(dec) + m[3];
    requestAnimationFrame(step);
    // if the screen is hidden or busy the animation may not run: always end on the true value
    setTimeout(function () { n.nodeValue = m[1] + m[2] + m[3]; }, dur + 250);
  });
}
var _hpEnterT = null;
// called when you arrive on a page: its pieces rise in and its numbers climb
function hpEnter() {
  var root = document.getElementById('sg-app'); if (!root) return;
  hpGlide();
  if (hpReducedMotion()) return;
  root.classList.remove('hp-enter'); void root.offsetWidth; root.classList.add('hp-enter');
  hpCountUp(document.querySelector('#sg-app .page.active'));
  clearTimeout(_hpEnterT); _hpEnterT = setTimeout(function () { root.classList.remove('hp-enter'); }, 1200);
}
// the right-hand side slides in when another person is picked
function hpSwap() {
  if (hpReducedMotion()) return;
  var m = document.querySelector('#sg-app .page.active .sgp-main'); if (!m) return;
  m.classList.remove('hp-swap'); void m.offsetWidth; m.classList.add('hp-swap');
  setTimeout(function () { m.classList.remove('hp-swap'); }, 500);
}
// a soft green glow on whatever was just saved
var hpFlashId = null;
function hpFlashNow(sel) {
  if (hpReducedMotion()) return;
  var el = document.querySelector('#sg-app .page.active ' + sel); if (!el) return;
  el.classList.remove('hp-flash-el'); void el.offsetWidth; el.classList.add('hp-flash-el');
  setTimeout(function () { el.classList.remove('hp-flash-el'); }, 1300);
}
window.addEventListener('resize', function () { try { hpGlide(); } catch (e) {} });
function showPage(id) {
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t=>t.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  const tabMap={dashboard:0,'smart-goals':1,'monthly-plan':2,reviews:3,settings:4};
  document.querySelectorAll('.nav-tab')[tabMap[id]]?.classList.add('active');
  renderPage(id);
  hpEnter();
  try { sessionStorage.setItem('hp_tab', id); } catch (e) {}      // a reload comes back to this tab
}

function renderPage(id) {
  if (id==='settings' && !canAccessSettings()) { showPage('dashboard'); toast('Access restricted — Admins only'); return; }
  if(id==='dashboard') renderDashboard();
  else if(id==='smart-goals') renderSmartGoals();
  else if(id==='monthly-plan') renderPlan();
  else if(id==='reviews') renderReviews();
  else if(id==='settings') renderSettings();
}

// ── DASHBOARD ──
function deptsInScope(deptFilter) {
  let depts;
  if (currentUser.role === ROLES.ADMIN) depts = DB.settings.depts.slice();
  else depts = myDepts();
  if (deptFilter) depts = depts.filter(d => d === deptFilter);
  return depts;
}



// ═══════════════════ PHASE 1 — Review Overview (Dashboard) ═══════════════════
// Per-goal result % for one review, from its measures (ignores weightage; null if not filled in).
function computeGoalScores(review){
  var m = sgReviewMath((review&&review.items)||[], review&&review.measures);
  return m.rows.map(function(g){ return { goal: g.grp.goal, scorePct: g.rated ? Math.round(g.share*100) : null }; });
}
function _annReviews(list){ return (list||[]).map(function(r){ var c=computeReviewPerformance(r); return {r:r, perf:c.performance, status:c.status}; }); }
function _avgScoredPerf(list){ var a=_annReviews(list).filter(function(x){return x.status==='scored';}); return a.length?Math.round(a.reduce(function(s,x){return s+x.perf;},0)/a.length):null; }

function renderReviewOverview(){ dbRenderReview(); }



// ═════════════════════════════════════════════════════════════════════════════

// ═══════════════════ PHASE 2 — Plan Overview (Dashboard) ═══════════════════
// Colour by variance magnitude: over-effort (positive) amber→red, under (negative) blue, <10% neutral.
function varColor(v){ if(v==null) return 'var(--text3)'; var a=Math.abs(v); if(a<10) return 'var(--text2)'; if(v>0) return a>=30?'#C0392B':'#C07C0A'; return a>=30?'#2E5FA3':'#4A78C0'; }

function renderPlanOverview(){ dbRenderPlan(); }




// ═════════════════════════════════════════════════════════════════════════════

// ═══════════════════ PHASE 3 — Member Effectiveness ═══════════════════
// On-time = Completed tasks whose Completion Date is on/before Target Date (IST, whole days).
function computeOnTimeRate(tasks){
  var completed=0, onTime=0;
  (tasks||[]).forEach(function(t){
    if(String(t.status)!=='Completed') return;
    completed++;
    var late=sgDaysLate(t.tgtDate,t.compDate);
    if(late!=null && late<=0) onTime++;
  });
  return { completedCount:completed, onTimeCount:onTime, onTimePct:completed>0?Math.round(onTime/completed*100):null };
}
function memberMonthTasks(member,dept,year,month){
  return DB.tasks.filter(function(t){ return t.member===member && t.dept===dept && (!year||t.year===year) && (!month||t.month===month); });
}
function memberMonthMetrics(member,dept,year,month){
  var mt=memberMonthTasks(member,dept,year,month);
  return { n:mt.length, hv:computeHoursVariance(mt), ic:computeItemsCompletion(mt), q:computeMgrQuality(mt), ot:computeOnTimeRate(mt), pr:computePlannedRatio(mt), fl:computeFlagFreq(mt) };
}
function _memberLink(name,dept){ return '<a href="javascript:void(0)" onclick="openMemberAnalytics(\''+encodeURIComponent(name)+'\',\''+encodeURIComponent(dept)+'\')" style="font-weight:600;color:var(--blue);text-decoration:none" title="View member analytics">'+esc(name)+'</a>'; }
function _pctBar(v){ if(v==null) return '<span style="color:var(--text3)">—</span>'; return '<div style="display:flex;align-items:center;gap:6px"><div class="bar" style="width:46px;height:6px"><div class="bar-fill" style="width:'+v+'%;background:'+pctColor(v)+'"></div></div><span style="font-size:11px;font-weight:700">'+v+'%</span></div>'; }
function _arrow(cur,prev){ if(cur==null||prev==null) return ''; var d=cur-prev; if(d===0) return ''; return d>0?' <span style="color:var(--green);font-size:10px">▲'+d+'</span>':' <span style="color:var(--red);font-size:10px">▼'+Math.abs(d)+'</span>'; }

// ── Placement 1: Member Analytics Trend View (dashboard drill-down) ──
function openMemberAnalytics(member, dept){
  member=decodeURIComponent(member); dept=decodeURIComponent(dept);
  var year=(document.getElementById('dash-year-filter')||{}).value||'';
  var m=(DB.settings.members||[]).find(function(x){return x.name===member && x.dept===dept;}) || {};
  var roleLabel=m.role==='dept_head'?'Dept Head':(m.role==='admin'?'Admin':'Member');
  var monthRows=AY_MONTHS.map(function(mo){ var met=memberMonthMetrics(member,dept,year,mo); return met.n?{mo:mo,met:met}:null; }).filter(Boolean);
  var refMonth=(document.getElementById('dash-month-filter')||{}).value||'';
  if(!refMonth && monthRows.length) refMonth=monthRows[monthRows.length-1].mo;

  var head='<div style="margin-bottom:12px"><div style="font-size:16px;font-weight:800">'+esc(member)+'</div>'
    +'<div style="font-size:12px;color:var(--text3)">'+esc(dept)+' · '+roleLabel+(year?' · '+esc(year):'')+'</div></div>';

  var trend;
  if(!monthRows.length){ trend='<p style="color:var(--text3);font-size:12px;padding:8px">No plan data for this member in the selected academic year.</p>'; }
  else {
    var body=monthRows.map(function(r,idx){
      var prev=idx>0?monthRows[idx-1].met:null, met=r.met;
      var hvTxt=met.hv.variancePct==null?'<span style="color:var(--text3)">—</span>':'<span style="font-weight:700;color:'+varColor(met.hv.variancePct)+'">'+(met.hv.variancePct>0?'+':'')+met.hv.variancePct+'%</span>';
      var cov=met.q.coveragePct==null?'':' <span style="font-size:10px;color:var(--text3)">('+met.q.coveragePct+'% graded)</span>';
      return '<tr><td style="font-weight:600">'+r.mo+' <span style="font-weight:400;color:var(--text3);font-size:10px">('+met.n+')</span></td>'
        +'<td style="text-align:center">'+hvTxt+'</td>'
        +'<td>'+_pctBar(met.ic.ratioPct)+_arrow(met.ic.ratioPct, prev&&prev.ic.ratioPct)+'</td>'
        +'<td>'+_pctBar(met.q.qualityPct)+cov+'</td>'
        +'<td>'+_pctBar(met.ot.onTimePct)+_arrow(met.ot.onTimePct, prev&&prev.ot.onTimePct)+'</td>'+'<td>'+_pctBar(met.pr.plannedPct)+'</td>'+'<td style="text-align:center">'+(met.fl>0?'<span style="color:var(--amber);font-weight:700">'+met.fl+'</span>':'0')+'</td></tr>';
    }).join('');
    trend='<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th style="text-align:center">Hrs Variance</th><th>Items %</th><th>Mgr Quality %</th><th>On-Time %</th><th>Planned %</th><th style="text-align:center">Dev/Help</th></tr></thead><tbody>'+body+'</tbody></table></div>';
  }

  var weekly='';
  if(refMonth){
    var wt=memberMonthTasks(member,dept,year,refMonth), maxH=0;
    var wk=WEEKS.map(function(w){ var h=wt.filter(function(t){return t.week===w;}).reduce(function(a,t){return a+(parseFloat(t.actualHrs)||0);},0); if(h>maxH)maxH=h; return {w:w,h:h}; });
    weekly='<div class="sub-hd" style="margin-top:14px">Weekly Actual Hours — '+refMonth+'</div>'
      +'<div style="display:flex;gap:20px;flex-wrap:wrap;padding:2px 0">'+wk.map(function(x){
        return '<div style="font-size:12px"><span style="color:var(--text3)">'+x.w+':</span> <span style="font-weight:700">'+(Math.round(x.h*10)/10)+'h</span></div>';
      }).join('')+'</div>';
  }
  document.getElementById('member-analytics-body').innerHTML=head+trend+weekly;
  openModal('member-analytics-modal');
}

// ═════════════════════════════════════════════════════════════════════════════

// ═══════════════════ PHASE 4 — Watchlist · Data-Quality · Staleness ═══════════════════
var STALE_DAYS = 7;
function daysSince(ts){ if(!ts) return null; var d=new Date(ts); if(isNaN(d.getTime())) return null; return Math.floor((Date.now()-d.getTime())/86400000); }
// Stale = overdue AND not touched (updated_at) for >= STALE_DAYS days.
function isTaskStale(t){ if(!isTaskOverdue(t)) return false; var ds=daysSince(t.updatedAt); return ds!=null && ds>=STALE_DAYS; }
function computePlannedRatio(tasks){ var tot=(tasks||[]).length, pl=(tasks||[]).filter(function(t){return t.planned==='Yes';}).length; return { total:tot, plannedCount:pl, plannedPct: tot>0?Math.round(pl/tot*100):null }; }
function computeFlagFreq(tasks){ return (tasks||[]).filter(function(t){ return (t.deviation&&String(t.deviation).trim())||(t.helpNeeded&&String(t.helpNeeded).trim()); }).length; }
function _hasVal(v){ return !!(v&&String(v).trim()); }
function _dashScope(kind){
  var year=(document.getElementById('dash-year-filter')||{}).value||'';
  var month=(document.getElementById('dash-month-filter')||{}).value||'';
  var deptFilter=(document.getElementById('dash-dept-filter')||{}).value||currentDept;
  var arr=applyRoleFilter(kind==='task'?DB.tasks:DB.reviews, kind==='task'?'task':'review');
  if(deptFilter) arr=arr.filter(function(x){return x.dept===deptFilter;});
  if(year) arr=arr.filter(function(x){return x.year===year;});
  if(month) arr=arr.filter(function(x){return x.month===month;});
  var week=(document.getElementById('dash-week-filter')||{}).value||'';
  if(kind==='task' && week) arr=arr.filter(function(x){return x.week===week;});
  return {arr:arr, year:year, month:month, week:week, deptFilter:deptFilter};
}


// ── #2 Data-Quality (admin only) ──
function renderDataQuality(){
  var card=document.getElementById('dash-dq-card'); var el=document.getElementById('dash-dataquality'); if(!el) return;
  if(currentUser.role!==ROLES.ADMIN && !amIManager()){ if(card) card.style.display='none'; return; }
  if(card) card.style.display='';
  var ts=_dashScope('task'), rv=_dashScope('review'); var deptFilter=ts.deptFilter;
  var year = (document.getElementById('dash-year-filter')||{}).value || currentAcademicYear();
  function pc(n,d){ return d>0?Math.round(n/d*100):null; }
  function cell(v, tip){ if(v==null) return '<span style="color:var(--text3)">\u2014</span>'; return '<b style="color:'+pctColor(v)+'"'+(tip?' title="'+esc(tip)+'"':'')+'>'+v+'%</b>'; }
  function row(label, dept, member){
    var mine = function (x) { return x.dept===dept && (!member || x.member===member); };
    var tasks=ts.arr.filter(mine), reviews=rv.arr.filter(mine);
    var completed=tasks.filter(function(t){return t.status==='Completed';});
    var withTgt=tasks.filter(function(t){return _hasVal(t.tgtDate);}).length;
    var withComp=completed.filter(function(t){return _hasVal(t.compDate);}).length;
    var filed=reviews.filter(function(r){return computeReviewPerformance(r).status!=='draft';}).length;
    var rated=reviews.filter(function(r){return computeReviewPerformance(r).status==='scored';}).length;
    var acts=DB.goals.filter(function(g){return g.year===year && mine(g);});
    var gk={}; acts.forEach(function(g){ gk[g.member+'\u0001'+g.goal]=g; });
    var goalsAll=Object.keys(gk).map(function(k){return gk[k];});
    var withMeasures=goalsAll.filter(function(g){return sgMeasuresOf(g.year,g.dept,g.member,g.goal).length>0;}).length;
    var goalCell;
    if (member) { var groups=sgpGroups(year, dept, member), tot=sgpTotal(groups); goalCell = groups.length ? (Math.abs(tot-100)<0.001 ? '<b style="color:#16A34A">100%</b>' : '<b style="color:#DC2626" title="The goals should add up to 100%">'+(Math.round(tot*10)/10)+'%</b>') : '<span style="color:var(--text3)">No goals</span>'; }
    else { var ppl=scopedMembers(dept), good=ppl.filter(function(m){ var g=sgpGroups(year, dept, m.name); return g.length && Math.abs(sgpTotal(g)-100)<0.001; }).length; goalCell = ppl.length ? cell(pc(good, ppl.length), good+' of '+ppl.length+' people') : '<span style="color:var(--text3)">\u2014</span>'; }
    return '<tr><td style="font-weight:600">'+esc(label)+'</td>'
      +'<td class="c">'+cell(pc(withMeasures,goalsAll.length), withMeasures+' of '+goalsAll.length+' goals')+'</td>'
      +'<td class="c">'+goalCell+'</td>'
      +'<td class="c">'+cell(pc(withTgt,tasks.length))+'</td>'
      +'<td class="c">'+cell(pc(withComp,completed.length))+'</td>'
      +'<td class="c">'+cell(pc(rated,filed))+'</td></tr>';
  }
  var head, body;
  if(deptFilter){ head='Person'; body=scopedMembers(deptFilter).map(function(m){ return row(m.name, deptFilter, m.name); }).join(''); }
  else { head='Department'; body=deptsInScope(deptFilter).map(function(d){ return row(d, d, null); }).join(''); }
  el.innerHTML='<p class="db-note" style="margin:0 0 10px">Are the measures, goals, dates and scores in place for the numbers above to mean something? Higher is better.</p>'
    +'<div class="db-scroll"><table class="db-tbl"><thead><tr><th>'+head+'</th><th class="c">Goals with measures</th><th class="c">Goals add up to 100%</th><th class="c">Tasks with a target date</th><th class="c">Completed with a date</th><th class="c">Reviews rated</th></tr></thead><tbody>'
    +(body||'<tr><td colspan="6" class="db-empty">Nobody to show.</td></tr>')+'</tbody></table></div>';
}
// ═══════════════════════════════════════════════════════════════════════════════════════

// ══════════ DASHBOARD: insights first, then the detail ══════════
var DB_MON = { June: 'Jun', July: 'Jul', August: 'Aug', September: 'Sep', October: 'Oct', November: 'Nov', December: 'Dec', January: 'Jan', February: 'Feb', March: 'Mar', April: 'Apr', May: 'May' };
function dbScope() {
  var g = function (id) { return (document.getElementById(id) || {}).value || ''; };
  return { year: g('dash-year-filter'), month: g('dash-month-filter'), week: g('dash-week-filter'), dept: g('dash-dept-filter') || currentDept };
}
function dbDaysLate(t) {
  var tg = sgIstYMD(t.tgtDate), td = sgIstTodayYMD(); if (!tg) return 0;
  return Math.round((Date.UTC(td[0], td[1], td[2]) - Date.UTC(tg[0], tg[1], tg[2])) / 86400000);
}
function dbPct(n, d) { return d > 0 ? Math.round(n / d * 100) : null; }
function dbDelta(cur, prev, unit) {
  if (cur == null || prev == null) return '';
  var d = cur - prev; if (d === 0) return '<span class="db-d">no change</span>';
  return '<span class="db-d ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '\u25B2 +' : '\u25BC ') + d + (unit || '') + '</span>';
}
// ── "i" tips: a small button that explains, in plain words, how a number is worked out ──
var HP_TIPS = {
  weightage: 'Weightage is how much a goal counts in the final score. All the goals together must add up to 100%.',
  maxMarks: 'The most marks this activity can give.',
  mpTasks: 'All the tasks planned for this month. Cancelled tasks are counted here, but nowhere else.',
  mpDone: 'Completed tasks divided by all tasks this month. Cancelled tasks are left out.',
  mpOpen: 'Tasks that are not completed yet and are not on hold.',
  mpLate: 'Tasks whose target date has passed and that are not completed or cancelled.',
  mpHours: 'Hours you really spent, divided by the hours you estimated, added up for this month.',
  Completion: 'Completed tasks divided by all tasks. Cancelled tasks are left out.',
  Overdue: 'Tasks whose target date has passed and that are not completed or cancelled.',
  'On time': 'Of the tasks that are completed, how many were finished on or before their target date.',
  'Hours vs plan': 'How far the hours are from the plan: (actual hours minus estimated hours) divided by estimated hours. 0% means exactly as planned. A plus sign means it took longer.',
  'Items delivered': 'Items really delivered divided by items planned, added up across all the tasks.',
  'Average performance': 'The average Performance score of the reviews whose measures the manager has filled in. Each goal\u2019s result is its measures\u2019 achieved divided by their max scores, times the goal\u2019s weightage. Then the goals are added up.',
  'Quantity': 'Activities only, for reference: not part of the score. For every rated activity: the actual divided by the target (never above 100%), weighted by its max score. An activity with no target counts as fully done.',
  'Quality': 'Activities only, for reference: not part of the score. The manager\u2019s letters (A 100%, B 60%, C 20%, D 0), weighted by max score and by how much was done.',
  'Awaiting rating': 'The person has filled in their review, but the manager has not rated it yet.',
  '80% or more': 'Scored reviews with a Performance of 80% or more.',
  'Below 50%': 'Scored reviews with a Performance below 50%.'
};
function hpTip(text) { return '<button type="button" class="hp-i" data-tip="' + esc(text) + '" aria-label="How this is worked out">i</button>'; }
(function hpTipHandlers() {
  var pop = null, cur = null;
  function hide() { if (pop) { pop.remove(); pop = null; } cur = null; }
  function show(el) {
    hide(); cur = el;
    pop = document.createElement('div'); pop.className = 'hp-pop'; pop.setAttribute('role', 'tooltip'); pop.textContent = el.getAttribute('data-tip') || '';
    document.body.appendChild(pop);
    var r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;      // above the icon, so the figures it explains stay visible
    x = Math.max(8, Math.min(x, window.innerWidth - w - 8)); if (y < 8) y = r.bottom + 8;
    pop.style.left = x + 'px'; pop.style.top = Math.max(8, y) + 'px';
  }
  document.addEventListener('mouseover', function (e) { var t = e.target.closest && e.target.closest('.hp-i'); if (t && t !== cur) show(t); });
  document.addEventListener('mouseout', function (e) { var t = e.target.closest && e.target.closest('.hp-i'); if (t && !t.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', function (e) { var t = e.target.closest && e.target.closest('.hp-i'); if (t) show(t); });
  document.addEventListener('focusout', function (e) { if (e.target.closest && e.target.closest('.hp-i')) hide(); });
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.hp-i'); if (t) { e.preventDefault(); e.stopPropagation(); if (cur === t) hide(); else show(t); } else hide(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', hide, true);
})();
function hpHowOpen() { openModal('hp-how-modal'); }
function dbTile(label, value, sub, color, bar) {
  return '<div class="db-tile" style="--tc:' + color + '"><span>' + label + (HP_TIPS[label] ? hpTip(HP_TIPS[label]) : '') + '</span><b>' + value + '</b><em>' + sub + '</em>'
    + (bar == null ? '' : '<div class="db-prog"><i style="width:' + Math.min(bar, 100) + '%;background:' + color + '"></i></div>') + '</div>';
}
function dbCard(title, note, body) {
  return '<div class="db-card"><div class="db-ch"><h3>' + title + '</h3>' + (note ? '<span>' + note + '</span>' : '') + '</div><div class="db-cb">' + body + '</div></div>';
}
function dbStack(segs) {
  var tot = segs.reduce(function (a, x) { return a + x.value; }, 0);
  if (!tot) return '<div class="db-empty">Nothing to show for this selection yet.</div>';
  return '<div class="db-stack">' + segs.filter(function (x) { return x.value; }).map(function (x) { return '<i title="' + esc(x.label) + ': ' + x.value + '" style="width:' + (x.value / tot * 100) + '%;background:' + x.color + '"></i>'; }).join('') + '</div>'
    + '<div class="db-leg">' + segs.map(function (x) { return '<div><i style="background:' + x.color + '"></i>' + esc(x.label) + '<b>' + x.value + '</b></div>'; }).join('') + '</div>';
}
function dbCols(rows, selMonth) {
  if (!rows.some(function (r) { return r.pct != null; })) return '<div class="db-empty">No data for this academic year yet.</div>';
  return '<div class="db-cols">' + rows.map(function (r) {
    var h = r.pct == null ? 0 : Math.max(r.pct, 2);
    return '<div class="db-col' + (r.m === selMonth ? ' is-sel' : '') + '" title="' + esc(r.m) + (r.pct == null ? ': no data' : ': ' + r.pct + '%' + (r.n ? ' (' + r.n + ')' : '')) + '">'
      + '<em>' + (r.pct == null ? '' : r.pct + '%') + '</em><div class="bar" style="height:' + (r.pct == null ? 0 : h * 1.15) + 'px;background:' + (r.pct == null ? 'transparent' : pctColor(r.pct)) + ';opacity:' + (!selMonth || r.m === selMonth ? 1 : .55) + '"></div><small>' + DB_MON[r.m] + '</small></div>';
  }).join('') + '</div>';
}
function dbMeter(v) {
  if (v == null) return '<span style="color:var(--text3)">\u2014</span>';
  return '<div class="db-meter"><span><i style="width:' + Math.min(v, 100) + '%;background:' + pctColor(v) + '"></i></span><b style="color:' + pctColor(v) + '">' + v + '%</b></div>';
}
function dbPctText(v) { return v == null ? '<span style="color:var(--text3)">\u2014</span>' : '<b style="color:' + pctColor(v) + '">' + v + '%</b>'; }
function dbOpenTask(id) {
  var t = DB.tasks.find(function (x) { return x.id === id; }); if (!t) return;
  document.getElementById('mp-year').value = t.year; document.getElementById('mp-month').value = t.month;
  document.getElementById('mp-dept').value = t.dept; document.getElementById('mp-week').value = '';
  refreshMpDeptScopedDropdowns(); mpPerson = t.member; mpOpen[id] = true;
  showPage('monthly-plan');
}
function dbOpenReview(id) {
  var r = DB.reviews.find(function (x) { return x.id === id; }); if (!r) return;
  document.getElementById('rv-year').value = r.year; document.getElementById('rv-month').value = r.month;
  if (currentUser.role === ROLES.ADMIN) document.getElementById('rv-dept').value = r.dept;
  rvPerson = r.member; showPage('reviews');
}
function dbLink(fn, arg, inner) {
  var call = fn + "('" + escJs(arg) + "')";
  return '<div class="db-li is-link" role="button" tabindex="0" onclick="' + call + '" onkeydown="if(event.key===\'Enter\')' + call + '">' + inner + '<span class="mpt-chev" aria-hidden="true">\u203A</span></div>';
}
function dbInsight(tone, html) { return '<div class="db-in ' + tone + '"><i></i><div>' + html + '</div></div>'; }
function dbTableDept(S) {   // which department the people table is about; null = show the departments table
  if (S.dept) return S.dept;
  if (currentUser.role !== ROLES.ADMIN) { var md = myDepts(); if (md.length === 1) return md[0]; }
  return null;
}

// ── Plan ──
function dbRenderPlan() {
  var el = document.getElementById('dash-plan-progress'); if (!el) return;
  var S = dbScope();
  var base = applyRoleFilter(DB.tasks, 'task'); if (S.year) base = base.filter(function (t) { return t.year === S.year; });
  var inDept = S.dept ? base.filter(function (t) { return t.dept === S.dept; }) : base;
  var tasks = inDept.slice();
  if (S.month) tasks = tasks.filter(function (t) { return t.month === S.month; });
  if (S.week) tasks = tasks.filter(function (t) { return t.week === S.week; });
  var live = tasks.filter(function (t) { return t.status !== 'Cancelled'; });
  var done = live.filter(function (t) { return t.status === 'Completed'; }).length;
  var pct = dbPct(done, live.length);
  var overdue = tasks.filter(isTaskOverdue), stale = tasks.filter(isTaskStale);
  var hv = computeHoursVariance(tasks), ic = computeItemsCompletion(tasks), ot = computeOnTimeRate(tasks);
  var pm = S.month ? ayPrevMonth(S.month) : null, prevPct = null;
  if (pm) { var pt = inDept.filter(function (t) { return t.month === pm && t.status !== 'Cancelled'; }); prevPct = dbPct(pt.filter(function (t) { return t.status === 'Completed'; }).length, pt.length); }
  var scopeTxt = (S.dept || 'All departments') + (S.month ? ' \u00B7 ' + S.month : ' \u00B7 whole year') + (S.week ? ' \u00B7 ' + S.week : '');

  if (!tasks.length) {
    el.innerHTML = '<div class="db-card" style="margin-top:0"><div class="db-empty" style="padding:56px 16px"><b style="display:block;font-size:15px;color:var(--text);margin-bottom:4px">No tasks for this selection</b>' + esc(scopeTxt) + '. Pick another month or department, or add tasks in the Monthly Plan tab.</div></div>';
    return;
  }

  // insights: the few things worth knowing, in plain words
  var ins = [];
  var pc = pct == null ? 0 : pct;
  ins.push(dbInsight(pc >= 80 ? 'good' : (pc >= 50 ? 'warn' : 'bad'), '<b>' + (pct == null ? 0 : pct) + '% of tasks are complete</b> (' + done + ' of ' + live.length + ')' + (prevPct != null ? ', ' + (pct - prevPct === 0 ? 'the same as ' + pm : (pct > prevPct ? (pct - prevPct) + ' points up from ' : (prevPct - pct) + ' points down from ') + pm) : '') + '.'));
  ins.push(overdue.length ? dbInsight('bad', '<b>' + overdue.length + ' overdue task' + (overdue.length > 1 ? 's' : '') + '</b>' + (stale.length ? ', ' + stale.length + ' untouched for ' + STALE_DAYS + '+ days' : '') + '.') : dbInsight('good', '<b>No overdue tasks.</b> Everything is on track.'));
  if (ot.onTimePct != null) ins.push(dbInsight(ot.onTimePct >= 80 ? 'good' : (ot.onTimePct >= 50 ? 'warn' : 'bad'), '<b>' + ot.onTimePct + '% of completed tasks</b> were finished by their target date.'));
  if (hv.variancePct != null && Math.abs(hv.variancePct) >= 15) ins.push(dbInsight(hv.variancePct > 0 ? 'warn' : 'good', 'Hours are <b>' + Math.abs(hv.variancePct) + '% ' + (hv.variancePct > 0 ? 'over' : 'under') + '</b> the estimate (' + Math.round(hv.actualTotal * 10) / 10 + ' h against ' + Math.round(hv.estTotal * 10) / 10 + ' h).'));
  var help = tasks.filter(function (t) { return _hasVal(t.helpNeeded); });
  if (help.length) ins.push(dbInsight('warn', '<b>' + help.length + ' task' + (help.length > 1 ? 's' : '') + '</b> ' + (help.length > 1 ? 'are' : 'is') + ' waiting on help.'));
  var tDept = dbTableDept(S), noPlan = [];
  if (tDept && S.month) {
    noPlan = scopedMembers(tDept).filter(function (m) { return !inDept.some(function (t) { return t.member === m.name && t.month === S.month; }); });
    if (noPlan.length) ins.push(dbInsight('warn', '<b>' + noPlan.length + ' ' + (noPlan.length > 1 ? 'people have' : 'person has') + ' no plan</b> for ' + S.month + ': ' + esc(noPlan.slice(0, 4).map(function (m) { return m.name; }).join(', ')) + (noPlan.length > 4 ? ' and ' + (noPlan.length - 4) + ' more' : '') + '.'));
  }

  var tiles = '<div class="db-tiles">'
    + dbTile('Completion', (pct == null ? '\u2014' : pct + '%') + dbDelta(pct, prevPct, ' pts'), done + ' of ' + live.length + ' tasks', pct == null ? 'var(--text3)' : pctColor(pct), pct)
    + dbTile('Overdue', overdue.length, overdue.length ? 'past target, not done' : 'all on track', overdue.length ? '#DC2626' : '#16A34A')
    + dbTile('On time', ot.onTimePct == null ? '\u2014' : ot.onTimePct + '%', ot.completedCount + ' completed', ot.onTimePct == null ? 'var(--text3)' : pctColor(ot.onTimePct), ot.onTimePct)
    + dbTile('Hours vs plan', hv.variancePct == null ? '\u2014' : (hv.variancePct > 0 ? '+' : '') + hv.variancePct + '%', Math.round(hv.estTotal * 10) / 10 + ' h est \u2192 ' + Math.round(hv.actualTotal * 10) / 10 + ' h actual', varColor(hv.variancePct) === 'var(--text3)' ? '#64748B' : varColor(hv.variancePct))
    + dbTile('Items delivered', ic.ratioPct == null ? '\u2014' : ic.ratioPct + '%', ic.actualTotal + ' of ' + ic.plannedTotal + ' planned', ic.ratioPct == null ? 'var(--text3)' : pctColor(ic.ratioPct), ic.ratioPct)
    + '</div>';

  var st = { Completed: 0, 'In Process': 0, Pending: 0, Planned: 0, 'On Hold': 0, Cancelled: 0 };
  tasks.forEach(function (t) { if (st[t.status] !== undefined) st[t.status]++; });
  var stack = dbStack([{ label: 'Completed', value: st.Completed, color: '#16A34A' }, { label: 'In process', value: st['In Process'], color: '#2F6FE4' }, { label: 'Pending', value: st.Pending, color: '#D97706' },
    { label: 'Planned', value: st.Planned, color: '#94A3B8' }, { label: 'On hold', value: st['On Hold'], color: '#7C3AED' }, { label: 'Cancelled', value: st.Cancelled, color: '#CBD5E1' }]);
  var unpl = tasks.filter(function (t) { return t.planned === 'No'; }).length;
  stack += '<p class="sgp-hint" style="margin-top:12px">' + unpl + ' of ' + tasks.length + ' tasks were not in the original plan.</p>';

  var trend = AY_MONTHS.map(function (m) {
    var mt = inDept.filter(function (t) { return t.month === m && t.status !== 'Cancelled'; });
    return { m: m, n: mt.length, pct: mt.length ? dbPct(mt.filter(function (t) { return t.status === 'Completed'; }).length, mt.length) : null };
  });

  // needs attention: the most overdue tasks first, then anything waiting on help
  var late = overdue.slice().sort(function (a, b) { return dbDaysLate(b) - dbDaysLate(a); }).slice(0, 6);
  var att = late.map(function (t) {
    var d = dbDaysLate(t);
    return dbLink('dbOpenTask', t.id, '<div class="db-lm"><b>' + esc(t.action) + '</b><small>' + esc(t.member) + ' \u00B7 ' + esc(t.goal) + ' \u00B7 ' + esc(t.month) + ' ' + esc(t.week) + '</small></div><span class="db-pill bad">' + d + (d === 1 ? ' day' : ' days') + ' late</span>');
  }).join('');
  att += help.slice(0, 4).map(function (t) {
    return dbLink('dbOpenTask', t.id, '<div class="db-lm"><b>' + esc(t.helpNeeded) + '</b><small>' + esc(t.member) + ' \u00B7 ' + esc(t.action) + '</small></div><span class="db-pill warn">Needs help</span>');
  }).join('');
  if (!att) att = '<div class="db-empty" style="color:#166534">All clear. Nothing overdue and nobody is waiting on help.</div>';

  // people (or departments)
  var rows, headLabel;
  function rowFor(label, link, ts) {
    var lv = ts.filter(function (t) { return t.status !== 'Cancelled'; }), dn = lv.filter(function (t) { return t.status === 'Completed'; }).length;
    var h = computeHoursVariance(ts), o = computeOnTimeRate(ts);
    return { label: label, link: link, n: ts.length, pct: dbPct(dn, lv.length), od: ts.filter(isTaskOverdue).length, ot: o.onTimePct, hv: h.variancePct };
  }
  if (tDept) {
    headLabel = 'Person';
    rows = scopedMembers(tDept).map(function (m) {
      var ts = tasks.filter(function (t) { return t.member === m.name && t.dept === tDept; });
      return rowFor(m.name, _memberLink(m.name, tDept), ts);
    });
  } else {
    headLabel = 'Department';
    rows = deptsInScope('').map(function (d) { return rowFor(d, '<b>' + esc(d) + '</b>', tasks.filter(function (t) { return t.dept === d; })); });
  }
  rows.sort(function (a, b) { return (b.od - a.od) || ((a.pct == null ? 101 : a.pct) - (b.pct == null ? 101 : b.pct)); });
  var table = rows.length ? '<div class="db-scroll"><table class="db-tbl"><thead><tr><th>' + headLabel + '</th><th class="c">Tasks</th><th>Completion</th><th class="c">On time' + hpTip(HP_TIPS['On time']) + '</th><th class="c">Overdue</th><th class="c">Hours vs plan' + hpTip(HP_TIPS['Hours vs plan']) + '</th></tr></thead><tbody>'
    + rows.map(function (r) {
      return '<tr><td>' + r.link + '</td><td class="c">' + (r.n || '<span style="color:var(--text3)">0</span>') + '</td><td>' + (r.n ? dbMeter(r.pct) : '<span class="db-pill">No plan</span>') + '</td><td class="c">' + dbPctText(r.ot) + '</td>'
        + '<td class="c">' + (r.od ? '<span class="db-pill bad">' + r.od + '</span>' : '<span style="color:var(--text3)">0</span>') + '</td><td class="c">' + (r.hv == null ? '<span style="color:var(--text3)">\u2014</span>' : '<b style="color:' + varColor(r.hv) + '">' + (r.hv > 0 ? '+' : '') + r.hv + '%</b>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="db-empty">No people in this department yet.</div>';

  el.innerHTML = '<div class="db-ins">' + ins.join('') + '</div>' + tiles
    + '<div class="db-grid">' + dbCard('Task status', esc(scopeTxt), stack) + dbCard('Completion by month', 'academic year, ' + (S.dept ? esc(S.dept) : 'all departments'), dbCols(trend, S.month)) + '</div>'
    + dbCard('Needs attention', 'most overdue first', att)
    + dbCard(tDept ? 'People in ' + esc(tDept) : 'Departments', 'those who need attention come first', table);
}

// What the ratings say about a set of reviews: how much was done, how well, and the self-score gap.
// Only lines rated with a letter count towards Quantity and Quality; reviews marked the old way are left out of those two.
function dbReviewStats(list) {
  var o = { rated: 0, max: 0, doneNum: 0, pts: 0, letters: { A: 0, B: 0, C: 0, D: 0 }, slaYes: 0, slaNo: 0, selfMax: 0, selfNum: 0, selfPts: 0 };
  (list || []).forEach(function (r) {
    (r.items || []).forEach(function (i) {
      if (i.sla === 'Yes') o.slaYes++; else if (i.sla === 'No') o.slaNo++;
      if (!i.quality || QUALITY[i.quality] == null) return;
      var max = parseFloat(i.maxScore) || 0, qty = sgQty(rvTargetOf(i), sgPure(i.actual)), pts = max * qty * QUALITY[i.quality];
      o.rated++; o.letters[i.quality]++; o.max += max; o.doneNum += max * qty; o.pts += pts;
      if (sgScoreEntered(i.memberScore)) { o.selfMax += max; o.selfNum += parseFloat(i.memberScore) || 0; o.selfPts += pts; }
    });
  });
  o.donePct = o.max > 0 ? Math.round(o.doneNum / o.max * 100) : null;
  o.qualityPct = o.doneNum > 0 ? Math.round(o.pts / o.doneNum * 100) : null;
  o.slaPct = (o.slaYes + o.slaNo) > 0 ? Math.round(o.slaYes / (o.slaYes + o.slaNo) * 100) : null;
  o.gap = o.selfMax > 0 ? Math.round((o.selfNum - o.selfPts) / o.selfMax * 100) : null;     // self score minus the points the manager gave, out of 100
  return o;
}
function dbRenderReview() {
  var el = document.getElementById('dash-review-score'); if (!el) return;
  var S = dbScope();
  var base = applyRoleFilter(DB.reviews, 'review'); if (S.year) base = base.filter(function (r) { return r.year === S.year; });
  var inDept = S.dept ? base.filter(function (r) { return r.dept === S.dept; }) : base;
  var scoped = S.month ? inDept.filter(function (r) { return r.month === S.month; }) : inDept;
  var A = _annReviews(scoped);
  var awaiting = A.filter(function (x) { return x.status === 'awaiting'; });
  var scored = A.filter(function (x) { return x.status === 'scored'; });
  var avg = scored.length ? Math.round(scored.reduce(function (s, x) { return s + x.perf; }, 0) / scored.length) : null;
  var high = scored.filter(function (x) { return x.perf >= 80; }).length, low = scored.filter(function (x) { return x.perf < 50; }).length;
  var pm = S.month ? ayPrevMonth(S.month) : null, prevAvg = pm ? _avgScoredPerf(inDept.filter(function (r) { return r.month === pm; })) : null;
  var scopeTxt = (S.dept || 'All departments') + (S.month ? ' \u00B7 ' + S.month : ' \u00B7 whole year');
  var tDept = dbTableDept(S);

  if (!A.length) {
    el.innerHTML = '<div class="db-card" style="margin-top:0"><div class="db-empty" style="padding:56px 16px"><b style="display:block;font-size:15px;color:var(--text);margin-bottom:4px">No reviews for this selection</b>' + esc(scopeTxt) + '. Reviews appear here once they are started in the Reviews tab.</div></div>';
    return;
  }
  var st = dbReviewStats(scoped);
  var pills = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };

  // ── insights: what is worth knowing, in plain words ──
  var ins = [];
  if (avg != null) ins.push(dbInsight(avg >= 80 ? 'good' : (avg >= 50 ? 'warn' : 'bad'), 'Average performance is <b>' + avg + '%</b> across ' + pills(scored.length, 'rated review', 'rated reviews') + (prevAvg != null ? ', ' + (avg - prevAvg === 0 ? 'the same as ' + pm : (avg > prevAvg ? 'up ' : 'down ') + Math.abs(avg - prevAvg) + ' points from ' + pm) : '') + '.'));
  else ins.push(dbInsight('warn', '<b>No review has been scored yet</b> for this selection. A review is scored once the manager fills in its measures.'));
  if (st.donePct != null && st.qualityPct != null) {
    var d = st.donePct, q = st.qualityPct;
    if (d >= 80 && q >= 80) ins.push(dbInsight('good', '<b>Activities are strong on both:</b> ' + d + '% of the work was done, at ' + q + '% quality.'));
    else if (d >= 80 && q < 60) ins.push(dbInsight('warn', '<b>Activities are being done, but not to standard:</b> ' + d + '% done, quality only ' + q + '%.'));
    else if (d < 60 && q >= 80) ins.push(dbInsight('warn', '<b>Activity quality is good, but not enough is getting done:</b> ' + d + '% done, quality ' + q + '%.'));
    else ins.push(dbInsight(d >= 60 && q >= 60 ? 'warn' : 'bad', '<b>Activities: ' + d + '% of the work was done at ' + q + '% quality.</b>'));
  }
  ins.push(awaiting.length ? dbInsight('warn', '<b>' + pills(awaiting.length, 'review is', 'reviews are') + ' waiting for a rating:</b> ' + esc(awaiting.slice(0, 4).map(function (x) { return x.r.member; }).join(', ')) + (awaiting.length > 4 ? ' and ' + (awaiting.length - 4) + ' more' : '') + '.') : dbInsight('good', '<b>Nothing is waiting for a rating.</b>'));
  var notStarted = [];
  if (tDept && S.month) {
    notStarted = scopedMembers(tDept).filter(function (m) { return !inDept.some(function (r) { return r.member === m.name && r.month === S.month; }); });
    if (notStarted.length) ins.push(dbInsight('warn', '<b>' + pills(notStarted.length, 'person has', 'people have') + ' no review</b> for ' + S.month + ': ' + esc(notStarted.slice(0, 4).map(function (m) { return m.name; }).join(', ')) + (notStarted.length > 4 ? ' and ' + (notStarted.length - 4) + ' more' : '') + '.'));
  }
  if (low) ins.push(dbInsight('bad', '<b>' + pills(low, 'review is', 'reviews are') + ' below 50%.</b> These people may need support.'));
  if (st.gap != null && st.gap >= 15) ins.push(dbInsight('warn', '<b>People rate themselves ' + st.gap + ' points higher</b> than the manager\u2019s ratings give them.'));
  var acts = applyRoleFilter(DB.goals, 'goal').filter(function (g) { return (!S.year || g.year === S.year) && (!S.dept || g.dept === S.dept); });
  var gKeys = {}; acts.forEach(function (g) { gKeys[g.year + '\u0001' + g.dept + '\u0001' + g.member + '\u0001' + g.goal] = g; });
  var gList = Object.keys(gKeys).map(function (k) { return gKeys[k]; });
  var noMeasures = gList.filter(function (g) { return !sgMeasuresOf(g.year, g.dept, g.member, g.goal).length; });
  if (noMeasures.length) ins.push(dbInsight('bad', '<b>' + noMeasures.length + ' of ' + gList.length + ' goals have no measures</b>, so they cannot earn points. Add measures in the SMART Goals tab.'));

  var tiles = '<div class="db-tiles">'
    + dbTile('Average performance', (avg == null ? '\u2014' : avg + '%') + dbDelta(avg, prevAvg, ' pts'), scored.length ? 'across ' + scored.length + ' rated' : 'no rated reviews', avg == null ? 'var(--text3)' : pctColor(avg), avg)
    + dbTile('Quantity', st.donePct == null ? '\u2014' : st.donePct + '%', st.rated ? 'of the work done' : 'nothing rated yet', st.donePct == null ? 'var(--text3)' : pctColor(st.donePct), st.donePct)
    + dbTile('Quality', st.qualityPct == null ? '\u2014' : st.qualityPct + '%', st.rated ? 'of what was done' : 'nothing rated yet', st.qualityPct == null ? 'var(--text3)' : pctColor(st.qualityPct), st.qualityPct)
    + dbTile('Awaiting rating', awaiting.length, 'filled in, not yet rated', awaiting.length ? '#D97706' : '#16A34A')
    + dbTile('Below 50%', low, 'needs support', low ? '#DC2626' : '#16A34A')
    + '</div>';

  // ── quantity and quality side by side ──
  var qvBody = st.rated
    ? '<div class="db-qv"><div class="db-qvr"><span>Quantity</span>' + dbMeter(st.donePct) + '</div><div class="db-qvr"><span>Quality</span>' + dbMeter(st.qualityPct) + '</div></div>'
      + '<p class="db-note">From the activities, for reference. They do not change the score. Low quantity means work is missing. Low quality means the work that was done is weak.</p>'
    : '<div class="db-empty">Nothing has been rated with a letter yet.</div>';
  var trend = AY_MONTHS.map(function (m) {
    var sc = _annReviews(inDept.filter(function (r) { return r.month === m; })).filter(function (x) { return x.status === 'scored'; });
    return { m: m, n: sc.length, pct: sc.length ? Math.round(sc.reduce(function (s, x) { return s + x.perf; }, 0) / sc.length) : null };
  });

  // ── ratings given ──
  var L = st.letters, letterTot = L.A + L.B + L.C + L.D;
  var letters = dbStack([{ label: 'A', value: L.A, color: '#16A34A' }, { label: 'B', value: L.B, color: '#0284C7' }, { label: 'C', value: L.C, color: '#D97706' }, { label: 'D', value: L.D, color: '#DC2626' }]);
  if (letterTot && L.A / letterTot >= 0.7) letters += '<p class="db-note">' + Math.round(L.A / letterTot * 100) + '% of the ratings are A. If that is more than you expected, ask whether the bar is set high enough.</p>';

  // ── goals ──
  var gmap = {};
  scored.forEach(function (x) { computeGoalScores(x.r).forEach(function (gs) { if (gs.scorePct == null) return; var o = gmap[gs.goal] || (gmap[gs.goal] = { goal: gs.goal, sum: 0, n: 0 }); o.sum += gs.scorePct; o.n++; }); });
  var goals = Object.keys(gmap).map(function (k) { var o = gmap[k]; o.avg = Math.round(o.sum / o.n); return o; }).sort(function (a, b) { return a.avg - b.avg; });
  var gbar = function (o) { return '<div class="db-gbar"><span title="' + esc(o.goal) + '">' + esc(o.goal) + '</span><div class="db-meter" style="min-width:0"><span><i style="width:' + o.avg + '%;background:' + pctColor(o.avg) + '"></i></span></div><b style="color:' + pctColor(o.avg) + '">' + o.avg + '%</b></div>'; };
  var goalsHtml = goals.length ? '<div class="sgp-hint" style="margin:0 0 4px;font-weight:700;color:var(--text2)">Weakest goals</div>' + goals.slice(0, 5).map(gbar).join('')
    + (goals.length > 5 ? '<div class="sgp-hint" style="margin:12px 0 4px;font-weight:700;color:var(--text2)">Strongest goals</div>' + goals.slice(-3).reverse().map(gbar).join('') : '')
    : '<div class="db-empty">No rated goals yet.</div>';

  // ── who needs something from someone ──
  var aw = awaiting.slice(0, 6).map(function (x) {
    return dbLink('dbOpenReview', x.r.id, '<div class="db-lm"><b>' + esc(x.r.member) + '</b><small>' + esc(x.r.dept) + ' \u00B7 ' + esc(x.r.month) + '</small></div><span class="db-pill wait">Needs a rating</span>');
  }).join('');
  aw += notStarted.slice(0, 6).map(function (m) {
    return '<div class="db-li"><div class="db-lm"><b>' + esc(m.name) + '</b><small>No review for ' + esc(S.month) + '</small></div><span class="db-pill">Not started</span></div>';
  }).join('');
  if (!aw) aw = '<div class="db-empty" style="color:#166534">All clear. Nothing is waiting for a rating.</div>';

  // ── people (or departments) ──
  var refMonth = S.month;
  if (!refMonth) {
    for (var i = AY_MONTHS.length - 1; i >= 0; i--) { var mm = AY_MONTHS[i]; if (_annReviews(inDept.filter(function (r) { return r.month === mm; })).some(function (x) { return x.status === 'scored'; })) { refMonth = mm; break; } }
  }
  var table = '';
  if (!refMonth) table = '<div class="db-empty">No rated reviews yet.</div>';
  else {
    var p1 = ayPrevMonth(refMonth);
    var list = tDept ? scopedMembers(tDept).map(function (m) { return { label: _memberLink(m.name, tDept), f: function (r) { return r.member === m.name && r.dept === tDept; } }; })
                     : deptsInScope('').map(function (dd) { return { label: '<b>' + esc(dd) + '</b>', f: function (r) { return r.dept === dd; } }; });
    var rowsR = list.map(function (o) {
      var inM = inDept.filter(function (r) { return r.month === refMonth && o.f(r); });
      var a = _avgScoredPerf(inM), b = p1 ? _avgScoredPerf(inDept.filter(function (r) { return r.month === p1 && o.f(r); })) : null, s2 = dbReviewStats(inM);
      return { o: o, a: a, b: b, s: s2, flags: [] };
    });
    rowsR.forEach(function (r) {
      if (r.a != null && r.b != null && r.a < 50 && r.b < 50) r.flags.push(['bad', 'Low 2 months']);
      if (r.s.donePct != null && r.s.qualityPct != null) {
        if (r.s.donePct >= 80 && r.s.qualityPct < 60) r.flags.push(['warn', 'Much done, low quality']);
        if (r.s.donePct < 60 && r.s.qualityPct >= 80) r.flags.push(['warn', 'Good quality, little done']);
      }
      if (r.s.gap != null && r.s.gap >= 20) r.flags.push(['warn', 'Rates self high']);
    });
    rowsR.sort(function (x, y) { return (y.flags.length - x.flags.length) || ((x.a == null ? 101 : x.a) - (y.a == null ? 101 : y.a)); });
    table = '<div class="db-scroll"><table class="db-tbl"><thead><tr><th>' + (tDept ? 'Person' : 'Department') + '</th><th class="c">' + refMonth + '</th><th class="c">' + (p1 || '\u2014') + '</th><th class="c">Change</th><th class="c">Quantity' + hpTip(HP_TIPS['Quantity']) + '</th><th class="c">Quality' + hpTip(HP_TIPS['Quality']) + '</th><th class="c">Self vs manager</th></tr></thead><tbody>'
      + rowsR.map(function (r) {
        var tr = (r.a != null && r.b != null) ? (r.a === r.b ? '<span style="color:var(--text3)">\u2014</span>' : (r.a > r.b ? '<span class="db-d up">\u25B2 +' + (r.a - r.b) + '</span>' : '<span class="db-d down">\u25BC ' + (r.a - r.b) + '</span>')) : '<span style="color:var(--text3)">\u2014</span>';
        var gap = r.s.gap == null ? '<span style="color:var(--text3)">\u2014</span>' : '<span class="db-gap ' + (r.s.gap >= 20 ? 'up' : '') + '" title="Self score minus the points the manager gave, out of 100">' + (r.s.gap > 0 ? '+' : '') + r.s.gap + '</span>';
        return '<tr><td>' + r.o.label + r.flags.map(function (f) { return ' <span class="db-pill ' + f[0] + '">' + f[1] + '</span>'; }).join('') + '</td><td class="c">' + dbPctText(r.a) + '</td><td class="c">' + dbPctText(r.b) + '</td><td class="c">' + tr + '</td><td class="c">' + dbPctText(r.s.donePct) + '</td><td class="c">' + dbPctText(r.s.qualityPct) + '</td><td class="c">' + gap + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  el.innerHTML = '<div class="db-ins">' + ins.join('') + '</div>' + tiles
    + '<div class="db-grid">' + dbCard('Activities: quantity and quality', 'for reference \u00B7 ' + esc(scopeTxt), qvBody) + dbCard('Average performance by month', 'academic year, ' + (S.dept ? esc(S.dept) : 'all departments'), dbCols(trend, S.month)) + '</div>'
    + '<div class="db-grid">' + dbCard('Ratings given', 'how the manager rated each activity, for reference', letters) + dbCard('Goals', 'average result of each SMART Goal, from its measures', goalsHtml) + '</div>'
    + dbCard('Needs attention', 'waiting for a rating, or not started', aw)
    + dbCard(tDept ? 'People in ' + esc(tDept) : 'Departments', refMonth ? 'results for ' + refMonth + ', with activity quantity and quality' : '', table);
}

// Only an admin can look at other departments on the Dashboard: everyone else is kept to their own, and sees it as a label.
function dashLockDept() {
  hpDeptLock(document.getElementById('dash-dept-filter'), 'dash-dept-static', { any: true });
}
function renderDashboard() {
  dashLockDept();
  renderPlanOverview();
  renderReviewOverview();
  renderDataQuality();
}

// ── SMART GOALS ──
// Member dropdown depends on the chosen department (empty until one is picked).
function setSgMemberOptions() {
  const deptEl = document.getElementById('sg-dept-filter');
  const el = document.getElementById('sg-member-filter');
  if (!deptEl || !el) return;                        // the page is not on screen
  const dept = deptEl.value;
  if (!dept) {
    el.innerHTML = '<option value="">Select Department first…</option>';
  } else {
    populateSelect('sg-member-filter', scopedMemberNames(dept), 'Select Member…');
  }
}
function onSgDeptChange() {
  setSgMemberOptions();
  document.getElementById('sg-member-filter').value = '';
  renderSmartGoals();
}

// ══════════ SMART GOALS: people list on the left, goal cards on the right ══════════
var SGP_COLORS = ['#2F6FE4', '#0E8C7A', '#D97706', '#7C3AED', '#DB2777', '#0891B2', '#65A30D'];
var _sgpQ = '';

function sgYearList() {
  var set = {}; academicYearOptions().forEach(function (y) { set[y] = 1; });
  (DB.goals || []).forEach(function (g) { if (g.year) set[g.year] = 1; });
  return Object.keys(set).sort();
}
function sgFillYearSelect() {
  var el = document.getElementById('sg-year-filter'); if (!el) return;
  var cur = el.value;
  el.innerHTML = sgYearList().map(function (y) { return '<option value="' + esc(y) + '">' + esc(ayLabel(y)) + '</option>'; }).join('');
  el.value = cur || currentAcademicYear();
}
function sgpGroups(year, dept, member) {
  return groupByGoal(DB.goals.filter(function (g) { return g.year === year && g.dept === dept && g.member === member; }));
}
function sgpTotal(groups) { return groups.reduce(function (t, g) { return t + (parseFloat(g.weightage) || 0); }, 0); }
function sgpStatus(total, n) {
  if (!n) return { cls: 'none', txt: 'No goals' };
  if (Math.abs(total - 100) < 0.001) return { cls: 'ok', txt: '100%' };
  if (total > 100) return { cls: 'over', txt: total + '%' };
  return { cls: 'part', txt: total + '%' };
}
function sgCenter(list) {
  if (!list || window.innerWidth > 860) return;
  var sel = list.querySelector('.is-sel'); if (!sel) return;
  try { list.scrollLeft = sel.offsetLeft - Math.max(0, (list.clientWidth - sel.offsetWidth) / 2); } catch (e) {}
}
function sgpSearch(v) { _sgpQ = String(v || '').trim().toLowerCase(); renderSgPeople(); }
function sgpPick(name) {
  var el = document.getElementById('sg-member-filter'); if (!el) return;
  el.value = name; renderSmartGoals(); hpSwap();
  if (window.innerWidth <= 860) { var m = document.getElementById('smart-goals-list'); if (m && m.scrollIntoView) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  var t = e.target; if (!t || t.tagName !== 'INPUT') return;
  var m = t.closest && t.closest('#add-goal-modal, #goalgroup-modal, #goal-modal, #task-modal, #measure-modal'); if (!m) return;
  var go = m.querySelector('.modal-foot .btn-primary'); if (go) { e.preventDefault(); go.click(); }
});
function sgpToggle(hd) { var c = hd.closest('.sgp-card'); if (c) c.classList.toggle('is-open'); }

function renderSgPeople() {
  var el = document.getElementById('sgp-people-list'); if (!el) return;
  var year = document.getElementById('sg-year-filter').value;
  var dept = document.getElementById('sg-dept-filter').value;
  var member = document.getElementById('sg-member-filter').value;
  var cnt = document.getElementById('sgp-count');
  if (!dept) { el.innerHTML = ''; if (cnt) cnt.textContent = ''; return; }
  var ppl = scopedMemberNames(dept).map(function (n) { return memberRecordByName(n, dept) || { name: n, dept: dept }; })
    .sort(function (x, y) { return x.name.localeCompare(y.name); });
  var done = 0;
  ppl.forEach(function (m) { var g = sgpGroups(year, dept, m.name); if (g.length && Math.abs(sgpTotal(g) - 100) < 0.001) done++; });
  if (cnt) cnt.textContent = ppl.length + (ppl.length === 1 ? ' person' : ' people') + ' \u00B7 ' + done + ' with goals complete';
  var shown = ppl.filter(function (m) { return !_sgpQ || (m.name + ' ' + (m.email || '')).toLowerCase().indexOf(_sgpQ) > -1; });
  el.innerHTML = shown.map(function (m) {
    var g = sgpGroups(year, dept, m.name), st = sgpStatus(sgpTotal(g), g.length);
    return '<button type="button" class="sgp-person' + (m.name === member ? ' is-sel' : '') + '" onclick="sgpPick(\'' + escJs(m.name) + '\')">'
      + '<span class="hp-av">' + esc(hpInitials(m.name)) + '</span>'
      + '<span class="sgp-pm"><span class="sgp-pn">' + esc(m.name) + '</span><span class="sgp-ps">' + g.length + (g.length === 1 ? ' goal' : ' goals') + '</span></span>'
      + '<span class="sgp-chip ' + st.cls + '">' + st.txt + '</span></button>';
  }).join('') || '<div class="hp-empty"><b>' + (_sgpQ ? 'No match' : 'No people') + '</b>' + (_sgpQ ? 'Try a different name.' : 'No active employees in this department.') + '</div>';
  sgCenter(el);
}

function sgpDeptList() {
  var all = DB.settings.depts || [];
  if (currentUser.role === ROLES.ADMIN) return all;
  return myDepts();
}
function sgpDept(name) {
  var el = document.getElementById('sg-dept-filter'); if (!el) return;
  el.value = name; onSgDeptChange();
}
function renderSmartGoals() {
  var deptEl = document.getElementById('sg-dept-filter'), memEl = document.getElementById('sg-member-filter');
  if (!deptEl || !memEl) return;
  sgFillYearSelect();
  var depts = sgpDeptList();
  // open on a department, and on a person, so the page is never an empty box
  if (!deptEl.value || depts.indexOf(deptEl.value) < 0) { deptEl.value = depts[0] || ''; setSgMemberOptions(); memEl.value = ''; }
  // A non-admin sees only their own department(s): a plain label for one, a short dropdown for more.
  var _before = deptEl.value; hpDeptLock(deptEl, 'sg-dept-static');
  if (deptEl.value !== _before) { setSgMemberOptions(); memEl.value = ''; }
  var dept = deptEl.value;
  if (dept && !memEl.value) {
    var names = scopedMemberNames(dept).slice().sort(function (x, y) { return x.localeCompare(y); });
    var pick = (currentUser.name && names.indexOf(currentUser.name) > -1) ? currentUser.name : names[0];
    if (pick) { setSgMemberOptions(); memEl.value = pick; }
  }
  var chips = document.getElementById('sgp-depts');
  if (chips) {
    chips.innerHTML = depts.map(function (d) {
      return '<button type="button" class="sgp-chip-d' + (d === dept ? ' is-sel' : '') + '" onclick="sgpDept(\'' + escJs(d) + '\')">' + esc(d) + '</button>';
    }).join('') || '<span style="font-size:12.5px;color:var(--text3)">No departments yet. An admin adds them in Settings.</span>';
  }
  renderSgPeople();
  renderSgDetail();
}

function renderSgDetail() {
  var listEl = document.getElementById('smart-goals-list');
  var year = document.getElementById('sg-year-filter').value;
  var dept = document.getElementById('sg-dept-filter').value;
  var member = document.getElementById('sg-member-filter').value;
  if (!dept || !member) { listEl.innerHTML = '<div class="hp-empty" style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:48px 16px"><b>' + (DB.settings.depts.length ? 'No people to show' : 'No departments yet') + '</b>' + (DB.settings.depts.length ? 'There are no active people in this department.' : 'An admin adds departments in Settings, then their people appear here.') + '</div>'; return; }

  var groups = sgpGroups(year, dept, member);
  var total = sgpTotal(groups), st = sgpStatus(total, groups.length);
  var rec = memberRecordByName(member, dept) || {};
  var canEdit = canEditGoal({ dept: dept, member: member });
  var left = Math.round((100 - total) * 100) / 100;
  var msg = { none: canEdit ? 'No goals yet. Add the first goal to get started.' : 'No goals have been set yet.',
              part: left + '% still to allocate. Goals should add up to 100%.',
              ok: 'All set. The goals add up to 100%.',
              over: 'Over by ' + (Math.round((total - 100) * 100) / 100) + '%. Reduce a goal\u2019s weightage so the total is 100%.' }[st.cls];

  var html = '<div class="sgp-head"><div class="hp-av">' + esc(hpInitials(member)) + '</div>'
    + '<div class="sgp-hn"><h2>' + esc(member) + '</h2><p>' + esc(dept) + ' \u00B7 ' + esc(academicYearShort(year)) + (rec.managerName ? ' \u00B7 Reports to ' + esc(rec.managerName) : '') + '</p></div>'
    + (canEdit ? '<div class="sgp-ha"><button class="btn btn-primary" onclick="openAddGoalModal()">+ Add SMART Goal</button></div>' : '')
    + '</div>';

  html += '<div class="sgp-meter"><div class="sgp-mt"><b>Weightage ' + total + '% of 100%' + hpTip(HP_TIPS.weightage) + '</b><span>' + groups.length + (groups.length === 1 ? ' goal' : ' goals') + '</span></div>'
    + '<div class="sgp-bar-t">' + groups.map(function (g, i) { return '<i title="' + esc(g.goal) + ' ' + g.weightage + '%" style="width:' + Math.min(parseFloat(g.weightage) || 0, 100) + '%;background:' + SGP_COLORS[i % SGP_COLORS.length] + '"></i>'; }).join('') + '</div>'
    + '<div class="sgp-msg ' + st.cls + '">' + msg + '</div></div>';

  groups.forEach(function (grp, i) {
    var r0 = grp.rows[0];
    var ms = sgMeasuresOf(r0.year, r0.dept, r0.member, grp.goal);
    var mTotal = ms.reduce(function (t, m) { return t + (parseFloat(m.maxScore) || 0); }, 0);
    var ctx = '\'' + escJs(r0.year) + '\',\'' + escJs(r0.dept) + '\',\'' + escJs(r0.member) + '\',\'' + escJs(grp.goal) + '\'';
    var mHtml = '<div class="sgp-sec"><b>Measures</b><span>how this goal is scored</span></div>'
      + (ms.length
        ? '<div class="sgp-ms is-h"><span>Measure</span><span style="text-align:center">Max score</span><span class="sgp-ac"></span></div>'
          + ms.map(function (m) {
              return '<div class="sgp-ms"><b>' + esc(m.name) + '</b><span class="sgp-mx">' + m.maxScore + '</span><span class="sgp-ac">'
                + (canEdit ? '<button class="btn btn-secondary btn-sm" title="Edit measure" onclick="openMeasureModal(\'' + escJs(m.id) + '\')">' + sgIc('edit') + '</button><button class="btn btn-danger btn-sm" title="Delete measure" onclick="deleteMeasureRow(\'' + escJs(m.id) + '\')">' + sgIc('trash') + '</button>' : '') + '</span></div>';
            }).join('')
          + '<div class="sgp-ms sgp-ms-t"><span>Total</span><span class="sgp-mx">' + (Math.round(mTotal * 100) / 100) + '</span><span class="sgp-ac"></span></div>'
        : '<div class="sgp-nom">' + sgIc('alert') + ' <span><b>No measures yet.</b> This goal cannot be scored until it has at least one measure.</span></div>')
      + (canEdit ? '<button class="btn btn-secondary btn-sm sgp-add" onclick="openMeasureModal(null,' + ctx + ')">+ Add measure</button>' : '')
      + '<div class="sgp-sec sgp-sec2"><b>Activities</b><span>the work planned for this goal, for reference only, not scored</span></div>';
    html += '<article class="sgp-card is-open"><div class="sgp-ch" onclick="sgpToggle(this)">'
      + '<span class="sgp-dot" style="background:' + SGP_COLORS[i % SGP_COLORS.length] + '"></span>'
      + '<div class="sgp-ct"><h3>' + esc(grp.goal) + '</h3><p>' + esc((ms.length ? ms.length + (ms.length === 1 ? ' measure' : ' measures') + ', max score ' + (Math.round(mTotal * 100) / 100) : 'No measures') + ' \u00B7 ' + grp.rows.length + (grp.rows.length === 1 ? ' activity' : ' activities')) + '</p></div>'
      + '<span class="sgp-w">' + grp.weightage + '%</span>'
      + '<span class="sgp-actions" onclick="event.stopPropagation()">' + (canEdit ? '<button class="btn btn-secondary btn-sm" title="Edit goal" onclick="editGoalGroup(\'' + escJs(r0.year) + '\',\'' + escJs(r0.dept) + '\',\'' + escJs(r0.member) + '\',\'' + escJs(grp.goal) + '\')">' + sgIc('edit') + '</button>'
        + '<button class="btn btn-danger btn-sm" title="Delete goal" onclick="deleteGoalGroup(\'' + escJs(r0.year) + '\',\'' + escJs(r0.dept) + '\',\'' + escJs(r0.member) + '\',\'' + escJs(grp.goal) + '\')">' + sgIc('trash') + '</button>' : '')
      + '</span><span class="sgp-chev">\u203A</span></div>'
      + '<div class="sgp-body">' + mHtml + '<div class="sgp-act is-h"><span>Activity</span><span>Particulars</span><span style="text-align:center" title="How much is expected, as a number. Empty means it cannot be counted.">Target</span><span style="text-align:center" title="The most marks this activity can give">Max marks</span><span></span></div>'
      + grp.rows.map(function (r) {
          return '<div class="sgp-act"><b>' + esc(r.cat) + '</b><span class="sgp-pt">' + esc(r.particulars || '\u2014') + '</span><span class="sgp-tg' + (r.target === '' || r.target == null ? ' is-none' : '') + '">' + (r.target === '' || r.target == null ? '\u2014' : r.target) + '</span><span class="sgp-mx">' + r.maxScore + '</span>'
            + '<span class="sgp-ac">' + (canEdit ? '<button class="btn btn-secondary btn-sm" title="Edit" onclick="openGoalModal(\'' + r.id + '\')">' + sgIc('edit') + '</button><button class="btn btn-danger btn-sm" title="Delete" onclick="deleteGoal(\'' + r.id + '\')">' + sgIc('trash') + '</button>' : '') + '</span></div>';
        }).join('')
      + (canEdit ? '<button class="btn btn-secondary btn-sm sgp-add" onclick="openGoalModal(null,{year:\'' + escJs(r0.year) + '\',dept:\'' + escJs(r0.dept) + '\',member:\'' + escJs(r0.member) + '\',goal:\'' + escJs(grp.goal) + '\',weightage:' + grp.weightage + '})">+ Add activity</button>' : '')
      + '</div></article>';
  });
  listEl.innerHTML = html;
}

// ── Add a SMART Goal with all its activities in one go ──
function sgAgRow(vals) {
  vals = vals || {};
  var host = document.getElementById('ag-acts'); if (!host) return;
  var d = document.createElement('div'); d.className = 'sgp-ag-r';
  d.innerHTML = '<div class="sgp-ag-top"><b class="sgp-ag-n"></b><button type="button" class="hp-x" title="Remove this activity" aria-label="Remove this activity" onclick="sgAgRemoveRow(this)">\u2715</button></div>'
    + '<div class="sgp-ag-g">'
    + '<div class="field"><label>Activity <span class="req">*</span></label><input class="ag-cat" list="cats-list" placeholder="e.g. Data validation" value="' + esc(vals.cat || '') + '" autocomplete="off" oninput="sgErrClear(this)"></div>'
    + '<div class="field"><label>Max score <span class="req">*</span></label><input class="ag-max" type="number" min="0" placeholder="e.g. 10" value="' + esc(vals.max == null ? '' : vals.max) + '" oninput="sgErrClear(this);sgAgSum()"></div>'
    + '<div class="field"><label>Target <span class="opt">(optional)</span></label><input class="ag-target" type="number" min="0" step="any" placeholder="e.g. 10" value="' + esc(vals.target == null ? '' : vals.target) + '" oninput="sgErrClear(this)"></div>'
    + '</div>'
    + '<div class="field"><label>Particulars <span class="opt">(optional)</span></label><textarea class="ag-part" rows="2" placeholder="What exactly is expected for this activity">' + esc(vals.part || '') + '</textarea></div>';
  host.appendChild(d);
  sgAgSum();
}
function sgAgRemoveRow(btn) {
  var host = document.getElementById('ag-acts');
  if (host.children.length <= 1) { sgErr('ag-err', 'A goal needs at least one activity.'); return; }
  btn.closest('.sgp-ag-r').remove();
  sgAgSum();
}
// Numbers the activities and shows how many there are and their total max score.
function sgAgSum() {
  var rows = document.querySelectorAll('#ag-acts .sgp-ag-r'), tot = 0;
  Array.prototype.forEach.call(rows, function (r, i) {
    r.querySelector('.sgp-ag-n').textContent = 'Activity ' + (i + 1);
    var v = parseFloat(r.querySelector('.ag-max').value); if (!isNaN(v)) tot += v;
    r.querySelector('.hp-x').style.visibility = rows.length > 1 ? '' : 'hidden';
  });
  var el = document.getElementById('ag-sum');
  if (el) el.textContent = rows.length + (rows.length === 1 ? ' activity' : ' activities') + ' \u00B7 total max score ' + (Math.round(tot * 100) / 100);
}
// Validation shows inside the popup, next to the buttons, and marks the field that needs fixing.
function sgErr(boxId, msg, field) {
  var box = document.getElementById(boxId);
  if (box) { box.textContent = msg; box.hidden = false; }
  if (field) { field.classList.add('is-bad'); try { field.focus(); } catch (e) {} }
}
function sgErrClear(field) {
  if (field && field.classList) field.classList.remove('is-bad');
  var m = field && field.closest ? field.closest('.modal') : null;
  var box = m && m.querySelector('.sgp-err'); if (box) box.hidden = true;
}
var _agLeft = 100, _ggMax = 100;
function sgAgWt() { sgWtHint('ag-weightage', 'ag-remaining', _agLeft); }
function sgGgWt() { sgWtHint('gg-weightage', 'gg-hint', _ggMax); }
function sgWtHint(inputId, hintId, room) {
  var el = document.getElementById(inputId), hint = document.getElementById(hintId); if (!el || !hint) return;
  var v = parseFloat(el.value), r2 = function (n) { return Math.round(n * 100) / 100; };
  hint.classList.remove('bad');
  if (el.value === '' || isNaN(v)) { hint.textContent = room > 0 ? r2(room) + '% left to allocate' : 'Already at 100%. Reduce another goal first.'; return; }
  if (v > room + 0.0001) { hint.textContent = 'Over by ' + r2(v - room) + '%. Only ' + r2(room) + '% is left.'; hint.classList.add('bad'); return; }
  hint.textContent = r2(room - v) + '% will be left after this goal';
}
// How many tasks are filed under a goal (and, when given, an activity) for one person in one year.
function sgTaskCount(year, dept, member, goal, cat) {
  return DB.tasks.filter(function (t) { return t.year === year && t.dept === dept && t.member === member && t.goal === goal && (cat == null || t.cat === cat); }).length;
}
// When a goal or an activity is renamed, the tasks and review lines that carry the old name follow it,
// so nothing is left pointing at a name that no longer exists.
function sgFollowRename(year, dept, member, oldGoal, newGoal, oldCat, newCat) {
  DB.tasks.forEach(function (t) {
    if (t.year !== year || t.dept !== dept || t.member !== member || t.goal !== oldGoal) return;
    if (oldCat != null && t.cat !== oldCat) return;
    if (newGoal != null) t.goal = newGoal;
    if (newCat != null) t.cat = newCat;
  });
  (DB.reviews || []).forEach(function (r) {
    if (r.year !== year || r.dept !== dept || r.member !== member) return;
    (r.items || []).forEach(function (i) {
      if (i.goal !== oldGoal || (oldCat != null && i.cat !== oldCat)) return;
      if (newGoal != null) i.goal = newGoal;
      if (newCat != null) i.cat = newCat;
    });
    if (newGoal != null && oldCat == null) (r.measures || []).forEach(function (m) { if (m.goal === oldGoal) m.goal = newGoal; });
  });
  // a renamed goal keeps its measures
  if (newGoal != null && oldCat == null) (DB.measures || []).forEach(function (m) {
    if (m.year === year && m.dept === dept && m.member === member && m.goal === oldGoal) m.goal = newGoal;
  });
}
function sgAgLeft(year, dept, member) {
  return Math.round((100 - sgpTotal(sgpGroups(year, dept, member))) * 100) / 100;
}
function openAddGoalModal() {
  var year = document.getElementById('sg-year-filter').value, dept = document.getElementById('sg-dept-filter').value, member = document.getElementById('sg-member-filter').value;
  if (!dept || !member) { toast('Select a person first'); return; }
  if (!canEditGoal({ dept: dept, member: member })) { toast('You can only add goals for yourself, or for your department if you lead it'); return; }
  document.getElementById('ag-context').textContent = member + ' \u00B7 ' + dept + ' \u00B7 ' + academicYearShort(year);
  document.getElementById('ag-goal').value = '';
  document.getElementById('ag-weightage').value = '';
  var left = sgAgLeft(year, dept, member);
  _agLeft = left;
  sgWtHint('ag-weightage', 'ag-remaining', left);
  document.getElementById('ag-err').hidden = true;
  Array.prototype.forEach.call(document.querySelectorAll('#add-goal-modal .is-bad'), function (x) { x.classList.remove('is-bad'); });
  document.getElementById('ag-acts').innerHTML = '';
  sgAgRow();
  var msHost = document.getElementById('ag-ms');
  if (msHost) { msHost.innerHTML = ''; sgAmRow(); }
  openModal('add-goal-modal');
  setTimeout(function () { var g = document.getElementById('ag-goal'); if (g) g.focus(); }, 60);
}
function saveNewGoal() {
  var year = document.getElementById('sg-year-filter').value, dept = document.getElementById('sg-dept-filter').value, member = document.getElementById('sg-member-filter').value;
  var gEl = document.getElementById('ag-goal'), wEl = document.getElementById('ag-weightage');
  var goal = gEl.value.trim();
  var weightage = parseFloat(wEl.value);
  if (!canEditGoal({ dept: dept, member: member })) { sgErr('ag-err', 'You can only add goals for yourself, or for your department if you lead it.'); return; }
  if (!goal) { sgErr('ag-err', 'Enter the goal name.', gEl); return; }
  if (isNaN(weightage) || weightage <= 0) { sgErr('ag-err', 'Enter how much this goal counts, as a percentage.', wEl); return; }
  var left = sgAgLeft(year, dept, member);
  if (weightage > left + 0.0001) { sgErr('ag-err', 'Only ' + left + '% is left. Lower this weightage, or reduce another goal first.', wEl); return; }
  if (sgpGroups(year, dept, member).some(function (g) { return g.goal === goal; })) { sgErr('ag-err', '"' + goal + '" is already one of this person\u2019s goals. Use + Add activity on that goal instead.', gEl); return; }
  var acts = [], badName = null, badMax = null, badTarget = null;
  Array.prototype.forEach.call(document.querySelectorAll('#ag-acts .sgp-ag-r'), function (r) {
    var cEl = r.querySelector('.ag-cat'), mEl = r.querySelector('.ag-max'), tEl = r.querySelector('.ag-target');
    var cat = cEl.value.trim(), mx = parseFloat(mEl.value), part = r.querySelector('.ag-part').value.trim();
    if (!cat && isNaN(mx) && !part) return;          // empty row: ignore
    if (!cat) { if (!badName) badName = cEl; return; }
    if (isNaN(mx)) { if (!badMax) badMax = mEl; return; }
    var tg = tEl ? tEl.value.trim() : '';
    if (tg !== '' && (isNaN(Number(tg)) || Number(tg) < 0)) { if (!badTarget) badTarget = tEl; return; }
    acts.push({ cat: cat, maxScore: mx, particulars: part, target: tg === '' ? '' : Number(tg), el: cEl });
  });
  var seen = {}, dup = null;
  acts.forEach(function (a) { var k = a.cat.toLowerCase(); if (seen[k] && !dup) dup = a; seen[k] = 1; });
  if (dup) { sgErr('ag-err', 'Two activities are both called "' + dup.cat + '". Give each one its own name.', dup.el); return; }
  if (badName) { sgErr('ag-err', 'Give each activity a name.', badName); return; }
  if (badMax) { sgErr('ag-err', 'Give each activity a max score.', badMax); return; }
  if (badTarget) { sgErr('ag-err', 'A target must be a number, 0 or more.', badTarget); return; }
  if (!HAS_MEASURES && acts.some(function (a) { return a.target !== ''; })) { sgErr('ag-err', sgMigrateMsg()); return; }
  if (!acts.length) { sgErr('ag-err', 'Add at least one activity.', document.querySelector('#ag-acts .ag-cat')); return; }
  // the measures: how the goal is scored
  var mss = [], badMName = null, badMMax = null, mSeen = {}, mDup = null;
  Array.prototype.forEach.call(document.querySelectorAll('#ag-ms .sgp-am-r'), function (r) {
    var nEl = r.querySelector('.am-name'), xEl = r.querySelector('.am-max');
    var nm = nEl.value.trim(), mx = parseFloat(xEl.value);
    if (!nm && xEl.value.trim() === '') return;      // empty row: ignore
    if (!nm) { if (!badMName) badMName = nEl; return; }
    if (isNaN(mx) || mx <= 0) { if (!badMMax) badMMax = xEl; return; }
    var k = nm.toLowerCase(); if (mSeen[k] && !mDup) mDup = nEl; mSeen[k] = 1;
    mss.push({ name: nm, maxScore: mx });
  });
  if (badMName) { sgErr('ag-err', 'Give each measure a name.', badMName); return; }
  if (badMMax) { sgErr('ag-err', 'Give each measure a max score above 0.', badMMax); return; }
  if (mDup) { sgErr('ag-err', 'Two measures have the same name. Give each one its own name.', mDup); return; }
  if (!HAS_GOAL_MEASURES) { sgErr('ag-err', sgMigrateMsg('goal')); return; }
  if (!mss.length) { sgErr('ag-err', 'Add at least one measure. The goal is scored on its measures.', document.querySelector('#ag-ms .am-name')); return; }
  if (!DB.settings.goalNames.includes(goal)) DB.settings.goalNames.push(goal);
  acts.forEach(function (a) {
    if (!DB.settings.categories.includes(a.cat)) DB.settings.categories.push(a.cat);
    DB.goals.push({ id: uid(), year: year, dept: dept, member: member, goal: goal, weightage: weightage, description: '', cat: a.cat, particulars: a.particulars, maxScore: a.maxScore, target: a.target });
  });
  if (!DB.measures) DB.measures = [];
  mss.forEach(function (m, k) { DB.measures.push({ id: uid(), year: year, dept: dept, member: member, goal: goal, name: m.name, maxScore: m.maxScore, sort: k + 1 }); });
  save(); populateAllSelects(); closeModal('add-goal-modal'); renderSmartGoals(); renderSidebar(); hpFlashNow('.sgp-meter');
  toast('Goal added');
}

function openGoalModal(id, prefill) {
  // permission gate: editing an existing row, or adding an activity to a group
  if (id) {
    const gExisting = DB.goals.find(x=>x.id===id);
    if (gExisting && !canEditGoal(gExisting)) { toast('You can only edit your own SMART Goals'); return; }
  } else if (prefill && (prefill.dept || prefill.member) && !canEditGoal({ dept: prefill.dept, member: prefill.member })) {
    toast('You can only add activities to your own SMART Goals'); return;
  }
  editingGoalId = id || null;
  document.getElementById('goal-modal-title').textContent = id ? 'Edit activity' : 'Add activity';
  if (id) {
    const g = DB.goals.find(x=>x.id===id);
    if (g) {
      document.getElementById('gf-year').value = g.year;
      document.getElementById('gf-dept').value = g.dept;
      populateGoalMemberDropdown();
      document.getElementById('gf-member').value = g.member;
      document.getElementById('gf-goal').value = g.goal;
      document.getElementById('gf-weightage').value = g.weightage;
      document.getElementById('gf-description').value = g.description || '';
      document.getElementById('gf-cat').value = g.cat;
      document.getElementById('gf-maxscore').value = g.maxScore;
      document.getElementById('gf-target').value = (g.target == null ? '' : g.target);
      document.getElementById('gf-particulars').value = g.particulars || '';
    }
  } else if (prefill) {
    document.getElementById('gf-year').value = prefill.year;
    document.getElementById('gf-dept').value = prefill.dept;
    populateGoalMemberDropdown();
    document.getElementById('gf-member').value = prefill.member;
    document.getElementById('gf-goal').value = prefill.goal;
    document.getElementById('gf-weightage').value = prefill.weightage;
    document.getElementById('gf-description').value = prefill.description || '';
    document.getElementById('gf-cat').value = '';
    document.getElementById('gf-maxscore').value = '';
    document.getElementById('gf-target').value = '';
    document.getElementById('gf-particulars').value = '';
  } else {
    document.getElementById('gf-year').value = currentAcademicYearGuess();
    // A plain member can only create their own goals — prefill (and effectively lock) to self.
    const selfDept = (currentUser.role !== ROLES.ADMIN) ? (currentUser.dept || currentDept || '') : (currentDept || '');
    document.getElementById('gf-dept').value = selfDept;
    populateGoalMemberDropdown();
    document.getElementById('gf-member').value = (currentUser.role !== ROLES.ADMIN) ? currentUser.name : '';
    document.getElementById('gf-goal').value = '';
    document.getElementById('gf-weightage').value = '';
    document.getElementById('gf-description').value = '';
    document.getElementById('gf-cat').value = '';
    document.getElementById('gf-maxscore').value = '';
    document.getElementById('gf-target').value = '';
    document.getElementById('gf-particulars').value = '';
  }
  var _c = document.getElementById('gf-context');
  if (_c) _c.textContent = [document.getElementById('gf-member').value, (document.getElementById('gf-goal').value || '') + (document.getElementById('gf-weightage').value ? ' (' + document.getElementById('gf-weightage').value + '%)' : '')].filter(Boolean).join(' \u00B7 ');
  document.getElementById('gf-err').hidden = true;
  Array.prototype.forEach.call(document.querySelectorAll('#goal-modal .is-bad'), function (x) { x.classList.remove('is-bad'); });
  openModal('goal-modal');
}

function currentAcademicYearGuess() {
  const now = new Date();
  return deriveAcademicYear(MONTHS[now.getMonth()], now.getFullYear());
}

function saveGoal() {
  const year = document.getElementById('gf-year').value;
  const dept = document.getElementById('gf-dept').value;
  const member = document.getElementById('gf-member').value;
  const goal = document.getElementById('gf-goal').value.trim();
  const weightage = parseFloat(document.getElementById('gf-weightage').value);
  const description = document.getElementById('gf-description').value.trim();
  const cat = document.getElementById('gf-cat').value.trim();
  const maxScore = parseFloat(document.getElementById('gf-maxscore').value);
  const particulars = document.getElementById('gf-particulars').value.trim();

  if (!cat) { sgErr('gf-err', 'Give the activity a name.', document.getElementById('gf-cat')); return; }
  if (DB.goals.some(function (x) { return x.id !== editingGoalId && x.year === year && x.dept === dept && x.member === member && x.goal === goal && String(x.cat).trim().toLowerCase() === cat.toLowerCase(); })) { sgErr('gf-err', 'This goal already has an activity called "' + cat + '".', document.getElementById('gf-cat')); return; }
  if (isNaN(maxScore) || maxScore < 0) { sgErr('gf-err', 'Give the activity a max score.', document.getElementById('gf-maxscore')); return; }
  const targetRaw = document.getElementById('gf-target').value.trim();
  if (targetRaw !== '' && (isNaN(Number(targetRaw)) || Number(targetRaw) < 0)) { sgErr('gf-err', 'A target must be a number, 0 or more.', document.getElementById('gf-target')); return; }
  if (targetRaw !== '' && !HAS_MEASURES) { sgErr('gf-err', sgMigrateMsg(), document.getElementById('gf-target')); return; }
  if (!year||!dept||!member||!goal||isNaN(weightage)) { sgErr('gf-err', 'This activity is not linked to a goal. Close this window and try again.'); return; }
  // Permission: you can only add/edit SMART Goals you own (or, for a dept head,
  // in your department; admins may edit anyone's).
  if (!canEditGoal({ dept: dept, member: member })) {
    toast('You can only add or edit your own SMART Goals'); return;
  }
  if (!DB.settings.goalNames.includes(goal)) DB.settings.goalNames.push(goal);
  if (!DB.settings.categories.includes(cat)) DB.settings.categories.push(cat);

  // Success Measures live at SMART Goal level: keep the row's own value when
  // editing, otherwise inherit it from a sibling activity of the same goal.
  const prevRow = editingGoalId ? DB.goals.find(x=>x.id===editingGoalId) : null;
  const sibling = DB.goals.find(x=>x.year===year && x.dept===dept && x.member===member && x.goal===goal && x.successMeasures);
  const successMeasures = (prevRow && prevRow.goal===goal && prevRow.successMeasures) || (sibling && sibling.successMeasures) || (prevRow && prevRow.successMeasures);
  const g = { id: editingGoalId||uid(), year, dept, member, goal, weightage, description, cat, particulars, maxScore, target: targetRaw === '' ? '' : Number(targetRaw) };
  if (successMeasures !== undefined) g.successMeasures = successMeasures;
  if (prevRow && prevRow.goal === goal && prevRow.cat !== cat) sgFollowRename(year, dept, member, goal, null, prevRow.cat, cat);
  if (editingGoalId) { const i=DB.goals.findIndex(x=>x.id===editingGoalId); if(i>-1) DB.goals[i]=g; }
  else DB.goals.push(g);
  save(); populateAllSelects(); closeModal('goal-modal'); renderSmartGoals(); renderSidebar();
  toast(editingGoalId ? 'Activity updated' : 'Activity added');
}

// The extra line in a delete pop-up: tasks that point at what is being deleted, and a goal's last activity.
function sgDeleteNote(row, wholeGoal) {
  if (!row) return '';
  var n = sgTaskCount(row.year, row.dept, row.member, row.goal, wholeGoal ? null : row.cat), note = '';
  if (!wholeGoal && DB.goals.filter(function (x) { return x.year === row.year && x.dept === row.dept && x.member === row.member && x.goal === row.goal; }).length === 1)
    note += ' This is the goal\u2019s last activity, so the goal goes too.';
  if (n) note += ' ' + n + (n === 1 ? ' task' : ' tasks') + ' in the Monthly Plan use' + (n === 1 ? 's' : '') + ' ' + (wholeGoal ? 'it' : 'this activity') + ' and will stay, but no longer belong to ' + (wholeGoal ? 'a goal' : 'it') + '.';
  return note;
}
function deleteGoal(id) {
  const g0 = DB.goals.find(g=>g.id===id);
  if (g0 && !canEditGoal(g0)) { toast('You can only delete your own SMART Goals'); return; }
  sgConfirm('Delete the activity "' + ((g0 && g0.cat) || 'this activity') + '"? This cannot be undone.' + sgDeleteNote(g0, false), {title:'Delete activity', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.goals = DB.goals.filter(g=>g.id!==id);
    save(); populateAllSelects(); renderSmartGoals(); renderSidebar();
    toast('Activity deleted');
  });
}

// ── SMART Goal accordion + goal-level edit/delete ──
function toggleGoalGroup(hdEl) {
  const group = hdEl.closest('.goal-group');
  if (!group) return;
  const list = group.querySelector('.goal-items-list');
  const chev = hdEl.querySelector('.sg-goal-chevron');
  const isOpen = group.classList.toggle('sg-open');
  if (list) list.style.display = isOpen ? '' : 'none';
  if (chev) chev.textContent = isOpen ? '▼' : '▶';
}

let editingGoalGroup = null; // {year, dept, member, goal}
function editGoalGroup(year, dept, member, goal) {
  if (!canEditGoal({ dept: dept, member: member })) { toast('You can only edit your own SMART Goals'); return; }
  const rows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member && g.goal===goal);
  editingGoalGroup = { year, dept, member, goal };
  document.getElementById('gg-goal').value = goal;
  document.getElementById('gg-weightage').value = rows.length ? rows[0].weightage : '';
  document.getElementById('gg-context').textContent = `${member} · ${dept} · ${academicYearShort(year)}`;
  var _others = sgpGroups(year, dept, member).filter(function (g) { return g.goal !== goal; }).reduce(function (t, g) { return t + (parseFloat(g.weightage) || 0); }, 0);
  _ggMax = Math.round((100 - _others) * 100) / 100;
  sgWtHint('gg-weightage', 'gg-hint', _ggMax);
  document.getElementById('gg-err').hidden = true;
  Array.prototype.forEach.call(document.querySelectorAll('#goalgroup-modal .is-bad'), function (x) { x.classList.remove('is-bad'); });
  openModal('goalgroup-modal');
}
function saveGoalGroup() {
  if (!editingGoalGroup) return;
  const { year, dept, member, goal: oldGoal } = editingGoalGroup;
  const newGoal = document.getElementById('gg-goal').value.trim();
  const weightage = parseFloat(document.getElementById('gg-weightage').value);
  if (!newGoal) { sgErr('gg-err', 'Enter the goal name.', document.getElementById('gg-goal')); return; }
  if (isNaN(weightage) || weightage <= 0) { sgErr('gg-err', 'Enter how much this goal counts, as a percentage.', document.getElementById('gg-weightage')); return; }
  var othersTotal = sgpGroups(year, dept, member).filter(function (g) { return g.goal !== oldGoal; }).reduce(function (t, g) { return t + (parseFloat(g.weightage) || 0); }, 0);
  if (othersTotal + weightage > 100.0001) { sgErr('gg-err', 'The goals would add up to ' + (Math.round((othersTotal + weightage) * 100) / 100) + '%. The most this goal can have is ' + (Math.round((100 - othersTotal) * 100) / 100) + '%.', document.getElementById('gg-weightage')); return; }
  if (newGoal !== oldGoal && sgpGroups(year, dept, member).some(function (g) { return g.goal === newGoal; })) { sgErr('gg-err', '"' + newGoal + '" is already one of this person\u2019s goals.', document.getElementById('gg-goal')); return; }
  if (!DB.settings.goalNames.includes(newGoal)) DB.settings.goalNames.push(newGoal);
  DB.goals.forEach(g => {
    if (g.year===year && g.dept===dept && g.member===member && g.goal===oldGoal) {
      g.goal = newGoal; g.weightage = weightage;
    }
  });
  if (newGoal !== oldGoal) sgFollowRename(year, dept, member, oldGoal, newGoal, null, null);
  editingGoalGroup = null;
  save(); populateAllSelects(); closeModal('goalgroup-modal'); renderSmartGoals(); renderSidebar(); hpFlashNow('.sgp-meter');
  toast('Goal updated');
}
function deleteGoalGroup(year, dept, member, goal) {
  if (!canEditGoal({ dept: dept, member: member })) { toast('You can only delete your own SMART Goals'); return; }
  const rows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member && g.goal===goal);
  sgConfirm(`Delete the goal "${goal}" and its ${rows.length} activit${rows.length===1?'y':'ies'}? This cannot be undone.` + sgDeleteNote(rows[0], true), {title:'Delete goal', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.goals = DB.goals.filter(g => !(g.year===year && g.dept===dept && g.member===member && g.goal===goal));
    DB.measures = (DB.measures || []).filter(m => !(m.year===year && m.dept===dept && m.member===member && m.goal===goal));
    save(); populateAllSelects(); renderSmartGoals(); renderSidebar();
    toast('Goal deleted');
  });
}

// ── Measures: how a goal is scored. Each has a name and a max score; the manager fills in what was achieved in the review. ──
let editingMeasure = null;   // { id } when editing, or { year, dept, member, goal } when adding
function openMeasureModal(id, year, dept, member, goal) {
  var m = id ? (DB.measures || []).find(function (x) { return x.id === id; }) : null;
  var ref = m || { year: year, dept: dept, member: member, goal: goal };
  if (!canEditGoal({ dept: ref.dept, member: ref.member })) { toast('You can only change measures on your own SMART Goals'); return; }
  editingMeasure = m ? { id: m.id } : { year: year, dept: dept, member: member, goal: goal };
  document.getElementById('measure-modal-title').textContent = m ? 'Edit measure' : 'Add measure';
  document.getElementById('mf-context').textContent = [ref.member, ref.goal].filter(Boolean).join(' · ');
  document.getElementById('mf-name').value = m ? m.name : '';
  document.getElementById('mf-max').value = m ? m.maxScore : '';
  document.getElementById('mf-err').hidden = true;
  Array.prototype.forEach.call(document.querySelectorAll('#measure-modal .is-bad'), function (x) { x.classList.remove('is-bad'); });
  openModal('measure-modal');
  setTimeout(function () { var n = document.getElementById('mf-name'); if (n) n.focus(); }, 60);
}
function saveMeasureForm() {
  if (!editingMeasure) return;
  var nEl = document.getElementById('mf-name'), xEl = document.getElementById('mf-max');
  var name = nEl.value.trim(), mx = parseFloat(xEl.value);
  var m = editingMeasure.id ? (DB.measures || []).find(function (x) { return x.id === editingMeasure.id; }) : null;
  var ref = m || editingMeasure;
  if (!canEditGoal({ dept: ref.dept, member: ref.member })) { sgErr('mf-err', 'You can only change measures on your own SMART Goals.'); return; }
  if (!HAS_GOAL_MEASURES) { sgErr('mf-err', sgMigrateMsg('goal')); return; }
  if (!name) { sgErr('mf-err', 'Give the measure a name.', nEl); return; }
  if (isNaN(mx) || mx <= 0) { sgErr('mf-err', 'Give the measure a max score above 0.', xEl); return; }
  var siblings = sgMeasuresOf(ref.year, ref.dept, ref.member, ref.goal);
  if (siblings.some(function (x) { return x.id !== (m && m.id) && x.name.trim().toLowerCase() === name.toLowerCase(); })) { sgErr('mf-err', 'This goal already has a measure called "' + name + '".', nEl); return; }
  if (!DB.measures) DB.measures = [];
  if (m) {
    var i = DB.measures.indexOf(m);
    DB.measures[i] = Object.assign({}, m, { name: name, maxScore: mx });
    // reviews where this measure is not filled in yet take the new name and max; filled-in ones keep what they were scored against
    (DB.reviews || []).forEach(function (r) {
      (r.measures || []).forEach(function (rm) { if (rm.measureId === m.id && !sgScoreEntered(rm.achieved)) { rm.name = name; rm.maxScore = mx; } });
    });
  } else {
    var sort = siblings.reduce(function (t, x) { return Math.max(t, x.sort || 0); }, 0) + 1;
    DB.measures.push({ id: uid(), year: ref.year, dept: ref.dept, member: ref.member, goal: ref.goal, name: name, maxScore: mx, sort: sort });
  }
  editingMeasure = null;
  save(); closeModal('measure-modal'); renderSmartGoals();
  toast(m ? 'Measure updated' : 'Measure added');
}
function deleteMeasureRow(id) {
  var m = (DB.measures || []).find(function (x) { return x.id === id; });
  if (!m) return;
  if (!canEditGoal({ dept: m.dept, member: m.member })) { toast('You can only change measures on your own SMART Goals'); return; }
  var used = (DB.reviews || []).filter(function (r) { return (r.measures || []).some(function (rm) { return rm.measureId === id && sgScoreEntered(rm.achieved); }); }).length;
  sgConfirm('Delete the measure "' + m.name + '"? This cannot be undone.' + (used ? ' ' + used + (used === 1 ? ' review has' : ' reviews have') + ' a score for it. Those reviews keep it.' : ''), { title: 'Delete measure', danger: true, okText: 'Delete' }).then(function (ok) {
    if (!ok) return;
    DB.measures = DB.measures.filter(function (x) { return x.id !== id; });
    save(); renderSmartGoals();
    toast('Measure deleted');
  });
}

// Measure rows inside the Add SMART Goal pop-up.
function sgAmRow(vals) {
  vals = vals || {};
  var host = document.getElementById('ag-ms'); if (!host) return;
  var d = document.createElement('div'); d.className = 'sgp-am-r';
  d.innerHTML = '<div class="field"><label>Measure <span class="req">*</span></label><input class="am-name" placeholder="e.g. Reports approved" value="' + esc(vals.name || '') + '" autocomplete="off" oninput="sgErrClear(this)"></div>'
    + '<div class="field"><label>Max score <span class="req">*</span></label><input class="am-max" type="number" min="0" step="any" placeholder="e.g. 10" value="' + esc(vals.max == null ? '' : vals.max) + '" oninput="sgErrClear(this);sgAmSum()"></div>'
    + '<button type="button" class="hp-x" title="Remove this measure" aria-label="Remove this measure" onclick="sgAmRemoveRow(this)">✕</button>';
  host.appendChild(d);
  sgAmSum();
}
function sgAmRemoveRow(btn) {
  var host = document.getElementById('ag-ms');
  if (host.children.length <= 1) { sgErr('ag-err', 'A goal needs at least one measure.'); return; }
  btn.closest('.sgp-am-r').remove();
  sgAmSum();
}
function sgAmSum() {
  var rows = document.querySelectorAll('#ag-ms .sgp-am-r'), tot = 0;
  Array.prototype.forEach.call(rows, function (r) {
    var v = parseFloat(r.querySelector('.am-max').value); if (!isNaN(v)) tot += v;
    r.querySelector('.hp-x').style.visibility = rows.length > 1 ? '' : 'hidden';
  });
  var el = document.getElementById('ag-ms-sum');
  if (el) el.textContent = rows.length + (rows.length === 1 ? ' measure' : ' measures') + ' · total max score ' + (Math.round(tot * 100) / 100);
}

// ── Manager Grade / Comment + review helpers ──
const GRADE_DESC = {
  A: 'No Fatal, No Critical errors, No presentation issues, well reported',
  B: '\u2264 2 fatal or critical errors, presentation issues',
  C: '>2 errors, poor quality'
};
function gradeTitle(g) { return (g && GRADE_DESC[g]) ? (g + ' — ' + GRADE_DESC[g]) : 'Set grade'; }
// Who may set a task's Manager Grade / Manager Comment: admin, the dept head of
// that dept (not their own row), or the member's assigned reporting manager.
// Mirrors canEditMgrScore so manager fields follow the same rule as manager scores.
function canEditMgrTaskFields(t) {
  if (!t) return false;
  if (currentUser.role === ROLES.ADMIN) return true;
  return isBelowMe(t.member, t.dept);
}
// Generic review-summary callout (blank value renders nothing).
function sgReviewNoteHtml(icon, label, val) {
  if (!val || !String(val).trim()) return '';
  return `<p style="font-size:12px;color:var(--text2);margin:0;padding:8px 12px;background:var(--surface2);border-radius:var(--radius);border-left:3px solid var(--brand);overflow-wrap:anywhere;word-break:break-word">${icon} <span style="font-weight:600;color:var(--text)">${esc(label)}</span> - ${esc(val)}</p>`;
}

// ── MONTHLY PLAN ──
// The columns of the Excel download, in order.
const PLAN_EXPORT_COLS = [
  {key:'year', label:'Academic Year', w:125}, {key:'month', label:'Month', w:75}, {key:'week', label:'Week', w:65},
  {key:'dept', label:'Dept', w:90}, {key:'member', label:'Member', w:130}, {key:'goal', label:'SMART Goal', w:140},
  {key:'cat', label:'Activity', w:120}, {key:'action', label:'Action Point', w:230}, {key:'planned', label:'Planned', w:70},
  {key:'plannedItems', label:'Planned Items', w:80}, {key:'est', label:'Est Hrs', w:70}, {key:'tgtDate', label:'Target Date', w:110},
  {key:'compDate', label:'Completed On', w:115}, {key:'actualHrs', label:'Actual Hrs', w:85}, {key:'actualItems', label:'Actual Items', w:90},
  {key:'status', label:'Status', w:120}, {key:'deviation', label:'Reason for delay or change', w:160}, {key:'helpNeeded', label:'Help Needed', w:140}
];

// ══════════ MONTHLY PLAN: people list on the left, task cards on the right ══════════
var mpPerson = '', mpSynced = '', mpOpen = {}, _mpQ = '';
var MP_STATUS = ['Planned', 'In Process', 'Pending', 'Completed', 'On Hold', 'Cancelled'];

function mpFillYearMonth() {
  var y = document.getElementById('mp-year'), m = document.getElementById('mp-month'); if (!y || !m) return;
  var cy = y.value, cm = m.value;
  y.innerHTML = sgYearList().map(function (v) { return '<option value="' + esc(v) + '">' + esc(ayLabel(v)) + '</option>'; }).join('');
  y.value = cy || currentAcademicYear();
  var months = MONTHS.slice(5).concat(MONTHS.slice(0, 5));
  m.innerHTML = months.map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('');
  m.value = cm || MONTHS[new Date().getMonth()];
}
function mpTodayStr() { var t = sgIstTodayYMD(); return t[0] + '-' + String(t[1] + 1).padStart(2, '0') + '-' + String(t[2]).padStart(2, '0'); }
function mpTasksOf(year, month, dept, member) {
  return DB.tasks.filter(function (t) { return t.year === year && t.month === month && t.dept === dept && t.member === member; });
}
function mpSearchPeople(v) { _mpQ = String(v || '').trim().toLowerCase(); renderPlan(); }
function mpPick(name) {
  mpPerson = name; renderPlan(); hpSwap();
  if (window.innerWidth <= 860) { var m = document.getElementById('mp-head'); if (m && m.scrollIntoView) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
function mpDept(name) {
  var el = document.getElementById('mp-dept'); if (!el) return;
  el.value = name; mpPerson = ''; document.getElementById('mp-week').value = '';
  refreshMpDeptScopedDropdowns(); renderPlan();
}
function mpWeek(w) { document.getElementById('mp-week').value = w; renderPlan(); }
function mpToggle(id) { mpOpen[id] = !mpOpen[id]; var c = document.getElementById('row-' + id); if (c) { c.classList.toggle('is-open', !!mpOpen[id]); var m = c.querySelector('.mpt-main'); if (m) m.setAttribute('aria-expanded', mpOpen[id] ? 'true' : 'false'); } }

function renderPlan() {
  var yEl = document.getElementById('mp-year'), mEl = document.getElementById('mp-month'), dEl = document.getElementById('mp-dept');
  if (!yEl || !mEl || !dEl) return;
  mpFillYearMonth();
  var depts = DB.settings.depts || [];
  if (!dEl.value || depts.indexOf(dEl.value) < 0) {
    var _md = currentUser.role !== ROLES.ADMIN ? myDepts() : depts;
    dEl.value = _md.indexOf(currentUser.dept) > -1 ? currentUser.dept : (_md[0] || '');
    refreshMpDeptScopedDropdowns();
  }
  // A non-admin sees only their own department(s): a plain label for one, a short dropdown for more.
  var _mb = dEl.value; hpDeptLock(dEl, 'mp-dept-static');
  if (dEl.value !== _mb) { mpPerson = ''; refreshMpDeptScopedDropdowns(); }
  var year = yEl.value, month = mEl.value, dept = dEl.value;

  var people = membersInDept(dept).slice().sort(function (x, y) { return x.name.localeCompare(y.name); });
  // somebody opened a person from elsewhere (it sets the hidden member box): follow it
  var memEl = document.getElementById('mp-member');
  if (memEl && memEl.value && memEl.value !== mpSynced) mpPerson = memEl.value;
  if (!mpPerson || !people.some(function (p) { return p.name === mpPerson; })) {
    mpPerson = people.some(function (p) { return p.name === currentUser.name; }) ? currentUser.name : (people[0] ? people[0].name : '');
  }
  if (memEl) { memEl.value = [].some.call(memEl.options, function (o) { return o.value === mpPerson; }) ? mpPerson : ''; mpSynced = memEl.value; }

  // people list
  var cnt = document.getElementById('mpp-count'), list = document.getElementById('mpp-list');
  var shown = people.filter(function (m) { return !_mpQ || (m.name + ' ' + (m.email || '')).toLowerCase().indexOf(_mpQ) > -1; });
  var withPlan = people.filter(function (m) { return mpTasksOf(year, month, dept, m.name).length; }).length;
  if (cnt) cnt.textContent = people.length + (people.length === 1 ? ' person' : ' people') + ' \u00B7 ' + withPlan + ' with a plan';
  if (list) list.innerHTML = shown.map(function (m) {
    var ts = mpTasksOf(year, month, dept, m.name).filter(function (t) { return t.status !== 'Cancelled'; });
    var done = ts.filter(function (t) { return t.status === 'Completed'; }).length;
    var cls = !ts.length ? 'none' : (done === ts.length ? 'ok' : 'part');
    return '<button type="button" class="sgp-person' + (m.name === mpPerson ? ' is-sel' : '') + '" onclick="mpPick(\'' + escJs(m.name) + '\')">'
      + '<span class="hp-av">' + esc(hpInitials(m.name)) + '</span>'
      + '<span class="sgp-pm"><span class="sgp-pn">' + esc(m.name) + '</span><span class="sgp-ps">' + ts.length + (ts.length === 1 ? ' task' : ' tasks') + '</span></span>'
      + '<span class="sgp-chip ' + cls + '">' + (ts.length ? done + '/' + ts.length : 'No plan') + '</span></button>';
  }).join('') || '<div class="hp-empty"><b>' + (_mpQ ? 'No match' : 'No people') + '</b>' + (_mpQ ? 'Try a different name.' : 'No active employees in this department.') + '</div>';
  sgCenter(list);

  renderMpMain(year, month, dept);
}

function renderMpMain(year, month, dept) {
  var head = document.getElementById('mp-head'), listEl = document.getElementById('plan-list'), tools = document.getElementById('mp-tools');
  if (!dept || !mpPerson) {
    tools.hidden = true; head.innerHTML = '';
    listEl.innerHTML = '<div class="hp-empty" style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:48px 16px"><b>' + (DB.settings.depts.length ? 'No people to show' : 'No departments yet') + '</b>' + (DB.settings.depts.length ? 'There are no active people in this department.' : 'An admin adds departments in Settings, then their plans appear here.') + '</div>';
    return;
  }
  tools.hidden = false;
  var member = mpPerson, week = document.getElementById('mp-week').value;
  var status = document.getElementById('mp-status').value, q = (document.getElementById('mp-search').value || '').trim().toLowerCase();
  var all = mpTasksOf(year, month, dept, member);
  var canAdd = canEditTask({ dept: dept, member: member });
  var rec = memberRecordByName(member, dept) || {};

  // summary
  var live = all.filter(function (t) { return t.status !== 'Cancelled'; });
  var done = live.filter(function (t) { return t.status === 'Completed'; }).length;
  var late = all.filter(isTaskOverdue).length;
  var est = all.reduce(function (a, t) { return a + (parseFloat(t.est) || 0); }, 0), act = all.reduce(function (a, t) { return a + (parseFloat(t.actualHrs) || 0); }, 0);
  var r2 = function (v) { v = Math.round(v * 100) / 100; return v; };
  var pct = live.length ? Math.round(done / live.length * 100) : 0;
  head.innerHTML = '<div class="sgp-head"><div class="hp-av">' + esc(hpInitials(member)) + '</div>'
    + '<div class="sgp-hn"><h2>' + esc(member) + '</h2><p>' + esc(dept) + ' \u00B7 ' + esc(month) + ' ' + esc(monthYearLabel(year, month).replace(month, '').trim()) + (rec.managerName ? ' \u00B7 Reports to ' + esc(rec.managerName) : '') + '</p></div>'
    + '<div class="sgp-ha"><button class="btn btn-secondary" onclick="exportPlanExcel()" title="Download this view as Excel">Excel</button>'
    + (canAdd ? '<button class="btn btn-primary" onclick="openAddTask()">+ Add task</button>' : '') + '</div></div>'
    + '<div class="mp-tiles">'
    + '<div class="mp-tile"><span>Tasks' + hpTip(HP_TIPS.mpTasks) + '</span><b>' + all.length + '</b><em>' + (all.length - live.length ? (all.length - live.length) + ' cancelled' : 'this month') + '</em></div>'
    + '<div class="mp-tile"><span>Completed' + hpTip(HP_TIPS.mpDone) + '</span><b>' + done + '</b><em>' + pct + '% of ' + live.length + '</em><div class="mp-prog"><i style="width:' + pct + '%"></i></div></div>'
    + '<div class="mp-tile' + (late ? ' is-late' : '') + '"><span>Overdue' + hpTip(HP_TIPS.mpLate) + '</span><b>' + late + '</b><em>past target, not done</em></div>'
    + '<div class="mp-tile"><span>Hours' + hpTip(HP_TIPS.mpHours) + '</span><b>' + r2(act) + ' / ' + r2(est) + '</b><em>actual / estimated</em></div></div>';

  // weeks
  document.getElementById('mp-weeks').innerHTML = '<button type="button" class="mp-wk' + (!week ? ' is-sel' : '') + '" onclick="mpWeek(\'\')">All weeks<i>' + all.length + '</i></button>'
    + WEEKS.map(function (w) {
      var n = all.filter(function (t) { return t.week === w; }).length;
      return '<button type="button" class="mp-wk' + (week === w ? ' is-sel' : '') + '" onclick="mpWeek(\'' + w + '\')">' + w + '<i>' + n + '</i></button>';
    }).join('');

  // tasks
  var tasks = all.slice();
  if (week) tasks = tasks.filter(function (t) { return t.week === week; });
  if (status) tasks = tasks.filter(function (t) { return t.status === status; });
  if (q) tasks = tasks.filter(function (t) { return (t.action || '').toLowerCase().indexOf(q) > -1 || (t.subcat || '').toLowerCase().indexOf(q) > -1 || (t.cat || '').toLowerCase().indexOf(q) > -1 || (t.goal || '').toLowerCase().indexOf(q) > -1; });
  tasks.sort(function (a, b) {
    var wa = WEEKS.indexOf(a.week), wb = WEEKS.indexOf(b.week);
    if (wa !== wb) return wa - wb;
    // soonest target date first, then the order they were added
    var da = a.tgtDate || '9999', db = b.tgtDate || '9999';
    if (da !== db) return da < db ? -1 : 1;
    var ca = a.createdAt || '', cb = b.createdAt || '';
    return ca === cb ? 0 : (ca < cb ? -1 : 1);
  });
  if (!tasks.length) {
    listEl.innerHTML = '<div class="hp-empty" style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:40px 16px;margin-top:14px"><b>' + (all.length ? 'No tasks match' : 'No tasks planned') + '</b>' + (all.length ? 'Change the week, status or search.' : (canAdd ? 'Plan ' + esc(month) + ' by adding the tasks you will do. Each task is linked to one of your goals, so set your goals first if you have not.<br><button type="button" class="btn btn-primary" style="margin-top:16px" onclick="openAddTask()">+ Add the first task</button>' : 'Nothing has been planned for ' + esc(month) + ' yet.')) + '</div>';
    return;
  }
  var html = '', lastWeek = null;
  tasks.forEach(function (t) {
    if (t.week !== lastWeek) {
      lastWeek = t.week;
      var wn = tasks.filter(function (x) { return x.week === t.week; }).length;
      html += '<div class="mp-wh">' + esc(t.week || 'No week') + '<span>' + wn + (wn === 1 ? ' task' : ' tasks') + '</span></div>';
    }
    html += mpCard(t);
  });
  listEl.innerHTML = html;
  if (hpFlashId) { var _fc = document.getElementById('row-' + hpFlashId); if (_fc) _fc.classList.add('hp-flash'); hpFlashId = null; }
}

function mpLateText(t) {
  var n = sgDaysLate(t.tgtDate, mpTodayStr());
  return !n || n < 1 ? 'today' : n + (n === 1 ? ' day' : ' days');
}
function mpMetaHtml(t) {
  return '<span class="goal-pill ' + goalColor(t.goal) + '">' + esc(t.goal) + '</span>'
    + (t.cat ? '<span>' + esc(t.cat) + '</span>' : '')
    + '<span>Target ' + esc(formatDate(t.tgtDate)) + '</span>'
    + (t.status === 'Completed' && t.compDate ? '<span>Done ' + esc(formatDate(t.compDate)) + '</span>' : '')
    + '<span>' + (t.est || 0) + ' h est</span>'
    + (isTaskOverdue(t) ? '<span class="mpt-lt">Late by ' + mpLateText(t) + '</span>' : '');
}
function mpCard(t) {
  var ed = canEditTask(t), late = isTaskOverdue(t);
  var sc = String(t.status || 'Planned').replace(/\s+/g, '-');
  var id = t.id, isOpen = !!mpOpen[id];
  var meta = mpMetaHtml(t);
  var f = function (label, key, type, val, extra) {
    if (!ed) return '<div><label>' + label + '</label><div class="mpt-ro">' + (val === '' || val == null ? '\u2014' : esc(type === 'date' ? formatDate(val) : val)) + '</div></div>';
    return '<div' + (extra || '') + '><label>' + label + '</label><input data-f="' + key + '" type="' + type + '" value="' + esc(val == null ? '' : val) + '"' + (type === 'number' ? ' min="0" step="0.5"' : '') + ' oninput="mpErrClear(this)"></div>';
  };
  var statusField = ed
    ? '<div><label>Status</label><select data-f="status">' + MP_STATUS.map(function (x) { return '<option' + (t.status === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></div>'
    : '<div><label>Status</label><div class="mpt-ro">' + statusBadge(t.status) + '</div></div>';
  var body = '<h5 class="mpt-h">Status update</h5><div class="mpt-g">' + statusField
    + f('Actual hours', 'actualHrs', 'number', t.actualHrs || 0) + f('Actual items', 'actualItems', 'number', t.actualItems)
    + f('Reason for delay or change', 'deviation', 'text', t.deviation, ' class="w2"') + f('Help needed', 'helpNeeded', 'text', t.helpNeeded, ' class="w2"') + '</div>'
    + (ed ? '<div class="mpt-bar"><button class="btn btn-primary btn-sm" onclick="mpSave(\'' + id + '\')">Save update</button><span class="mpt-err" role="alert" hidden></span><span class="sp"></span>'
        + '<button class="btn btn-secondary btn-sm" onclick="openEditTask(\'' + id + '\')">' + sgIc('edit') + ' Edit task</button>'
        + '<button class="btn btn-danger btn-sm" onclick="deleteTask(\'' + id + '\')">' + sgIc('trash') + ' Delete</button></div>' : '');
  var done = ed && t.status !== 'Completed' && t.status !== 'Cancelled'
    ? '<button type="button" class="mpt-done" onclick="event.stopPropagation();mpDone(\'' + id + '\')">Mark done</button>' : '';
  return '<article class="mpt s-' + sc + (late ? ' is-late' : '') + (isOpen ? ' is-open' : '') + '" id="row-' + id + '">'
    + '<div class="mpt-main" role="button" tabindex="0" aria-expanded="' + (isOpen ? 'true' : 'false') + '" onclick="mpToggle(\'' + id + '\')" onkeydown="if(event.target===this&&(event.key===\'Enter\'||event.key===\' \')){event.preventDefault();mpToggle(\'' + id + '\')}"><div class="mpt-t"><h4>' + esc(t.action) + '</h4><p>' + meta + '</p></div>'
    + statusBadge(t.status) + done + '<span class="mpt-chev">\u203A</span></div>'
    + '<div class="mpt-body">' + body + '</div></article>';
}

function mpErr(card, msg, field) {
  var e = card.querySelector('.mpt-err'); if (e) { e.textContent = msg; e.hidden = false; }
  var el = field ? card.querySelector('[data-f="' + field + '"]') : null;
  if (el) { el.classList.add('is-bad'); try { el.focus(); } catch (x) {} }
}
function mpErrClear(el) {
  if (el && el.classList) el.classList.remove('is-bad');
  var card = el && el.closest ? el.closest('.mpt') : null, e = card && card.querySelector('.mpt-err'); if (e) e.hidden = true;
}
function mpSave(id) {
  var t = DB.tasks.find(function (x) { return x.id === id; }); if (!t) { toast('Task not found'); return; }
  if (!canEditTask(t)) { toast('You can only edit your own plan'); return; }
  var card = document.getElementById('row-' + id); if (!card) return;
  var vals = {};
  card.querySelectorAll('[data-f]').forEach(function (el) { vals[el.dataset.f] = el.value; el.classList.remove('is-bad'); });
  var e0 = card.querySelector('.mpt-err'); if (e0) e0.hidden = true;
  var why = String(vals.deviation || '').trim();
  // a task that is cancelled should say why, so the plan keeps its story
  if (vals.status === 'Cancelled' && !why) { mpErr(card, 'Say why this task was cancelled, in \u201CReason for delay or change\u201D.', 'deviation'); return; }
  Object.keys(vals).forEach(function (k) {
    var v = vals[k];
    if (k === 'actualHrs') t[k] = parseFloat(v) || 0;
    else if (k === 'actualItems') t[k] = v === '' ? '' : (parseFloat(v) || 0);
    else t[k] = v;
  });
  // the completion date follows the status: set the first time it is completed, cleared if it is reopened
  if (t.status === 'Completed') { if (!t.compDate) t.compDate = mpTodayStr(); } else t.compDate = '';
  save(); hpFlashId = id; renderPlan(); toast('Update saved');
}
function mpDone(id) {
  var t = DB.tasks.find(function (x) { return x.id === id; }); if (!t) return;
  if (!canEditTask(t)) { toast('You can only edit your own plan'); return; }
  t.status = 'Completed'; if (!t.compDate) t.compDate = mpTodayStr();
  save(); hpFlashId = id; renderPlan(); toast('Marked as completed');
}
// ── Monthly Plan → Excel export ──
// Downloads exactly what is on screen: the SAME filter pipeline as renderPlan()
// and the SAME visible columns (Actions column excluded), plus the Total row.
// SheetJS is lazy-loaded from CDN only on first export, so it never slows boot.
function planCellValue(t, key) {
  switch (key) {
    case 'year':         return t.year || '';
    case 'month':        return t.month || '';
    case 'week':         return t.week || '';
    case 'dept':         return t.dept || '';
    case 'member':       return t.member || '';
    case 'goal':         return t.goal || '';
    case 'cat':          return t.cat || '';
    case 'subcat':       return t.subcat || '';
    case 'action':       return t.action || '';
    case 'planned':      return t.planned || '';
    case 'plannedItems': return (t.plannedItems === '' || t.plannedItems == null) ? '' : Number(t.plannedItems);
    case 'est':          return Number(t.est || 0);
    case 'tgtDate':      return t.tgtDate ? formatDate(t.tgtDate) : '';
    case 'compDate':     return t.compDate ? formatDate(t.compDate) : '';
    case 'actualHrs':    return Number(t.actualHrs || 0);
    case 'actualItems':  return (t.actualItems === '' || t.actualItems == null) ? '' : Number(t.actualItems);
    case 'status':       return t.status || '';
    case 'deviation':    return t.deviation || '';
    case 'helpNeeded':   return t.helpNeeded || '';
    case 'managerGrade': return t.managerGrade || '';
    case 'managerComment': return t.managerComment || '';
    default: return '';
  }
}

// Read-only mirror of renderPlan()'s filtering/sorting. Returns the task array
// without touching the DOM, so export and on-screen table always match.
function currentPlanTasks() {
  const year   = document.getElementById('mp-year').value;
  const month  = document.getElementById('mp-month').value;
  const week   = document.getElementById('mp-week').value;
  const dept   = document.getElementById('mp-dept').value;
  const goal   = document.getElementById('mp-goal').value;
  const member = document.getElementById('mp-member').value;
  const status = document.getElementById('mp-status').value;
  const search = (document.getElementById('mp-search').value || '').toLowerCase();
  if (!year || !month || !dept) return { tasks: [], year, month, week, dept };
  let tasks = DB.tasks.filter(t => t.year === year && t.month === month && t.dept === dept);
  if (week)   tasks = tasks.filter(t => t.week === week);
  if (goal)   tasks = tasks.filter(t => t.goal === goal);
  if (member) tasks = tasks.filter(t => t.member === member);
  if (status) tasks = tasks.filter(t => t.status === status);
  if (search) tasks = tasks.filter(t => t.action.toLowerCase().includes(search) || (t.subcat||'').toLowerCase().includes(search) || (t.cat||'').toLowerCase().includes(search));
  tasks.sort((a,b) => {
    const wa = WEEKS.indexOf(a.week), wb = WEEKS.indexOf(b.week);
    if (wa !== wb) return wa - wb;
    const ca = a.createdAt || '', cb = b.createdAt || '';
    if (ca !== cb) return ca < cb ? 1 : -1;
    return 0;
  });
  return { tasks, year, month, week, dept };
}

// Lazy-load SheetJS (only fetched the first time someone exports).
let _xlsxLoading = null;
function ensureXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (_xlsxLoading) return _xlsxLoading;
  _xlsxLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('Excel library did not initialise'));
    s.onerror = () => reject(new Error('Could not load the Excel library (check your connection)'));
    document.head.appendChild(s);
  });
  return _xlsxLoading;
}

async function exportPlanExcel() {
  const { tasks, year, month, week, dept } = currentPlanTasks();
  if (!year || !month || !dept) { toast('Select Academic Year, Month and Department first'); return; }
  if (!tasks.length) { toast('No tasks to export for this selection'); return; }

  // Columns exactly as shown on screen, minus the Actions column.
  const cols = PLAN_EXPORT_COLS;

  let XLSX;
  try { XLSX = await ensureXLSX(); }
  catch (e) { toast(e.message || 'Could not load Excel library'); return; }

  const header = cols.map(c => c.label);
  const rows   = tasks.map(t => cols.map(c => planCellValue(t, c.key)));

  // Total row — mirrors the on-screen Total row (sums these four numeric columns).
  const sumKeys = ['plannedItems','est','actualHrs','actualItems'];
  const totals = {}; sumKeys.forEach(k => totals[k] = tasks.reduce((a,t) => a + (parseFloat(t[k])||0), 0));
  const round2 = v => Math.round(v*100)/100;
  const labelIdx = cols.findIndex(c => !sumKeys.includes(c.key));
  const totalRow = cols.map((c,i) => {
    if (sumKeys.includes(c.key)) return round2(totals[c.key]);
    if (i === labelIdx) return 'Total';
    return '';
  });

  const aoa = [header, ...rows, totalRow];
  const ws  = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = cols.map(c => ({ wpx: Math.max(60, c.w || 100) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monthly Plan');

  const safe = s => String(s || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const parts = ['Monthly-Plan', safe(dept), safe(month), safe(year), week ? safe(week) : 'All-Weeks'];
  const fname = parts.filter(Boolean).join('_') + '.xlsx';
  XLSX.writeFile(wb, fname);
  toast('Excel downloaded');
}

// Set a select only when it has that option (a stale filter value must not blank the field).
function sgPickOption(id, val) {
  const el = document.getElementById(id);
  if (!el || !val || ![...el.options].some(o => o.value === val)) return false;
  el.value = val;
  return true;
}

// Add Task starts from what the Monthly Plan is showing: its Academic Year, Month and
// Week (and Member / SMART Goal when one is picked), so a task added while Week 2 is
// selected is a Week 2 task. A filter left on "All…" falls back to today.
function mpTaskCtx() {
  var v = function (id) { return (document.getElementById(id) || {}).value || ''; };
  var el = document.getElementById('tf-context');
  if (el) el.textContent = [v('tf-member'), v('tf-dept'), v('tf-month') + ' ' + academicYearShort(v('tf-year'))].filter(Boolean).join(' \u00B7 ');
}
function openAddTask() {
  editingTaskId=null;
  document.getElementById('task-modal-title').textContent='Add task';
  const mp = id => (document.getElementById(id) || {}).value || '';
  const now = new Date(), thisMonth = MONTHS[now.getMonth()];
  if (!sgPickOption('tf-year', mp('mp-year'))) document.getElementById('tf-year').value = currentAcademicYearGuess();
  if (!sgPickOption('tf-month', mp('mp-month'))) document.getElementById('tf-month').value = thisMonth;
  if (!sgPickOption('tf-week', mp('mp-week'))) {
    // no week picked: this week when planning the current month, otherwise Week 1
    document.getElementById('tf-week').value = document.getElementById('tf-month').value === thisMonth
      ? 'Week ' + Math.min(5, Math.ceil(now.getDate()/7)) : 'Week 1';
  }
  document.getElementById('tf-action').value='';
  document.getElementById('tf-planneditems').value='';
  document.getElementById('tf-est').value='';
  document.getElementById('tf-planned').value='Yes';
  document.getElementById('tf-tgtdate').value='';
  const deptEl = document.getElementById('tf-dept');
  deptEl.value = mp('mp-dept') || ((currentUser.role !== ROLES.ADMIN) ? (currentUser.dept || currentDept || '') : (currentDept || ''));
  populateTaskMemberDropdown();
  document.getElementById('tf-member').value = '';
  if (!sgPickOption('tf-member', mp('mp-member')) && currentUser.role !== ROLES.ADMIN) sgPickOption('tf-member', currentUser.name);
  document.getElementById('tf-goal').value = '';
  populateTaskGoalDropdown();
  if (sgPickOption('tf-goal', mp('mp-goal'))) populateCatDropdown();
  mpTaskCtx();
  sgTfReset();
  openModal('task-modal');
}

function openEditTask(id) {
  const t=DB.tasks.find(x=>x.id===id); if(!t) return;
  if(!canEditTask(t)){toast('You can only edit your own plan');return;}
  editingTaskId=id;
  document.getElementById('task-modal-title').textContent='Edit task';
  document.getElementById('tf-year').value=t.year;
  document.getElementById('tf-month').value=t.month;
  document.getElementById('tf-week').value=t.week;
  document.getElementById('tf-dept').value=t.dept||'';
  populateTaskMemberDropdown();
  document.getElementById('tf-member').value=t.member||'';
  populateTaskGoalDropdown();
  document.getElementById('tf-goal').value=t.goal;
  populateCatDropdown();
  document.getElementById('tf-cat').value=t.cat||'';
  document.getElementById('tf-action').value=t.action;
  document.getElementById('tf-planned').value=t.planned;
  document.getElementById('tf-planneditems').value=t.plannedItems===''||t.plannedItems==null?'':t.plannedItems;
  document.getElementById('tf-est').value=t.est||'';
  document.getElementById('tf-tgtdate').value=t.tgtDate||'';
  mpTaskCtx();
  sgTfReset();
  openModal('task-modal');
}

// The first and last day of the month being planned, as yyyy-mm-dd.
function sgMonthRange(year, month) {
  var yrs = String(year || '').match(/\d{4}/g), i = MONTHS.indexOf(month);
  if (!yrs || yrs.length < 2 || i < 0) return null;
  var y = i >= 5 ? +yrs[0] : +yrs[1], pad = function (n) { return String(n).padStart(2, '0'); };
  return { min: y + '-' + pad(i + 1) + '-01', max: y + '-' + pad(i + 1) + '-' + pad(new Date(y, i + 1, 0).getDate()), y: y };
}
function sgTfRange() {
  var el = document.getElementById('tf-tgtdate'), hint = document.getElementById('tf-date-hint'); if (!el) return;
  var r = sgMonthRange(document.getElementById('tf-year').value, document.getElementById('tf-month').value);
  if (r) { el.min = r.min; el.max = r.max; } else { el.removeAttribute('min'); el.removeAttribute('max'); }
  if (hint) hint.textContent = r ? 'Any day in ' + document.getElementById('tf-month').value + ' ' + r.y : '';
}
// Choosing a date sets the week to match it (days 1 to 7 are Week 1, and so on).
function sgTfDate() {
  var v = document.getElementById('tf-tgtdate').value; if (!v) return;
  var day = parseInt(v.split('-')[2], 10); if (!day) return;
  var wk = document.getElementById('tf-week'), want = 'Week ' + Math.min(5, Math.ceil(day / 7));
  if (wk && Array.prototype.some.call(wk.options, function (o) { return o.value === want; })) wk.value = want;
}
function sgTfReset() {
  sgTfRange();
  var e = document.getElementById('tf-err'); if (e) e.hidden = true;
  Array.prototype.forEach.call(document.querySelectorAll('#task-modal .is-bad'), function (x) { x.classList.remove('is-bad'); });
}
function saveTask() {
  const $ = id => document.getElementById(id);
  const year=$('tf-year').value, month=$('tf-month').value, week=$('tf-week').value, dept=$('tf-dept').value, member=$('tf-member').value;
  const goal=$('tf-goal').value, cat=$('tf-cat').value, action=$('tf-action').value.trim();
  const planned=$('tf-planned').value, est=$('tf-est').value, tgtDate=$('tf-tgtdate').value;
  if (!member) { sgErr('tf-err', 'Choose whose task this is.'); return; }
  if (!action) { sgErr('tf-err', 'Say what will be done.', $('tf-action')); return; }
  if (!goal) { sgErr('tf-err', 'Choose the goal this task belongs to.', $('tf-goal')); return; }
  if (!cat) { sgErr('tf-err', 'Choose the activity this task belongs to.', $('tf-cat')); return; }
  if (!tgtDate) { sgErr('tf-err', 'Choose a target date.', $('tf-tgtdate')); return; }
  const rg = sgMonthRange(year, month), kept = editingTaskId && ((DB.tasks.find(x=>x.id===editingTaskId)||{}).tgtDate === tgtDate);
  if (rg && !kept && (tgtDate < rg.min || tgtDate > rg.max)) { sgErr('tf-err', 'Pick a day in ' + month + ' ' + rg.y + ', the month you are planning.', $('tf-tgtdate')); return; }
  if (est === '' || isNaN(parseFloat(est)) || parseFloat(est) < 0) { sgErr('tf-err', 'Enter your estimate in hours (0 or more).', $('tf-est')); return; }
  if(!year||!month||!week||!dept||!planned){ sgErr('tf-err', 'Something is missing: close this window and try again.'); return; }
  if(!canEditTask({dept:dept, member:member})){ sgErr('tf-err', 'You can only add or edit your own plan.'); return; }
  const existing=editingTaskId?DB.tasks.find(x=>x.id===editingTaskId):null;
  const plannedItemsVal = $('tf-planneditems').value;
  const t={
    id:editingTaskId||uid(), year, month, week, dept, member, goal, cat,
    subcat: existing ? (existing.subcat||'') : '',
    action, planned,
    plannedItems: plannedItemsVal===''?'':parseFloat(plannedItemsVal)||0,
    est:parseFloat(est)||0, tgtDate,
    actualHrs:existing?existing.actualHrs:0,
    actualItems:existing?existing.actualItems:'',
    status:existing?existing.status:'Planned',
    deviation:existing?existing.deviation:'',
    helpNeeded:existing?existing.helpNeeded:'',
    revisedTgtDate:existing?existing.revisedTgtDate:'',
    compDate:existing?existing.compDate:''
  };
  if (existing) { ['managerGrade','managerComment','createdAt'].forEach(function (k) { if (existing[k] !== undefined) t[k] = existing[k]; }); }
  if(editingTaskId){const i=DB.tasks.findIndex(x=>x.id===editingTaskId);if(i>-1) DB.tasks[i]=t;}
  else DB.tasks.push(t);
  const wasEdit = !!editingTaskId;
  save();populateAllSelects();closeModal('task-modal');renderPlan();renderSidebar();
  toast(wasEdit?'Task updated':'Task added');
}

function deleteTask(id) {
  const t0=DB.tasks.find(t=>t.id===id);
  if(t0 && !canEditTask(t0)){toast('You can only delete your own plan');return;}
  sgConfirm('Delete the task "' + ((t0 && t0.action) ? (t0.action.length > 70 ? t0.action.slice(0, 70) + '\u2026' : t0.action) : 'this task') + '"? This cannot be undone.', {title:'Delete task', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.tasks=DB.tasks.filter(t=>t.id!==id);
    save();renderPlan();toast('Task deleted');
  });
}

// ── REVIEWS ──
function onRvDeptChange() { rvPerson = ''; renderReviews(); }

// ══════════ REVIEWS: people list on the left, the month's review on the right ══════════
var rvPerson = '', rvSynced = '', _rvQ = '';

function rvFillYearMonth() {
  var y = document.getElementById('rv-year'), m = document.getElementById('rv-month'); if (!y || !m) return;
  var cy = y.value, cm = m.value;
  y.innerHTML = sgYearList().map(function (v) { return '<option value="' + esc(v) + '">' + esc(ayLabel(v)) + '</option>'; }).join('');
  y.value = cy || currentAcademicYear();
  var months = MONTHS.slice(5).concat(MONTHS.slice(0, 5));
  m.innerHTML = months.map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('');
  m.value = cm || MONTHS[new Date().getMonth()];
}
function rvSearch(v) { _rvQ = String(v || '').trim().toLowerCase(); renderReviews(); }
function rvPick(name) {
  rvPerson = name; renderReviews(); hpSwap();
  if (window.innerWidth <= 860) { var m = document.getElementById('review-list'); if (m && m.scrollIntoView) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
function rvToggle(hd) { var c = hd.closest('.rv-gcard'); if (c) c.classList.toggle('is-open'); }
// The people this user may open a review for (the rest of the rules are in canViewReview).
function rvPeopleList(dept) {
  if (currentUser.role === ROLES.ADMIN) return membersInDept(dept);
  return reviewScopedMemberNames('').map(function (n) { return memberRecordByName(n) || { name: n, dept: '' }; });
}
function rvOf(year, month, p) {
  return DB.reviews.find(function (r) { return r.year === year && r.month === month && r.member === p.name && (!p.dept || r.dept === p.dept) && canViewReview(r); }) || null;
}
// One review's numbers: each SMART Goal's result comes from its measures, times its weightage.
function rvCalc(r) {
  var items = r.items || [], m = sgReviewMath(items, r.measures);
  return { rows: m.rows, total: m.total, exact: m.exact, wTotal: m.wTotal, mgrDone: m.rated, act: m.act,
           memDone: items.some(function (i) { return sgScoreEntered(i.memberScore) || sgPure(i.actual) != null || !!i.quality; }) };
}
// The measures a review shows for one goal: the goal's measures today, plus any measure that was scored in this review and has since been deleted.
// A measure that was scored keeps the name and max it was scored against.
function rvMeasuresFor(r, year, dept, member, goal) {
  var saved = ((r && r.measures) || []).filter(function (m) { return m.goal === goal; });
  var out = sgMeasuresOf(year, dept, member, goal).map(function (m) {
    var s = saved.find(function (x) { return x.measureId === m.id; });
    if (s && sgScoreEntered(s.achieved)) return { measureId: m.id, goal: goal, name: s.name || m.name, maxScore: s.maxScore, achieved: s.achieved };
    return { measureId: m.id, goal: goal, name: m.name, maxScore: m.maxScore, achieved: null };
  });
  saved.forEach(function (s) { if (sgScoreEntered(s.achieved) && !out.some(function (o) { return o.measureId === s.measureId; })) out.push(s); });
  return out;
}
// How the Performance number is worked out, with the person's own figures.
function rvHow(c) {
  var short = 'Each goal is scored on its <b>measures</b>: the achieved added up \u00F7 the max scores added up = the goal\u2019s result. The result \u00D7 the goal\u2019s weightage = its points. Then the goals are added up. Activities are shown for reference and do not change the score.';
  if (!c.mgrDone) return '<div class="rv-how muted"><b>How the score is worked out.</b> ' + short + ' The sums appear here once the manager fills in the measures.</div>';
  var rows = c.rows.map(function (g) {
    return '<tr><td>' + esc(g.grp.goal) + '</td><td class="c">' + (g.hasMeasures ? sgR1(g.mAch) + ' of ' + sgR1(g.mMax) : '<span style="color:var(--text3)">No measures</span>') + '</td><td class="c">' + Math.round(g.share * 100) + '%</td><td class="c">' + g.w + '%</td><td class="c"><b>' + sgR1(g.perf) + '</b></td></tr>';
  }).join('');
  return '<details class="rv-how"><summary>How is this worked out?</summary><div class="rv-howb"><p>' + short + '</p>'
    + '<div class="db-scroll"><table class="db-tbl"><thead><tr><th>Goal</th><th class="c">Achieved</th><th class="c">Result</th><th class="c">Weightage</th><th class="c">Goal points</th></tr></thead><tbody>' + rows
    + '<tr><td><b>Performance</b></td><td></td><td></td><td class="c">' + c.wTotal + '%</td><td class="c"><b>' + c.total + '%</b></td></tr></tbody></table></div></div></details>';
}
function rvStatus(r) {
  if (!r) return { cls: 'none', txt: 'Not started', pill: '' };
  var c = rvCalc(r);
  if (c.mgrDone) return { cls: c.total >= 80 ? 'ok' : (c.total >= 50 ? 'part' : 'over'), txt: c.total + '%', pill: '<span class="rv-st ok">Manager scored</span>' };
  if (c.memDone) return { cls: 'wait', txt: 'Awaiting', pill: '<span class="rv-st wait">Awaiting manager scores</span>' };
  return { cls: 'none', txt: 'Draft', pill: '<span class="rv-st draft">Draft</span>' };
}

function renderReviews() {
  var yEl = document.getElementById('rv-year'), mEl = document.getElementById('rv-month'), dEl = document.getElementById('rv-dept');
  if (!yEl || !mEl || !dEl) return;
  rvFillYearMonth();
  var isAdmin = currentUser.role === ROLES.ADMIN, depts = DB.settings.depts || [];
  var wrap = document.getElementById('rv-dept-wrap'); if (wrap) wrap.style.display = isAdmin ? '' : 'none';
  if (isAdmin && (!dEl.value || depts.indexOf(dEl.value) < 0)) dEl.value = depts[0] || '';
  var year = yEl.value, month = mEl.value, dept = isAdmin ? dEl.value : '';

  var people = rvPeopleList(dept).slice().sort(function (x, y) { return x.name.localeCompare(y.name); });
  var memEl = document.getElementById('rv-member');
  if (memEl && memEl.value && memEl.value !== rvSynced) rvPerson = memEl.value;
  if (!rvPerson || !people.some(function (p) { return p.name === rvPerson; })) {
    rvPerson = people.some(function (p) { return p.name === currentUser.name; }) ? currentUser.name : (people[0] ? people[0].name : '');
  }
  if (memEl) { memEl.value = [].some.call(memEl.options, function (o) { return o.value === rvPerson; }) ? rvPerson : ''; rvSynced = memEl.value; }

  var cnt = document.getElementById('rvp-count'), list = document.getElementById('rvp-list');
  var scored = people.filter(function (p) { var r = rvOf(year, month, p); return r && rvCalc(r).mgrDone; }).length;
  if (cnt) cnt.textContent = people.length + (people.length === 1 ? ' person' : ' people') + ' \u00B7 ' + scored + ' scored';
  var shown = people.filter(function (p) { return !_rvQ || (p.name + ' ' + (p.email || '')).toLowerCase().indexOf(_rvQ) > -1; });
  if (list) list.innerHTML = shown.map(function (p) {
    var st = rvStatus(rvOf(year, month, p));
    return '<button type="button" class="sgp-person' + (p.name === rvPerson ? ' is-sel' : '') + '" onclick="rvPick(\'' + escJs(p.name) + '\')">'
      + '<span class="hp-av">' + esc(hpInitials(p.name)) + '</span>'
      + '<span class="sgp-pm"><span class="sgp-pn">' + esc(p.name) + '</span><span class="sgp-ps">' + esc(p.dept || '') + '</span></span>'
      + '<span class="sgp-chip ' + st.cls + '">' + st.txt + '</span></button>';
  }).join('') || '<div class="hp-empty"><b>' + (_rvQ ? 'No match' : 'No people') + '</b>' + (_rvQ ? 'Try a different name.' : 'No one to review here.') + '</div>';
  sgCenter(list);

  renderRvMain(year, month, people.filter(function (p) { return p.name === rvPerson; })[0]);
}

function renderRvMain(year, month, p) {
  var el = document.getElementById('review-list');
  if (!p) {
    el.innerHTML = '<div class="hp-empty" style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:48px 16px"><b>No one to show</b>' + (DB.settings.depts.length ? 'There are no active people to review here.' : 'An admin adds departments in Settings, then reviews appear here.') + '</div>';
    return;
  }
  var r = rvOf(year, month, p), st = rvStatus(r);
  var head = '<div class="sgp-head"><div class="hp-av">' + esc(hpInitials(p.name)) + '</div>'
    + '<div class="sgp-hn"><h2>' + esc(p.name) + '</h2><p>' + esc(p.dept || '') + ' \u00B7 ' + esc(monthYearLabel(year, month)) + (r && r.reviewer ? ' \u00B7 Reviewer ' + esc(r.reviewer) : '') + (r && r.date ? ' \u00B7 ' + esc(formatDate(r.date)) : '') + '</p></div>'
    + (st.pill ? '<div>' + st.pill + '</div>' : '');
  var canEdit = r ? (canEditMemberScore(r) || canEditMgrScore(r)) : (canEditMemberScore({ member: p.name, dept: p.dept }) || canEditMgrScore({ member: p.name, dept: p.dept }));
  head += '<div class="sgp-ha">'
    + (r && canEdit ? '<button class="btn btn-primary" onclick="openReviewModal(\'' + r.id + '\')">' + sgIc('edit') + ' Edit review</button>' : '')
    + (r && canEditMgrScore(r) ? '<button class="btn btn-danger" onclick="deleteReview(\'' + r.id + '\')">Delete</button>' : '')
    + '</div></div>';

  if (!r) {
    var isSelf = p.name === currentUser.name;
    el.innerHTML = head + '<div class="rv-start"><b>No review for ' + esc(month) + ' yet</b><p>' + (canEdit ? (isSelf ? 'Score your goals for the month and submit your self-review.' : 'Start the review to score ' + esc(p.name) + '\u2019s goals for the month.') : 'It has not been started.') + '</p>'
      + (canEdit ? '<button class="btn btn-primary" onclick="openReviewModal()">' + (isSelf ? 'Submit self-review' : 'Start review') + '</button>' : '') + '</div>';
    return;
  }

  var c = rvCalc(r), canRemark = canEditMemberScore(r) || canEditMgrScore(r), items = r.items || [];
  var col = c.mgrDone ? pctColor(c.total) : 'var(--text3)';
  var html = head + '<div class="rv-score"><div class="rv-big"><b style="color:' + col + '">' + (c.mgrDone ? c.total + '%' : '\u2014') + '</b><span>Performance</span></div><div class="rv-bars">'
    + c.rows.map(function (g) {
      var pc = g.w > 0 ? Math.round(g.perf / g.w * 100) : 0;
      return '<div class="rv-bar-r"><span title="' + esc(g.grp.goal) + '">' + esc(g.grp.goal) + ' \u00B7 ' + g.w + '%</span><div class="rv-bar-t"><i style="width:' + Math.min(pc, 100) + '%;background:' + pctColor(pc) + '"></i></div><b style="color:' + (c.mgrDone ? pctColor(pc) : 'var(--text3)') + '">' + (c.mgrDone ? sgR1(g.perf) : '\u2014') + '</b></div>';
    }).join('') + '</div></div>';

  html += rvHow(c);
  c.rows.forEach(function (g) {
    var grp = g.grp, pc = g.share * 100, a = g.act || { gPts: 0, gMax: 0, gMem: 0 };
    var shown = rvMeasuresFor(r, r.year, r.dept, r.member, grp.goal);
    var mBlock = '<div class="rv-sec"><b>Measures</b><span>the goal is scored on these</span></div>'
      + (shown.length
        ? '<div class="rv-mrow rv-hd"><span>Measure</span><span class="c">Max score</span><span class="c">Achieved</span><span class="c">Result</span></div>'
          + shown.map(function (m) {
              var got = sgMeasureGot(m), mx = parseFloat(m.maxScore) || 0, res = got == null || !(mx > 0) ? null : Math.round(got / mx * 100);
              return '<div class="rv-mrow"><span class="rv-act"><b>' + esc(m.name) + '</b></span><span class="c"><small class="rv-lb">Max score</small>' + m.maxScore + '</span>'
                + '<span class="c" style="font-weight:700"><small class="rv-lb">Achieved</small>' + (got == null ? '\u2014' : sgR1(got)) + '</span>'
                + '<span class="c"><small class="rv-lb">Result</small>' + (res == null ? '\u2014' : '<b style="color:' + pctColor(res) + '">' + res + '%</b>') + '</span></div>';
            }).join('')
          + '<div class="rv-mrow rv-tot"><span>Goal result</span><span class="c"><small class="rv-lb">Max score</small>' + sgR1(g.mMax || shown.reduce(function (t, m) { return t + (parseFloat(m.maxScore) || 0); }, 0)) + '</span><span class="c"><small class="rv-lb">Achieved</small>' + (g.rated ? sgR1(g.mAch) : '\u2014') + '</span><span class="c"><small class="rv-lb">Result</small>' + (c.mgrDone ? Math.round(pc) + '%' : '\u2014') + '</span></div>'
        : '<div class="sgp-nom">' + sgIc('alert') + ' <span><b>No measures.</b> This goal cannot earn points. Add measures to it in the SMART Goals tab.</span></div>')
      + '<div class="rv-sec rv-sec2"><b>Activities</b><span>for reference only, not part of the score</span></div>';
    html += '<article class="rv-gcard"><div class="rv-gh" onclick="rvToggle(this)"><h3>' + esc(grp.goal) + '</h3><span class="rv-wt">Weightage ' + g.w + '%</span>'
      + '<span class="score-badge" style="background:' + pctColor(pc) + '22;color:' + (c.mgrDone ? pctColor(pc) : 'var(--text3)') + '">' + (c.mgrDone ? sgR1(g.perf) + ' of ' + g.w + ' points' : 'Not scored') + '</span>'
      + '<span class="sgp-chev">\u203A</span></div>'
      + '<div class="rv-gbody">' + mBlock + '<div class="rv-row rv-hd"><span>Activity</span><span class="c" title="How much was expected, as a number">Target</span><span class="c" title="How much was really done">Actual</span><span class="c" title="The manager’s rating of how well it was done: A 100%, B 60%, C 20%, D 0">Quality</span><span class="c">Self score</span><span class="c">Points</span></div>'
      + grp.rows.map(function (i) {
          var idx = items.indexOf(i), hasR = !!(i.remark && String(i.remark).trim()), tgt = rvTargetOf(i), act = sgPure(i.actual), pts = sgItemPoints(i);
          var qChip = i.quality ? '<span class="rv-q q-' + esc(i.quality) + '" title="' + esc(QUALITY_WORDS[i.quality] || '') + '">' + esc(i.quality) + '</span>' : '<span style="color:var(--text3)">\u2014</span>';
          return '<div class="rv-row"><span class="rv-act"><b>' + esc(i.cat) + '</b><small>' + esc(i.particulars || '') + '</small>'
            + (hasR || canRemark ? '<span class="rv-rm">' + (hasR ? esc(i.remark) : '<span style="color:var(--text3)">No remark</span>') + (canRemark ? '<button type="button" title="' + (hasR ? 'Edit remark' : 'Add remark') + '" onclick="sgOpenItemRemarkModal(\'' + r.id + '\',' + idx + ')">' + sgIc('edit') + '</button>' : '') + '</span>' : '') + '</span>'
            + '<span class="c"><small class="rv-lb">Target</small>' + (tgt == null ? '\u2014' : tgt) + '</span>'
            + '<span class="c"><small class="rv-lb">Actual</small>' + (tgt == null || act == null ? '\u2014' : act) + '</span>'
            + '<span class="c"><small class="rv-lb">Quality</small>' + qChip + '</span>'
            + '<span class="c"><small class="rv-lb">Self score</small><span class="score-badge ' + scoreClass(i.memberScore, i.maxScore) + '">' + (sgScoreEntered(i.memberScore) ? i.memberScore : '\u2014') + '</span></span>'
            + '<span class="c" style="font-weight:700"><small class="rv-lb">Points</small>' + (pts == null ? '\u2014' : sgR1(pts) + ' / ' + i.maxScore) + '</span></div>';
        }).join('')
      + '<div class="rv-row" style="font-weight:700;background:var(--surface2);border-radius:8px;padding-left:8px;padding-right:8px"><span style="grid-column:1/5">Activities total (reference)</span><span class="c"><small class="rv-lb">Self score</small>' + a.gMem + '</span><span class="c"><small class="rv-lb">Points</small>' + (c.act && c.act.rated ? sgR1(a.gPts) + ' / ' + sgR1(a.gMax) : '\u2014') + '</span></div>'
      + '</div></article>';
  });

  var notes = [sgOverallHtml(r.remarks), sgSheetBLinkHtml(r.sheetBLink), sgReviewNoteHtml(sgIc('help'), 'Help Needed', r.helpNeeded), sgReviewNoteHtml(sgIc('trend'), 'Areas of Improvement', r.areasOfImprovement)].filter(Boolean);
  if (notes.length) html += '<div class="rv-info">' + notes.join('') + '</div>';
  el.innerHTML = html;
  // open the first goal so the page never looks collapsed and empty
  var first = el.querySelector('.rv-gcard'); if (first) first.classList.add('is-open');
}

function openReviewModal(id) {
  editingReviewId = id || null;
  { var _re = document.getElementById('rv-err'); if (_re) _re.hidden = true; }
  ['rf-remarks','rf-sheetb'].forEach(fid => document.getElementById(fid).value = '');
  document.getElementById('review-score-table').innerHTML = '';
  document.getElementById('rf-helpneeded').value = '';
  document.getElementById('rf-areas').value = '';

  const yearEl = document.getElementById('rf-year');
  const monthEl = document.getElementById('rf-month');
  const deptEl = document.getElementById('rf-dept');
  const memberEl = document.getElementById('rf-member');

  if (id) {
    const r = DB.reviews.find(x=>x.id===id);
    if (r) {
      yearEl.value = r.year; monthEl.value = r.month||''; deptEl.value = r.dept;
      populateReviewMemberDropdown(); memberEl.value = r.member;
      document.getElementById('rf-remarks').value = r.remarks||'';
      document.getElementById('rf-sheetb').value = r.sheetBLink||'';
      document.getElementById('rf-helpneeded').value = r.helpNeeded||'';
      document.getElementById('rf-areas').value = r.areasOfImprovement||'';
    }
  } else if (currentUser.role === ROLES.MEMBER) {
    yearEl.value = currentAcademicYearGuess();
    monthEl.value = MONTHS[new Date().getMonth()];
    deptEl.value = currentUser.dept || '';
    populateReviewMemberDropdown();
    memberEl.value = currentUser.name;
  } else {
    yearEl.value = currentAcademicYearGuess();
    monthEl.value = MONTHS[new Date().getMonth()];
    deptEl.value = currentDept || currentUser.dept || '';
    populateReviewMemberDropdown();
    memberEl.value = '';
  }

  if (!id) {
    var _p = (typeof rvPerson === 'string' && rvPerson) ? (memberRecordByName(rvPerson) || null) : null;
    if (_p) {
      yearEl.value = document.getElementById('rv-year').value; monthEl.value = document.getElementById('rv-month').value;
      deptEl.value = _p.dept; populateReviewMemberDropdown(); memberEl.value = _p.name;
    }
  }
  var _isSelf = currentUser.role !== ROLES.ADMIN && memberEl.value === currentUser.name;
  document.getElementById('rv-modal-title').textContent = id ? 'Edit review' : (_isSelf ? 'Self-review' : 'New review');
  document.getElementById('rf-context').textContent = [memberEl.value, deptEl.value, (monthEl.value || '') + ' ' + academicYearShort(yearEl.value)].filter(Boolean).join(' \u00B7 ');
  // lock member field for member role
  const lockMember = currentUser.role !== ROLES.ADMIN && memberEl.value === currentUser.name;
  memberEl.disabled = lockMember;
  deptEl.disabled = lockMember;

  openModal('review-modal');
  loadGoalsForReview();
}

function loadGoalsForReview() {
  const year = document.getElementById('rf-year').value;
  const dept = document.getElementById('rf-dept').value;
  const member = document.getElementById('rf-member').value;
  const host = document.getElementById('review-score-table');
  if (!year || !dept || !member) { host.innerHTML = ''; return; }

  let goalRows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member);
  if (!goalRows.length) {
    host.innerHTML = `<div class="hp-empty" style="margin-top:14px;border:1px dashed var(--border2);border-radius:12px"><b>No SMART Goals yet</b>${esc(member)} has no goals for ${esc(academicYearShort(year))}. Add goals in the SMART Goals tab first.<br><button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" onclick="closeModal('review-modal');showPage('smart-goals')">Go to SMART Goals</button></div>`;
    document.getElementById('rv-live').innerHTML = '';
    return;
  }
  const existing = editingReviewId ? DB.reviews.find(x=>x.id===editingReviewId) : null;
  // The person fills in Actual and Self score. The manager (or an admin) rates the quality.
  const _scopeRef = { member: member, dept: dept };
  const canMem = canEditMemberScore(_scopeRef), canMgr = canEditMgrScore(_scopeRef);
  const memberDisabled = canMem ? '' : 'disabled';
  const actualDisabled = (canMem || canMgr) ? '' : 'disabled';
  const qualityDisabled = canMgr ? '' : 'disabled';
  const achDisabled = canMgr ? '' : 'disabled';

  let html = '';
  groupByGoal(goalRows).forEach(grp => {
    const ms = rvMeasuresFor(existing, year, dept, member, grp.goal);
    html += `<div class="rv-mg"><div class="rv-mgh">${esc(grp.goal)} <span>Weightage ${grp.weightage}%</span></div>
      <div class="rv-sec" style="padding:10px 14px 0"><b>Measures</b><span>${canMgr ? 'fill in what was achieved; the goal is scored on these' : 'the manager fills these in; the goal is scored on them'}</span></div>`;
    if (ms.length) {
      html += `<div class="rv-mrow rv-hd" style="padding:8px 14px 0"><span>Measure</span><span class="c">Max score</span><span class="c">Achieved</span><span class="c">Result</span></div>`;
      ms.forEach(m => {
        html += `<div class="rv-mrow review-measure-row" data-mid="${esc(m.measureId)}" data-goal="${esc(grp.goal)}" data-name="${esc(m.name)}" data-max="${m.maxScore}">
          <span class="rv-act"><b>${esc(m.name)}</b></span>
          <span class="c rv-t"><small class="rv-lb">Max score</small>${m.maxScore}</span>
          <label class="rv-f"><small>Achieved</small><input type="number" min="0" max="${m.maxScore}" step="any" class="m-ach" value="${sgScoreEntered(m.achieved) ? m.achieved : ''}" ${achDisabled} oninput="sgErrClear(this);rvPreview()"></label>
          <span class="c rv-pt"><small class="rv-lb">Result</small><b class="m-res">—</b></span>
        </div>`;
      });
    } else {
      html += `<div class="sgp-nom" style="margin:8px 14px 0">${sgIc('alert')} <span><b>No measures.</b> This goal cannot earn points until measures are added to it in the SMART Goals tab.</span></div>`;
    }
    html += `<div class="rv-sec rv-sec2" style="padding:12px 14px 0"><b>Activities</b><span>for reference only, not part of the score</span></div>
      <div class="rv-row rv-hd" style="padding:8px 14px 0"><span>Activity</span><span class="c" title="How much was expected, as a number">Target</span><span class="c" title="How much was really done">Actual</span><span class="c" title="The manager’s rating of how well it was done: A 100%, B 60%, C 20%, D 0">Quality</span><span class="c">Self score</span><span class="c">Points</span></div>`;
    grp.rows.forEach(g => {
      const ex = existing?.items?.find(i => i.goalItemId === g.id) || null;
      const maxVal = (ex && typeof ex.maxScore !== 'undefined') ? ex.maxScore : g.maxScore;
      // a line that was already rated keeps the target it was rated against; otherwise the goal's current target
      const tgt = (ex && ex.quality && sgPure(ex.target) != null) ? sgPure(ex.target) : sgPure(g.target);
      const act = ex ? sgPure(ex.actual) : null;
      const q = (ex && ex.quality) || '';
      html += `<div class="rv-row review-score-row" data-goal-id="${g.id}" data-goal-name="${esc(g.goal)}" data-weightage="${g.weightage}" data-max="${maxVal}" data-target="${tgt == null ? '' : tgt}" data-legacy="${(ex && sgScoreEntered(ex.mgrScore)) ? ex.mgrScore : ''}">
        <span class="rv-act"><b>${esc(g.cat)}</b><small>${esc(g.particulars||'')}</small></span>
        <span class="c rv-t"><small class="rv-lb">Target</small>${tgt == null ? '\u2014' : tgt}</span>
        ${tgt == null ? '<span class="c rv-t"><small class="rv-lb">Actual</small>\u2014</span>' : `<label class="rv-f"><small>Actual</small><input type="number" min="0" step="any" class="item-actual" value="${act == null ? '' : act}" ${actualDisabled} oninput="sgErrClear(this);rvPreview()"></label>`}
        <div class="rv-f"><small>Quality</small><span class="rv-qs" role="group" aria-label="Quality rating" data-q="${q}">${['A','B','C','D'].map(l => `<button type="button" class="rv-qb${q === l ? ' on' : ''}" aria-pressed="${q === l}" data-v="${l}" title="${esc(QUALITY_WORDS[l])}" ${qualityDisabled} onclick="rvQ(this)">${l}</button>`).join('')}</span></div>
        <label class="rv-f"><small>Self score</small><input type="number" min="0" class="item-memberscore" value="${(ex && sgScoreEntered(ex.memberScore))?ex.memberScore:''}" ${memberDisabled} oninput="rvPreview()"></label>
        <span class="c rv-pt"><small class="rv-lb">Points</small><b class="item-pts">\u2014</b><span class="rv-of"> / ${maxVal}</span></span>
        <label class="rv-f rv-remark"><small>Remark</small><input type="text" class="item-remark" placeholder="Remark (optional)" value="${esc(ex?.remark||'')}"></label>
      </div>`;
    });
    html += `</div>`;
  });
  host.innerHTML = html;
  rvPreview();
}
// Picking a quality letter; clicking the chosen letter again clears it.
function rvQ(btn) {
  if (btn.disabled) return;
  const box = btn.parentNode;
  box.dataset.q = box.dataset.q === btn.dataset.v ? '' : btn.dataset.v;
  Array.prototype.forEach.call(box.querySelectorAll('.rv-qb'), b => { const on = b.dataset.v === box.dataset.q; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  sgErrClear(btn); rvPreview();
}
// Live points and total while filling in: the same maths as the saved review.
function rvPreview() {
  const box = document.getElementById('rv-live'); if (!box) return;
  const items = [];
  document.querySelectorAll('#review-score-table .review-score-row').forEach(row => {
    const ai = row.querySelector('.item-actual');
    const it = { goalItemId: row.dataset.goalId, goal: row.dataset.goalName, weightage: row.dataset.weightage, maxScore: row.dataset.max,
                 target: row.dataset.target, actual: ai ? ai.value : '', quality: row.querySelector('.rv-qs').dataset.q || '',
                 mgrScore: row.dataset.legacy === '' ? null : row.dataset.legacy };
    items.push(it);
    const p = sgItemPoints(it);
    row.querySelector('.item-pts').textContent = p == null ? '\u2014' : sgR1(p);
  });
  if (!items.length) { box.innerHTML = ''; return; }
  const measures = rvFormMeasures();
  document.querySelectorAll('#review-score-table .review-measure-row').forEach(row => {
    const m = measures.find(x => x.measureId === row.dataset.mid && x.goal === row.dataset.goal) || {};
    const got = sgMeasureGot(m), mx = parseFloat(row.dataset.max) || 0;
    row.querySelector('.m-res').textContent = got == null || !(mx > 0) ? '\u2014' : Math.round(got / mx * 100) + '%';
  });
  const m = sgReviewMath(items, measures);
  box.innerHTML = m.rated ? `Performance so far <b>${m.total}%</b><span>from the measures filled in</span>` : `Performance <b>\u2014</b><span>appears once the manager fills in the measures</span>`;
}
// The measures as they are in the review pop-up right now.
function rvFormMeasures() {
  const out = [];
  document.querySelectorAll('#review-score-table .review-measure-row').forEach(row => {
    const v = row.querySelector('.m-ach').value.trim();
    out.push({ measureId: row.dataset.mid, goal: row.dataset.goal, name: row.dataset.name, maxScore: parseFloat(row.dataset.max) || 0,
               achieved: v === '' || isNaN(Number(v)) ? null : Number(v) });
  });
  return out;
}

function saveReview() {
  const year = document.getElementById('rf-year').value;
  const month = document.getElementById('rf-month').value;
  const dept = document.getElementById('rf-dept').value;
  const member = document.getElementById('rf-member').value;
  if (!year||!month||!dept||!member) { sgErr('rv-err', 'Academic year, month, department and person are all needed.'); return; }
  const rows = document.querySelectorAll('.review-score-row');
  if (!rows.length) { sgErr('rv-err', 'This person has no goals yet.'); return; }

  // avoid duplicate review records for the same year/month/dept/member
  let existingId = editingReviewId;
  if (!existingId) {
    const dup = DB.reviews.find(r=>r.year===year && r.month===month && r.dept===dept && r.member===member);
    if (dup) existingId = dup.id;
  }
  const prev = existingId ? DB.reviews.find(x=>x.id===existingId) : null;

  const items = []; let problem = null;
  rows.forEach(row => {
    if (problem) return;
    const gid = row.dataset.goalId;
    const g = DB.goals.find(x=>x.id===gid); if (!g) return;
    const old = (prev && prev.items || []).find(i => i.goalItemId === gid) || {};
    const ai = row.querySelector('.item-actual');
    const actualRaw = ai ? ai.value.trim() : '';
    const quality = row.querySelector('.rv-qs').dataset.q || '';
    const sla = old.sla || '';   // SLA is no longer asked in the review; an answer saved earlier is kept
    const tgt = row.dataset.target;
    if (ai && actualRaw !== '' && (isNaN(Number(actualRaw)) || Number(actualRaw) < 0)) { problem = { el: ai, msg: 'The actual must be a number, 0 or more.' }; return; }
    if (quality && tgt !== '' && actualRaw === '') { problem = { el: ai, msg: 'Enter the actual number for \u201C' + g.cat + '\u201D before rating it.' }; return; }
    if (quality && !HAS_MEASURES) { problem = { el: null, msg: sgMigrateMsg() }; return; }
    const mx = parseFloat(row.dataset.max);
    items.push({
      goalItemId: gid, goal: g.goal, weightage: g.weightage, description: g.description||'', cat: g.cat, particulars: g.particulars,
      maxScore: isNaN(mx) ? g.maxScore : mx,
      target: tgt, actual: actualRaw, quality: quality, sla: sla,
      remark: row.querySelector('.item-remark').value,
      memberScore: sgReadScore(row.querySelector('.item-memberscore').value),
      mgrScore: old.mgrScore === undefined ? null : old.mgrScore     // marks typed the old way are kept
    });
  });
  if (problem) { sgErr('rv-err', problem.msg, problem.el); return; }

  // the measures: what each one achieved (this is what the score comes from)
  document.querySelectorAll('#review-score-table .review-measure-row').forEach(row => {
    if (problem) return;
    const inp = row.querySelector('.m-ach'), v = inp.value.trim(), mx = parseFloat(row.dataset.max) || 0;
    if (v === '') return;
    if (isNaN(Number(v)) || Number(v) < 0) { problem = { el: inp, msg: 'What “' + row.dataset.name + '” achieved must be a number, 0 or more.' }; return; }
    if (Number(v) > mx) { problem = { el: inp, msg: '“' + row.dataset.name + '” can achieve at most ' + mx + '.' }; return; }
    if (!HAS_GOAL_MEASURES && !inp.disabled) { problem = { el: null, msg: sgMigrateMsg('goal') }; return; }
  });
  if (problem) { sgErr('rv-err', problem.msg, problem.el); return; }
  const measures = rvFormMeasures();

  const rec = {
    id: existingId||uid(), year, month, dept, member,
    // The reviewer is whoever rates the work; the date is the day it was saved.
    reviewer: (function () {
      var rated = [].some.call(document.querySelectorAll('#review-score-table .rv-qs'), function (el) { var b = el.querySelector('button'); return el.dataset.q && b && !b.disabled; })
        || [].some.call(document.querySelectorAll('#review-score-table .m-ach'), function (el) { return !el.disabled && el.value.trim() !== ''; });
      return rated ? currentUser.name : ((prev && prev.reviewer) || '');
    })(),
    date: new Date().toISOString().split('T')[0],
    remarks: document.getElementById('rf-remarks').value,
    sheetBLink: (document.getElementById('rf-sheetb').value||'').trim(),
    helpNeeded: (document.getElementById('rf-helpneeded').value||'').trim(),
    areasOfImprovement: (document.getElementById('rf-areas').value||'').trim(),
    measures,
    items
  };
  if (existingId) { const i=DB.reviews.findIndex(x=>x.id===existingId); if(i>-1) DB.reviews[i]=rec; }
  else DB.reviews.push(rec);
  save(); closeModal('review-modal'); renderReviews(); hpFlashNow('.rv-score'); toast('Review saved');
}

// ── Per-item Remark popup (view/add/edit a single row's remark without opening the full Edit modal) ──
// Items are located by their absolute index in the review's items array. This is robust even if the
// backend round-trip does not preserve a per-item id, and the index maps to the same in-memory object
// regardless of how rows are grouped for display.
let sgRemarkTarget = null;
function sgOpenItemRemarkModal(reviewId, itemIndex) {
  const r = DB.reviews.find(x => x.id === reviewId);
  if (!r) return;
  const item = (r.items || [])[itemIndex];
  if (!item) return;
  const editable = canEditMemberScore(r) || canEditMgrScore(r);
  sgRemarkTarget = { reviewId, itemIndex, editable };

  document.getElementById('ir-context').textContent = [item.cat, item.particulars].filter(Boolean).join(' — ');
  const ta = document.getElementById('ir-remark-text');
  ta.value = item.remark || '';
  ta.disabled = !editable;
  document.getElementById('ir-save-btn').style.display = editable ? '' : 'none';
  document.getElementById('item-remark-modal-title').textContent = editable ? (item.remark ? 'Edit Remark' : 'Add Remark') : 'View Remark';
  openModal('item-remark-modal');
}
function sgSaveItemRemark() {
  if (!sgRemarkTarget || !sgRemarkTarget.editable) return;
  const { reviewId, itemIndex } = sgRemarkTarget;
  const rIdx = DB.reviews.findIndex(x => x.id === reviewId);
  if (rIdx === -1) return;
  const item = (DB.reviews[rIdx].items || [])[itemIndex];
  if (!item) return;
  item.remark = document.getElementById('ir-remark-text').value;
  save();
  closeModal('item-remark-modal');
  renderReviews();
  toast('Remark saved');
}

function deleteReview(id) {
  var r0 = DB.reviews.find(function (r) { return r.id === id; });
  if (r0 && !canEditMgrScore(r0)) { toast('Only a manager above this person, or an admin, can delete a review'); return; }
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete review', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.reviews=DB.reviews.filter(r=>r.id!==id);
    save();renderReviews();toast('Review deleted');
  });
}

// ── SETTINGS ──
// Select a department from the Settings > Departments card (toggles off if re-clicked).
function selectSettingsDept(dept) {
  selectDept(currentDept === dept ? '' : dept);
}

function hpInitials(n) {
  var p = String(n || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return ((p[0][0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
function renderSettings() {
  var dEl = document.getElementById('settings-depts');
  if (dEl) {
    dEl.innerHTML = DB.settings.depts.map(function (d, i) {
      var n = DB.settings.members.filter(function (m) { return m.dept === d; }).length;
      return '<div class="hp-row is-click" onclick="openDeptMembers(' + i + ')" title="See who is in ' + esc(d) + '">'
        + '<div class="hp-av is-dept">' + sgIc('building') + '</div>'
        + '<div class="hp-main"><div class="hp-name">' + esc(d) + '</div><div class="hp-sub">' + n + (n === 1 ? ' person' : ' people') + '</div></div>'
        + '<span class="hp-chev">\u203A</span>'
        + '<button class="hp-x" title="Remove department" onclick="event.stopPropagation();removeDept(' + i + ')">\u2715</button>'
        + '</div>';
    }).join('') || '<div class="hp-empty"><b>No departments yet</b>Use \u201C+ Add department\u201D and pick one from Employees.</div>';
  }
  var aEl = document.getElementById('settings-admins');
  if (aEl) {
    aEl.innerHTML = DB.settings.admins.map(function (a, i) {
      return '<div class="hp-row">'
        + '<div class="hp-av">' + esc(hpInitials(a.name)) + '</div>'
        + '<div class="hp-main"><div class="hp-name">' + esc(a.name) + '</div><div class="hp-sub">' + esc(a.email || '') + '</div></div>'
        + '<button class="hp-x" title="Remove admin" onclick="removeAdmin(' + i + ')">\u2715</button>'
        + '</div>';
    }).join('') || '<div class="hp-empty"><b>No admins yet</b>Use \u201C+ Add admin\u201D and pick an employee.</div>';
  }
}

// ── Department members pop-up ──
var _dmDept = null;
function openDeptMembers(idx) {
  _dmDept = DB.settings.depts[idx];
  if (!_dmDept) return;
  document.getElementById('dm-title').textContent = _dmDept;
  document.getElementById('dm-search').value = '';
  renderDeptMembers();
  openModal('dept-members-modal');
}
function renderDeptMembers() {
  var q = ((document.getElementById('dm-search') || {}).value || '').trim().toLowerCase();
  var all = DB.settings.members.filter(function (m) { return m.dept === _dmDept; });
  var ms = all.filter(function (m) { return !q || (m.name + ' ' + (m.email || '')).toLowerCase().indexOf(q) > -1; });
  var levels = {};
  all.forEach(function (m) { levels[m.level || 1] = 1; });
  var top = Object.keys(levels).length;
  document.getElementById('dm-count').textContent = all.length + (all.length === 1 ? ' person' : ' people') + ' \u00B7 ' + top + (top === 1 ? ' level' : ' levels');
  var html = '';
  Object.keys(levels).map(Number).sort(function (x, y) { return x - y; }).forEach(function (lv) {
    var inLv = ms.filter(function (m) { return (m.level || 1) === lv; }).sort(function (x, y) { return x.name.localeCompare(y.name); });
    if (!inLv.length) return;
    html += '<div class="hp-lv"><span class="hp-lv-b">Level ' + lv + '</span><span class="hp-lv-n">' + inLv.length + (inLv.length === 1 ? ' person' : ' people') + '</span></div>';
    html += inLv.map(function (m) {
      return '<div class="hp-row"><div class="hp-av">' + esc(hpInitials(m.name)) + '</div>'
        + '<div class="hp-main"><div class="hp-name">' + esc(m.name) + '</div>'
        + '<div class="hp-sub">' + esc(m.email || 'no email') + '</div>'
        + '<div class="hp-sub">' + (m.managerName ? 'Reports to ' + esc(m.managerName) : 'Reports to \u2014') + '</div></div></div>';
    }).join('');
  });
  document.getElementById('dm-list').innerHTML = html || '<div class="hp-empty"><b>' + (q ? 'No match' : 'No active employees') + '</b>' + (q ? 'Try a different name.' : 'Employees has no active people in this department.') + '</div>';
}

function updateMemberField(idx, field, val) {
  DB.settings.members[idx][field] = val;
  save(); populateAllSelects(); renderSidebar();
  toast(field==='dept'?'Department updated':field==='email'?'Email updated':'Role updated');
}

function removeDept(idx) {
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete department', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.settings.depts.splice(idx,1); hpRefreshMembers(); save(); populateAllSelects(); renderSettings(); renderSidebar();
    toast('Department deleted');
  });
}
function removeMember(idx) {
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete team member', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.settings.members.splice(idx,1); save(); populateAllSelects(); renderSettings(); renderSidebar();
    toast('Team member deleted');
  });
}
function removeAdmin(idx) {
  sgConfirm('Are you sure you want to remove this admin?', {title:'Remove admin', danger:true, okText:'Remove'}).then(function (ok) {
    if (!ok) return;
    DB.settings.admins.splice(idx,1); save(); renderSettings();
    toast('Admin removed');
  });
}

function addSetting(key, label) {
  sgPrompt(label, '', {title:'Add ' + label, okText:'Add'}).then(function (val) {
    if (!val || !val.trim()) return;
    if (!DB.settings[key].includes(val.trim())) {
      DB.settings[key].push(val.trim()); save(); populateAllSelects(); renderSettings(); renderSidebar(); toast(`${label} added`);
    } else toast('Already exists');
  });
}

// ── ADD / EDIT MEMBER MODAL ──
var editingMemberId = null;
// Manager picker: choose the reporting manager from existing members + admins
// so the stored email is always a real, loginable account (a typo'd email
// would silently break that manager's review access).
function populateManagerDropdown(selectedEmail, selectedName, excludeName) {
  var el = document.getElementById('am-mgr'); if (!el) return;
  selectedEmail = selectedEmail || ''; selectedName = selectedName || '';
  var lcSel = selectedEmail.toLowerCase();
  var people = [];
  ((DB.settings && DB.settings.members) || []).forEach(function (m) { if (m.email && m.name !== excludeName) people.push({ name: m.name, email: m.email }); });
  ((DB.settings && DB.settings.admins) || []).forEach(function (a) { if (a.email) people.push({ name: a.name || a.email, email: a.email }); });
  var seen = {}, opts = '<option value="">\u2014 None \u2014</option>', matched = false;
  people.forEach(function (p) {
    var key = (p.email || '').toLowerCase(); if (!key || seen[key]) return; seen[key] = 1;
    var sel = (key === lcSel) ? ' selected' : ''; if (sel) matched = true;
    opts += '<option value="' + esc(p.email) + '" data-name="' + esc(p.name) + '"' + sel + '>' + esc(p.name) + ' \u2014 ' + esc(p.email) + '</option>';
  });
  if (selectedEmail && !matched) {
    opts += '<option value="' + esc(selectedEmail) + '" data-name="' + esc(selectedName) + '" selected>' + esc(selectedName || selectedEmail) + ' \u2014 ' + esc(selectedEmail) + ' (not in list)</option>';
  }
  el.innerHTML = opts;
  syncMgrEmail();
}
function syncMgrEmail() {
  var el = document.getElementById('am-mgr');
  var box = document.getElementById('am-mgr-email');
  if (el && box) box.value = el.value || '';
}

function openAddMemberModal() {
  editingMemberId = null;
  document.getElementById('am-modal-title').textContent = 'Add Team Member';
  document.getElementById('am-name').value = '';
  document.getElementById('am-role').value = 'member';
  document.getElementById('am-email').value = '';
  populateSelect('am-dept', DB.settings.depts, 'Select…');
  document.getElementById('am-dept').value = currentDept || '';
  populateManagerDropdown('', '', '');
  document.getElementById('am-mgr-email').value = '';
  openModal('add-member-modal');
}
function openEditMemberModal(i) {
  var m = DB.settings.members[i];
  if (!m) return;
  editingMemberId = m.id;
  document.getElementById('am-modal-title').textContent = 'Edit Team Member';
  populateSelect('am-dept', DB.settings.depts, 'Select…');
  document.getElementById('am-dept').value = m.dept || '';
  document.getElementById('am-name').value = m.name || '';
  document.getElementById('am-role').value = m.role || 'member';
  document.getElementById('am-email').value = m.email || '';
  populateManagerDropdown(m.managerEmail || '', m.managerName || '', m.name || '');
  document.getElementById('am-mgr-email').value = m.managerEmail || '';
  openModal('add-member-modal');
}

function saveNewMember() {
  const dept = document.getElementById('am-dept').value;
  const name = document.getElementById('am-name').value.trim();
  const role = document.getElementById('am-role').value;
  const email = document.getElementById('am-email').value.trim();
  const mgrSel = document.getElementById('am-mgr');
  const mgrEmail = mgrSel ? (mgrSel.value || '') : '';
  const mgrOpt = mgrSel && mgrSel.selectedOptions && mgrSel.selectedOptions[0];
  const managerName = mgrOpt ? (mgrOpt.getAttribute('data-name') || '') : '';
  if (mgrEmail && email && mgrEmail.toLowerCase() === email.toLowerCase()) { toast('A member cannot be their own manager'); return; }
  if (!dept) { toast('Department is required'); return; }
  if (!name) { toast('Member name is required'); return; }
  if (editingMemberId) {
    const idx = DB.settings.members.findIndex(function (x) { return x.id === editingMemberId; });
    if (idx < 0) { editingMemberId = null; toast('Member not found'); return; }
    const clash = DB.settings.members.some(function (x, j) { return j !== idx && x.name === name; });
    if (clash) { toast('Another member already has that name'); return; }
    // Capture the old name BEFORE overwriting the row, so the cascade
    // knows what to look for in goals / tasks / reviews.
    const prevName = DB.settings.members[idx].name;
    DB.settings.members[idx] = { id: editingMemberId, name, dept, role, email, managerName, managerEmail: mgrEmail };
    editingMemberId = null;
    const relinked = cascadeMemberRename(prevName, name);
    save(); populateAllSelects(); renderSettings(); renderSidebar();
    // Renaming changes what every view is filtered by, so redraw them too.
    try { renderDashboard(); renderSmartGoals(); renderPlan(); renderReviews(); } catch (e) {}
    closeModal('add-member-modal');
    toast(relinked
        ? `${name} updated \u00b7 ${relinked} linked record(s) renamed`
        : `${name} updated`);
    return;
  }
  if (memberNames().includes(name)) { toast('Member already exists'); return; }
  DB.settings.members.push({id:uid(), name, dept, role, email, managerName, managerEmail: mgrEmail});
  save(); populateAllSelects(); renderSettings(); renderSidebar();
  closeModal('add-member-modal');
  toast(`${name} added`);
}

// ── EMPLOYEES DIRECTORY (read from the app that holds this frame) ──
var _hpEmps = null, _hpByEmail = {}, _hpByName = {};
function hpEmployees() {
  if (_hpEmps) return Promise.resolve(_hpEmps);
  var P = window.parent;
  if (!P || P === window || typeof P.olfGetEmployees !== 'function') return Promise.reject(new Error('Employees directory is not available'));
  return P.olfGetEmployees().then(function (rows) {
    var all = rows.map(function (r) {
      var st = String(r['Status'] || r['Employee status'] || r['Employee Status'] || r.status || '').trim().toLowerCase();
      return {
        id: r.id, name: String(r.Name || '').trim(), email: String(r.Email || '').trim(), dept: String(r.Dept || '').trim(),
        mgr: String(r['Reporting manager'] || r['Reporting Manager'] || r['Reporting manager email'] || '').trim(),
        active: st !== 'inactive'
      };
    });
    _hpByEmail = {}; _hpByName = {};
    all.forEach(function (e) {
      if (e.email) _hpByEmail[e.email.toLowerCase()] = e;
      if (e.name) _hpByName[e.name.toLowerCase()] = e;
    });
    _hpEmps = all.filter(function (e) { return e.active && e.name; })
      .sort(function (x, y) { return x.name.localeCompare(y.name); });
    return _hpEmps;
  });
}

// The people the tab works with: every active employee in a department added in Settings.
// Built in memory from Employees every time; it is never stored in the database.
// A person who is the reporting manager of someone in the department is its head and sees the whole department.
function hpBuildMembers(emps, depts) {
  emps = emps || []; depts = depts || [];
  var deptOf = {}; depts.forEach(function (d) { deptOf[String(d).trim().toLowerCase()] = d; });
  var inDept = emps.filter(function (e) { return e.dept && deptOf[e.dept.toLowerCase()]; });
  function mgrOf(e) {
    var v = e.mgr; if (!v) return { name: '', email: '' };
    if (v.indexOf('@') > -1) { var m = _hpByEmail[v.toLowerCase()]; return { name: m ? m.name : v, email: v.toLowerCase() }; }
    var n = _hpByName[v.toLowerCase()]; return { name: v, email: n ? n.email.toLowerCase() : '' };
  }
  var heads = {};
  inDept.forEach(function (e) { var mg = mgrOf(e); if (mg.email) heads[mg.email] = 1; });
  var out = inDept.map(function (e) {
    var mg = mgrOf(e), em = e.email.toLowerCase();
    return { id: e.id || em, name: e.name, dept: deptOf[e.dept.toLowerCase()], role: heads[em] ? 'dept_head' : 'member', email: e.email, managerName: mg.name, managerEmail: mg.email, level: 1 };
  });
  // Level 1 = people whose reporting manager is outside the department (the top, where the reporting lines meet).
  // Level 2 = people who report to a Level 1 person, and so on down.
  var byEmail = {}; out.forEach(function (m) { byEmail[(m.email || '').toLowerCase()] = m; });
  function levelOf(m, depth) {
    var up = m.managerEmail && byEmail[m.managerEmail];
    if (!up || up === m || depth > 20) return 1;
    return 1 + levelOf(up, depth + 1);
  }
  out.forEach(function (m) { m.level = levelOf(m, 0); });
  return out;
}
function hpRefreshMembers() { DB.settings.members = hpBuildMembers(_hpEmps, DB.settings.depts); }

// ── ADD DEPARTMENT (pick from Employees) ──
function openAddDeptModal() {
  var el = document.getElementById('ad-dept');
  el.innerHTML = '<option value="">Loading…</option>';
  openModal('add-dept-modal');
  hpEmployees().then(function (emps) {
    var have = {}; (DB.settings.depts || []).forEach(function (d) { have[String(d).toLowerCase()] = 1; });
    var seen = {}, list = [];
    emps.forEach(function (e) { var k = e.dept.toLowerCase(); if (e.dept && !seen[k] && !have[k]) { seen[k] = 1; list.push(e.dept); } });
    list.sort(function (x, y) { return x.localeCompare(y); });
    el.innerHTML = list.length
      ? '<option value="">Select a department…</option>' + list.map(function (d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('')
      : '<option value="">All departments are already added</option>';
  }).catch(function (e) { el.innerHTML = '<option value="">Could not load Employees</option>'; toast((e && e.message) || 'Could not load Employees'); });
}
function saveNewDept() {
  var val = (document.getElementById('ad-dept').value || '').trim();
  if (!val) { toast('Select a department'); return; }
  if (DB.settings.depts.includes(val)) { toast('Already exists'); return; }
  DB.settings.depts.push(val); hpRefreshMembers(); save(); populateAllSelects(); renderSettings(); renderSidebar();
  closeModal('add-dept-modal'); toast('Department added');
}

// ── ADD ADMIN MODAL (pick from Employees) ──
var _aaList = [];
function renderAdminPick() {
  var el = document.getElementById('aa-emp');
  var q = ((document.getElementById('aa-q') || {}).value || '').trim().toLowerCase();
  var list = _aaList.filter(function (e) { return !q || (e.name + ' ' + e.dept + ' ' + e.email).toLowerCase().indexOf(q) > -1; });
  el.innerHTML = list.length
    ? list.map(function (e) { return '<option value="' + esc(e.email) + '" data-name="' + esc(e.name) + '">' + esc(e.name) + (e.dept ? ' \u2014 ' + esc(e.dept) : '') + '</option>'; }).join('')
    : '<option value="" disabled>' + (q ? 'No match' : 'Everyone is already an admin') + '</option>';
}
function openAddAdminModal() {
  var el = document.getElementById('aa-emp');
  document.getElementById('aa-q').value = '';
  el.innerHTML = '<option value="" disabled>Loading\u2026</option>';
  openModal('add-admin-modal');
  hpEmployees().then(function (emps) {
    var have = {}; (DB.settings.admins || []).forEach(function (a) { have[String(a.email || '').toLowerCase()] = 1; });
    _aaList = emps.filter(function (e) { return e.email && !have[e.email.toLowerCase()]; });
    renderAdminPick();
    document.getElementById('aa-q').focus();
  }).catch(function (e) { el.innerHTML = '<option value="" disabled>Could not load Employees</option>'; toast((e && e.message) || 'Could not load Employees'); });
}
function saveNewAdmin() {
  var el = document.getElementById('aa-emp');
  var email = (el.value || '').trim();
  if (!email) { toast('Select an employee'); return; }
  var name = (el.options[el.selectedIndex].getAttribute('data-name') || email);
  DB.settings.admins.push({id:uid(), name: name, email: email});
  save(); renderSettings();
  closeModal('add-admin-modal');
  toast(name + ' added as admin');
}

// ── MODALS ──
function openModal(id) {
  var m = document.getElementById(id); m.classList.add('open');
  setTimeout(function () {
    var f = m.querySelector('.modal-body input:not([type=hidden]):not([hidden]), .modal-body textarea:not([hidden]), .modal-body select:not([hidden])');
    if (f && window.innerWidth > 860 && f !== document.activeElement) { try { f.focus(); } catch (e) {} }
  }, 80);
}
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  var open = document.querySelectorAll('.modal-backdrop.open'); if (!open.length) return;
  var top = open[open.length - 1], x = top.querySelector('.modal-close');
  if (x) x.click(); else closeModal(top.id);
});
// Clicking the dimmed area outside a popup closes it (not the Delete confirmation, and not when a drag started inside).
var _bdDown = null;
document.addEventListener('mousedown', function (e) { _bdDown = e.target; });
document.addEventListener('click', function (e) {
  var t = e.target;
  if (t !== _bdDown || !t.classList || !t.classList.contains('modal-backdrop') || !t.classList.contains('open')) return;
  if (/^sg-(confirm|prompt)/.test(t.id)) return;
  var x = t.querySelector('.modal-close'); if (x) x.click(); else closeModal(t.id);
});
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

// ── In-app confirm / prompt (website popup, not the browser's) ──
var _sgDlgResolve = null;
var _sgDlgMode = 'confirm';
function sgConfirm(message, opts) {
  opts = opts || {};
  return new Promise(function (resolve) {
    _sgDlgResolve = resolve; _sgDlgMode = 'confirm';
    document.getElementById('sg-confirm-title').textContent = opts.title || 'Please confirm';
    document.getElementById('sg-confirm-msg').textContent = message || 'Are you sure?';
    document.getElementById('sg-confirm-input-wrap').style.display = 'none';
    var ok = document.getElementById('sg-confirm-ok');
    ok.textContent = opts.okText || 'Confirm';
    ok.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
    openModal('sg-confirm-modal');
  });
}
function sgPrompt(label, defaultVal, opts) {
  opts = opts || {};
  return new Promise(function (resolve) {
    _sgDlgResolve = resolve; _sgDlgMode = 'prompt';
    document.getElementById('sg-confirm-title').textContent = opts.title || 'Enter a value';
    document.getElementById('sg-confirm-msg').textContent = opts.message || '';
    document.getElementById('sg-confirm-input-wrap').style.display = '';
    document.getElementById('sg-confirm-input-label').textContent = label || '';
    var inp = document.getElementById('sg-confirm-input');
    inp.value = defaultVal || '';
    var ok = document.getElementById('sg-confirm-ok');
    ok.textContent = opts.okText || 'Add';
    ok.className = 'btn btn-primary';
    openModal('sg-confirm-modal');
    setTimeout(function () { inp.focus(); }, 40);
  });
}
function sgConfirmOk() {
  var mode = _sgDlgMode, resolve = _sgDlgResolve; _sgDlgResolve = null;
  closeModal('sg-confirm-modal');
  if (!resolve) return;
  resolve(mode === 'prompt' ? document.getElementById('sg-confirm-input').value : true);
}
function sgConfirmCancel() {
  var mode = _sgDlgMode, resolve = _sgDlgResolve; _sgDlgResolve = null;
  closeModal('sg-confirm-modal');
  if (!resolve) return;
  resolve(mode === 'prompt' ? null : false);
}
document.querySelectorAll('.modal-backdrop').forEach(m=>{
  m.addEventListener('click',e=>{ if(e.target===m) m.classList.remove('open'); });
});

// ── EXPORT / IMPORT ──
function exportData() {
  const blob=new Blob([JSON.stringify(DB,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='olf_tracker_'+new Date().toISOString().split('T')[0]+'.json';a.click();
  toast('Data exported');
}
function importData(e) {
  const file=e.target.files[0];if(!file) return;
  const r=new FileReader();r.onload=ev=>{
    try{
      const data=JSON.parse(ev.target.result);
      if(!data.tasks||!data.goals){toast('Invalid file format');return;}
      DB=data;
      if(!DB.uiPrefs) DB.uiPrefs={hiddenPlanCols:[]};
      if(!DB.settings.admins) DB.settings.admins=[];
      save();populateAllSelects();renderDashboard();renderSidebar();showPage('dashboard');toast('Data imported');
    }catch{toast('Failed to parse JSON');}
  };
  r.readAsText(file);
}
function clearAll() { DB=JSON.parse(JSON.stringify(DEFAULT));save();populateAllSelects();renderDashboard();renderSidebar();toast('All data cleared'); }

// ── SIDEBAR ──
let sidebarCollapsed = false;
let openDepts = new Set();

function toggleSidebar() {
  var el = document.getElementById('app-sidebar');
  if (!el) return;
  sidebarCollapsed = !sidebarCollapsed;
  el.classList.toggle('collapsed', sidebarCollapsed);
}

function deptInitial(name) {
  return name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
}

function deptColor(idx) {
  const colors = ['#2F6FE4','#0B8F7A','#C07C0A','#4C1D95','#2457C5','#5A6B7A','#1F3F6E'];
  return colors[idx % colors.length];
}

function renderSidebar() {
  const scrollEl = document.getElementById('sidebar-scroll');
  if (!scrollEl) return; // sidebar removed — nothing to render
  const depts = DB.settings.depts;
  let html = '';

  const allActive = !currentDept ? 'active-dept' : '';
  html += `<div class="sb-all ${allActive}" onclick="selectDept('')">
    <span class="sb-all-icon">${sgIc('building')}</span>
    <span style="transition:opacity .15s">All Departments</span>
  </div>`;

  html += '<div class="sb-divider"></div>';

  depts.forEach((dept, idx) => {
    const isOpen = openDepts.has(dept);
    const isActive = currentDept === dept ? 'active-dept' : '';
    const color = deptColor(idx);
    const initial = deptInitial(dept);

    const deptTasks = DB.tasks.filter(t => t.dept === dept);
    const deptGoals = DB.goals.filter(g => g.dept === dept);
    const done = deptTasks.filter(t => t.status === 'Completed').length;
    const total = deptTasks.length;
    const memberList = DB.settings.members.filter(m => m.dept === dept).map(m => m.name);

    html += `<div class="sb-dept">
      <div class="sb-dept-hd ${isOpen?'open':''} ${isActive}" onclick="toggleDept(event,'${esc(dept)}')">
        <div class="sb-dept-icon" style="background:${color}">${initial}</div>
        <span class="sb-dept-name">${esc(dept)}</span>
        <span class="sb-dept-arrow">▶</span>
      </div>
      <div class="sb-dept-children">
        <div class="sb-dept-stats">
          <span class="sb-stat-pill" style="background:var(--green-lt);color:var(--green)">${done} done</span>
          <span class="sb-stat-pill" style="background:var(--blue-lt);color:var(--blue)">${total} tasks</span>
          <span class="sb-stat-pill" style="background:var(--brand-lt);color:var(--brand)">${deptGoals.length} goals</span>
        </div>
        ${memberList.map(m => {
          const mTasks = deptTasks.filter(t => t.member === m);
          const mDone = mTasks.filter(t => t.status === 'Completed').length;
          return `<div class="sb-member" onclick="selectDeptAndMember('${esc(dept)}','${esc(m)}')">
            <span class="sb-member-dot"></span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis">${esc(m)}</span>
            <span style="font-size:10px;color:var(--text3);margin-left:4px">${mDone}/${mTasks.length}</span>
          </div>`;
        }).join('')}
        ${memberList.length === 0 ? `<div style="font-size:11px;color:var(--text3);padding:4px 8px 4px 36px">No members yet</div>` : ''}
      </div>
    </div>`;
  });

  document.getElementById('sidebar-scroll').innerHTML = html;
}

function toggleDept(e, dept) {
  if (openDepts.has(dept)) openDepts.delete(dept); else openDepts.add(dept);
  if (sidebarCollapsed) { sidebarCollapsed = false; document.getElementById('app-sidebar').classList.remove('collapsed'); }
  selectDept(dept);
}

function selectDept(dept) {
  currentDept = dept;
  document.getElementById('global-dept').value = dept;
  const ddf = document.getElementById('dash-dept-filter'); if (ddf) ddf.value = dept;
  document.getElementById('nav-dept-label').textContent = dept ? `Viewing: ${dept}` : '';
  const deptLabel = dept ? `— ${esc(dept)}` : '';
  ['dash-dept-label','sg-dept-label','mp-dept-label','rv-dept-label'].forEach(id => {
    const el = document.getElementById(id);
    if(el) el.textContent = el.textContent.replace(/\s*—.*$/,'') + (dept ? ` — ${dept}` : '');
  });
  renderSidebar();
  renderPage(getCurrentPageId());
}

function selectDeptAndMember(dept, member) {
  selectDept(dept);
  showPage('monthly-plan');
  const mpMember = document.getElementById('mp-member');
  if (mpMember) { mpMember.value = member; renderPlan(); }
}



/* ================================================================
   OLF Staff Connect integration  (JSONP transport + diff sync)
   Added by build step — not part of the original prototype.
================================================================ */
var CONFIG = {
  // ▼▼▼  PASTE your deployed Apps Script /exec URL here  ▼▼▼
  GAS_WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbzaJ0wcsPqQQicaiziKw0JYJ_NgRSvGOi0ipJoN6V1AQNn7QGj_KM6FySIPe39KwmOn/exec',
  REQUEST_TIMEOUT_MS: 20000
};

var currentEmail = '';
var loadedOnce = false;
var syncEnabled = false;
var mounted = false;
var _shadow = null;
var _inflight = 0;
var _flushing = false;   // an outbox flush pass is currently running
var _flushTimer = null;  // pending scheduled retry
var _outbox = null;      // in-memory mirror of the durable localStorage outbox
var _noBatch = false;    // set true if the deployed backend predates saveBatch

function sgShowLoader() { var o = document.getElementById('sg-loader'); if (o) o.classList.add('open'); }
function sgHideLoader() { var o = document.getElementById('sg-loader'); if (o) o.classList.remove('open'); }
function deepCopy(o) { return JSON.parse(JSON.stringify(o)); }

// ── TRANSPORT (JSONP → Apps Script Web App) ──
function jsonp(params) {
  return new Promise(function (resolve, reject) {
    if (!CONFIG.GAS_WEB_APP_URL || CONFIG.GAS_WEB_APP_URL.indexOf('PASTE_') === 0) {
      reject(new Error('smartgoal.js: set CONFIG.GAS_WEB_APP_URL to your deployed /exec URL.')); return;
    }
    var cb = 'sgCb_' + Date.now() + '_' + Math.floor(Math.random() * 1e9);
    var script = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () { finish(new Error('Request timed out. Check the Web App URL and that access is "Anyone".')); }, CONFIG.REQUEST_TIMEOUT_MS);
    function cleanup() { clearTimeout(timer); try { delete window[cb]; } catch (e) { window[cb] = undefined; } if (script.parentNode) script.parentNode.removeChild(script); }
    function finish(err, data) { if (done) return; done = true; cleanup(); if (err) reject(err); else resolve(data); }
    window[cb] = function (data) { finish(null, data); };
    var qs = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k] == null ? '' : params[k]); }).join('&');
    script.src = CONFIG.GAS_WEB_APP_URL + '?' + qs + '&callback=' + cb + '&_t=' + Date.now();
    script.onerror = function () { finish(new Error('Network error contacting the Smart Goals server.')); };
    document.head.appendChild(script);
  });
}
// A review item's goal / weightage / description / cat / particulars are all
// derivable from its goalItemId, so we DON'T send them over the wire — the backend
// backfills them from the Goals sheet. JSONP is GET-only, so the whole payload
// rides in the URL; a large review carrying those repeated fields blows past the
// URL-length limit and the save silently fails. Local data keeps the FULL items
// (rendering needs them); only this network copy is slimmed.
function _slimReviewItems(rev) {
  if (!rev || !rev.items) return rev;
  var out = {}; for (var k in rev) { if (rev.hasOwnProperty(k)) out[k] = rev[k]; }
  out.items = rev.items.map(function (it) {
    return { goalItemId: it.goalItemId, maxScore: it.maxScore, target: it.target,
             actual: it.actual, remark: it.remark, memberScore: it.memberScore, mgrScore: it.mgrScore };
  });
  return out;
}
function _wirePayload(action, payload) {
  if (action === 'saveReview') return _slimReviewItems(payload);
  if (action === 'saveBatch' && payload && payload.ops) {
    return { ops: payload.ops.map(function (op) { return { action: op.action, payload: _wirePayload(op.action, op.payload) }; }) };
  }
  return payload;
}
// Fallback transport for a request too big for a GET URL: POST the payload in the
// body (no URL-length limit). text/plain keeps it a 'simple' request (no CORS
// preflight); Apps Script redirects to a googleusercontent URL that allows the
// cross-origin read, so we can read the JSON back. Only used for oversize writes,
// so the common JSONP path is untouched.
function _postApi(action, wire) {
  return fetch(CONFIG.GAS_WEB_APP_URL + '?action=' + encodeURIComponent(action), {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(wire == null ? {} : wire)
  }).then(function (r) { return r.json(); });
}
function api(action, payload) {
  // TRANSPORT SWAP: use the Supabase data store when the adapter is present.
  // Resolves to the same `data` shape and throws on error, so the outbox,
  // snapshot and retry logic below are unchanged. Falls back to the original
  // GAS/JSONP path automatically if sg-supabase.js failed to load.
  if (window.SG_SUPA && typeof window.SG_SUPA.call === 'function') {
    return window.SG_SUPA.call(action, payload || {});
  }
  var wire = _wirePayload(action, payload);
  var params = { action: action };
  if (wire) params.payload = JSON.stringify(wire);
  // Estimate the GET URL length (params + &callback=..&_t=..). If it would be too
  // long for a URL, POST instead; otherwise use the proven JSONP path.
  var getUrlLen = CONFIG.GAS_WEB_APP_URL.length + 1 + 60 +
    Object.keys(params).reduce(function (a, k) {
      return a + k.length + 1 + encodeURIComponent(params[k] == null ? '' : params[k]).length + 1;
    }, 0);
  var call = (getUrlLen > 8000) ? _postApi(action, wire) : jsonp(params);
  return call.then(function (res) {
    if (!res || res.ok === false) throw new Error((res && res.error) || 'Server error');
    return res.data;
  });
}

// ── USER / ROLE (from Firebase auth, provided by app.js) ──
function resolveUser() {
  var u = window.SMART_GOALS_USER || {};
  currentEmail = (u.email || '').toLowerCase();
  if (u.isAdmin) { currentUser = { name: (u.email || 'Admin'), dept: '', role: ROLES.ADMIN }; return; }
  var members = (DB.settings && DB.settings.members) || [];
  var m = null;
  for (var i = 0; i < members.length; i++) {
    if ((members[i].email || '').toLowerCase() === currentEmail) { m = members[i]; break; }
  }
  if (m) currentUser = { name: m.name, dept: m.dept || '', role: ROLES.MEMBER };
  else {
    var e = _hpByEmail[currentEmail];   // in Employees but not in an HO department, e.g. a manager from another team
    currentUser = { name: (e && e.name) || u.email || 'Viewer', dept: '', role: ROLES.MEMBER };
  }
}

// ── DATA LOAD ──
function _uiPrefsKey() {
  var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon';
  return 'hp_uiPrefs_' + u;
}
function loadUiPrefs() {
  try {
    var raw = localStorage.getItem(_uiPrefsKey());
    if (raw == null) raw = localStorage.getItem('hp_uiPrefs'); // migrate old global key
    var v = JSON.parse(raw || 'null');
    if (v && Array.isArray(v.hiddenPlanCols)) return { hiddenPlanCols: v.hiddenPlanCols };
  } catch (e) {}
  return { hiddenPlanCols: [] };
}
// Persist column show/hide choices under a per-user key so a background sync or a
// second account on the same browser can never clobber them.
function saveUiPrefs() {
  try { localStorage.setItem(_uiPrefsKey(), JSON.stringify(DB.uiPrefs || { hiddenPlanCols: [] })); } catch (e) {}
}
// ── Client snapshot: instant first paint across full page reloads ──
// Stores the last-seen data in localStorage so the page renders immediately on
// load (no spinner), then refreshes from the server in the background. This is
// CLIENT-SIDE ONLY — it never writes to or affects the Google Sheets. Keyed per
// user so different accounts on the same browser never mix.
function _snapKey() {
  var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon';
  return 'hp_snapshot_v2_' + u;
}
function saveSnapshot() {
  try {
    localStorage.setItem(_snapKey(), JSON.stringify({
      settings: DB.settings, goals: DB.goals, measures: DB.measures, tasks: DB.tasks, reviews: DB.reviews
    }));
  } catch (e) { /* quota / serialize issue — ignore; we just lose the fast-paint boost */ }
}
function loadSnapshot() {
  try { var v = JSON.parse(localStorage.getItem(_snapKey()) || 'null'); if (v && v.settings) return v; }
  catch (e) {}
  return null;
}

function loadAll(fresh) {
  // Deliver anything still queued (from this or a previous session) BEFORE
  // pulling server truth, so a refresh can't race past an unsaved change.
  return flushOutbox().then(function () {
    return api('getAll', fresh ? { fresh: 1 } : null);
  }).then(function (data) {
    return hpEmployees().then(function () { return data; }, function () { return data; });
  }).then(function (data) {
    data = data || {};
    HAS_MEASURES = !(data.features && data.features.measures === false);
    HAS_SLA = !(data.features && data.features.sla === false);
    HAS_GOAL_MEASURES = !(data.features && data.features.goalMeasures === false);
    var s = data.settings || {};
    var next = {
      settings: {
        depts:      s.depts || [],
        members:    [],
        admins:     (s.admins || []).map(function (a) { var e = _hpByEmail[_lc(a.email)]; return { id: a.id, email: a.email, name: e ? e.name : (a.name || a.email) }; }),
        goalNames:  s.goalNames || [],
        categories: s.categories || []
      },
      goals:   data.goals   || [],
      measures: data.measures || [],
      tasks:   data.tasks   || [],
      reviews: data.reviews || [],
      uiPrefs: loadUiPrefs()
    };
    // SAFETY: an empty server read while we already hold data locally is
    // treated as a transient glitch — keep the local data rather than wipe it.
    next.settings.members = hpBuildMembers(_hpEmps, next.settings.depts);
    var serverEmpty = !next.settings.depts.length &&
                      !next.goals.length && !next.tasks.length && !next.reviews.length;
    var haveLocal = DB && ((DB.settings && DB.settings.depts && DB.settings.depts.length) ||
                    (DB.goals && DB.goals.length) || (DB.tasks && DB.tasks.length) || (DB.reviews && DB.reviews.length));
    if (serverEmpty && haveLocal) {
      console.warn('[SmartGoals] empty server read ignored to protect local data');
      syncEnabled = true; loadedOnce = true; updateUnsavedBanner();
      return;
    }
    // Overlay still-pending writes so a refresh never hides an unsaved edit.
    applyOutboxTo(next);
    DB = next;
    _shadow = deepCopy(DB);
    syncEnabled = true;
    loadedOnce = true;
    saveSnapshot();
    updateUnsavedBanner();
  });
}

// ── DIFF-BASED SYNC (one small write per changed record; JSONP-safe) ──
// Small, NON-BLOCKING save indicator so the page stays fully interactive while a
// background write finishes. state: 'saving' | 'saved' | 'hide'. Purely visual —
// pointer-events:none means it never intercepts clicks. Shared by ALL write
// points (add/edit goal, add/edit task, add/edit review, settings, deletes).
// ── Stacked save toasts (bottom-right): one per save action, "Saving…" -> "Saved". ──
// Each toast is bound to the outbox keys that save touched and flips to "Saved" only
// once the SERVER confirms them (honest feedback, not just the optimistic local
// update). Rapid saves stack so the user can see how many are still in flight.
var _saveToasts = [];
var _saveDeliveredTs = {};   // outbox key -> highest ts the server has confirmed
function _saveStack() {
  var c = document.getElementById('sg-save-stack');
  if (c) return c;
  if (!document.getElementById('sg-save-stack-css')) {
    var st = document.createElement('style'); st.id = 'sg-save-stack-css';
    st.textContent = '@keyframes sgSpin{to{transform:rotate(360deg)}}'
      + '#sg-save-stack{position:fixed;right:18px;bottom:18px;z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none}'
      + '.sg-stoast{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:22px;font-family:inherit;font-size:12px;font-weight:600;line-height:1;box-shadow:0 4px 14px rgba(0,0,0,.15);opacity:0;transform:translateY(6px);transition:opacity .18s ease,transform .18s ease}'
      + '.sg-stoast.show{opacity:1;transform:translateY(0)}'
      + '.sg-stoast.saving{background:#fff7ed;color:#9a3412;border:1px solid #fed7aa}'
      + '.sg-stoast.saved{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}'
      + '.sg-stoast .sg-sp{width:12px;height:12px;border-radius:50%;border:2px solid currentColor;border-top-color:transparent;animation:sgSpin .7s linear infinite}'
      + '.sg-stoast .sg-ck{font-size:13px;font-weight:800}';
    document.head.appendChild(st);
  }
  c = document.createElement('div'); c.id = 'sg-save-stack';
  (document.getElementById('sg-app') || document.body).appendChild(c);
  return c;
}
function sgSaveToast(bound) {
  bound = (bound || []).filter(function (b) { return b && b.key; });
  var el = document.createElement('div');
  el.className = 'sg-stoast saving';
  el.innerHTML = '<span class="sg-sp"></span><span>Saving…</span>';
  _saveStack().appendChild(el);
  requestAnimationFrame(function () { el.classList.add('show'); });
  var t = { el: el, keys: bound, done: false };
  _saveToasts.push(t);
  _saveToastCheck(t);   // maybe there was nothing to send / already delivered
  return t;
}
function _saveToastCheck(t) {
  if (t.done) return;
  var ob = outbox();
  var allIn = !t.keys.length || t.keys.every(function (b) {
    if ((_saveDeliveredTs[b.key] || 0) >= b.ts) return true;   // server confirmed this or newer data
    if (!ob[b.key]) return true;                               // no longer queued -> delivered
    return false;
  });
  if (!allIn) return;
  t.done = true;
  t.el.className = 'sg-stoast saved show';
  t.el.innerHTML = '<span class="sg-ck">' + sgIc('check') + '</span><span>Saved</span>';
  setTimeout(function () {
    t.el.classList.remove('show');
    setTimeout(function () {
      if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
      var i = _saveToasts.indexOf(t); if (i > -1) _saveToasts.splice(i, 1);
    }, 220);
  }, 1400);
}
// Called from the flush paths whenever the server confirms an outbox key at a ts.
function _saveDelivered(key, ts) {
  if (!key) return;
  if ((_saveDeliveredTs[key] || 0) < ts) _saveDeliveredTs[key] = ts;
  for (var i = _saveToasts.length - 1; i >= 0; i--) _saveToastCheck(_saveToasts[i]);
}
// The single corner pill is superseded by the stacked per-save toasts above; kept
// as a no-op so existing call sites remain harmless.
function sgSavePill(state) { return; }
function _sgSavePill_legacy(state) {
  var id = 'sg-save-pill';
  var el = document.getElementById(id);
  if (state === 'hide') { if (el) el.style.opacity = '0'; return; }
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.cssText = 'position:fixed;bottom:18px;right:18px;z-index:9999;padding:7px 14px;'
      + 'border-radius:20px;font-size:12px;font-weight:600;font-family:inherit;pointer-events:none;'
      + 'transition:opacity .2s;box-shadow:0 4px 14px rgba(0,0,0,.15);opacity:0;';
    (document.getElementById('sg-app') || document.body).appendChild(el);
  }
  if (state === 'saving') {
    el.textContent = 'Saving\u2026';
    el.style.background = '#fff7ed'; el.style.color = '#9a3412'; el.style.border = '1px solid #fed7aa';
  } else {
    el.textContent = 'Saved';
    el.style.background = '#f0fdf4'; el.style.color = '#166534'; el.style.border = '1px solid #bbf7d0';
  }
  el.style.opacity = '1';
}

// Background write: the UI has already updated optimistically, so we DON'T block
// the page with the full-screen loader. A small corner pill shows progress; a
// failure still surfaces via toast. Sync/persistence logic is unchanged.
// ════════════════════════════════════════════════════════════════════
// DURABLE OUTBOX  —  guarantees no saved change is ever silently dropped.
//
// Every change becomes an entry in a per-user localStorage queue, keyed by
// the record it targets (so the newest edit to a record supersedes older
// queued ones). Entries are retried until the server confirms them, survive
// page reloads, and are re-applied on top of any server refresh so a reload
// never hides an unsaved edit. This is what fixes 'network error -> progress
// not saved': the write simply stays queued and keeps retrying, with a
// visible banner, until it lands.
// ════════════════════════════════════════════════════════════════════
function _outboxKey() { var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon'; return 'hp_outbox_' + u; }
function _outboxLoad() { try { var v = JSON.parse(localStorage.getItem(_outboxKey()) || 'null'); return (v && typeof v === 'object') ? v : {}; } catch (e) { return {}; } }
function _outboxSave(m) { try { localStorage.setItem(_outboxKey(), JSON.stringify(m)); } catch (e) { /* quota — keep in-memory copy */ } }
function outbox() { if (!_outbox) _outbox = _outboxLoad(); return _outbox; }
function outboxCount() { return Object.keys(outbox()).length; }
function outboxAdd(key, action, payload) { var m = outbox(); m[key] = { action: action, payload: payload, ts: Date.now(), tries: 0 }; _outboxSave(m); }

// Persistent, tappable 'not yet saved' indicator so a failed write is never
// mistaken for a successful one. Hidden automatically once the queue drains.
function updateUnsavedBanner() {
  // Single, quiet save indicator (bottom-right corner). No separate centre
  // banner, no count, no 'tap to retry' -- retries run automatically. While any
  // change is still queued we just keep showing the 'Saving' pill; once the
  // queue drains the flush shows 'Saved' briefly and hides. Any leftover centre
  // banner from a previous build is removed on sight.
  var legacy = document.getElementById('sg-unsaved-banner');
  if (legacy && legacy.parentNode) legacy.parentNode.removeChild(legacy);
  if (outboxCount() > 0) sgSavePill('saving');
}

// Flush the whole queue in ONE request via the backend 'saveBatch' action, so a
// save is a single round-trip no matter how many records changed (the old code
// sent them one-by-one). The batch is size-bounded because JSONP is a GET and
// the encoded payload must stay within URL limits: small writes collapse into
// one request; a large queue drains across a few quick passes (at least one
// entry always goes, so a single big review still sends fine). A queued edit is
// cleared only when the server confirms it AND it wasn't superseded by a newer
// edit while in flight (matched on its timestamp) -- so no change is ever
// silently dropped. If the deployed backend predates saveBatch we permanently
// fall back to per-entry sends (still nothing is lost).
// A queued change the server keeps refusing (bad data, a missing column, a rule) stays
// queued, so nothing is ever lost, but it is retried less and less often instead of every
// 0.3 seconds from every open tab: 4 s, 8 s, 16 s ... up to 5 minutes. A newer edit to the
// same record replaces the entry (tries back to 0) and is sent straight away.
var OUTBOX_MAX_WAIT = 5 * 60 * 1000;
var _netFails = 0;      // whole-batch failures in a row (offline / timeout)
var _flushAt = 0;       // when the pending scheduled retry fires
function _retryWait(tries) { return Math.min(OUTBOX_MAX_WAIT, 2000 * Math.pow(2, Math.max(1, tries || 1))); }
function _markFailed(cur) { cur.tries = (cur.tries || 0) + 1; cur.next = Date.now() + _retryWait(cur.tries); }
function _isDue(e, now) { return !(e && e.next && e.next > now); }
function _nextDue() {
  var m = outbox(), t = Infinity;
  Object.keys(m).forEach(function (k) { var n = (m[k] && m[k].next) || 0; if (n < t) t = n; });
  return t;
}
function _flushSettle(delay) {
  _flushing = false;
  if (outboxCount() === 0) { sgSavePill('saved'); setTimeout(function () { sgSavePill('hide'); }, 1200); }
  else {
    var wait = typeof delay === 'number' ? delay : 2500, due = _nextDue();
    if (due !== Infinity) wait = Math.max(wait, due - Date.now());   // nothing due yet -> wait for the earliest one
    scheduleFlush(wait);
  }
  updateUnsavedBanner();
}
function _flushSequential(sending) {
  return sending.reduce(function (chain, s) {
    return chain.then(function () {
      return api(s.action, s.payload).then(function () {
        var mm = outbox(); if (mm[s.key] && mm[s.key].ts === s.ts) { delete mm[s.key]; _outboxSave(mm); }
        if (typeof _saveDelivered === 'function') _saveDelivered(s.key, s.ts);
      }).catch(function () {
        var mm = outbox(); if (mm[s.key] && mm[s.key].ts === s.ts) { _markFailed(mm[s.key]); _outboxSave(mm); }
      });
    });
  }, Promise.resolve());
}
function flushOutbox() {
  if (_flushing) return Promise.resolve();
  var m = outbox(), now = Date.now();
  var keys = Object.keys(m).filter(function (k) { return _isDue(m[k], now); });   // entries still waiting out a retry delay stay queued
  if (!keys.length) {
    var due = _nextDue();
    if (due !== Infinity) scheduleFlush(Math.max(300, due - now));
    updateUnsavedBanner(); return Promise.resolve();
  }
  _flushing = true; sgSavePill('saving');
  // Build a size-bounded batch (keep the encoded GET URL within limits).
  var sending = [], approx = 0, LIMIT = 4000;
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i], e = m[k];
    var sz = JSON.stringify(e.payload || {}).length + String(e.action || '').length + 8;
    if (sending.length && approx + sz > LIMIT) break;
    sending.push({ key: k, ts: e.ts, action: e.action, payload: e.payload });
    approx += sz;
  }
  if (_noBatch) return _flushSequential(sending).then(function () { _flushSettle(300); }, function () { _flushSettle(4000); });
  var ops = sending.map(function (s) { return { action: s.action, payload: s.payload }; });
  return api('saveBatch', { ops: ops }).then(function (res) {
    var results = (res && res.results) || [];
    var mm = outbox();
    sending.forEach(function (s, i) {
      var r = results[i]; var ok = r ? (r.ok !== false) : false; var cur = mm[s.key];
      if (ok) { if (cur && cur.ts === s.ts) delete mm[s.key]; if (typeof _saveDelivered === 'function') _saveDelivered(s.key, s.ts); }
      else if (cur && cur.ts === s.ts) _markFailed(cur);
    });
    _outboxSave(mm);
    _netFails = 0;
    _flushSettle(300); // more may remain (size-bounded) -> drain quickly; refused entries wait their turn
  }).catch(function (err) {
    if (err && /unknown action/i.test(err.message || '')) { _noBatch = true; return _flushSequential(sending).then(function () { _flushSettle(300); }, function () { _flushSettle(4000); }); }
    _netFails++;
    _flushSettle(Math.min(60000, 4000 * Math.pow(2, _netFails - 1))); // transient network/timeout -> keep queued, back off
  });
}
function scheduleFlush(delay) {
  var ms = delay || 3000, at = Date.now() + ms;
  if (_flushTimer) { if (at >= _flushAt) return; clearTimeout(_flushTimer); }   // a sooner retry replaces a later one
  _flushAt = at;
  _flushTimer = setTimeout(function () { _flushTimer = null; flushOutbox(); }, ms);
}

// Re-apply still-pending writes on top of a fresh server snapshot, so a
// background refresh can never blank out an edit that hasn't been saved yet.
function _listKeyFor(type) { return type === 'dept' ? 'depts' : (type === 'goalName' ? 'goalNames' : (type === 'category' ? 'categories' : null)); }
function _upsertInto(arr, obj) { if (!obj || obj.id == null) return; for (var i = 0; i < arr.length; i++) { if (arr[i].id === obj.id) { arr[i] = obj; return; } } arr.push(obj); }
function _removeFrom(arr, id) { for (var i = arr.length - 1; i >= 0; i--) { if (arr[i].id === id) arr.splice(i, 1); } }
function _addToList(settings, type, value) { var k = _listKeyFor(type); if (!k) return; settings[k] = settings[k] || []; if (settings[k].indexOf(value) === -1) settings[k].push(value); }
function _removeFromList(settings, type, value) { var k = _listKeyFor(type); if (!k || !settings[k]) return; settings[k] = settings[k].filter(function (v) { return v !== value; }); }
function applyOutboxTo(db) {
  var m = outbox();
  Object.keys(m).forEach(function (key) {
    var e = m[key]; if (!e) return; var a = e.action, p = e.payload || {};
    try {
      if (a === 'saveGoal') _upsertInto(db.goals, p);
      else if (a === 'deleteGoal') _removeFrom(db.goals, p.id);
      else if (a === 'saveMeasure') _upsertInto(db.measures || (db.measures = []), p);
      else if (a === 'deleteMeasure') _removeFrom(db.measures || (db.measures = []), p.id);
      else if (a === 'saveTask') _upsertInto(db.tasks, p);
      else if (a === 'deleteTask') _removeFrom(db.tasks, p.id);
      else if (a === 'saveReview') _upsertInto(db.reviews, p);
      else if (a === 'deleteReview') _removeFrom(db.reviews, p.id);
      else if (a === 'saveMember') _upsertInto(db.settings.members, p);
      else if (a === 'removeMember') _removeFrom(db.settings.members, p.id);
      else if (a === 'saveAdmin') _upsertInto(db.settings.admins, p);
      else if (a === 'removeAdmin') _removeFrom(db.settings.admins, p.id);
      else if (a === 'addListItem') _addToList(db.settings, p.type, p.value);
      else if (a === 'removeListItem') _removeFromList(db.settings, p.type, p.value);
    } catch (err) { /* ignore a single bad entry */ }
  });
}

// Retry leftover writes when the network returns and periodically as a safety net.
try {
  window.addEventListener('online', function () {
    // Back online: send everything now rather than waiting out the retry delays.
    var m = outbox(); Object.keys(m).forEach(function (k) { if (m[k]) delete m[k].next; }); _outboxSave(m);
    _netFails = 0; flushOutbox();
  });
  setInterval(function () { if (outboxCount()) flushOutbox(); }, 20000);
} catch (e) {}

function queuePush(action, payload) {
  _inflight++; sgSavePill('saving');
  api(action, payload).catch(function (e) { try { toast((e && e.message) || 'Save failed'); } catch (x) {} })
    .then(function () {
      _inflight--;
      if (_inflight <= 0) { _inflight = 0; sgSavePill('saved'); setTimeout(function () { sgSavePill('hide'); }, 1200); }
    });
}
function diffById(saveAction, delAction, kind, cur, prev) {
  cur = cur || []; prev = prev || [];
  var byId = {}; prev.forEach(function (x) { byId[x.id] = x; });
  var seen = {};
  cur.forEach(function (x) {
    seen[x.id] = 1;
    var was = byId[x.id];
    if (!was || JSON.stringify(was) !== JSON.stringify(x)) outboxAdd(kind + ':' + x.id, saveAction, x);
  });
  var dels = prev.filter(function (x) { return !seen[x.id]; });
  // SAFETY GUARD: real deletions happen one row at a time via the UI. A pass
  // that would delete many rows at once (or wipe a whole collection) is almost
  // certainly a bad refresh or bug, so we refuse it — no saved data is lost.
  // A goal can have several measures that go together when the goal is deleted, so measures get a higher limit.
  var bulk = kind === 'measure' ? 25 : 5, wipe = kind === 'measure' ? 25 : 3;
  if (dels.length >= bulk || (cur.length === 0 && prev.length >= wipe)) {
    console.warn('[SmartGoals] safety: skipped bulk delete of ' + dels.length + ' ' + kind + ' record(s)');
    try { toast('Safety guard: skipped an unexpected bulk delete (' + dels.length + ' ' + kind + '). Your data is intact.'); } catch (e) {}
    return;
  }
  dels.forEach(function (x) { outboxAdd(kind + ':' + x.id, delAction, { id: x.id }); });
}
function diffList(type, cur, prev) {
  cur = cur || []; prev = prev || [];
  cur.forEach(function (v) { if (prev.indexOf(v) === -1) outboxAdd('list:' + type + ':' + v, 'addListItem', { type: type, value: v }); });
  prev.forEach(function (v) { if (cur.indexOf(v) === -1) outboxAdd('list:' + type + ':' + v, 'removeListItem', { type: type, value: v }); });
}
function syncDiff() {
  if (!_shadow) { _shadow = deepCopy(DB); return; }
  var _obBefore = {}; try { var _oB = outbox(); Object.keys(_oB).forEach(function (k) { _obBefore[k] = _oB[k].ts; }); } catch (e) {}
  try {
    diffById('saveGoal', 'deleteGoal', 'goal', DB.goals, _shadow.goals);
    diffById('saveMeasure', 'deleteMeasure', 'measure', DB.measures, _shadow.measures);
    diffById('saveTask', 'deleteTask', 'task', DB.tasks, _shadow.tasks);
    diffById('saveReview', 'deleteReview', 'review', DB.reviews, _shadow.reviews);
    diffById('saveAdmin', 'removeAdmin', 'admin', DB.settings.admins, _shadow.settings.admins);
    diffList('dept',     DB.settings.depts,      _shadow.settings.depts);
    diffList('goalName', DB.settings.goalNames,  _shadow.settings.goalNames);
    diffList('category', DB.settings.categories, _shadow.settings.categories);
  } catch (e) { console.warn('[SmartGoals] sync error', e); }
  // Shadow can advance now: the change is durably queued in the outbox, which
  // keeps retrying until the server confirms it — so nothing is lost even if
  // the write below fails.
  try {
    var _touched = [], _oA = outbox();
    Object.keys(_oA).forEach(function (k) { if (_obBefore[k] !== _oA[k].ts) _touched.push({ key: k, ts: _oA[k].ts }); });
    if (_touched.length && typeof sgSaveToast === 'function') sgSaveToast(_touched);
  } catch (e) {}
  _shadow = deepCopy(DB);
  flushOutbox();
}

// ── read-only user badge (no role switcher in production) ──
renderUserBadge = function () {
  var el = document.getElementById('user-badge');
  if (el) {
    var labels = { admin: 'Admin', dept_head: 'Dept Head', member: 'Member' };
    el.innerHTML =
      '<span style="font-size:11px;color:var(--text3);margin-right:6px">' + esc(currentUser.name || '') + '</span>' +
      '<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--brand-lt);color:var(--brand);border:1px solid var(--brand-border)">' + (currentUser.role === 'admin' ? 'Admin' : (amIManager() ? 'Manager' : 'Member')) + '</span>';
  }
  var st = document.getElementById('nav-tab-settings'); if (st) st.style.display = canAccessSettings() ? '' : 'none';
  var rv = document.getElementById('nav-tab-reviews');  if (rv) rv.style.display = '';
  if (currentUser.role !== ROLES.ADMIN) currentDept = currentUser.dept || '';
};

// ── destructive bulk ops are unsafe on shared data ──
clearAll = function () { try { toast('Clear all is disabled in shared mode.'); } catch (e) {} };
importData = function () { try { toast('Import is disabled in shared mode.'); } catch (e) {} };

// ── MOUNT / PUBLIC API ──
// The two new database columns come from sql/ho-plan-new-measures.sql. Until it has been run, targets and ratings cannot be saved.
function sgMigrateMsg(kind) {
  var f = kind === 'sla' ? 'sql/ho-plan-new-sla.sql' : (kind === 'goal' ? 'sql/ho-plan-new-goal-measures.sql' : 'sql/ho-plan-new-measures.sql');
  return 'A database update is needed first. Run ' + f + ' in Supabase, then refresh.';
}
function sgMigrateNotice() {
  var el = document.getElementById('sg-migrate'); if (!el) return;
  var need = [];
  if (!HAS_MEASURES) need.push('<code>sql/ho-plan-new-measures.sql</code> (targets and quality ratings)');
  if (!HAS_GOAL_MEASURES) need.push('<code>sql/ho-plan-new-goal-measures.sql</code> (goal measures, which the score comes from)');
  el.hidden = !need.length;
  if (need.length) el.innerHTML = '<b>A database update is needed.</b> Run ' + need.join(' and ') + ' in the Supabase SQL editor. Until then those cannot be saved. Everything else works as before.';
}
function afterLoadRender() {
  sgMigrateNotice();
  resolveUser();
  populateAllSelects();
  renderUserBadge();
  applyFilterDefaults();
  renderSidebar();
  // a reload comes back to the tab that was open (the Settings tab only for admins)
  var _last = ''; try { _last = sessionStorage.getItem('hp_tab') || ''; } catch (e) {}
  if (_last && _last !== getCurrentPageId() && document.getElementById('page-' + _last) && !(_last === 'settings' && !canAccessSettings())) showPage(_last);
  else renderPage(getCurrentPageId());
  tfInit();
  if (!window.__hpFirstEnter) { window.__hpFirstEnter = 1; setTimeout(function () { try { hpEnter(); } catch (e) {} }, 60); }
  try { setTimeout(hpGlide, 200); } catch (e) {}
}
function mount() {
  var r = document.getElementById('sg-app');
  if (!r) { console.warn('[SmartGoals] #sg-app not found. Inject smart-goals.html before mount().'); return Promise.resolve(); }
  mounted = true;

  if (loadedOnce) {
    // repeat visit: paint instantly, refresh silently
    afterLoadRender();
    return loadAll(true).then(afterLoadRender).catch(function (e) { console.warn('[SmartGoals] background refresh failed:', e); });
  }
  // Instant paint from the last local snapshot (survives full page reloads),
  // then refresh from the server in the background — no long spinner.
  var snap = loadSnapshot();
  if (snap) {
    DB = {
      settings: {
        depts:      (snap.settings && snap.settings.depts)      || [],
        members:    hpBuildMembers(_hpEmps, snap.settings && snap.settings.depts),
        admins:     (snap.settings && snap.settings.admins)     || [],
        goalNames:  (snap.settings && snap.settings.goalNames)  || [],
        categories: (snap.settings && snap.settings.categories) || []
      },
      goals:   snap.goals   || [],
      measures: snap.measures || [],
      tasks:   snap.tasks   || [],
      reviews: snap.reviews || [],
      uiPrefs: loadUiPrefs()
    };
    _shadow = deepCopy(DB);     // baseline so any edit during refresh diffs correctly
    syncEnabled = true;         // edits made before the refresh still sync — no lost writes
    afterLoadRender();          // paint instantly, no spinner
    return loadAll(true).then(afterLoadRender)
      .catch(function (e) { console.warn('[SmartGoals] background refresh failed:', e); });
  }

  sgShowLoader();
  return loadAll()
    .then(afterLoadRender)
    .catch(function (e) { try { toast((e && e.message) || 'Could not load Smart Goals data'); } catch (x) {} })
    .then(function () { sgHideLoader(); });
}

window.SmartGoals = {
  mount: mount,
  reload: function () { return loadAll(true).then(afterLoadRender); },
  setUser: function (u) { if (u && u.email) { window.SMART_GOALS_USER = u; if (mounted) { resolveUser(); renderUserBadge(); renderPage(getCurrentPageId()); } } }
};

// ── In-app data refresh (no browser reload needed) ──
// Pulls the latest server data and re-renders the current page in place.
function sgRefresh() {
  var btn = document.getElementById('sg-refresh-btn');
  if (btn) { if (btn.classList.contains('loading')) return; btn.classList.add('loading'); }
  sgShowLoader();
  if (tfIsActive()) tfLoad(true);
  loadAll(true)
    .then(afterLoadRender)
    .then(function () { try { toast('Data refreshed'); } catch (e) {} })
    .catch(function (e) { try { toast((e && e.message) || 'Refresh failed'); } catch (x) {} })
    .then(function () { sgHideLoader(); if (btn) btn.classList.remove('loading'); });
}

// expose inline-handler functions used by the injected fragment
try { window.addSetting = addSetting; } catch(e){}
try { window.changeDept = changeDept; } catch(e){}
try { window.clearAll = clearAll; } catch(e){}
try { window.closeModal = closeModal; } catch(e){}
try { window.deleteGoal = deleteGoal; } catch(e){}
try { window.toggleGoalGroup = toggleGoalGroup; } catch(e){}
try { window.editGoalGroup = editGoalGroup; } catch(e){}
try { window.saveGoalGroup = saveGoalGroup; } catch(e){}
try { window.deleteGoalGroup = deleteGoalGroup; } catch(e){}
try { window.sgConfirmOk = sgConfirmOk; } catch(e){}
try { window.sgConfirmCancel = sgConfirmCancel; } catch(e){}
try { window.deleteReview = deleteReview; } catch(e){}
try { window.sgOpenItemRemarkModal = sgOpenItemRemarkModal; } catch(e){}




try { window.sgSaveItemRemark = sgSaveItemRemark; } catch(e){}
try { window.deleteTask = deleteTask; } catch(e){}
try { window.esc = esc; } catch(e){}
try { window.escJs = escJs; } catch(e){}
try { window.exportData = exportData; } catch(e){}
try { window.importData = importData; } catch(e){}
try { window.loadGoalsForReview = loadGoalsForReview; } catch(e){}
try { window.onRvDeptChange = onRvDeptChange; } catch(e){}
try { window.onSgDeptChange = onSgDeptChange; } catch(e){}
try { window.openAddAdminModal = openAddAdminModal; } catch(e){}
try { window.openAddDeptModal = openAddDeptModal; } catch(e){}
try { window.renderAdminPick = renderAdminPick; } catch(e){}
try { window.openDeptMembers = openDeptMembers; } catch(e){}
try { window.renderDeptMembers = renderDeptMembers; } catch(e){}
try { window.saveNewDept = saveNewDept; } catch(e){}
try { window.openAddMemberModal = openAddMemberModal; } catch(e){}
try { window.openEditMemberModal = openEditMemberModal; } catch(e){}
try { window.onMpDeptChange = onMpDeptChange; } catch(e){}
try { window.refreshMpDeptScopedDropdowns = refreshMpDeptScopedDropdowns; } catch(e){}
try { window.openAddTask = openAddTask; } catch(e){}
try { window.openEditTask = openEditTask; } catch(e){}
try { window.openGoalModal = openGoalModal; } catch(e){}
try { window.openReviewModal = openReviewModal; } catch(e){}
try { window.openRoleSwitcher = openRoleSwitcher; } catch(e){}
try { window.populateCatDropdown = populateCatDropdown; } catch(e){}
try { window.populateGoalMemberDropdown = populateGoalMemberDropdown; } catch(e){}
try { window.populateReviewMemberDropdown = populateReviewMemberDropdown; } catch(e){}
try { window.syncMgrEmail = syncMgrEmail; } catch(e){}
try { window.populateManagerDropdown = populateManagerDropdown; } catch(e){}
try { window.populateTaskGoalDropdown = populateTaskGoalDropdown; } catch(e){}
try { window.populateTaskMemberDropdown = populateTaskMemberDropdown; } catch(e){}
try { window.removeAdmin = removeAdmin; } catch(e){}
try { window.removeDept = removeDept; } catch(e){}
try { window.removeMember = removeMember; } catch(e){}
function switchDashSubtab(which){
  var p=document.getElementById('dash-subtab-plan'), r=document.getElementById('dash-subtab-review'), f=document.getElementById('dash-subtab-flow');
  if(p) p.style.display = which==='plan' ? '' : 'none';
  if(r) r.style.display = which==='review' ? '' : 'none';
  if(f) f.style.display = which==='flow' ? '' : 'none';
  var fb=document.getElementById('dash-filter-bar'); if(fb) fb.style.display = which==='flow' ? 'none' : '';
  var ww=document.getElementById('dash-week-wrap'); if(ww) ww.style.display = which==='review' ? 'none' : '';
  var pd=document.getElementById('page-dashboard'); if(pd) pd.classList.toggle('tf-wide', which==='flow');
  if(which==='flow') tfShow();
  var btns=document.querySelectorAll('#sg-app .dash-subtab-btn');
  Array.prototype.forEach.call(btns, function(b){ b.classList.toggle('active', b.getAttribute('data-subtab')===which); });
  try { hpEnter(); } catch (e) {}
}
try { window.switchDashSubtab = switchDashSubtab; } catch(e){}
try { window.renderDashboard = renderDashboard; } catch(e){}
try { window.openMemberAnalytics = openMemberAnalytics; } catch(e){}
try { window.renderPlan = renderPlan; } catch(e){}
try { window.renderReviews = renderReviews; } catch(e){}
try { window.rvSearch = rvSearch; window.rvPick = rvPick; window.rvToggle = rvToggle; window.rvPreview = rvPreview; window.rvQ = rvQ; } catch(e){}
try { window.renderSmartGoals = renderSmartGoals; } catch(e){}
try { window.mpSearchPeople = mpSearchPeople; window.mpPick = mpPick; window.mpDept = mpDept; window.mpWeek = mpWeek; window.mpToggle = mpToggle; window.mpSave = mpSave; window.mpErrClear = mpErrClear; window.mpDone = mpDone; } catch(e){}
try { window.dbOpenTask = dbOpenTask; window.dbOpenReview = dbOpenReview; } catch(e){}
try { window.sgpDept = sgpDept; window.sgpSearch = sgpSearch; window.sgpPick = sgpPick; window.sgpToggle = sgpToggle; window.sgAgRow = sgAgRow; window.sgAgSum = sgAgSum; window.sgTfReset = sgTfReset; window.sgTfDate = sgTfDate; window.sgErrClear = sgErrClear; window.sgAgWt = sgAgWt; window.sgGgWt = sgGgWt; window.sgAgRemoveRow = sgAgRemoveRow; window.openAddGoalModal = openAddGoalModal; window.saveNewGoal = saveNewGoal; } catch(e){}
try { window.sgRefresh = sgRefresh; } catch(e){}
try { window.saveGoal = saveGoal; } catch(e){}
try { window.exportPlanExcel = exportPlanExcel; } catch(e){}
try { window.saveNewAdmin = saveNewAdmin; } catch(e){}
try { window.saveNewMember = saveNewMember; } catch(e){}
try { window.saveReview = saveReview; } catch(e){}
try { window.saveTask = saveTask; } catch(e){}
try { window.selectDept = selectDept; } catch(e){}
try { window.selectSettingsDept = selectSettingsDept; } catch(e){}
try { window.selectDeptAndMember = selectDeptAndMember; } catch(e){}
try { window.showPage = showPage; } catch(e){}
try { window.openMeasureModal = openMeasureModal; window.saveMeasureForm = saveMeasureForm; window.deleteMeasureRow = deleteMeasureRow; window.sgAmRow = sgAmRow; window.sgAmRemoveRow = sgAmRemoveRow; window.sgAmSum = sgAmSum; } catch(e){}
try { window.hpHowOpen = hpHowOpen; } catch(e){}
try { window.switchRole = switchRole; } catch(e){}
try { window.toggleDept = toggleDept; } catch(e){}
try { window.toggleSidebar = toggleSidebar; } catch(e){}
try { window.updateMemberField = updateMemberField; } catch(e){}

// ═══════════════════════════════════════════════════════════════════════════
// TICKET FLOW — Dashboard subtab for Back Office - IT Ops only
// Reads NimbleWork ticket data from the two Apps Script trackers (FlowApi.gs
// doGet, JSONP). Boards, lanes and SLAs come from the Flow_* config tabs in
// each Google Sheet, so owners edit them there. Read-only: never writes.
// ═══════════════════════════════════════════════════════════════════════════
var FLOW_SOURCES = [
  // ▼▼▼  PASTE each Apps Script /exec URL and the FLOW_TOKEN logged by flowSetup()  ▼▼▼
  { key: 'issues', label: 'Issues Tracker',         url: 'https://script.google.com/macros/s/AKfycbwXGtui3BEEP2VrhUsDC9lNl8CoswXJlA-UX-B4w4QjnLIp5avnN1MQ3va2XVenCPSBjA/exec', token: 'afe6d8798e7e47ae8fe2006a9f8e76b3' },
  { key: 'work',   label: 'IT Ops Work Management', url: 'https://script.google.com/macros/s/AKfycbz3Dov42VgnFbJ0z56JMelbtobn4Ajd1n0e21SVDj2MZTcayrK1sdu022VoB3MD_yGVbQ/exec',    token: '7ca344bde1484a33a3ae145aff446db8' }
];
var FLOW_DEPT = 'Back Office - IT Ops';
var FLOW_TIMEOUT_MS = 45000;                 // per attempt; one automatic retry
var TF_HISTORY_MAX_AGE_MS = 4 * 36e5;        // history is rebuilt every 4 h, so re-download at most that often
// Firestore snapshot: the Apps Script timers overwrite one document per tracker
// (ticketFlow/<key>); reading it skips Apps Script entirely. Same SDK + app as app.js,
// so it uses the signed-in session. Falls back to Apps Script if missing or stale.
var FLOW_FIRESTORE_SDK = 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';
var FLOW_FIRESTORE_STALE_MS = 30 * 60000;
var TF_H = 36e5;
var TF = { raw: {}, boards: [], tickets: [], sources: [], loadedAt: 0, loading: null, tab: 'attention', page: 0, config: false, events: {} };

function tfIsFlowUser() {
  var e = window.__olfEmployee;
  return !!e && String(e.Dept || '').trim().toLowerCase() === FLOW_DEPT.toLowerCase();
}
function tfIsActive() {
  var el = document.getElementById('dash-subtab-flow');
  return !!el && el.style.display !== 'none';
}

// Called after every render pass. The fragment is re-injected on each visit,
// so the "land on Ticket Flow" switch runs once per visit.
function tfInit() {
  var btn = document.getElementById('dash-subtab-btn-flow');
  var app = document.getElementById('sg-app');
  if (!btn || !app) return;
  if (!tfIsFlowUser()) {
    btn.style.display = 'none';
    if (!window.__olfEmployeeLoaded && !tfInit._waiting) {
      tfInit._waiting = true;
      document.addEventListener('olf:profile-ready', function () { tfInit._waiting = false; tfInit(); }, { once: true });
    }
    return;
  }
  btn.style.display = '';
  if (app.getAttribute('data-tf-init') || !tfConfiguredSources().length) return;
  app.setAttribute('data-tf-init', '1');
  switchDashSubtab('flow');
}

function tfShow() {
  if (!TF.loadedAt) tfRestoreSnapshot();
  var staleMs = (TF.refreshMinutes || 10) * 60000;
  if (TF.loadedAt && !TF.fromSnapshot && Date.now() - TF.loadedAt < staleMs) { tfFillFilters(); tfRender(); return; }
  if (TF.loadedAt) { tfFillFilters(); tfRender(); }
  tfLoad(false);
}

// Last good response per tracker, kept in this browser so the tab paints
// instantly on the next visit while fresh data loads in the background.
function tfSnapKey() { var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon'; return 'hp_tf_snap_v2_' + u; }
function tfSaveSnapshot() {
  try {
    var res = Object.keys(TF.raw).filter(function (k) { return TF.raw[k].data; }).map(function (k) { return { key: k, data: TF.raw[k].data }; });
    var v = JSON.stringify({ at: Date.now(), res: res });
    if (v.length < 2500000) localStorage.setItem(tfSnapKey(), v); else localStorage.removeItem(tfSnapKey());
  } catch (e) {}
}
function tfRestoreSnapshot() {
  try {
    var v = JSON.parse(localStorage.getItem(tfSnapKey()) || 'null');
    if (!v || !v.res) return;
    var any = false;
    tfConfiguredSources().forEach(function (s) {
      var hit = v.res.filter(function (x) { return x.key === s.key; })[0];
      if (hit) { TF.raw[s.key] = { src: s, data: hit.data }; any = true; }
    });
    if (!any) return;
    tfIngest(tfRawList()); TF.loadedAt = v.at; TF.fromSnapshot = true;
  } catch (e) {}
}

// ── transport ──
function tfJsonp(src, params) {
  return new Promise(function (resolve, reject) {
    var cb = 'tfCb_' + Date.now() + '_' + Math.floor(Math.random() * 1e9);
    var script = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () { finish(new Error('Timed out')); }, FLOW_TIMEOUT_MS);
    function finish(err, data) {
      if (done) return; done = true; clearTimeout(timer);
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
      if (err) reject(err); else resolve(data);
    }
    window[cb] = function (res) {
      if (!res || res.ok === false) finish(new Error((res && res.error) || 'Server error'));
      else { var d = res.data; if (d && typeof d === 'object' && 'history' in res) d.history = res.history; finish(null, d); }
    };
    params.token = src.token;
    var qs = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k] == null ? '' : params[k]); }).join('&');
    script.src = src.url + '?' + qs + '&callback=' + cb + '&_t=' + Date.now();
    script.onerror = function () { finish(new Error('Network error')); };
    document.head.appendChild(script);
  });
}
var tfFs = null;
function tfFirestore() {
  if (!tfFs) tfFs = Promise.all([import('/firebase-config.js'), import(FLOW_FIRESTORE_SDK)])
    .then(function (m) { return { f: m[1], db: m[1].getFirestore(m[0].app) }; });
  return tfFs;
}
function tfReadSnapshotDoc(src) {
  return tfFirestore().then(function (x) { return x.f.getDoc(x.f.doc(x.db, 'ticketFlow', src.key)); }).then(function (snap) {
    var v = snap.exists() ? snap.data() : null;
    if (!v || !v.detail) throw new Error('no snapshot yet');
    var builtAt = v.builtAt && v.builtAt.toDate ? v.builtAt.toDate() : null;
    if (!builtAt || Date.now() - builtAt > FLOW_FIRESTORE_STALE_MS) throw new Error('snapshot older than 30 min');
    var d = JSON.parse(v.detail);
    d.history = v.history ? JSON.parse(v.history) : null;
    d.via = 'Firestore';
    return d;
  });
}

function tfConfiguredSources() {
  return FLOW_SOURCES.filter(function (s) { return s.url && s.url.indexOf('PASTE_') !== 0; });
}

function tfRawList() {
  return tfConfiguredSources().map(function (s) { return TF.raw[s.key] || { src: s }; });
}
function tfRebuild() { tfIngest(tfRawList()); tfFillFilters(); tfRender(true); }

function tfLoad(fresh) {
  if (TF.loading) return TF.loading;
  var srcs = tfConfiguredSources();
  if (!srcs.length) { TF.sources = []; tfRender(); return Promise.resolve(); }
  srcs.forEach(function (s) { TF.raw[s.key] = TF.raw[s.key] || { src: s }; TF.raw[s.key].loading = true; });
  if (!TF.sources.length) TF.sources = tfRawList().map(function (r) { return { src: r.src, loading: true }; });
  tfStatus('load');
  TF.loading = Promise.all(srcs.map(function (s) { return tfLoadOne(s, fresh); })).then(function () {
    TF.loading = null; TF.loadedAt = Date.now(); TF.fromSnapshot = false;
    tfRebuild();
  });
  return TF.loading;
}

// One tracker: shown as soon as it answers (the other may still be loading),
// retried once if slow, and its last good data kept if it still fails.
function tfLoadOne(s, fresh) {
  var prev = TF.raw[s.key] || { src: s };
  var oldHist = prev.data && prev.data.history;
  var histAt = oldHist && tfParse(oldHist.builtAt);
  var needHist = !(histAt && tfNow() - histAt < TF_HISTORY_MAX_AGE_MS);
  var attempt = function (left) {
    return tfJsonp(s, { action: 'data', fresh: fresh ? '1' : '', history: needHist ? '' : '0' }).catch(function (e) {
      if (left > 0) return new Promise(function (r) { setTimeout(r, 1500); }).then(function () { return attempt(left - 1); });
      throw e;
    });
  };
  var fsNote = '';
  return tfReadSnapshotDoc(s).catch(function (e) {
    fsNote = e && (e.code || e.message) || String(e);            // e.g. permission-denied, no snapshot yet
    return attempt(1).then(function (d) { if (d) { d.via = 'Apps Script'; d.fsNote = fsNote; } return d; });
  }).then(function (d) {
    if (d && !d.history && oldHist) d.history = oldHist;       // history not re-sent: keep ours
    TF.raw[s.key] = { src: s, data: d };
    tfSaveSnapshot();
  }, function (e) {
    TF.raw[s.key] = { src: s, data: prev.data, error: e.message || String(e) };
  }).then(function () {
    TF.raw[s.key].loading = false;
    tfRebuild();
  });
}

// Sheet dates arrive as the wall-clock the sheet shows ("2026-08-03T14:05:00").
function tfParse(s, shiftMin) {
  if (!s) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  var d = m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : new Date(s);
  if (isNaN(d)) return null;
  return shiftMin ? new Date(d.getTime() - shiftMin * 60000) : d;
}

function tfIngest(res) {
  var boards = [], tickets = [];
  TF.holidays = {};                                        // one list: holidays from every tracker
  res.forEach(function (r) { ((r.data && r.data.holidays) || []).forEach(function (d) { TF.holidays[d] = 1; }); });
  TF.sources = res.map(function (r) {
    if (!r.data) return { src: r.src, error: r.error, loading: r.loading };
    var d = r.data, st = d.settings || {};
    var resp = d.responsible || {};                        // Flow_Responsible: creator -> member in charge
    var shift = Number(st.stamp_shift_minutes) || 0;
    var atRisk = parseFloat(st.at_risk_pct); if (!(atRisk > 0)) atRisk = 75;
    TF.refreshMinutes = Number(st.refresh_minutes) || 10;
    TF.detailDays = Number(st.detail_days) || 45;
    var attnHrs = Number(st.attention_hours) || 72;
    var trackerName = String(st.tracker_name || r.src.label);
    var clock = tfClock(st);
    (d.boards || []).forEach(function (b) {
      var board = { uid: r.src.key + ':' + b.id, src: r.src, tracker: trackerName, id: b.id, label: b.label,
                    slaHours: Number(b.slaHours) || 0, atRisk: atRisk, attnHrs: attnHrs, lanes: b.lanes || [], sheet: b.sheet, clock: clock };
      board.keyIdx = {}; board.lanes.forEach(function (l, i) { board.keyIdx[l.key] = i; });
      boards.push(board);
      ((d.tickets || {})[b.id] || []).forEach(function (row) {
        var t = { id: row[0], by: row[1] || '', created: tfParse(row[2], shift), name: row[3] || '', archived: !!row[4],
                  stamps: (row[5] || []).map(function (s) { return tfParse(s, shift); }), board: board, shift: shift };
        t.responsible = resp[tfRespKey(t.by)] || '';
        tfApplyDetails(t, row[6]);
        if (t.deleted) return;
        tfCompute(t);
        tickets.push(t);
      });
      // history: closed before detail_days, compact [creator, createdMinute, laneOffsets...]
      var hist = d.history || {}, people = hist.people || [];
      ((hist.tickets || {})[b.id] || []).forEach(function (h) {
        var base = h[1];
        var t = { id: '', by: people[h[0]] || '', created: tfMinDate(base, shift), name: '', archived: true, history: true,
                  stamps: h.slice(2).map(function (o) { return o == null ? null : tfMinDate(base + o, shift); }), board: board, shift: shift };
        t.responsible = resp[tfRespKey(t.by)] || '';
        tfApplyDetails(t, null);
        tfCompute(t);
        tickets.push(t);
      });
    });
    return { src: r.src, name: trackerName, lastEventAt: tfParse(d.lastEventAt), generatedAt: tfParse(d.generatedAt),
             historyAt: d.history ? tfParse(d.history.builtAt) : null, sheetUrl: d.sheetUrl, settings: st, boards: d.boards || [],
             error: r.error, loading: r.loading, via: d.via || 'Apps Script', fsNote: d.fsNote || '', excluded: Number(d.excluded) || 0,
             clock: clock, respCount: Object.keys(resp).length };
  });
  TF.boards = boards; TF.tickets = tickets; TF.events = {};
}

// History minutes are the sheet's wall-clock; rebuild a local Date from them.
function tfMinDate(m, shiftMin) {
  var u = new Date(m * 60000);
  var d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes());
  return shiftMin ? new Date(d.getTime() - shiftMin * 60000) : d;
}

// Same matching as the sheet script: ignore case and extra spaces.
function tfRespKey(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }

// NimbleWork fields from Flow_Details (owners, due date, priority, ...).
// t.responsible (from Flow_Responsible) stands in for the creator wherever tickets are
// grouped by member; the creator itself is still shown as "Created by".
function tfApplyDetails(t, x) {
  x = x || {};
  t.owners = x.o || [];
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x.d || '');
  t.due = m ? new Date(+m[1], m[2] - 1, +m[3], 23, 59, 59) : null;     // end of the due day
  t.priority = x.p || ''; t.nwStatus = x.s || ''; t.nwClosed = x.c || '';
  t.blocked = x.br || x.f || ''; t.requestedBy = x.r || ''; t.category = x.k || '';
  t.changedBy = x.u || ''; t.changedAt = tfParse(x.at); t.deleted = !!x.x;
  t.people = [t.responsible || t.by].concat(t.owners).filter(function (p, i, a) { return p && a.indexOf(p) === i; });
}

// ── Time: everything is IST wall-clock ──
// Sheet times are parsed as local Dates carrying the IST wall-clock, so "now" must be
// the IST wall-clock too, whatever timezone the viewer's device is set to.
var TF_IST_MS = 330 * 60000;
function tfWall(ms) {
  var u = new Date(ms + TF_IST_MS);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
}
function tfNow() { return tfWall(Date.now()); }

// ── Working-day clock (Flow_Settings: sla_clock, work_days; Flow_Holidays) ──
// "working_days": non-working days and holidays are skipped; a working day counts 24h.
var TF_DOW = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
function tfClock(st) {
  var mode = String(st.sla_clock || 'working_days').trim().toLowerCase() === 'calendar' ? 'calendar' : 'working_days';
  var days = {};   // weekday -> true (every week) or { n: true } (only the Nth one of the month)
  String(st.work_days || 'Mon,Tue,Wed,Thu,Fri,Sat2,Sat4,Sat5').split(',').forEach(function (tok) {
    var m = /^\s*([a-z]{3})[a-z]*\s*(\d*)\s*$/i.exec(tok); if (!m || !(m[1].toLowerCase() in TF_DOW)) return;
    var d = TF_DOW[m[1].toLowerCase()];
    if (!m[2]) days[d] = true;
    else if (days[d] !== true) { days[d] = days[d] || {}; m[2].split('').forEach(function (n) { days[d][n] = true; }); }
  });
  if (!Object.keys(days).length) mode = 'calendar';
  return { mode: mode, days: days, label: mode === 'calendar' ? 'calendar hours' : 'working days (' + String(st.work_days || 'Mon,Tue,Wed,Thu,Fri,Sat2,Sat4,Sat5') + ')' };
}
function tfDayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function tfIsWorkDay(d, clock) {
  if (TF.holidays && TF.holidays[tfDayKey(d)]) return false;
  var rule = clock.days[d.getDay()];
  return rule === true || !!(rule && rule[Math.ceil(d.getDate() / 7)]);
}
// Milliseconds between a and b that fall on working days (or all of them on the calendar clock).
function tfWorkMs(a, b, clock) {
  if (!a || !b || b <= a) return 0;
  if (!clock || clock.mode === 'calendar') return b - a;
  var total = 0, day = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  while (day < b) {
    var next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    if (tfIsWorkDay(day, clock)) total += Math.min(+b, +next) - Math.max(+a, +day);
    day = next;
  }
  return total;
}
function tfSpanH(a, b, board) { return tfWorkMs(a, b, board && board.clock) / TF_H; }

// Derives stage segments, TAT (minus paused lanes) and SLA status for one ticket.
function tfCompute(t) {
  var lanes = t.board.lanes, now = tfNow(), clock = t.board.clock;
  var ev = [];
  t.stamps.forEach(function (d, i) { if (d) ev.push({ i: i, at: d }); });
  ev.sort(function (a, b) { return a.at - b.at; });
  var hasCompleted = lanes.some(function (l) { return l.type === 'Completed'; });
  var end = null;
  lanes.forEach(function (l, i) {
    var s = t.stamps[i];
    if (!s) return;
    if ((hasCompleted && l.type === 'Completed') || (!hasCompleted && i === lanes.length - 1)) { if (!end || s < end) end = s; }
  });
  var start = t.created || (ev[0] && ev[0].at) || null;
  var stop = end || now;
  t.done = !!end; t.closedAt = end;
  t.segs = [];
  var paused = 0;
  ev.forEach(function (e, k) {
    if (end && e.at >= end && lanes[e.i].type === 'Completed') return;
    var to = ev[k + 1] ? ev[k + 1].at : (t.done ? null : now);
    var seg = { i: e.i, from: e.at, to: to, open: !ev[k + 1] && !t.done };
    t.segs.push(seg);
    if (to && lanes[e.i].pausesSla) {
      var a = new Date(Math.max(+e.at, +start || 0)), b = new Date(Math.min(+to, +stop));
      paused += tfWorkMs(a, b, clock);
    }
  });
  t.cur = ev.length ? lanes[ev[ev.length - 1].i].label : '—';
  t.hrs = start ? Math.max(0, (tfWorkMs(start, stop, clock) - paused) / TF_H) : null;
  t.pausedHrs = paused / TF_H;
  var last = t.segs.length ? t.segs[t.segs.length - 1] : null;
  t.inStageHrs = last && last.open ? tfWorkMs(last.from, now, clock) / TF_H : 0;
  t.lastAt = ev.length ? ev[ev.length - 1].at : t.created;
  var sla = t.board.slaHours;
  if (!sla || t.hrs == null) t.sla = 'No SLA';
  else if (t.done) t.sla = t.hrs <= sla ? 'Within SLA' : 'Breached';
  else t.sla = t.hrs > sla ? 'Breached' : (t.hrs >= sla * t.board.atRisk / 100 ? 'At risk' : 'On track');
  t.overdue = !t.done && t.due && now > t.due ? (now - t.due) / TF_H : 0;
  // time to start = created -> first lane that is not a Ready/queue lane
  var firstWork = null;
  lanes.forEach(function (l, i) { var s = t.stamps[i]; if (s && l.type !== 'Ready' && (!firstWork || s < firstWork)) firstWork = s; });
  t.startHrs = firstWork && start ? tfWorkMs(start, firstWork, clock) / TF_H : null;
}

// ── helpers ──
function tfMedian(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function tfH(h) { return h == null ? '—' : h < 48 ? (h < 1 ? Math.round(h * 60) + 'm' : Math.round(h) + 'h') : (h / 24).toFixed(1) + 'd'; }
function tfD(d) { return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }) : '—'; }
function tfDT(d) { return d ? d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; }
function tfAgo(d) { if (!d) return '—'; var m = Math.round((tfNow() - d) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function tfChip(s) {
  var c = { 'Within SLA': 'ok', 'On track': 'neu', 'At risk': 'warn', 'Breached': 'bad', 'No SLA': 'neu' }[s] || 'neu';
  var i = { 'Within SLA': sgIc('check'), 'On track': '•', 'At risk': sgIc('alert'), 'Breached': sgIc('x'), 'No SLA': '–' }[s] || '';
  return '<span class="tf-chip ' + c + '">' + i + ' ' + esc(s) + '</span>';
}
function tfVal(id) { var el = document.getElementById(id); return el ? el.value : ''; }
function tfTip(e, html) {
  var tip = document.getElementById('tf-tip'); if (!tip) return;
  tip.innerHTML = html; tip.style.opacity = 1;
  tip.style.left = Math.max(8, Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = (e.clientY - tip.offsetHeight - 10) + 'px';
}
function tfTipHide() { var tip = document.getElementById('tf-tip'); if (tip) tip.style.opacity = 0; }
function tfBindTips(root, fn) {
  if (!root) return;
  root.querySelectorAll('[data-tip]').forEach(function (el) {
    el.addEventListener('mousemove', function (e) { tfTip(e, fn(el.getAttribute('data-tip'))); });
    el.addEventListener('mouseleave', tfTipHide);
  });
}

// ── filters ──
function tfFillFilters() {
  var srcEl = document.getElementById('tf-src'); if (!srcEl) return;
  var cur = srcEl.value;
  var names = TF.sources.filter(function (s) { return s.name; });
  srcEl.innerHTML = '<option value="">All trackers</option>' + names.map(function (s) { return '<option value="' + esc(s.src.key) + '">' + esc(s.name) + '</option>'; }).join('');
  if (names.some(function (s) { return s.src.key === cur; })) srcEl.value = cur;
  tfFillBoards();
  var byEl = document.getElementById('tf-by'), by = byEl.value;
  var people = {}, pri = {};
  TF.tickets.forEach(function (t) { t.people.forEach(function (p) { people[p] = 1; }); if (t.priority) pri[t.priority] = 1; });
  byEl.innerHTML = '<option value="">All members</option>' + Object.keys(people).sort().map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + '</option>'; }).join('');
  if (people[by]) byEl.value = by;
  var priEl = document.getElementById('tf-pri');
  if (priEl) {
    var cp = priEl.value, keys = Object.keys(pri).sort();
    priEl.innerHTML = '<option value="">Any priority</option>' + keys.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + '</option>'; }).join('');
    priEl.style.display = keys.length ? '' : 'none';
    if (pri[cp]) priEl.value = cp;
  }
}
function tfFillBoards() {
  var el = document.getElementById('tf-board'); if (!el) return;
  var src = tfVal('tf-src'), cur = el.value;
  var list = TF.boards.filter(function (b) { return !src || b.src.key === src; });
  el.innerHTML = '<option value="">All boards</option>' + list.map(function (b) { return '<option value="' + esc(b.uid) + '">' + esc(b.label) + '</option>'; }).join('');
  if (list.some(function (b) { return b.uid === cur; })) el.value = cur;
}
function tfOnSrcChange() { tfFillBoards(); tfRender(); }

function tfFiltered(ignoreBoard, ignoreBy) {
  var src = tfVal('tf-src'), bd = ignoreBoard ? '' : tfVal('tf-board'), p = tfVal('tf-period'), st = tfVal('tf-status'),
      sla = tfVal('tf-sla'), by = ignoreBy ? '' : tfVal('tf-by'), pri = tfVal('tf-pri'), q = tfVal('tf-q').trim().toLowerCase();
  var since = p === 'all' ? -Infinity : tfNow().getTime() - (+p) * 24 * TF_H;
  return TF.tickets.filter(function (t) {
    if (src && t.board.src.key !== src) return false;
    if (bd && t.board.uid !== bd) return false;
    var c = t.created || t.closedAt; if (p !== 'all' && (!c || c < since)) return false;
    if (st && (st === 'open') === t.done) return false;
    if (sla && t.sla !== sla) return false;
    if (by && t.people.indexOf(by) < 0) return false;
    if (pri && t.priority !== pri) return false;
    if (q && (t.id + ' ' + t.name).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}

// ── render ──
function tfStatus(state) {
  var el = document.getElementById('tf-status-strip'); if (!el) return;
  if (state === 'load' && !TF.sources.some(function (s) { return s.name; })) { el.innerHTML = '<span class="tf-dot load"></span> Loading ticket data from the trackers…'; return; }
  if (!tfConfiguredSources().length) {
    el.innerHTML = '<span class="tf-dot warn"></span> Ticket Flow is not connected yet. Set the Apps Script URLs in <b>FLOW_SOURCES</b> (smartgoal.js).';
    return;
  }
  var parts = TF.sources.map(function (s) {
    if (!s.name && s.loading) return '<span><span class="tf-dot load"></span> <b>' + esc(s.src.label) + '</b> · loading…</span>';
    if (!s.name) return '<span><span class="tf-dot err"></span> <b>' + esc(s.src.label) + '</b>: could not load (' + esc(s.error || 'no data') + '). It will retry on the next ⟳ Refresh.</span>';
    var dot = s.error ? 'warn' : (s.loading ? 'load' : '');
    var note = s.error ? ' · <span style="color:var(--amber)">tracker slow, showing its last data</span>' : (s.loading ? ' · updating…' : '');
    var via = '<span style="color:var(--text3)" title="' + esc(s.fsNote ? 'Firestore: ' + s.fsNote : 'Read from the Firestore snapshot') + '"> · via ' + esc(s.via) + '</span>';
    if (s.clock && s.clock.mode !== 'calendar') via += '<span style="color:var(--text3)" title="TAT and SLA skip non-working days and Flow_Holidays (' + Object.keys(TF.holidays || {}).length + ' holidays listed)"> · SLA in working days</span>';
    if (s.excluded) via += '<span style="color:var(--text3)" title="Tickets listed in this sheet\'s Flow_Excluded tab are left out of every number"> · ' + s.excluded + ' excluded</span>';
    return '<span><span class="tf-dot ' + dot + '"></span> <b>' + esc(s.name) + '</b>' + note + ' · last webhook ' + tfAgo(s.lastEventAt) + ' · data built ' + tfAgo(s.generatedAt) + via +
      (s.sheetUrl ? ' · <a href="' + esc(s.sheetUrl) + '" target="_blank" rel="noopener">Open sheet</a>' : '') + '</span>';
  });
  if (TF.fromSnapshot) parts.push('<span style="color:var(--text3)">Showing the copy saved ' + tfAgo(tfWall(TF.loadedAt)) + '</span>');
  if (state === 'load') parts.push('<span style="color:var(--text3)">Refreshing…</span>');
  else if (TF.loadedAt && !TF.fromSnapshot) parts.push('<span style="color:var(--text3)">Loaded ' + tfAgo(tfWall(TF.loadedAt)) + '</span>');
  el.innerHTML = parts.join('');
}

function tfRender(keepPage) {
  if (keepPage !== true) TF.page = 0;
  if (!document.getElementById('tf-main')) return;
  tfStatus(TF.loading ? 'load' : '');
  document.getElementById('tf-main').style.display = TF.config ? 'none' : '';
  document.getElementById('tf-config').style.display = TF.config ? '' : 'none';
  if (TF.config) { tfRenderConfig(); return; }
  var T = tfFiltered();
  var closed = T.filter(function (t) { return t.done; }), open = T.filter(function (t) { return !t.done; });
  var scored = closed.filter(function (t) { return t.sla !== 'No SLA'; });
  var met = scored.filter(function (t) { return t.sla === 'Within SLA'; }).length;
  var pct = scored.length ? Math.round(met / scored.length * 100) : null;
  var oldest = open.reduce(function (m, t) { return Math.max(m, t.hrs || 0); }, 0);
  var kpis = [
    ['Created', T.length, 'in selected period'],
    ['Closed', closed.length, 'reached a Completed lane'],
    ['Open now', open.length, open.filter(function (t) { return t.sla === 'At risk'; }).length + ' at risk'],
    ['Time to start', tfH(tfMedian(T.map(function (t) { return t.startHrs; }).filter(function (h) { return h != null; }))), 'median, created → first work lane'],
    ['Median TAT', tfH(tfMedian(closed.map(function (t) { return t.hrs; }).filter(function (h) { return h != null; }))), 'created → completed'],
    ['SLA met', pct == null ? '—' : pct + '%', met + ' of ' + scored.length + ' closed'],
    ['Breached', T.filter(function (t) { return t.sla === 'Breached'; }).length, 'closed late + open overdue'],
    ['Oldest open', open.length ? tfH(oldest) : '—', 'age of oldest ticket']
  ];
  document.getElementById('tf-kpis').innerHTML = kpis.map(function (k) {
    return '<div class="metric-card"><div class="metric-label">' + k[0] + '</div><div class="metric-val">' + k[1] + '</div><div class="metric-sub">' + k[2] + '</div></div>';
  }).join('');
  tfRenderTrend(T); tfRenderDwell(T); tfRenderBoards(tfFiltered(true)); tfRenderTickets(T);
  if (TF.reportOpen) tfRenderReport();
}

function tfRenderTrend(T) {
  var el = document.getElementById('tf-c-trend');
  if (!T.length) { el.innerHTML = '<div class="tf-empty">No tickets in this period.</div>'; return; }
  var p = tfVal('tf-period'), now = tfNow();
  var first = T.reduce(function (m, t) { var c = t.created || t.closedAt; return c && c < m ? c : m; }, now);
  var spanDays = p === 'all' ? Math.max(1, (now - first) / (24 * TF_H)) : +p;
  var unit = spanDays <= 31 ? 'day' : spanDays <= 200 ? 'week' : 'month';
  function bucketStart(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), unit === 'month' ? 1 : d.getDate());
    if (unit === 'week') x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
    return x;
  }
  function next(d) { var x = new Date(d); if (unit === 'day') x.setDate(x.getDate() + 1); else if (unit === 'week') x.setDate(x.getDate() + 7); else x.setMonth(x.getMonth() + 1); return x; }
  var from = bucketStart(p === 'all' ? first : new Date(now - spanDays * 24 * TF_H));
  var buckets = [];
  for (var d = from; d <= now && buckets.length < 400; d = next(d)) buckets.push({ at: d, cr: 0, cl: 0 });
  if (unit === 'month' && buckets.length > 24) buckets = buckets.slice(-24);
  function idx(d) { if (!d) return -1; for (var i = buckets.length - 1; i >= 0; i--) if (d >= buckets[i].at) return i; return -1; }
  T.forEach(function (t) { var i = idx(t.created); if (i >= 0) buckets[i].cr++; var j = idx(t.closedAt); if (j >= 0) buckets[j].cl++; });
  var W = 600, Ht = 220, L = 34, B = 24, top = 8, n = buckets.length;
  var max = Math.max(4, Math.max.apply(null, buckets.map(function (b) { return Math.max(b.cr, b.cl); })));
  var step = Math.ceil(max / 4), ymax = step * 4;
  var pw = (W - L) / n, bw = Math.max(1.5, Math.min(14, (pw - 4) / 2 - 1));
  function y(v) { return top + (Ht - top - B) * (1 - v / ymax); }
  function bar(x, v, c) {
    if (!v) return '';
    var yy = y(v), h = y(0) - yy, r = Math.min(3, h, bw / 2);
    return '<path d="M' + x + ',' + y(0) + ' V' + (yy + r) + ' Q' + x + ',' + yy + ' ' + (x + r) + ',' + yy + ' H' + (x + bw - r) + ' Q' + (x + bw) + ',' + yy + ' ' + (x + bw) + ',' + (yy + r) + ' V' + y(0) + ' Z" fill="' + c + '"/>';
  }
  var fmt = function (d) { return unit === 'month' ? d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); };
  var s = '';
  for (var k = 0; k <= 4; k++) s += '<line x1="' + L + '" x2="' + W + '" y1="' + y(k * step) + '" y2="' + y(k * step) + '" stroke="var(--tf-grid)"/><text x="' + (L - 6) + '" y="' + (y(k * step) + 4) + '" text-anchor="end">' + (k * step) + '</text>';
  var every = Math.ceil(n / 7);
  buckets.forEach(function (b, i) {
    var x0 = L + i * pw + (pw - 2 * bw - 2) / 2;
    s += '<g data-tip="' + i + '">' + bar(x0, b.cr, 'var(--tf-s1)') + bar(x0 + bw + 2, b.cl, 'var(--tf-s2)') +
         '<rect x="' + (L + i * pw) + '" y="' + top + '" width="' + pw + '" height="' + (Ht - top - B) + '" fill="transparent"/></g>';
    if (i % every === 0) s += '<text x="' + (L + i * pw + pw / 2) + '" y="' + (Ht - 6) + '" text-anchor="middle">' + fmt(b.at) + '</text>';
  });
  s += '<line x1="' + L + '" x2="' + W + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="var(--border2)"/>';
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="Created vs closed tickets per ' + unit + '">' + s + '</svg>';
  tfBindTips(el, function (i) {
    var b = buckets[+i];
    return (unit === 'day' ? '' : unit === 'week' ? 'Week of ' : '') + '<b>' + fmt(b.at) + '</b><br>Created: <b>' + b.cr + '</b> &nbsp; Closed: <b>' + b.cl + '</b>';
  });
}

function tfRenderDwell(T) {
  var el = document.getElementById('tf-c-dwell'), note = document.getElementById('tf-dwell-note');
  var bid = tfVal('tf-board');
  if (!bid) { // one board in scope? use it
    var uids = {}; T.forEach(function (t) { uids[t.board.uid] = 1; });
    var k = Object.keys(uids); if (k.length === 1) bid = k[0];
  }
  var b = TF.boards.filter(function (x) { return x.uid === bid; })[0];
  if (!b) { note.textContent = ''; el.innerHTML = '<div class="tf-empty">Stages differ per board. Choose a board above (or click one below).</div>'; return; }
  note.textContent = b.label + ' · median time in each stage';
  var rows = b.lanes.map(function (l, i) {
    var d = [];
    T.forEach(function (t) { if (t.board !== b) return; t.segs.forEach(function (s) { if (s.i === i && s.to && !s.open) d.push(tfSpanH(s.from, s.to, t.board)); }); });
    var over = l.targetHours ? d.filter(function (h) { return h > l.targetHours; }).length : 0;
    return { l: l, med: tfMedian(d), n: d.length, over: over };
  }).filter(function (r) { return r.l.type !== 'Completed'; });
  var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Math.max(r.med || 0, r.l.targetHours || 0); })));
  var rowH = 28, W = 480, LW = 160, Ht = rows.length * rowH + 4;
  var s = '';
  rows.forEach(function (r, i) {
    var y = i * rowH + 4, w = r.med ? Math.max(3, (W - LW - 70) * r.med / max) : 0;
    var lab = r.l.label.length > 24 ? r.l.label.slice(0, 23) + '…' : r.l.label;
    s += '<g data-tip="' + i + '"><rect x="0" y="' + (y - 2) + '" width="' + W + '" height="' + rowH + '" fill="transparent"/>' +
      '<text x="' + (LW - 8) + '" y="' + (y + 14) + '" text-anchor="end" style="fill:var(--text2)">' + esc(lab) + (r.l.pausesSla ? ' (paused)' : '') + '</text>' +
      (w ? '<path d="M' + LW + ',' + (y + 4) + ' H' + (LW + w - 4) + ' Q' + (LW + w) + ',' + (y + 4) + ' ' + (LW + w) + ',' + (y + 8) + ' V' + (y + 14) + ' Q' + (LW + w) + ',' + (y + 18) + ' ' + (LW + w - 4) + ',' + (y + 18) + ' H' + LW + ' Z" fill="var(--tf-s1)"/>' : '') +
      (r.l.targetHours ? '<line x1="' + (LW + (W - LW - 70) * r.l.targetHours / max) + '" x2="' + (LW + (W - LW - 70) * r.l.targetHours / max) + '" y1="' + (y + 1) + '" y2="' + (y + 21) + '" stroke="var(--text)" stroke-width="2" stroke-dasharray="3 2"/>' : '') +
      '<text x="' + (LW + w + 6) + '" y="' + (y + 15) + '" style="fill:var(--text);font-weight:600">' + (r.med == null ? 'no data' : tfH(r.med)) + '</text></g>';
  });
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + Ht + '" role="img" aria-label="Median time in each stage">' + s + '</svg>';
  tfBindTips(el, function (i) {
    var r = rows[+i];
    return '<b>' + esc(r.l.label) + '</b>' + (r.l.pausesSla ? ' (pauses SLA)' : '') + '<br>Median ' + tfH(r.med) + ' · ' + r.n + ' tickets' +
      (r.l.targetHours ? '<br>Target ' + r.l.targetHours + 'h (dashed line) · ' + r.over + ' over' : '');
  });
}

function tfRenderBoards(T) {
  var src = tfVal('tf-src'), sel = tfVal('tf-board');
  var list = TF.boards.filter(function (b) { return !src || b.src.key === src; });
  var body = document.getElementById('tf-t-boards');
  if (!list.length) { body.innerHTML = '<tr><td colspan="8" class="tf-empty">' + (tfConfiguredSources().length ? 'No boards configured.' : 'Not connected yet.') + '</td></tr>'; return; }
  body.innerHTML = list.map(function (b) {
    var bt = T.filter(function (t) { return t.board === b; });
    var c = bt.filter(function (t) { return t.done; }), o = bt.filter(function (t) { return !t.done; });
    var sc = c.filter(function (t) { return t.sla !== 'No SLA'; });
    var pct = sc.length ? Math.round(sc.filter(function (t) { return t.sla === 'Within SLA'; }).length / sc.length * 100) : null;
    var chip = pct == null ? '<span class="tf-chip neu">– none closed</span>' : pct >= 85 ? '<span class="tf-chip ok">' + sgIc('check') + ' ' + pct + '%</span>' : pct >= 60 ? '<span class="tf-chip warn">! ' + pct + '%</span>' : '<span class="tf-chip bad">' + sgIc('x') + ' ' + pct + '%</span>';
    return '<tr data-b="' + esc(b.uid) + '"' + (sel === b.uid ? ' class="tf-sel"' : '') + '><td><b>' + esc(b.label) + '</b></td><td>' + esc(b.tracker) + '</td>' +
      '<td class="tf-num">' + o.length + '</td><td class="tf-num">' + c.length + '</td><td class="tf-num">' + tfH(tfMedian(c.map(function (t) { return t.hrs; }).filter(function (h) { return h != null; }))) + '</td>' +
      '<td class="tf-num">' + (b.slaHours ? b.slaHours + 'h' : '—') + '</td><td>' + chip + '</td>' +
      '<td class="tf-num">' + (o.length ? tfH(Math.max.apply(null, o.map(function (t) { return t.hrs || 0; }))) : '—') + '</td></tr>';
  }).join('');
  body.querySelectorAll('tr[data-b]').forEach(function (tr) {
    tr.onclick = function () {
      var b = TF.boards.filter(function (x) { return x.uid === tr.getAttribute('data-b'); })[0];
      document.getElementById('tf-src').value = b.src.key; tfFillBoards();
      document.getElementById('tf-board').value = sel === b.uid ? '' : b.uid;
      tfRender();
    };
  });
}

// Ticket table tabs. "Attention" = open and past SLA, or sitting in its
// current stage for attention_hours (Flow_Settings, default 72) or more.
function tfNeedsAttention(t) {
  return !t.done && (t.sla === 'Breached' || t.inStageHrs >= t.board.attnHrs || t.overdue > 0 || !!t.blocked);
}
var TF_TABS = {
  attention: { note: 'Open tickets past their SLA or due date, blocked, or stuck in one stage for too long. Longest-waiting first.', head: 'Why',
               pick: function (T) { return T.filter(tfNeedsAttention).sort(function (a, b) { return (b.hrs || 0) - (a.hrs || 0); }); } },
  latest:    { note: 'Most recent activity first (any lane move, open or closed).', head: 'Last activity',
               pick: function (T) { return T.slice().sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); }); } },
  all:       { note: 'Every ticket in the current filters. Open first, oldest first.', head: 'Progress',
               pick: function (T) { return T.slice().sort(function (a, b) { return (a.done - b.done) || ((b.hrs || 0) - (a.hrs || 0)); }); } }
};
function tfSetTab(tab) { TF.tab = tab; tfRender(); }
function tfPage(n) { TF.page = n; tfRender(true); }
function tfPickBy(name) {
  var el = document.getElementById('tf-by'); if (!el) return;
  el.value = el.value === name ? '' : name;
  tfRender();
}
function tfWhy(t) {
  var out = [];
  if (t.sla === 'Breached') out.push('<span class="tf-chip bad">' + sgIc('x') + ' Over SLA by ' + tfH(t.hrs - t.board.slaHours) + '</span>');
  if (t.overdue > 0) out.push('<span class="tf-chip bad">' + sgIc('clock') + ' Due ' + tfH(t.overdue) + ' ago</span>');
  if (t.blocked) out.push('<span class="tf-chip bad" title="' + esc(t.blocked) + '">' + sgIc('block') + ' Blocked</span>');
  if (t.inStageHrs >= t.board.attnHrs) out.push('<span class="tf-chip warn">! ' + tfH(t.inStageHrs) + ' in ' + esc(t.cur) + '</span>');
  return '<span class="tf-why">' + out.join('') + '</span>';
}

function tfOwnerCell(t) {
  if (!t.owners.length) return '<span style="color:var(--text3)" title="' + (t.responsible ? 'Responsible member for ' + esc(t.by) + ' (no owner recorded yet)' : 'Creator (no owner recorded yet)') + '">' + esc(t.responsible || t.by) + '</span>';
  return '<span title="' + esc(t.owners.join(', ')) + '">' + esc(t.owners[0]) + (t.owners.length > 1 ? ' <span style="color:var(--text3)">+' + (t.owners.length - 1) + '</span>' : '') + '</span>';
}
function tfListable(t) { return !t.history; }

function tfRenderTickets(T) {
  T = T.filter(tfListable);
  var tab = TF_TABS[TF.tab] ? TF.tab : 'attention';
  document.querySelectorAll('#tf-tabs button').forEach(function (b) {
    var k = b.getAttribute('data-tab'), n = TF_TABS[k].pick(T).length, sp = b.querySelector('span');
    b.classList.toggle('active', k === tab);
    sp.textContent = '(' + n + ')';
    sp.classList.toggle('has', k === 'attention' && n > 0);
  });
  document.getElementById('tf-tab-note').textContent = TF_TABS[tab].note + ' Lists cover open tickets and those closed in the last ' + (TF.detailDays || 45) + ' days; charts and totals cover the whole period.';
  document.getElementById('tf-th-note').textContent = TF_TABS[tab].head;

  // member chips: counts for this tab, ignoring the creator filter so every name stays visible
  var by = tfVal('tf-by'), counts = {};
  TF_TABS[tab].pick(tfFiltered(false, true).filter(tfListable)).forEach(function (t) { t.people.forEach(function (p) { counts[p] = (counts[p] || 0) + 1; }); });
  var names = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
  var chip = function (n, c) {
    return '<button class="' + (n === by ? 'active' : '') + '" onclick="tfPickBy(\'' + escJs(n) + '\')" title="' +
      (n === by ? 'Clear filter' : 'Show only ' + esc(n)) + '">' + esc(n) + '<b>' + c + '</b></button>';
  };
  document.getElementById('tf-people').innerHTML = (names.length > 1 || by)
    ? names.slice(0, 12).map(function (n) { return chip(n, counts[n]); }).join('') + (by && !counts[by] ? chip(by, 0) : '')
    : '';

  var rows = TF_TABS[tab].pick(T);
  var size = +tfVal('tf-psize') || 10, pages = Math.max(1, Math.ceil(rows.length / size));
  if (TF.page >= pages) TF.page = pages - 1;
  var from = TF.page * size, slice = rows.slice(from, from + size);
  var body = document.getElementById('tf-t-tickets');
  body.innerHTML = slice.map(function (t, i) {
    var note = tab === 'attention' ? tfWhy(t)
      : tab === 'latest' ? '<span style="white-space:nowrap">' + tfAgo(t.lastAt) + '</span>'
      : '<span class="tf-lanes">' + t.board.lanes.map(function (_, j) { return '<span class="' + (t.stamps[j] ? 'on' : '') + '"></span>'; }).join('') + '</span>';
    return '<tr data-i="' + i + '"><td><b>' + esc(t.id) + '</b>' + (t.archived ? ' <span class="tf-chip neu" title="In the archive sheet">archived</span>' : '') + '</td>' +
      '<td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(t.name) + '">' + esc(t.name) + '</td>' +
      '<td>' + esc(t.board.label) + '</td><td>' + tfOwnerCell(t) + '</td><td>' + tfD(t.created) + '</td>' +
      '<td><span class="tf-stage">' + esc(t.cur) + '</span></td><td>' + note + '</td>' +
      '<td class="tf-num">' + tfH(t.hrs) + '</td><td>' + tfChip(t.sla) + '</td></tr>';
  }).join('') || '<tr><td colspan="9" class="tf-empty">' + (tab === 'attention' ? sgIc('check') + ' Nothing needs attention for these filters.' : 'No tickets match these filters.') + '</td></tr>';
  body.querySelectorAll('tr[data-i]').forEach(function (tr) { tr.onclick = function () { tfOpenDrawer(slice[+tr.getAttribute('data-i')]); }; });

  document.getElementById('tf-pager').innerHTML = rows.length > size
    ? '<span>Showing ' + (from + 1) + '–' + Math.min(from + size, rows.length) + ' of ' + rows.length + '</span>' +
      '<span style="display:flex;gap:6px;align-items:center">' +
      '<button class="btn btn-secondary btn-sm" ' + (TF.page ? 'onclick="tfPage(' + (TF.page - 1) + ')"' : 'disabled') + '>‹ Prev</button>' +
      '<span>Page ' + (TF.page + 1) + ' of ' + pages + '</span>' +
      '<button class="btn btn-secondary btn-sm" ' + (TF.page < pages - 1 ? 'onclick="tfPage(' + (TF.page + 1) + ')"' : 'disabled') + '>Next ›</button></span>'
    : '';
}

// ── drill-down drawer ──
function tfOpenDrawer(t) {
  var root = document.getElementById('tf-drawer-root'); if (!root) return;
  document.getElementById('tf-d-id').textContent = t.id;
  document.getElementById('tf-d-name').textContent = t.name;
  var lanes = t.board.lanes;
  var segByLane = {}; t.segs.forEach(function (s) { segByLane[s.i] = s; });
  var html = '<dl class="tf-kv">' +
    '<dt>Board</dt><dd>' + esc(t.board.label) + ' <span style="color:var(--text3)">(' + esc(t.board.tracker) + ')</span></dd>' +
    '<dt>Created by</dt><dd>' + esc(t.by || '—') + '</dd>' +
    (t.responsible && t.responsible !== t.by ? '<dt>Responsible</dt><dd>' + esc(t.responsible) + '</dd>' : '') +
    (t.owners.length ? '<dt>Owners</dt><dd>' + esc(t.owners.join(', ')) + '</dd>' : '') +
    (t.priority ? '<dt>Priority</dt><dd>' + esc(t.priority) + '</dd>' : '') +
    (t.due ? '<dt>Due date</dt><dd>' + tfD(t.due) + (t.overdue ? ' <span class="tf-chip bad">' + sgIc('clock') + ' ' + tfH(t.overdue) + ' overdue</span>' : '') + '</dd>' : '') +
    (t.blocked ? '<dt>Blocked</dt><dd><span class="tf-chip bad">' + sgIc('block') + '</span> ' + esc(t.blocked) + '</dd>' : '') +
    (t.requestedBy ? '<dt>Requested by</dt><dd>' + esc(t.requestedBy) + '</dd>' : '') +
    (t.category ? '<dt>Activity</dt><dd>' + esc(t.category) + '</dd>' : '') +
    (t.nwStatus ? '<dt>NimbleWork</dt><dd>' + esc(t.nwStatus) + (t.nwClosed && !isNaN(Date.parse(t.nwClosed)) ? ' · closed ' + tfD(tfWall(Date.parse(t.nwClosed))) : '') + '</dd>' : '') +
    (t.changedBy ? '<dt>Last change</dt><dd>' + esc(t.changedBy) + (t.changedAt ? ' · ' + tfAgo(t.changedAt) : '') + '</dd>' : '') +
    '<dt>Created</dt><dd>' + tfDT(t.created) + '</dd>' +
    (t.done ? '<dt>Completed</dt><dd>' + tfDT(t.closedAt) + '</dd>' : '') +
    '<dt>' + (t.done ? 'TAT' : 'Age') + '</dt><dd>' + tfH(t.hrs) + (t.pausedHrs ? ' <span style="color:var(--text3)">(excl. ' + tfH(t.pausedHrs) + ' paused)</span>' : '') + (t.board.slaHours ? ' · SLA ' + t.board.slaHours + 'h' : '') + '</dd>' +
    '<dt>SLA</dt><dd>' + tfChip(t.sla) + '</dd>' +
    (t.archived ? '<dt>Location</dt><dd>Archive sheet</dd>' : '') +
    '</dl><div style="font-weight:700;margin-bottom:10px">Stage timeline <span class="tf-note">(first time each lane was reached)</span></div><div class="tf-tl">' +
    lanes.map(function (l, i) {
      var st = t.stamps[i], sg = segByLane[i];
      var dur = sg && sg.to ? '<span class="tf-dur">' + (sg.open ? 'here for ' : '') + tfH(tfSpanH(sg.from, sg.to, t.board)) + (l.pausesSla ? ' (paused)' : '') + '</span>' : '';
      var over = sg && sg.to && l.targetHours && tfSpanH(sg.from, sg.to, t.board) > l.targetHours ? ' <span class="tf-chip bad">' + sgIc('x') + ' over ' + l.targetHours + 'h target</span>' : '';
      return '<div class="tf-tl-item' + (st ? '' : ' pending') + '"><div style="font-weight:600">' + esc(l.label) + dur + over + '</div><div class="tf-tl-sub">' + (st ? tfDT(st) : 'not reached') + '</div></div>';
    }).join('') + '</div><div id="tf-d-events"><div class="tf-note">Loading full movement history…</div></div>';
  document.getElementById('tf-d-body').innerHTML = html;
  root.classList.add('open');
  tfLoadEvents(t);
}
function tfCloseDrawer() { var r = document.getElementById('tf-drawer-root'); if (r) r.classList.remove('open'); }
function tfLoadEvents(t) {
  var key = t.board.src.key + ':' + t.id;
  var show = function (list) {
    var el = document.getElementById('tf-d-events');
    if (!el || document.getElementById('tf-d-id').textContent !== t.id) return;
    if (!list || !list.length) { el.innerHTML = '<div class="tf-note">No movement history logged for this ticket yet (history starts once the event log is switched on).</div>'; return; }
    var lanes = t.board.lanes;
    // edits fire webhooks too: keep only lane changes, and note how many edits happened in each lane
    var moves = [];
    list.forEach(function (e) {
      var last = moves[moves.length - 1];
      if (last && last.laneKey === e.laneKey) { last.edits++; return; }
      moves.push({ laneKey: e.laneKey, at: e.at, by: e.by, edits: 0 });
    });
    el.innerHTML = '<div style="font-weight:700;margin-bottom:10px">Full movement history <span class="tf-note">(' + moves.length + ' lane changes, incl. re-entries)</span></div><div class="tf-tl">' +
      moves.map(function (e) {
        var i = t.board.keyIdx[e.laneKey];
        var lab = i != null ? lanes[i].label : e.laneKey;
        return '<div class="tf-tl-item"><div style="font-weight:600">' + esc(lab) + '</div><div class="tf-tl-sub">' + tfDT(tfParse(e.at, t.shift)) +
          (e.by ? ' · by ' + esc(e.by) : '') + (e.edits ? ' · ' + e.edits + ' edit' + (e.edits > 1 ? 's' : '') + ' while here' : '') + '</div></div>';
      }).join('') + '</div>';
  };
  if (TF.events[key]) { show(TF.events[key]); return; }
  tfJsonp(t.board.src, { action: 'events', ticket: t.id })
    .then(function (list) { TF.events[key] = list || []; show(TF.events[key]); })
    .catch(function (e) { var el = document.getElementById('tf-d-events'); if (el) el.innerHTML = '<div class="tf-note">Could not load movement history (' + esc(e.message) + ').</div>'; });
}
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') tfCloseDrawer(); });

// ── configuration (read-only mirror of the Flow_* tabs) ──
function tfToggleConfig() {
  TF.config = !TF.config;
  var b = document.getElementById('tf-cfg-btn'); if (b) b.innerHTML = TF.config ? '← Back to dashboard' : sgIc('gear') + ' Configuration';
  tfRender();
}
function tfRenderConfig() {
  var el = document.getElementById('tf-config');
  var html = '<div class="tf-cfg-hint">The configuration lives in each tracker\'s Google Sheet, in the <code>Flow_Settings</code>, <code>Flow_Boards</code> and <code>Flow_Lanes</code> tabs. Anyone with edit access to the sheet can change it. ' +
    'Who is responsible for a creator\'s tickets is set in <code>Flow_Responsible</code> (Creator, Responsible Member). ' +
    'Changes show here after the cache expires, or straight away with <b>⟳ Refresh</b>. <b>Sheet Column</b> tells the dashboard where each lane\'s date is. <b>Pauses SLA</b> = Yes leaves that lane\'s time out of TAT. <b>Stage Target Hours</b> is optional.</div>';
  var ok = TF.sources.filter(function (s) { return s.name; });
  if (!ok.length) html += '<div class="tf-empty">No tracker is connected yet.</div>';
  ok.forEach(function (s) {
    var st = s.settings || {};
    html += '<div class="card" style="margin-bottom:16px"><div class="card-header"><span class="card-title">' + esc(s.name) + '</span>' +
      (s.sheetUrl ? '<a class="btn btn-secondary btn-sm" href="' + esc(s.sheetUrl) + '" target="_blank" rel="noopener">Open sheet to edit ↗</a>' : '') + '</div><div class="card-body">' +
      '<div style="font-size:12.5px;color:var(--text2);margin-bottom:12px">At risk at <b>' + esc(st.at_risk_pct != null ? st.at_risk_pct : 75) + '%</b> of SLA · needs attention after <b>' + esc(st.attention_hours || 72) + 'h</b> in one stage · lists cover <b>' + esc(st.detail_days || 45) + ' days</b> · history <b>' + esc(st.history_months || 24) + ' months</b> · events kept <b>' + esc(st.events_keep_days || 180) + ' days</b> · rebuilt every <b>' + esc(st.refresh_minutes || 10) + ' min</b>' +
      (Number(st.stamp_shift_minutes) ? ' · time correction <b>−' + esc(st.stamp_shift_minutes) + ' min</b>' : '') +
      ' · responsible members set for <b>' + (s.respCount || 0) + '</b> creator' + (s.respCount === 1 ? '' : 's') + '</div>';
    s.boards.forEach(function (b) {
      html += '<div class="sub-hd" style="margin-top:14px">' + esc(b.label) + ' <span style="color:var(--text3);font-weight:500">· board ' + esc(b.id) + ' · sheet "' + esc(b.sheet) + '"' + (b.archiveSheet ? ' + "' + esc(b.archiveSheet) + '"' : '') + ' · SLA ' + (b.slaHours ? esc(b.slaHours) + 'h' : 'none') + '</span></div>' +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Lane key</th><th>Label</th><th class="tf-num">Sheet column</th><th>Type</th><th>Pauses SLA</th><th class="tf-num">Stage target</th></tr></thead><tbody>' +
        b.lanes.map(function (l, i) {
          return '<tr style="cursor:default"><td>' + (i + 1) + '</td><td style="color:var(--text3)">' + esc(l.key) + '</td><td>' + esc(l.label) + '</td><td class="tf-num">' + esc(l.col) + '</td><td>' + esc(l.type) + '</td><td>' + (l.pausesSla ? 'Yes (pauses SLA)' : 'No') + '</td><td class="tf-num">' + (l.targetHours ? esc(l.targetHours) + 'h' : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    });
    html += '</div></div>';
  });
  el.innerHTML = html;
}

// ── Summary report: the task list table (Total / Closed / SLA Met) for a date range ──
// Each row of the table is one or more boards, as "<tracker key>:<board id>". Rows with no board
// are left blank for filling in by hand. To change what a row counts, edit boards here.
var TF_REPORT_ROWS = [
  { no: '1',   task: 'Issues and Rectification',                             boards: ['issues:67670'] },     // Issues Tracker
  { no: '2',   task: 'Requirement for Forms, Reports from Field',            boards: ['work:74957'] },       // Custom Requirements
  { no: '3',   task: 'Forms and Notifications',                              boards: ['work:70704'] },       // Forms and Notification
  { no: '4',   task: 'OMR Sheet Creation',                                   boards: ['work:70705'] },
  { no: '5.1', task: 'OMR Sheet Analysis within 3 days of first collection', boards: [] },
  { no: '6',   task: 'Release Testing (Reports)',                            boards: ['work:70707'] },       // Release Testing - Only IT Ops
  { no: '7',   task: 'Preload Setup',                                        boards: ['work:70706'] },
  { no: '8',   task: 'District Setup',                                       boards: ['work:70697'] },
  { no: '9',   task: 'User Registration and Confirmation',                   boards: ['work:74690'] },       // Auto Verification Requests
  { no: '10',  task: 'Adhoc requirements for data',                          boards: ['work:70708'] },       // Adhoc Requirements
  { no: '11',  task: 'Whatsapp',                                             boards: [], note: 'Slow' }
];

function tfDayStr(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function tfDayParse(s, endOfDay) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null;
  return endOfDay ? new Date(+m[1], m[2] - 1, +m[3], 23, 59, 59, 999) : new Date(+m[1], m[2] - 1, +m[3]);
}
function tfToggleReport() {
  TF.reportOpen = !TF.reportOpen;
  var el = document.getElementById('tf-report'); if (!el) return;
  el.style.display = TF.reportOpen ? '' : 'none';
  if (TF.reportOpen) {
    if (!document.getElementById('tf-rep-from').value) tfReportPreset('this'); else tfRenderReport();
  }
}
function tfReportPreset(which) {
  var now = tfNow(), from, to;
  if (which === 'last') { from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 0); }
  else if (which === '30') { from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29); to = now; }
  else { from = new Date(now.getFullYear(), now.getMonth(), 1); to = now; }
  document.getElementById('tf-rep-from').value = tfDayStr(from);
  document.getElementById('tf-rep-to').value = tfDayStr(to);
  tfRenderReport();
}

// Tickets created from the From date to the end of the To date, counted per task row.
// Closed = reached a Completed lane (as of now); SLA Met = closed within the board's SLA hours.
function tfReportCompute() {
  var from = tfDayParse(tfVal('tf-rep-from'), false), to = tfDayParse(tfVal('tf-rep-to'), true);
  if (!from || !to) return { error: 'Pick a From and a To date.' };
  if (from > to) return { error: 'The From date must be on or before the To date.' };
  var known = {}; TF.boards.forEach(function (b) { known[b.uid] = b; });
  var missing = [];
  var rows = TF_REPORT_ROWS.map(function (r) {
    var out = { no: r.no, task: r.task, note: r.note || '', boards: [], total: null, closed: null, met: null };
    if (!r.boards.length) return out;
    var uids = {};
    r.boards.forEach(function (u) { uids[u] = 1; if (known[u]) out.boards.push(known[u].label + ' (' + known[u].tracker + ')'); else missing.push(r.task); });
    out.total = out.closed = out.met = 0;
    TF.tickets.forEach(function (t) {
      if (!uids[t.board.uid]) return;
      var c = t.created || t.closedAt;
      if (!c || c < from || c > to) return;
      out.total++;
      if (t.done) { out.closed++; if (t.sla === 'Within SLA') out.met++; }
    });
    return out;
  });
  var months = Math.min.apply(null, TF.sources.filter(function (s) { return s.settings; }).map(function (s) { return Number(s.settings.history_months) || 24; }).concat([24]));
  var tooOld = from < new Date(tfNow().getTime() - months * 30.44 * 24 * TF_H);
  return { from: from, to: to, rows: rows, missing: missing.filter(function (x, i, a) { return a.indexOf(x) === i; }), tooOld: tooOld, months: months };
}

function tfRenderReport() {
  var body = document.getElementById('tf-rep-body'), note = document.getElementById('tf-rep-note');
  if (!body) return;
  if (!TF.tickets || !TF.tickets.length && !TF.sources.some(function (s) { return s.name; })) {
    body.innerHTML = ''; note.textContent = 'Ticket data is still loading…'; return;
  }
  var r = tfReportCompute();
  if (r.error) { body.innerHTML = ''; note.textContent = r.error; return; }
  body.innerHTML = r.rows.map(function (x) {
    if (x.note && x.total == null) return '<tr style="cursor:default"><td><b>' + esc(x.no) + '</b></td><td>' + esc(x.task) + '</td><td colspan="3" class="tf-rep-slow">' + esc(x.note) + '</td></tr>';
    var n = function (v) { return '<td class="tf-num">' + (v == null ? '' : v) + '</td>'; };
    return '<tr style="cursor:default"><td><b>' + esc(x.no) + '</b></td><td>' + esc(x.task) + '</td>' + n(x.total) + n(x.closed) + n(x.met) + '</tr>';
  }).join('');
  note.innerHTML = 'Counts tickets <b>created</b> between the two dates. <b>Closed</b> = reached a Completed lane (as of now). <b>SLA Met</b> = closed within the board\'s SLA hours' +
    (TF.sources.some(function (s) { return s.clock && s.clock.mode !== 'calendar'; }) ? ' (working days)' : '') + '. Rows with no board are blank to fill in by hand.' +
    (r.missing.length ? ' <span style="color:var(--red)">Board not loaded for: ' + esc(r.missing.join(', ')) + '.</span>' : '') +
    (r.tooOld ? ' <span style="color:var(--amber)">The From date is older than the ' + r.months + ' months of history kept, so counts may be incomplete.</span>' : '');
}

var _exceljsLoading = null;
function ensureExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (_exceljsLoading) return _exceljsLoading;
  _exceljsLoading = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    s.onload = function () { window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error('Excel library did not initialise')); };
    s.onerror = function () { _exceljsLoading = null; reject(new Error('Could not load the Excel library')); };
    document.head.appendChild(s);
  });
  return _exceljsLoading;
}

async function tfDownloadReport() {
  var r = tfReportCompute();
  if (r.error) { toast(r.error); return; }
  var aoa = [['S.no', 'Task List', 'Total', 'Closed', 'SLA Met']].concat(r.rows.map(function (x) {
    return x.note && x.total == null ? [x.no, x.task, x.note, '', ''] : [x.no, x.task, x.total == null ? '' : x.total, x.closed == null ? '' : x.closed, x.met == null ? '' : x.met];
  }));
  var period = 'Period: tickets created ' + tfDayStr(r.from) + ' to ' + tfDayStr(r.to);
  var defs = 'Total = tickets created in the period. Closed = reached a Completed lane (as of ' + tfDayStr(tfNow()) + '). SLA Met = closed within the board SLA hours.';
  var mapRows = [['S.no', 'Task List', 'Board(s) counted']].concat(r.rows.map(function (x) { return [x.no, x.task, x.boards.length ? x.boards.join('; ') : (x.note ? '' : '(none, fill in by hand)')]; }));
  var file = 'Ticket_Flow_Summary_' + tfDayStr(r.from) + '_to_' + tfDayStr(r.to) + '.xlsx';
  var slowRow = aoa.findIndex(function (a) { return a[0] === '11'; }) + 1;       // 1-based row of the merged "Slow" row

  try {
    var EJ = await ensureExcelJS();
    var wb = new EJ.Workbook(), ws = wb.addWorksheet('Summary');
    ws.addRows(aoa);
    ws.columns = [{ width: 8 }, { width: 58 }, { width: 14 }, { width: 14 }, { width: 14 }];
    var thin = { style: 'thin', color: { argb: 'FF000000' } }, border = { top: thin, left: thin, bottom: thin, right: thin };
    ws.eachRow(function (row, i) {
      row.height = i === 1 ? 30 : 24;
      row.eachCell({ includeEmpty: true }, function (c, j) {
        c.border = border;
        c.alignment = { vertical: 'middle', horizontal: j === 2 && i > 1 ? 'left' : 'center', wrapText: true, indent: j === 2 && i > 1 ? 1 : 0 };
        if (i === 1) { c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002060' } }; }
        else if (j === 1) c.font = { bold: true };
      });
    });
    if (r.rows.some(function (x) { return x.note && x.total == null; })) {
      ws.mergeCells(slowRow, 3, slowRow, 5);
      ws.getCell(slowRow, 3).font = { italic: true, size: 12 };
    }
    ws.getCell(aoa.length + 2, 1).value = period;
    ws.getCell(aoa.length + 3, 1).value = defs;
    ws.getCell(aoa.length + 2, 1).font = { bold: true };
    ws.getCell(aoa.length + 3, 1).font = { color: { argb: 'FF595959' } };
    var ws2 = wb.addWorksheet('Boards used');
    ws2.addRows(mapRows); ws2.columns = [{ width: 8 }, { width: 58 }, { width: 70 }];
    ws2.getRow(1).font = { bold: true };
    var buf = await wb.xlsx.writeBuffer();
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = file; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return;
  } catch (e) { /* no styled workbook: fall back to the plain one below */ }

  try {
    var XLSX = await ensureXLSX();
    var ws3 = XLSX.utils.aoa_to_sheet(aoa.concat([[], [period], [defs]]));
    ws3['!cols'] = [{ wch: 8 }, { wch: 58 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
    ws3['!merges'] = [{ s: { r: slowRow - 1, c: 2 }, e: { r: slowRow - 1, c: 4 } }];
    var wb3 = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb3, ws3, 'Summary');
    XLSX.utils.book_append_sheet(wb3, XLSX.utils.aoa_to_sheet(mapRows), 'Boards used');
    XLSX.writeFile(wb3, file);
  } catch (e) { toast('Could not load the Excel library'); }
}

// ── Excel export of the current ticket view ──
async function tfExportExcel() {
  var T = (TF_TABS[TF.tab] || TF_TABS.all).pick(tfFiltered().filter(tfListable));
  if (!T.length) { toast('Nothing to export'); return; }
  var XLSX;
  try { XLSX = await ensureXLSX(); } catch (e) { toast('Could not load the Excel library'); return; }
  var maxLanes = Math.max.apply(null, T.map(function (t) { return t.board.lanes.length; }));
  var head = ['Ticket ID', 'Name', 'Tracker', 'Board', 'Created By', 'Responsible', 'Owners', 'Priority', 'Due Date', 'Blocked', 'Created', 'Current Stage', 'Status', 'Completed', 'TAT / Age (hrs)', 'Paused (hrs)', 'SLA (hrs)', 'SLA Status', 'Archived'];
  for (var i = 1; i <= maxLanes; i++) head.push('Stage ' + i, 'Stage ' + i + ' Reached');
  var aoa = [head].concat(T.map(function (t) {
    var r = [t.id, t.name, t.board.tracker, t.board.label, t.by, t.responsible || t.by, t.owners.join(', '), t.priority, t.due || '', t.blocked, t.created || '', t.cur, t.done ? 'Closed' : 'Open', t.closedAt || '',
             t.hrs == null ? '' : Math.round(t.hrs * 100) / 100, Math.round(t.pausedHrs * 100) / 100, t.board.slaHours || '', t.sla, t.archived ? 'Yes' : ''];
    t.board.lanes.forEach(function (l, j) { r.push(l.label, t.stamps[j] || ''); });
    return r;
  }));
  var ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Ticket Flow');
  XLSX.writeFile(wb, 'Ticket_Flow_' + new Date().toISOString().slice(0, 10) + '.xlsx');
}

try { window.tfRender = tfRender; } catch(e){}
try { window.tfOnSrcChange = tfOnSrcChange; } catch(e){}
try { window.tfToggleConfig = tfToggleConfig; } catch(e){}
try { window.tfSetTab = tfSetTab; } catch(e){}
try { window.tfPage = tfPage; } catch(e){}
try { window.tfPickBy = tfPickBy; } catch(e){}
try { window.tfCloseDrawer = tfCloseDrawer; } catch(e){}
try { window.tfExportExcel = tfExportExcel; } catch(e){}
try { window.tfToggleReport = tfToggleReport; window.tfReportPreset = tfReportPreset; window.tfRenderReport = tfRenderReport; window.tfDownloadReport = tfDownloadReport; } catch(e){}

// auto-mount if the fragment is already present
(function () {
  function maybe() { if (document.getElementById('sg-app') && !mounted) mount(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybe); else maybe();
})();

})();
