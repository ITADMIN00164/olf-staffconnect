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
    depts: ['IT OPs','Communications','Program','Finance'],
    members: [
      {id:'m1',name:'IP',dept:'IT OPs',role:'dept_head'},
      {id:'m2',name:'MK',dept:'IT OPs',role:'member'},
      {id:'m3',name:'HT',dept:'IT OPs',role:'member'},
      {id:'m4',name:'VP',dept:'IT OPs',role:'member'},
      {id:'m5',name:'VT',dept:'IT OPs',role:'member'},
      {id:'m6',name:'SS',dept:'IT OPs',role:'member'},
      {id:'m7',name:'RD',dept:'IT OPs',role:'member'}
    ],
    admins: [
      {id:'a1', name:'Admin', email:'admin@example.com'}
    ],
    goalNames: ['Program Implementation','Support and Help','Roadmap Development','Team Monitoring'],
    categories: ['BA & Product','Organisation','Dist Support','App Support','Program Support','User Awareness and Training','Issues','Reviews','Meetings','Monitoring','Support']
  },
  goals: [],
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

function applyRoleFilter(items, type) {
  if (currentUser.role === ROLES.ADMIN) return items;
  if (currentUser.role === ROLES.DEPT_HEAD) return items.filter(i => i.dept === currentUser.dept);
  if (currentUser.role === ROLES.MEMBER) return items.filter(i => i.member === currentUser.name);
  return [];
}

function canAccessSettings() { return currentUser.role === ROLES.ADMIN; }
function canAccessReviews()  { return true; }
// SMART Goal add/edit/delete: the goal's owner, that dept's head, or an admin.
function canEditGoal(g) {
  if (currentUser.role === ROLES.ADMIN) return true;
  if (currentUser.role === ROLES.DEPT_HEAD && g && g.dept === currentUser.dept) return true;
  if (g && g.member === currentUser.name && currentUser.name) return true; // owner
  return false;
}
// Success Measures of a SMART Goal: editable by the member, their reporting
// manager and anyone above that manager in the reporting chain, plus the
// member's Dept Head and Admins. Everyone who can see the goal can view them.
function canEditSuccessMeasures(g) {
  if (!g) return false;
  if (currentUser.role === ROLES.ADMIN) return true;
  if (currentUser.role === ROLES.DEPT_HEAD && g.dept === currentUser.dept) return true;
  if (g.member && currentUser.name && g.member === currentUser.name) return true;
  return isAboveInChain(g.member, g.dept);
}
// True when the logged-in user is the member's reporting manager, or that
// manager's manager, and so on up the chain (followed by manager email).
function isAboveInChain(memberName, dept) {
  var me = _myEmail(); if (!me || !memberName) return false;
  var ms = (DB.settings && DB.settings.members) || [];
  var m = memberRecordByName(memberName, dept), seen = {};
  for (var hop = 0; m && hop < 12; hop++) {
    var mgr = _lc(m.managerEmail);
    if (!mgr || seen[mgr]) return false;
    if (mgr === me) return true;
    seen[mgr] = 1;
    m = ms.find(function (x) { return _lc(x.email) === mgr; }) || null;
  }
  return false;
}
function canEditTask(task) {
  if (currentUser.role === ROLES.ADMIN) return true;
  if (currentUser.role === ROLES.DEPT_HEAD && task.dept === currentUser.dept) return true;
  if (currentUser.role === ROLES.MEMBER && task.member === currentUser.name) return true;
  return false;
}
function canEditMemberScore(r) {
  // The MEMBER column is the person's own self-assessment. Admin can edit any;
  // otherwise only the member themselves, on their OWN review, regardless of
  // role -- so a Dept Head fills in their own member score too. It is never
  // editable by that person's dept head or reporting manager.
  if (currentUser.role === ROLES.ADMIN) return true;
  return !!(r && currentUser.name && r.member === currentUser.name);
}
function canEditMgrScore(r) {
  if (!r) return false;
  if (currentUser.role === ROLES.ADMIN) return true;
  // A Dept Head scores the Manager column for the OTHER members of their dept,
  // but NOT their own review: a Dept Head's own manager score belongs to that
  // Dept Head's reporting manager, never to themselves.
  if (currentUser.role === ROLES.DEPT_HEAD && r.dept === currentUser.dept && r.member !== currentUser.name) return true;
  if (isManagerOf(r.member, r.dept)) return true; // assigned reporting manager
  return false;
}

// ── Manager relationship (assigned per-member, not a role) ──────────
// The logged-in user's email lives in the module var currentEmail (set by
// resolveUser at login). A person is the 'manager' of a member iff that
// member's managerEmail matches currentEmail. This is a RELATIONSHIP layered
// on top of whatever Role the person holds; it never replaces Role.
function _lc(x) { return String(x == null ? '' : x).trim().toLowerCase(); }
function _myEmail() { return _lc(currentEmail); }
function memberRecordByName(name, dept) {
  var ms = (DB.settings && DB.settings.members) || [];
  var i;
  for (i = 0; i < ms.length; i++) { if (ms[i].name === name && (!dept || ms[i].dept === dept)) return ms[i]; }
  for (i = 0; i < ms.length; i++) { if (ms[i].name === name) return ms[i]; }
  return null;
}
function isManagerOf(memberName, dept) {
  var me = _myEmail(); if (!me || !memberName) return false;
  var m = memberRecordByName(memberName, dept);
  return !!(m && _lc(m.managerEmail) === me);
}
function myReportees() {
  var me = _myEmail(); if (!me) return [];
  return ((DB.settings && DB.settings.members) || []).filter(function (m) { return _lc(m.managerEmail) === me; });
}
function amIManager() { return myReportees().length > 0; }
// A review is visible if: admin (all) · dept head (own dept) · it's your own ·
// or you are the member's assigned reporting manager (works across departments).
function canViewReview(r) {
  if (!r) return false;
  if (currentUser.role === ROLES.ADMIN) return true;
  if (currentUser.role === ROLES.DEPT_HEAD && r.dept === currentUser.dept) return true;
  if (r.member === currentUser.name && currentUser.name) return true;
  if (isManagerOf(r.member, r.dept)) return true;
  return false;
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
  if (currentUser.role === ROLES.MEMBER) currentDept = '';
  else if (currentUser.role === ROLES.DEPT_HEAD && !currentDept) currentDept = currentUser.dept;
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

function save() { saveUiPrefs(); scheduleSnapshot(); if (syncEnabled) syncDiff(); }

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
function planBadge(p) { return `<span class="badge badge-${p==='Yes'?'yes':'no'}">${p}</span>`; }
function goalColor(g) {
  const map = {'Program Implementation':'gp-prog','Support and Help':'gp-supp','Roadmap Development':'gp-road','Team Monitoring':'gp-team'};
  return map[g] || 'gp-def';
}
function roleBadge(role) {
  const map = {member:['Member','badge-role-member'], dept_head:['Dept Head','badge-role-depthead'], admin:['Admin','badge-role-admin']};
  const [label,cls] = map[role]||map.member;
  return `<span class="badge ${cls}">${label}</span>`;
}
function pctColor(p) { return p>=80?'#3F6B2A':p>=50?'#C07C0A':'#C0392B'; }
function scoreClass(sc,mx) { const r=mx>0?sc/mx:0; return r>=.8?'score-hi':r>=.5?'score-mid':'score-lo'; }

// ═══════════════════ PHASE 0 — shared correctness helpers ═══════════════════
// Academic-year month order (June → May). MONTHS stays calendar-order.
const AY_MONTHS = ['June','July','August','September','October','November','December','January','February','March','April','May'];
function ayMonthPos(m){ var i = AY_MONTHS.indexOf(m); return i < 0 ? -1 : i; }
function ayPrevMonth(m){ var i = AY_MONTHS.indexOf(m); return i > 0 ? AY_MONTHS[i-1] : null; } // June has no previous within the AY

// A score is "entered" only if it's a real value (null/''/NaN = not entered).
// Post-migration, an untouched score is NULL and a manager-entered 0 counts.
function sgScoreEntered(v){ return v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && isNaN(v)); }
function sgScoreNum(v){ return sgScoreEntered(v) ? Number(v) : 0; }               // for arithmetic (unscored → 0)
function sgReadScore(raw){ var t = (raw == null ? '' : String(raw)).trim(); if (t === '') return null; var n = Number(t); return isNaN(n) ? null : n; } // blank → null, else number (incl 0)

// Dates: compare in IST, whole days only. Handles ISO (…Z), 'YYYY-MM-DD' and
// 'YYYY-MM-DD HH:MM:SS' consistently by reading the IST wall-clock calendar day.
function sgIstYMD(sv){ if(!sv) return null; var d=new Date(sv); if(isNaN(d.getTime())) return null; var ist=new Date(d.getTime()+5.5*3600000); return [ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()]; }
function sgIstTodayYMD(){ var ist=new Date(Date.now()+5.5*3600000); return [ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()]; }
function sgDaysLate(tgt, comp){ var a=sgIstYMD(tgt), b=sgIstYMD(comp); if(!a||!b) return null; return Math.round((Date.UTC(b[0],b[1],b[2]) - Date.UTC(a[0],a[1],a[2]))/86400000); } // +ve = completed late
function isTaskOverdue(t){ if(!t||!t.tgtDate) return false; var st=String(t.status||''); if(st==='Completed'||st==='Cancelled') return false; var tg=sgIstYMD(t.tgtDate); if(!tg) return false; var td=sgIstTodayYMD(); return Date.UTC(tg[0],tg[1],tg[2]) < Date.UTC(td[0],td[1],td[2]); }

// Single source of truth for a review's weighted performance + status.
// Per goal: (sum ManagerScore ÷ sum MaxScore) × Weightage, rounded, then summed
// — identical to the Reviews-tab card, so dashboard numbers always match.
function computeReviewPerformance(review){
  var items = (review && review.items) || [];
  var scored = items.some(function(i){ return sgScoreEntered(i.mgrScore); });
  var memEntered = items.some(function(i){ return sgScoreEntered(i.memberScore); });
  var status = scored ? 'scored' : (memEntered ? 'awaiting' : 'draft');
  var perf = 0;
  groupByGoal(items).forEach(function(grp){
    var gMax = grp.rows.reduce(function(a,x){ return a + (parseFloat(x.maxScore)||0); }, 0);
    var gMgr = grp.rows.reduce(function(a,x){ return a + sgScoreNum(x.mgrScore); }, 0);
    var w = parseFloat(grp.weightage)||0;
    perf += Math.round((gMax>0 ? gMgr/gMax : 0) * w);
  });
  return { performance: perf, status: status };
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
function computeMgrQuality(tasks){
  var pts={A:3,B:2,C:1}, graded=0, sum=0, completed=0;
  (tasks||[]).forEach(function(t){
    if (String(t.status)==='Completed') completed++;
    var g=String(t.managerGrade||'').trim().toUpperCase();
    if (pts[g]) { graded++; sum+=pts[g]; }
  });
  return { gradedCount: graded, completedCount: completed,
           coveragePct: completed>0 ? Math.round(graded/completed*100) : null,
           qualityPct: graded>0 ? Math.round(sum/(graded*3)*100) : null };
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

  populateYearSelect('sg-year-filter', {emptyLabel:'All Academic Years', selectCurrent:true});
  populateSelect('sg-dept-filter', depts, 'Select Department…');
  setSgMemberOptions();

  populateYearSelect('mp-year', {emptyLabel:'Academic Year…', selectCurrent:true});
  populateSelect('mp-month', MONTHS, 'Month…');
  populateSelect('mp-week', WEEKS, 'All Weeks');
  populateSelect('mp-dept', depts, 'Department…');
  // mp-goal & mp-member are scoped to the selected department + role
  refreshMpDeptScopedDropdowns();

  populateYearSelect('rv-year', {emptyLabel:'All Academic Years', selectCurrent:true});
  populateSelect('rv-month', MONTHS, 'All Months');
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

// Role-scoped member names for dept-scoped dropdowns:
//   admin -> members in the given dept; dept_head -> own dept; member -> self only.
function scopedMemberNames(dept) {
  if (currentUser.role === ROLES.MEMBER) return currentUser.name ? [currentUser.name] : [];
  if (currentUser.role === ROLES.DEPT_HEAD) return membersInDept(currentUser.dept).map(function(m){return m.name;});
  return membersInDept(dept).map(function(m){return m.name;});
}

// Reviews-only member scope: like scopedMemberNames, but ALSO includes the
// user themselves and everyone who reports to them (their reportees), even
// across departments. Used only by the Reviews tab so a Manager can pick a
// reportee to view/score. Does NOT widen Monthly Plan / SMART Goals scope.
// The signed-in person's own HO member row (by login email; by name as a fallback).
function sgMyMemberRow() {
  const members = (DB.settings && DB.settings.members) || [];
  const email = String(currentEmail || '').toLowerCase();
  return members.find(function(m){ return email && String(m.email || '').toLowerCase() === email; })
      || members.find(function(m){ return m.name && m.name === currentUser.name; }) || null;
}
// After a review is saved, point the Reviews filters at it so it shows straight away
// (a filter left on another month / member used to hide the review just saved).
function sgShowReviewInFilters(rec) {
  if (!rec) return;
  const el = function(id){ return document.getElementById(id); };
  const has = function(sel, v){ return !!sel && [...sel.options].some(function(o){ return o.value === v; }); };
  const y = el('rv-year'), mo = el('rv-month'), d = el('rv-dept'), mem = el('rv-member');
  if (y && y.value && y.value !== rec.year && has(y, rec.year)) y.value = rec.year;
  if (mo && mo.value && mo.value !== rec.month && has(mo, rec.month)) mo.value = rec.month;
  if (!mem || mem.style.display === 'none') return;            // own reviews only: no member filter
  if (d && d.value && d.value !== rec.dept && has(d, rec.dept)) {
    d.value = rec.dept;
    populateSelect('rv-member', reviewScopedMemberNames(rec.dept), 'Select Member…');
  }
  if (!has(mem, rec.member) && d && d.value) {
    d.value = '';
    populateSelect('rv-member', reviewScopedMemberNames(''), 'Select Member…');
  }
  if (has(mem, rec.member)) mem.value = rec.member;
}

function reviewScopedMemberNames(dept) {
  if (currentUser.role === ROLES.ADMIN) return membersInDept(dept).map(function(m){return m.name;});
  var set = {}, order = [];
  function add(n){ if (n && !set[n]) { set[n] = 1; order.push(n); } }
  if (currentUser.role === ROLES.DEPT_HEAD) membersInDept(currentUser.dept).forEach(function(m){ add(m.name); });
  add(currentUser.name);
  myReportees().forEach(function(m){ add(m.name); });
  return order;
}

// Monthly Plan: SMART Goal + Member dropdowns follow the selected department.
// The plan is view-open — EVERY role (members included) can pick any member of
// the selected department and view their plan. A member viewing a teammate sees
// read-only rows; viewing their own rows, they're editable. That edit gate is
// enforced per-row by canEditTask() in planCellHtml, not by hiding names here.
function refreshMpDeptScopedDropdowns() {
  const deptEl = document.getElementById('mp-dept'); if (!deptEl) return;
  const dept = deptEl.value || '';
  const goalPool = DB.goals.filter(function(g){ return !dept || g.dept === dept; });
  populateSelect('mp-goal', [...new Set(goalPool.map(function(g){return g.goal;}))], 'All SMART Goals');
  populateSelect('mp-member', membersInDept(dept).map(function(m){return m.name;}), 'All Members');
}
function onMpDeptChange() { refreshMpDeptScopedDropdowns(); renderPlan(); }

// Auto-populate the landing state of filters: current AY, current month, and
// (for non-admins) the user's own department. Only fills EMPTY fields, so it
// never overrides a selection the user already made.
function applyFilterDefaults() {
  const nowMonth = MONTHS[new Date().getMonth()];
  const ay = currentAcademicYear();
  const isAdmin = currentUser.role === ROLES.ADMIN;
  const myDept = currentUser.dept || '';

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
  // Reviews opens on the signed-in person's own review (this AY + month set above),
  // once per visit like the Monthly Plan member below, so picking someone else sticks.
  const rvMem = document.getElementById('rv-member');
  const me = sgMyMemberRow();
  if (rvMem && me && !rvMem.dataset.selfDefault && !rvMem.value) {
    if (![...rvMem.options].some(function(o){ return o.value === me.name; })) {
      const rvDeptEl = document.getElementById('rv-dept');
      if (rvDeptEl && me.dept && !rvDeptEl.value) { rvDeptEl.value = me.dept; populateSelect('rv-member', reviewScopedMemberNames(me.dept), 'Select Member…'); }
    }
    if ([...rvMem.options].some(function(o){ return o.value === me.name; })) rvMem.value = me.name;
    rvMem.dataset.selfDefault = '1';
  }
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
  // ...and on the current week of the month (Week 1 = days 1-7, ... Week 5 = 29-31),
  // once per visit like the member above, so "All Weeks" stays picked after a Refresh.
  const mpWeek = document.getElementById('mp-week');
  if (mpWeek && !mpWeek.dataset.weekDefault && !mpWeek.value &&
      (document.getElementById('mp-month') || {}).value === nowMonth) {
    mpWeek.value = 'Week ' + Math.min(5, Math.ceil(new Date().getDate() / 7));
    mpWeek.dataset.weekDefault = '1';
  }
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
    el.innerHTML = `<option value="">Select Department & Member first…</option>`;
    populateCatDropdown();
    return;
  }
  const goals = DB.goals.filter(g => g.dept===dept && g.member===member);
  const names = [...new Set(goals.map(g=>g.goal))];
  if (!names.length) {
    el.innerHTML = `<option value="">No SMART Goals found for this member</option>`;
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
    el.innerHTML = `<option value="">Select SMART Goal first…</option>`;
    return;
  }
  const goals = DB.goals.filter(g => g.dept===dept && g.member===member && g.goal===goal);
  const cats = [...new Set(goals.map(g=>g.cat))];
  if (!cats.length) {
    el.innerHTML = `<option value="">No activities found</option>`;
    return;
  }
  el.innerHTML = `<option value="">Select…</option>` + cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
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
function showPage(id) {
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t=>t.classList.remove('active'));
  document.getElementById('page-'+id).classList.add('active');
  const tabMap={dashboard:0,'smart-goals':1,'monthly-plan':2,reviews:3,settings:4};
  document.querySelectorAll('.nav-tab')[tabMap[id]]?.classList.add('active');
  renderPage(id);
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
  else if (currentUser.role === ROLES.DEPT_HEAD) depts = [currentUser.dept];
  else depts = currentUser.dept ? [currentUser.dept] : [];
  if (deptFilter) depts = depts.filter(d => d === deptFilter);
  return depts;
}

function svgDonut(segments, size, thickness) {
  size = size || 120; thickness = thickness || 16;
  const total = segments.reduce((a,s)=>a+(s.value||0),0);
  const r = (size - thickness) / 2;
  const c = size/2;
  const circumference = 2*Math.PI*r;
  let offset = 0;
  let circles = '';
  if (total <= 0) {
    circles = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${thickness}"/>`;
  } else {
    segments.forEach(s => {
      if (!s.value) return;
      const frac = s.value/total;
      const dash = frac*circumference;
      circles += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${thickness}" stroke-dasharray="${dash.toFixed(2)} ${(circumference-dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>`;
      offset += dash;
    });
  }
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="flex-shrink:0">${circles}<text x="${c}" y="${c}" text-anchor="middle" dominant-baseline="central" font-size="18" font-weight="800" fill="var(--text)">${total}</text></svg>`;
}

function donutLegend(segments) {
  return segments.map(s => `<div style="display:flex;align-items:center;gap:7px;font-size:12px;margin-bottom:6px">
    <span style="width:10px;height:10px;border-radius:2px;background:${s.color};flex-shrink:0"></span>
    <span style="flex:1;color:var(--text2)">${esc(s.label)}</span>
    <span style="font-weight:700">${s.value}</span>
  </div>`).join('');
}

// ═══════════════════ PHASE 1 — Review Overview (Dashboard) ═══════════════════
// Per-goal Manager-Score % for one review (ignores weightage; null if not scored).
function computeGoalScores(review){
  var items=(review&&review.items)||[];
  return groupByGoal(items).map(function(grp){
    var scored=grp.rows.some(function(x){return sgScoreEntered(x.mgrScore);});
    if(!scored) return {goal:grp.goal, scorePct:null};
    var gMax=grp.rows.reduce(function(a,x){return a+(parseFloat(x.maxScore)||0);},0);
    var gMgr=grp.rows.reduce(function(a,x){return a+sgScoreNum(x.mgrScore);},0);
    return {goal:grp.goal, scorePct:(gMax>0?Math.round(gMgr/gMax*100):0)};
  });
}
function _annReviews(list){ return (list||[]).map(function(r){ var c=computeReviewPerformance(r); return {r:r, perf:c.performance, status:c.status}; }); }
function _avgScoredPerf(list){ var a=_annReviews(list).filter(function(x){return x.status==='scored';}); return a.length?Math.round(a.reduce(function(s,x){return s+x.perf;},0)/a.length):null; }
function _perfCell(v){ return v==null?'<span style="color:var(--text3)">—</span>':'<span style="font-weight:700;color:'+pctColor(v)+'">'+v+'%</span>'; }
function _momCell(cur,prev){ if(cur==null||prev==null) return '—'; var d=cur-prev; return d>=0?'<span style="color:var(--green);font-weight:700">▲ +'+d+'</span>':'<span style="color:var(--red);font-weight:700">▼ '+d+'</span>'; }

function renderReviewOverview(){
  var el=document.getElementById('dash-review-score'); if(!el) return;
  var year=(document.getElementById('dash-year-filter')||{}).value||'';
  var month=(document.getElementById('dash-month-filter')||{}).value||'';
  var deptFilter=(document.getElementById('dash-dept-filter')||{}).value||currentDept;

  var base=applyRoleFilter(DB.reviews,'review'); if(year) base=base.filter(function(r){return r.year===year;});
  var scoped=base.slice(); if(deptFilter) scoped=scoped.filter(function(r){return r.dept===deptFilter;}); if(month) scoped=scoped.filter(function(r){return r.month===month;});

  var A=_annReviews(scoped);
  var filed=A.filter(function(x){return x.status!=='draft';}).length;
  var pending=A.filter(function(x){return x.status==='awaiting';}).length;
  var scoredArr=A.filter(function(x){return x.status==='scored';});
  var avgPerf=scoredArr.length?Math.round(scoredArr.reduce(function(s,x){return s+x.perf;},0)/scoredArr.length):null;

  var momVal='—', momTxt=month?'':'select a single month';
  if(month){
    var db=deptFilter?base.filter(function(r){return r.dept===deptFilter;}):base;
    var cur=_avgScoredPerf(db.filter(function(r){return r.month===month;}));
    var pm=ayPrevMonth(month);
    if(!pm){ momTxt='no prior month (June)'; }
    else { var prev=_avgScoredPerf(db.filter(function(r){return r.month===pm;}));
      momVal=_momCell(cur,prev);
      momTxt=(cur==null||prev==null)?('vs '+pm+' — not enough data'):('vs '+pm+' ('+prev+'% → '+cur+'%)'); }
  }

  var kpi='<div class="metrics-row" style="margin-bottom:14px">'
    +'<div class="metric-card"><div class="metric-label">Reviews Filed</div><div class="metric-val">'+filed+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Pending Mgr Score</div><div class="metric-val" style="color:var(--amber)">'+pending+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Mgr Scored</div><div class="metric-val" style="color:var(--green)">'+scoredArr.length+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Org Avg Performance</div><div class="metric-val">'+(avgPerf==null?'—':avgPerf+'%')+'</div><div class="metric-sub">'+(scoredArr.length?'n='+scoredArr.length+' scored':'no scored reviews')+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">MoM Change</div><div class="metric-val">'+momVal+'</div><div class="metric-sub">'+momTxt+'</div></div>'
    +'</div>';

  el.innerHTML=kpi
    +'<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:20px;align-items:start">'
      +'<div><div class="sub-hd">By Department</div>'+_reviewDeptTable(scoped,base,deptFilter,month)+'</div>'
      +'<div><div class="sub-hd">Performance Distribution</div>'+_reviewDonut(scoped)+'</div>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:20px;align-items:start;margin-top:16px">'
      +'<div>'+_reviewMemberTable(base,deptFilter,month)+'</div>'
      +'<div><div class="sub-hd">Avg Performance % — month-wise trend (org-wide'+(year?', '+esc(year):'')+')</div>'+_reviewTrend(base)+'</div>'
    +'</div>';
}

function _reviewTrend(base){
  var rows=AY_MONTHS.map(function(m){
    var sc=_annReviews(base.filter(function(r){return r.month===m;})).filter(function(x){return x.status==='scored';});
    if(!sc.length) return null;
    return {m:m, avg:Math.round(sc.reduce(function(s,x){return s+x.perf;},0)/sc.length), n:sc.length};
  }).filter(Boolean);
  if(!rows.length) return '<p style="color:var(--text3);font-size:12px;padding:6px 2px">No scored reviews yet for this academic year.</p>';
  return '<div style="display:flex;flex-direction:column;gap:6px">'+rows.map(function(x){
    return '<div style="display:flex;align-items:center;gap:10px">'
      +'<div style="width:80px;font-size:11px;color:var(--text2)">'+x.m+'</div>'
      +'<div class="bar" style="flex:1;height:14px"><div class="bar-fill" style="width:'+x.avg+'%;background:'+pctColor(x.avg)+'"></div></div>'
      +'<div style="width:96px;text-align:right;font-size:11px;font-weight:700">'+x.avg+'% <span style="font-weight:400;color:var(--text3)">(n='+x.n+')</span></div>'
    +'</div>';
  }).join('')+'</div>';
}

function _reviewDeptTable(scoped,base,deptFilter,month){
  var depts=deptsInScope(deptFilter);
  var head='<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Department</th><th style="text-align:center">Filed</th><th style="text-align:center">Pending</th><th style="text-align:center">Scored</th><th style="text-align:center">Avg Perf %</th><th style="text-align:center">MoM</th></tr></thead><tbody>';
  if(!depts.length) return head+'<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:16px">No department in scope for your role</td></tr></tbody></table></div>';
  var pm=month?ayPrevMonth(month):null;
  var rows=depts.map(function(d){
    var a=_annReviews(scoped.filter(function(r){return r.dept===d;}));
    var filed=a.filter(function(x){return x.status!=='draft';}).length;
    var pend=a.filter(function(x){return x.status==='awaiting';}).length;
    var sc=a.filter(function(x){return x.status==='scored';});
    var avg=sc.length?Math.round(sc.reduce(function(s,x){return s+x.perf;},0)/sc.length):null;
    var momCell='—';
    if(month&&pm){ var db=base.filter(function(r){return r.dept===d;});
      momCell=_momCell(_avgScoredPerf(db.filter(function(r){return r.month===month;})), _avgScoredPerf(db.filter(function(r){return r.month===pm;}))); }
    return '<tr><td style="font-weight:600">'+esc(d)+'</td>'
      +'<td style="text-align:center">'+filed+'</td>'
      +'<td style="text-align:center;color:var(--amber)">'+pend+'</td>'
      +'<td style="text-align:center;color:var(--green)">'+sc.length+'</td>'
      +'<td style="text-align:center">'+_perfCell(avg)+(sc.length?' <span style="font-size:10px;color:var(--text3)">(n='+sc.length+')</span>':'')+'</td>'
      +'<td style="text-align:center">'+momCell+'</td></tr>';
  }).join('');
  return head+rows+'</tbody></table></div>';
}

function _reviewDonut(scoped){
  var b={High:0,Medium:0,Low:0,Pending:0};
  _annReviews(scoped).forEach(function(x){
    if(x.status==='draft') return;                 // not filed → excluded from the distribution
    if(x.status!=='scored'){ b.Pending++; return; }
    if(x.perf>=80) b.High++; else if(x.perf>=50) b.Medium++; else b.Low++;
  });
  var seg=[{label:'High (≥80%)',value:b.High,color:'#3f6b2a'},{label:'Medium (50–79%)',value:b.Medium,color:'#c07c0a'},{label:'Low (<50%)',value:b.Low,color:'#c0392b'},{label:'Mgr Score Pending',value:b.Pending,color:'#8a9aaa'}];
  return '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;justify-content:center;padding:6px 0">'+svgDonut(seg)+'<div style="width:200px">'+donutLegend(seg)+'</div></div>';
}

function _reviewMemberTable(base,deptFilter,month){
  var dept=null;
  if(currentUser.role===ROLES.DEPT_HEAD) dept=currentUser.dept;
  else if(currentUser.role===ROLES.ADMIN && deptFilter) dept=deptFilter;
  else if(currentUser.role===ROLES.MEMBER) dept=currentUser.dept;
  if(!dept) return '<div style="margin-top:14px;padding:14px;text-align:center;color:var(--text3);font-size:12px;background:var(--surface2);border-radius:var(--radius)">Select a Department to see member-level performance.</div>';

  var refMonth=month;
  if(!refMonth){ for(var i=AY_MONTHS.length-1;i>=0;i--){ var mm=AY_MONTHS[i];
    if(_annReviews(base.filter(function(r){return r.dept===dept&&r.month===mm;})).some(function(x){return x.status==='scored';})){ refMonth=mm; break; } } }
  if(!refMonth) return '<div class="sub-hd" style="margin-top:14px">Member Performance — '+esc(dept)+'</div><p style="color:var(--text3);font-size:12px;padding:6px 2px">No scored reviews yet for this department.</p>';
  var pm1=ayPrevMonth(refMonth), pm2=pm1?ayPrevMonth(pm1):null;
  function mp(member,mm){ return mm?_avgScoredPerf(base.filter(function(r){return r.dept===dept&&r.member===member&&r.month===mm;})):null; }
  var members=(DB.settings.members||[]).filter(function(m){return m.dept===dept;}).map(function(m){return m.name;});
  var rows=members.map(function(mn){
    var a=mp(mn,refMonth), b=mp(mn,pm1), c=mp(mn,pm2);
    var flag=(a!=null&&b!=null&&a<50&&b<50)?'<span title="Low two months running" style="color:var(--red);font-weight:700">'+sgIc('alert')+'</span>':'';
    return '<tr><td>'+_memberLink(mn,dept)+'</td><td style="text-align:center">'+_perfCell(a)+'</td><td style="text-align:center">'+_perfCell(b)+'</td><td style="text-align:center">'+_perfCell(c)+'</td><td style="text-align:center">'+flag+'</td></tr>';
  }).join('');
  return '<div class="sub-hd" style="margin-top:14px">Member Performance — '+esc(dept)+' <span style="font-weight:400;color:var(--text3);font-size:11px">(reference: '+refMonth+')</span></div>'
    +'<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th style="text-align:center">'+refMonth+' %</th><th style="text-align:center">'+(pm1||'—')+' %</th><th style="text-align:center">'+(pm2||'—')+' %</th><th style="text-align:center">Flag</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:12px">No members in this department</td></tr>')+'</tbody></table></div>';
}

function _goalScoreTable(scoped){
  var map={};
  _annReviews(scoped).forEach(function(x){
    if(x.status!=='scored') return;
    computeGoalScores(x.r).forEach(function(gs){
      if(gs.scorePct==null) return;
      var key=x.r.dept+'||'+gs.goal;
      if(!map[key]) map[key]={dept:x.r.dept,goal:gs.goal,sum:0,n:0};
      map[key].sum+=gs.scorePct; map[key].n++;
    });
  });
  var arr=Object.keys(map).map(function(k){var o=map[k];o.avg=Math.round(o.sum/o.n);return o;});
  arr.sort(function(a,b){return a.avg-b.avg;});
  if(!arr.length) return '<p style="color:var(--text3);font-size:12px;padding:6px 2px">No scored SMART Goals in the current filter.</p>';
  var rows=arr.map(function(o){ return '<tr><td style="font-weight:600">'+esc(o.dept)+'</td><td>'+esc(o.goal)+'</td><td style="text-align:center">'+o.n+'</td><td style="text-align:center"><span style="font-weight:700;color:'+pctColor(o.avg)+'">'+o.avg+'%</span></td></tr>'; }).join('');
  return '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Department</th><th>SMART Goal</th><th style="text-align:center">Reviews Counted</th><th style="text-align:center">Avg Score %</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
}
// ═════════════════════════════════════════════════════════════════════════════

// ═══════════════════ PHASE 2 — Plan Overview (Dashboard) ═══════════════════
// Colour by variance magnitude: over-effort (positive) amber→red, under (negative) blue, <10% neutral.
function varColor(v){ if(v==null) return 'var(--text3)'; var a=Math.abs(v); if(a<10) return 'var(--text2)'; if(v>0) return a>=30?'#C0392B':'#C07C0A'; return a>=30?'#2E5FA3':'#4A78C0'; }
function _varCell(hv){ if(hv.variancePct==null) return '<span style="color:var(--text3)">—</span>'; var t=(hv.variancePct>0?'+':'')+hv.variancePct+'%'; return '<span style="font-weight:700;color:'+varColor(hv.variancePct)+'" title="'+(hv.estTotal||0)+'h est → '+(hv.actualTotal||0)+'h actual">'+t+'</span>'; }

function renderPlanOverview(){
  var el=document.getElementById('dash-plan-progress'); if(!el) return;
  var year=(document.getElementById('dash-year-filter')||{}).value||'';
  var month=(document.getElementById('dash-month-filter')||{}).value||'';
  var deptFilter=(document.getElementById('dash-dept-filter')||{}).value||currentDept;
  var base=applyRoleFilter(DB.tasks,'task'); if(year) base=base.filter(function(t){return t.year===year;});
  var scoped=base.slice(); if(deptFilter) scoped=scoped.filter(function(t){return t.dept===deptFilter;}); if(month) scoped=scoped.filter(function(t){return t.month===month;});
  var week=(document.getElementById('dash-week-filter')||{}).value||''; if(week) scoped=scoped.filter(function(t){return t.week===week;});

  // Two balanced full-width rows: wide tables on the left, their companion chart on the right.
  var total=scoped.length, done=scoped.filter(function(t){return t.status==='Completed';}).length, ip=scoped.filter(function(t){return t.status==='In Process';}).length, pend=scoped.filter(function(t){return t.status==='Pending';}).length;
  var overdue=scoped.filter(isTaskOverdue).length, onhold=scoped.filter(function(t){return t.status==='On Hold';}).length, cancelled=scoped.filter(function(t){return t.status==='Cancelled';}).length;
  var pct=total>0?Math.round(done/total*100):0, hv=computeHoursVariance(scoped), ic=computeItemsCompletion(scoped);
  var hvTxt=hv.variancePct==null?'—':(hv.variancePct>0?'+':'')+hv.variancePct+'%';
  var kpi='<div class="metrics-row" style="margin-bottom:16px">'
    +'<div class="metric-card"><div class="metric-label">Total Tasks</div><div class="metric-val">'+total+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Completed</div><div class="metric-val" style="color:var(--green)">'+done+'</div><div class="bar"><div class="bar-fill" style="width:'+pct+'%;background:var(--green)"></div></div><div class="metric-sub">'+pct+'% completion</div></div>'
    +'<div class="metric-card"><div class="metric-label">In Process</div><div class="metric-val" style="color:var(--amber)">'+ip+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Pending</div><div class="metric-val" style="color:var(--red)">'+pend+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">On Hold / Cancelled</div><div class="metric-val">'+onhold+'<span style="color:var(--text3)"> / </span>'+cancelled+'</div></div>'
    +'<div class="metric-card"><div class="metric-label">Overdue</div><div class="metric-val" style="color:var(--red)">'+overdue+'</div><div class="metric-sub">past target, not done</div></div>'
    +'<div class="metric-card"><div class="metric-label">Est vs Actual Hrs</div><div class="metric-val" style="color:'+varColor(hv.variancePct)+'">'+hvTxt+'</div><div class="metric-sub">'+(hv.estTotal||0)+'h → '+(hv.actualTotal||0)+'h</div></div>'
    +'<div class="metric-card"><div class="metric-label">Items Delivered</div><div class="metric-val">'+(ic.ratioPct==null?'—':ic.ratioPct+'%')+'</div><div class="metric-sub">'+(ic.actualTotal||0)+' / '+(ic.plannedTotal||0)+' items</div></div>'
    +'</div>';
  el.innerHTML=kpi+'<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:20px;align-items:start">'
      +'<div><div class="sub-hd">By Department</div>'+_planDeptTable(scoped,deptFilter)+'</div>'
      +'<div><div class="sub-hd">Status Distribution</div>'+_planDonut(scoped)+'</div>'
    +'</div>'
    +'<div style="display:grid;grid-template-columns:1.5fr 1fr;gap:20px;align-items:start;margin-top:16px">'
      +'<div>'+_planMemberTable(scoped,deptFilter)+'</div>'
      +'<div><div class="sub-hd">Completion % — month-wise trend (org-wide'+(year?', '+esc(year):'')+')</div>'+_planTrend(base)+'</div>'
    +'</div>';
}

function _planTrend(base){
  var rows=AY_MONTHS.map(function(m){
    var mt=base.filter(function(t){return t.month===m;});
    if(!mt.length) return null;
    var done=mt.filter(function(t){return t.status==='Completed';}).length;
    return {m:m, pct:Math.round(done/mt.length*100), n:mt.length};
  }).filter(Boolean);
  if(!rows.length) return '<p style="color:var(--text3);font-size:12px;padding:6px 2px">No tasks logged yet for this academic year.</p>';
  return '<div style="display:flex;flex-direction:column;gap:6px">'+rows.map(function(x){
    return '<div style="display:flex;align-items:center;gap:10px">'
      +'<div style="width:80px;font-size:11px;color:var(--text2)">'+x.m+'</div>'
      +'<div class="bar" style="flex:1;height:14px"><div class="bar-fill" style="width:'+x.pct+'%;background:'+pctColor(x.pct)+'"></div></div>'
      +'<div style="width:104px;text-align:right;font-size:11px;font-weight:700">'+x.pct+'% <span style="font-weight:400;color:var(--text3)">('+x.n+' tasks)</span></div>'
    +'</div>';
  }).join('')+'</div>';
}

function _planDeptTable(scoped,deptFilter){
  var depts=deptsInScope(deptFilter);
  var head='<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Department</th><th style="text-align:center">Total</th><th style="text-align:center">Completed</th><th style="text-align:center">% Complete</th><th style="text-align:center">Overdue</th><th style="text-align:center">Hrs Variance</th></tr></thead><tbody>';
  if(!depts.length) return head+'<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:16px">No department in scope for your role</td></tr></tbody></table></div>';
  var rows=depts.map(function(d){
    var dt=scoped.filter(function(t){return t.dept===d;});
    var done=dt.filter(function(t){return t.status==='Completed';}).length;
    var pct=dt.length?Math.round(done/dt.length*100):0;
    var od=dt.filter(isTaskOverdue).length;
    var hv=computeHoursVariance(dt);
    return {d:d,n:dt.length,done:done,pct:pct,od:od,hv:hv,vsort:(hv.variancePct==null?-Infinity:hv.variancePct)};
  });
  rows.sort(function(a,b){return b.vsort-a.vsort;}); // most over-effort first, "—" depts last
  var body=rows.map(function(x){
    return '<tr><td style="font-weight:600">'+esc(x.d)+'</td>'
      +'<td style="text-align:center">'+x.n+'</td>'
      +'<td style="text-align:center;color:var(--green)">'+x.done+'</td>'
      +'<td style="text-align:center"><div style="display:flex;align-items:center;gap:6px;justify-content:center"><div class="bar" style="width:52px;height:6px"><div class="bar-fill" style="width:'+x.pct+'%;background:'+pctColor(x.pct)+'"></div></div><span style="font-size:11px;font-weight:700">'+x.pct+'%</span></div></td>'
      +'<td style="text-align:center">'+(x.od>0?'<span style="color:var(--red);font-weight:700">'+x.od+'</span>':'0')+'</td>'
      +'<td style="text-align:center">'+_varCell(x.hv)+'</td></tr>';
  }).join('');
  return head+body+'</tbody></table></div>';
}

function _planDonut(scoped){
  var agg={Completed:0,'In Process':0,Pending:0,'On Hold':0,Cancelled:0,Planned:0};
  scoped.forEach(function(t){ if(agg[t.status]!==undefined) agg[t.status]++; });
  var seg=[{label:'Completed',value:agg['Completed'],color:'#3f6b2a'},{label:'In Process',value:agg['In Process'],color:'#c07c0a'},{label:'Pending',value:agg['Pending'],color:'#c0392b'},{label:'On Hold',value:agg['On Hold'],color:'#2e5fa3'},{label:'Cancelled',value:agg['Cancelled'],color:'#5a6b7a'},{label:'Planned',value:agg['Planned'],color:'#a0adba'}];
  return '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;justify-content:center;padding:6px 0">'+svgDonut(seg)+'<div style="width:200px">'+donutLegend(seg)+'</div></div>';
}

function _planMemberTable(scoped,deptFilter){
  var dept=null;
  if(currentUser.role===ROLES.DEPT_HEAD) dept=currentUser.dept;
  else if(currentUser.role===ROLES.ADMIN && deptFilter) dept=deptFilter;
  else if(currentUser.role===ROLES.MEMBER) dept=currentUser.dept;
  if(!dept) return '<div style="margin-top:14px;padding:14px;text-align:center;color:var(--text3);font-size:12px;background:var(--surface2);border-radius:var(--radius)">Select a Department to see member-level plan performance.</div>';
  var members=(DB.settings.members||[]).filter(function(m){return m.dept===dept;}).map(function(m){return m.name;});
  var rows=members.map(function(mn){
    var mt=scoped.filter(function(t){return t.dept===dept&&t.member===mn;});
    var done=mt.filter(function(t){return t.status==='Completed';}).length;
    var pct=mt.length?Math.round(done/mt.length*100):0;
    var od=mt.filter(isTaskOverdue).length;
    var hv=computeHoursVariance(mt);
    return '<tr><td>'+_memberLink(mn,dept)+'</td>'
      +'<td style="text-align:center">'+mt.length+'</td>'
      +'<td style="text-align:center">'+(mt.length?'<span style="font-weight:700;color:'+pctColor(pct)+'">'+pct+'%</span>':'<span style="color:var(--text3)">—</span>')+'</td>'
      +'<td style="text-align:center">'+(od>0?'<span style="color:var(--red);font-weight:700">'+od+'</span>':'0')+'</td>'
      +'<td style="text-align:center">'+_varCell(hv)+'</td></tr>';
  }).join('');
  return '<div class="sub-hd" style="margin-top:14px">Member Plan Performance — '+esc(dept)+'</div>'
    +'<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th style="text-align:center">Total Tasks</th><th style="text-align:center">% Complete</th><th style="text-align:center">Overdue</th><th style="text-align:center">Hrs Variance</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:12px">No members in this department</td></tr>')+'</tbody></table></div>';
}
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

// ── Placement 2: Review Assist panel (reviewer-only, in the review scoring modal) ──
function renderReviewAssist(){
  var el=document.getElementById('review-assist'); if(!el) return; el.innerHTML='';
  var year=(document.getElementById('rf-year')||{}).value||'';
  var month=(document.getElementById('rf-month')||{}).value||'';
  var dept=(document.getElementById('rf-dept')||{}).value||'';
  var member=(document.getElementById('rf-member')||{}).value||'';
  if(!member||!dept||!month) return;
  var isReviewer = currentUser.role===ROLES.ADMIN
    || (currentUser.role===ROLES.DEPT_HEAD && dept===currentUser.dept)
    || isManagerOf(member,dept);
  if(!isReviewer || member===currentUser.name) return;   // hidden from the member during self-review

  var met=memberMonthMetrics(member,dept,year,month);
  var pm=ayPrevMonth(month); var prev=pm?memberMonthMetrics(member,dept,year,pm):null;
  function cell(label,val){ return '<div style="flex:1;min-width:120px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.05em;font-weight:600">'+label+'</div><div style="font-size:14px;font-weight:700;margin-top:2px">'+val+'</div></div>'; }
  var hvTxt=met.hv.variancePct==null?'—':'<span style="color:'+varColor(met.hv.variancePct)+'">'+(met.hv.variancePct>0?'+':'')+met.hv.variancePct+'%</span>';
  var it=met.ic.ratioPct==null?'—':'<span style="color:'+pctColor(met.ic.ratioPct)+'">'+met.ic.ratioPct+'%</span>'+_arrow(met.ic.ratioPct, prev&&prev.ic.ratioPct);
  var q=met.q.qualityPct==null?'—':'<span style="color:'+pctColor(met.q.qualityPct)+'">'+met.q.qualityPct+'%</span>'+(met.q.coveragePct==null?'':' <span style="font-size:10px;color:var(--text3);font-weight:400">('+met.q.coveragePct+'% graded)</span>');
  var ot=met.ot.onTimePct==null?'—':'<span style="color:'+pctColor(met.ot.onTimePct)+'">'+met.ot.onTimePct+'%</span>'+_arrow(met.ot.onTimePct, prev&&prev.ot.onTimePct);

  el.innerHTML='<div style="border:1px solid var(--border);border-radius:var(--radius);padding:12px 14px;margin-bottom:14px;background:var(--surface2)">'
    +'<div style="font-size:12px;font-weight:700;margin-bottom:8px">'+sgIc('chart')+' Plan Effectiveness Snapshot — '+esc(member)+', '+esc(month)+(year?' '+esc(year):'')+' <span style="font-weight:400;color:var(--text3)">('+met.n+' tasks)</span></div>'
    +'<div style="display:flex;gap:16px;flex-wrap:wrap">'+cell('Est vs Actual Hrs',hvTxt)+cell('Items Completion',it)+cell('Mgr Quality',q)+cell('On-Time Completion',ot)+'</div>'
    +'<div style="font-size:10px;color:var(--text3);margin-top:8px">Reviewer-only · ▲/▼ vs '+(pm||'previous month')+'</div></div>';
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

// ── #1 Watchlist ──
function renderWatchlist(){
  var el=document.getElementById('dash-watchlist'); if(!el) return;
  var ts=_dashScope('task'), rv=_dashScope('review');
  var tasks=ts.arr, reviews=rv.arr, deptFilter=ts.deptFilter, year=ts.year, month=ts.month;
  var depts=deptsInScope(deptFilter);
  var items=[];

  var awaiting=reviews.filter(function(r){return computeReviewPerformance(r).status==='awaiting';});
  if(awaiting.length) items.push({icon:sgIc('hourglass'),color:'var(--amber)',text:awaiting.length+' review'+(awaiting.length>1?'s':'')+' awaiting manager score',detail:awaiting.slice(0,5).map(function(r){return r.member+' ('+r.month+')';}).join(', ')+(awaiting.length>5?' …':'')});

  var stale=tasks.filter(isTaskStale);
  if(stale.length) items.push({icon:sgIc('clock'),color:'var(--red)',text:stale.length+' overdue task'+(stale.length>1?'s':'')+' untouched ≥'+STALE_DAYS+' days',detail:stale.slice(0,4).map(function(t){return t.member+' — '+String(t.action||t.goal||'').slice(0,40);}).join('; ')+(stale.length>4?' …':'')});

  var odDepts=depts.map(function(d){return {d:d,n:tasks.filter(function(t){return t.dept===d&&isTaskOverdue(t);}).length};}).filter(function(x){return x.n>0;});
  if(odDepts.length) items.push({icon:sgIc('pin'),color:'var(--red)',text:'Overdue tasks in '+odDepts.length+' department'+(odDepts.length>1?'s':''),detail:odDepts.map(function(x){return x.d+' ('+x.n+')';}).join(', ')});

  var over=depts.map(function(d){var v=computeHoursVariance(tasks.filter(function(t){return t.dept===d;}));return {d:d,v:v.variancePct};}).filter(function(x){return x.v!=null&&x.v>=30;});
  if(over.length) items.push({icon:sgIc('timer'),color:'var(--red)',text:over.length+' department'+(over.length>1?'s':'')+' ≥30% over hours estimate',detail:over.map(function(x){return x.d+' (+'+x.v+'%)';}).join(', ')});

  var base=applyRoleFilter(DB.reviews,'review'); if(year) base=base.filter(function(r){return r.year===year;});
  var low=[];
  depts.forEach(function(d){
    var refMonth=month;
    if(!refMonth){ for(var i=AY_MONTHS.length-1;i>=0;i--){ var mm=AY_MONTHS[i]; if(base.filter(function(r){return r.dept===d&&r.month===mm;}).some(function(r){return computeReviewPerformance(r).status==='scored';})){refMonth=mm;break;} } }
    if(!refMonth) return; var pm=ayPrevMonth(refMonth); if(!pm) return;
    (DB.settings.members||[]).filter(function(m){return m.dept===d;}).forEach(function(m){
      var a=_avgScoredPerf(base.filter(function(r){return r.dept===d&&r.member===m.name&&r.month===refMonth;}));
      var b=_avgScoredPerf(base.filter(function(r){return r.dept===d&&r.member===m.name&&r.month===pm;}));
      if(a!=null&&b!=null&&a<50&&b<50) low.push(m.name+' ('+d+')');
    });
  });
  if(low.length) items.push({icon:sgIc('alert'),color:'var(--red)',text:low.length+' member'+(low.length>1?'s':'')+' low performance two months running',detail:low.slice(0,6).join(', ')+(low.length>6?' …':'')});

  var _wlHd='<div style="font-size:12px;font-weight:700;color:var(--text2);border-top:1px solid var(--border);padding-top:10px;margin-bottom:4px">'+sgIc('alert')+' Watchlist</div>';
  if(!items.length){ el.innerHTML=_wlHd+'<div style="padding:6px 2px;color:var(--green);font-size:13px;font-weight:600">'+sgIc('check')+' All clear — no flags in the current scope.</div>'; return; }
  el.innerHTML=_wlHd+items.map(function(x){
    return '<div style="display:flex;gap:10px;padding:7px 2px;border-bottom:1px solid var(--border)">'
      +'<div style="font-size:15px;line-height:1.3">'+x.icon+'</div>'
      +'<div style="flex:1"><div style="font-size:13px;font-weight:700;color:'+x.color+'">'+esc(x.text)+'</div>'
      +(x.detail?'<div style="font-size:11px;color:var(--text3);margin-top:2px">'+esc(x.detail)+'</div>':'')+'</div></div>';
  }).join('');
}

// ── #2 Data-Quality (admin only) ──
function renderDataQuality(){
  var card=document.getElementById('dash-dq-card'); var el=document.getElementById('dash-dataquality'); if(!el) return;
  if(currentUser.role===ROLES.MEMBER){ if(card) card.style.display='none'; return; }
  if(card) card.style.display='';
  var ts=_dashScope('task'), rv=_dashScope('review'); var deptFilter=ts.deptFilter;
  function pc(n,d){ return d>0?Math.round(n/d*100):null; }
  function cell(v){ if(v==null) return '<span style="color:var(--text3)">—</span>'; var c=v>=80?'var(--green)':v>=50?'var(--amber)':'var(--red)'; return '<span style="font-weight:700;color:'+c+'">'+v+'%</span>'; }
  function hasGrade(t){ return ['A','B','C'].indexOf(String(t.managerGrade||'').trim().toUpperCase())>=0; }

  // ── Target vs Completion — per-member rows when a dept is selected, else per-dept ──
  function tvcRow(label, tasks, reviews){
    var completed=tasks.filter(function(t){return t.status==='Completed';});
    var graded=completed.filter(hasGrade).length;
    var withTgt=tasks.filter(function(t){return _hasVal(t.tgtDate);}).length;
    var withComp=completed.filter(function(t){return _hasVal(t.compDate);}).length;
    var filed=reviews.filter(function(r){return computeReviewPerformance(r).status!=='draft';}).length;
    var scored=reviews.filter(function(r){return computeReviewPerformance(r).status==='scored';}).length;
    return '<tr><td style="font-weight:600">'+esc(label)+'</td>'
      +'<td style="text-align:center">'+cell(pc(graded,completed.length))+'</td>'
      +'<td style="text-align:center">'+cell(pc(withTgt,tasks.length))+'</td>'
      +'<td style="text-align:center">'+cell(pc(withComp,completed.length))+'</td>'
      +'<td style="text-align:center">'+cell(pc(scored,filed))+'</td></tr>';
  }
  var tvcHead, tvcBody;
  if(deptFilter){
    tvcHead='Member';
    tvcBody=(DB.settings.members||[]).filter(function(m){return m.dept===deptFilter;}).map(function(m){
      return tvcRow(m.name, ts.arr.filter(function(t){return t.member===m.name;}), rv.arr.filter(function(r){return r.member===m.name;})); }).join('');
  } else {
    tvcHead='Department';
    tvcBody=deptsInScope(deptFilter).map(function(d){
      return tvcRow(d, ts.arr.filter(function(t){return t.dept===d;}), rv.arr.filter(function(r){return r.dept===d;})); }).join('');
  }
  var table1='<div class="tbl-wrap"><table class="tbl"><thead><tr><th>'+tvcHead+'</th><th style="text-align:center">Completed Tasks Graded</th><th style="text-align:center">Tasks w/ Target Date</th><th style="text-align:center">Completed w/ Comp Date</th><th style="text-align:center">Reviews Mgr-Scored</th></tr></thead><tbody>'+(tvcBody||'<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:12px">No data</td></tr>')+'</tbody></table></div>';

  // ── Quality of Tasks — per member: completed count + A/B/C grade counts ──
  var qMembers = deptFilter ? (DB.settings.members||[]).filter(function(m){return m.dept===deptFilter;}) : (DB.settings.members||[]);
  var qBody = qMembers.map(function(m){
    var dt=ts.arr.filter(function(t){return t.member===m.name && t.dept===m.dept;});
    var completed=dt.filter(function(t){return t.status==='Completed';}).length;
    function gc(g){ return dt.filter(function(t){return String(t.managerGrade||'').trim().toUpperCase()===g;}).length; }
    var a=gc('A'), b=gc('B'), c=gc('C');
    if(!completed && !a && !b && !c) return '';
    function gcell(n,col){ return '<td style="text-align:center">'+(n>0?'<span style="font-weight:700;color:'+col+'">'+n+'</span>':'<span style="color:var(--text3)">0</span>')+'</td>'; }
    return '<tr><td style="font-weight:600">'+esc(m.name)+(deptFilter?'':' <span style="font-size:10px;color:var(--text3)">('+esc(m.dept)+')</span>')+'</td>'
      +'<td style="text-align:center">'+completed+'</td>'+gcell(a,'#3f6b2a')+gcell(b,'#c07c0a')+gcell(c,'#c0392b')+'</tr>';
  }).filter(Boolean).join('');
  var table2='<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Team Member</th><th style="text-align:center">Tasks Completed</th><th style="text-align:center">Grade A</th><th style="text-align:center">Grade B</th><th style="text-align:center">Grade C</th></tr></thead><tbody>'+(qBody||'<tr><td colspan="5" style="text-align:center;color:var(--text3);padding:12px">No completed tasks in scope</td></tr>')+'</tbody></table></div>';

  el.innerHTML='<p style="font-size:11px;color:var(--text3);margin-bottom:8px">Input completeness for the current scope'+(deptFilter?' — by member':' — by department')+'.</p>'
    +table1
    +'<div class="sub-hd" style="margin-top:18px">Quality of Tasks</div>'+table2;
}
// ═══════════════════════════════════════════════════════════════════════════════════════

function renderDashboard() {
  const year = document.getElementById('dash-year-filter')?.value || '';
  const month = document.getElementById('dash-month-filter')?.value || '';
  const deptFilter = document.getElementById('dash-dept-filter')?.value || currentDept;

  let tasks = DB.tasks;
  tasks = applyRoleFilter(tasks, 'task');
  if (deptFilter) tasks = tasks.filter(t=>t.dept===deptFilter);
  if (year) tasks = tasks.filter(t=>t.year===year);
  if (month) tasks = tasks.filter(t=>t.month===month);

  const total=tasks.length, done=tasks.filter(t=>t.status==='Completed').length;
  const ip=tasks.filter(t=>t.status==='In Process').length;
  const pend=tasks.filter(t=>t.status==='Pending').length;
  const planned=tasks.filter(t=>t.planned==='Yes').length;
  const unplanned=tasks.filter(t=>t.planned==='No').length;
  const pct=total>0?Math.round(done/total*100):0;
  const overdue = tasks.filter(isTaskOverdue).length;
  const onhold = tasks.filter(t=>t.status==='On Hold').length;
  const cancelled = tasks.filter(t=>t.status==='Cancelled').length;
  const hv = computeHoursVariance(tasks);
  const ic = computeItemsCompletion(tasks);
  const hvTxt = hv.variancePct==null ? '—' : (hv.variancePct>0?'+':'')+hv.variancePct+'%';

  var _dm=document.getElementById('dash-metrics'); if(_dm) _dm.innerHTML=`
    <div class="metric-card"><div class="metric-label">Total Tasks</div><div class="metric-val">${total}</div></div>
    <div class="metric-card"><div class="metric-label">Completed</div><div class="metric-val" style="color:var(--green)">${done}</div>
      <div class="bar"><div class="bar-fill" style="width:${pct}%;background:var(--green)"></div></div>
      <div class="metric-sub">${pct}% completion</div></div>
    <div class="metric-card"><div class="metric-label">In Process</div><div class="metric-val" style="color:var(--amber)">${ip}</div></div>
    <div class="metric-card"><div class="metric-label">Pending</div><div class="metric-val" style="color:var(--red)">${pend}</div></div>
    <div class="metric-card"><div class="metric-label">On Hold / Cancelled</div><div class="metric-val">${onhold}<span style="color:var(--text3)"> / </span>${cancelled}</div></div>
    <div class="metric-card"><div class="metric-label">Overdue</div><div class="metric-val" style="color:var(--red)">${overdue}</div><div class="metric-sub">past target, not done</div></div>
    <div class="metric-card"><div class="metric-label">Est vs Actual Hrs</div><div class="metric-val" style="color:${varColor(hv.variancePct)}">${hvTxt}</div><div class="metric-sub">${hv.estTotal||0}h → ${hv.actualTotal||0}h</div></div>
    <div class="metric-card"><div class="metric-label">Items Delivered</div><div class="metric-val">${ic.ratioPct==null?'—':ic.ratioPct+'%'}</div><div class="metric-sub">${ic.actualTotal||0} / ${ic.plannedTotal||0} items</div></div>`;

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

function renderSmartGoals() {
  const year = document.getElementById('sg-year-filter').value;
  const dept = document.getElementById('sg-dept-filter').value;
  const member = document.getElementById('sg-member-filter').value;
  const listEl = document.getElementById('smart-goals-list');

  // Cascading gate: pick a Department, then a Member, before anything shows.
  if (!dept) {
    listEl.innerHTML = `<div class="empty"><div class="empty-icon">${sgIc('building')}</div><p>Select a <b>Department</b> above to begin.</p></div>`;
    return;
  }
  if (!member) {
    listEl.innerHTML = `<div class="empty"><div class="empty-icon">${sgIc('user')}</div><p>Now select a <b>Member</b> to view their SMART Goals.</p></div>`;
    return;
  }

  let goals = DB.goals.filter(g => g.dept === dept && g.member === member);
  if (year) goals = goals.filter(g=>g.year===year);

  if (!goals.length) {
    listEl.innerHTML = `<div class="empty"><div class="empty-icon">${sgIc('target')}</div><p>No SMART goals for <b>${esc(member)}</b> yet.<br>Click "+ Add SMART Goal" to start.</p></div>`;
    return;
  }

  // group first by member (so each member's goals are visually separated), then by goal name within
  const byMember = {};
  const memberOrder = [];
  goals.forEach(g => {
    const key = `${g.dept}||${g.member}`;
    if (!byMember[key]) { byMember[key] = { dept:g.dept, member:g.member, items:[] }; memberOrder.push(key); }
    byMember[key].items.push(g);
  });

  let html = '';
  memberOrder.forEach(key => {
    const block = byMember[key];
    const mInfo = DB.settings.members.find(m=>m.name===block.member && m.dept===block.dept);
    const groups = groupByGoal(block.items);

    // ── Summary of SMART Goals: # | SMART Goal | Description | Weightage (+ Total row) ──
    const grpYears = [...new Set(block.items.map(i=>i.year))];
    const yearSuffix = grpYears.length===1 ? ` — ${academicYearShort(grpYears[0])}` : '';
    let summaryRows = '';
    let totalWeightage = 0;
    groups.forEach((grp,i) => {
      const weightage = parseFloat(grp.weightage)||0;
      totalWeightage += weightage;
      const desc = grp.rows[0].description || '';
      summaryRows += `<tr>
        <td style="text-align:center;color:var(--text3)">${i+1}</td>
        <td style="font-weight:600">${esc(grp.goal)}</td>
        <td style="font-size:11px;color:var(--text2)">${esc(desc||'—')}</td>
        <td style="text-align:center;font-weight:600">${weightage}%</td>
      </tr>`;
    });
    const summaryHtml = `<div style="margin-bottom:14px">
      <div class="review-section-hd">Summary of SMART Goals${yearSuffix}</div>
      <div class="tbl-wrap"><table class="tbl tbl-fixed">
        <colgroup>
          <col style="width:5%"><col style="width:25%"><col style="width:55%"><col style="width:15%">
        </colgroup>
        <thead><tr>
          <th style="text-align:center">#</th><th>SMART Goal</th><th>Description</th>
          <th style="text-align:center">Weightage</th>
        </tr></thead>
        <tbody>
          ${summaryRows}
          <tr style="background:var(--surface2);font-weight:700">
            <td colspan="3" style="text-align:right">Total</td>
            <td style="text-align:center">${totalWeightage}%</td>
          </tr>
        </tbody>
      </table></div>
    </div>`;

    html += `<div style="margin-bottom:22px">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
        <span style="font-size:14px;font-weight:800">${esc(block.member)}</span>
        <span style="font-size:11px;color:var(--text3)">${esc(block.dept)}</span>
        ${mInfo?roleBadge(mInfo.role):''}
      </div>
      ${summaryHtml}
      <div class="goal-tree">`;
    groups.forEach(grp => {
      const r0 = grp.rows[0];
      const canEdit = canEditGoal(r0);
      html += `<div class="goal-group">
        <div class="goal-group-header sg-goal-hd" onclick="toggleGoalGroup(this)" style="display:grid;grid-template-columns:18px 1.6fr 2fr auto;align-items:center;gap:10px">
          <span class="sg-goal-chevron">▶</span>
          <span class="goal-group-title">${esc(grp.goal)} <b>(${grp.weightage}%)</b></span>
          <span style="font-size:12px;color:var(--text2);font-style:${r0.description?'normal':'italic'}">${esc(r0.description||'—')}</span>
          <span class="actions-cell" onclick="event.stopPropagation()">
            ${sgSuccessEyeBtn(r0.year, r0.dept, r0.member, grp.goal, r0.id)}
            ${canEdit ? `<button class="btn btn-secondary btn-sm" onclick="editGoalGroup('${escJs(r0.year)}','${escJs(r0.dept)}','${escJs(r0.member)}','${escJs(grp.goal)}')" title="Edit SMART Goal">${sgIc('edit')}</button>
            <button class="btn btn-danger btn-sm" onclick="deleteGoalGroup('${escJs(r0.year)}','${escJs(r0.dept)}','${escJs(r0.member)}','${escJs(grp.goal)}')" title="Delete SMART Goal">${sgIc('trash')}</button>
            <button class="btn btn-secondary btn-sm" onclick="openGoalModal(null,{year:'${escJs(r0.year)}',dept:'${escJs(r0.dept)}',member:'${escJs(r0.member)}',goal:'${escJs(grp.goal)}',weightage:${grp.weightage},description:'${escJs(r0.description||'')}'})">+ Add Activity</button>` : `<span style="font-size:11px;color:var(--text3)">View only</span>`}
          </span>
        </div>
        <div class="goal-items-list" style="display:none">
          <div class="goal-item-row goal-col-head" style="grid-template-columns:1.6fr 2fr 90px 70px">
            <span>Activity</span><span>Particulars</span><span style="text-align:center">Max Score</span><span></span>
          </div>
          ${grp.rows.map(r=>`<div class="goal-item-row" style="grid-template-columns:1.6fr 2fr 90px 70px">
            <span class="gi-name">${esc(r.cat)}</span>
            <span class="gi-cat">${esc(r.particulars||'—')}</span>
            <span style="text-align:center;font-weight:700">${r.maxScore}</span>
            <span class="actions-cell">
              ${canEdit ? `<button class="btn btn-secondary btn-sm" onclick="openGoalModal('${r.id}')" title="Edit">${sgIc('edit')}</button>
              <button class="btn btn-danger btn-sm" onclick="deleteGoal('${r.id}')" title="Delete">${sgIc('trash')}</button>` : ''}
            </span>
          </div>`).join('')}
        </div>
      </div>`;
    });
    html += `</div></div>`;
  });
  document.getElementById('smart-goals-list').innerHTML = html;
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
  document.getElementById('goal-modal-title').textContent = id ? 'Edit SMART Goal' : 'Add SMART Goal';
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
    document.getElementById('gf-particulars').value = '';
  } else {
    document.getElementById('gf-year').value = currentAcademicYearGuess();
    // A plain member can only create their own goals — prefill (and effectively lock) to self.
    const selfDept = (currentUser.role === ROLES.MEMBER || currentUser.role === ROLES.DEPT_HEAD) ? (currentUser.dept || currentDept || '') : (currentDept || '');
    document.getElementById('gf-dept').value = selfDept;
    populateGoalMemberDropdown();
    document.getElementById('gf-member').value = (currentUser.role === ROLES.MEMBER) ? currentUser.name : '';
    document.getElementById('gf-goal').value = '';
    document.getElementById('gf-weightage').value = '';
    document.getElementById('gf-description').value = '';
    document.getElementById('gf-cat').value = '';
    document.getElementById('gf-maxscore').value = '';
    document.getElementById('gf-particulars').value = '';
  }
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

  if (!year||!dept||!member||!goal||isNaN(weightage)||!cat||isNaN(maxScore)) {
    toast('Please fill all mandatory fields (*)'); return;
  }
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
  const g = { id: editingGoalId||uid(), year, dept, member, goal, weightage, description, cat, particulars, maxScore };
  if (successMeasures !== undefined) g.successMeasures = successMeasures;
  if (editingGoalId) { const i=DB.goals.findIndex(x=>x.id===editingGoalId); if(i>-1) DB.goals[i]=g; }
  else DB.goals.push(g);
  save(); populateAllSelects(); closeModal('goal-modal'); renderSmartGoals(); renderSidebar();
  toast('SMART Goal saved');
}

function deleteGoal(id) {
  const g0 = DB.goals.find(g=>g.id===id);
  if (g0 && !canEditGoal(g0)) { toast('You can only delete your own SMART Goals'); return; }
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete activity', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.goals = DB.goals.filter(g=>g.id!==id);
    save(); populateAllSelects(); renderSmartGoals(); renderSidebar();
    toast('Deleted');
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
  document.getElementById('gg-description').value = rows.length ? (rows[0].description || '') : '';
  const smRow = rows.find(x => x.successMeasures);
  const smBtn = document.getElementById('gg-success-btn');
  if (smBtn) smBtn.innerHTML = smRow ? sgIc('eye') + ' View / Edit Success Measures' : '+ Add Success Measures';
  document.getElementById('gg-context').textContent = `${member} · ${dept} · ${academicYearShort(year)}`;
  openModal('goalgroup-modal');
}
function saveGoalGroup() {
  if (!editingGoalGroup) return;
  const { year, dept, member, goal: oldGoal } = editingGoalGroup;
  const newGoal = document.getElementById('gg-goal').value.trim();
  const weightage = parseFloat(document.getElementById('gg-weightage').value);
  const description = document.getElementById('gg-description').value.trim();
  if (!newGoal || isNaN(weightage)) { toast('SMART Goal name and weightage are required'); return; }
  if (!DB.settings.goalNames.includes(newGoal)) DB.settings.goalNames.push(newGoal);
  DB.goals.forEach(g => {
    if (g.year===year && g.dept===dept && g.member===member && g.goal===oldGoal) {
      g.goal = newGoal; g.weightage = weightage; g.description = description;
    }
  });
  editingGoalGroup = null;
  save(); populateAllSelects(); closeModal('goalgroup-modal'); renderSmartGoals(); renderSidebar();
  toast('SMART Goal updated');
}
function deleteGoalGroup(year, dept, member, goal) {
  if (!canEditGoal({ dept: dept, member: member })) { toast('You can only delete your own SMART Goals'); return; }
  const rows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member && g.goal===goal);
  sgConfirm(`Are you sure you want to delete SMART Goal "${goal}" and all ${rows.length} activit${rows.length===1?'y':'ies'}? This cannot be undone.`, {title:'Delete SMART Goal', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.goals = DB.goals.filter(g => !(g.year===year && g.dept===dept && g.member===member && g.goal===goal));
    save(); populateAllSelects(); renderSmartGoals(); renderSidebar();
    toast('SMART Goal deleted');
  });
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
  if (currentUser.role === ROLES.DEPT_HEAD && t.dept === currentUser.dept && t.member !== currentUser.name) return true;
  if (isManagerOf(t.member, t.dept)) return true;
  return false;
}
// Academic-year-aware month position (June=0 … May=11) for sorting reviews latest-first.
function sgAyMonthPos(month) { var i = MONTHS.indexOf(month); return i < 0 ? -1 : (i - 5 + 12) % 12; }
function sgReviewSortKey(a, b) {
  var ya = String(a.year || ''), yb = String(b.year || '');
  if (ya !== yb) return yb.localeCompare(ya);            // newer academic year first
  return sgAyMonthPos(b.month) - sgAyMonthPos(a.month);  // later month in the year first
}
// Generic review-summary callout (blank value renders nothing).
function sgReviewNoteHtml(icon, label, val) {
  if (!val || !String(val).trim()) return '';
  return `<p style="font-size:12px;color:var(--text2);margin:0;padding:8px 12px;background:var(--surface2);border-radius:var(--radius);border-left:3px solid var(--brand);overflow-wrap:anywhere;word-break:break-word">${icon} <span style="font-weight:600;color:var(--text)">${esc(label)}</span> - ${esc(val)}</p>`;
}

// ── MONTHLY PLAN ──
const COL_DEFS = [
  {key:'year',      grp:'plan',   label:'Academic Year', w:125},
  {key:'month',     grp:'plan',   label:'Month', w:75},
  {key:'week',      grp:'plan',   label:'Week', w:65},
  {key:'dept',      grp:'plan',   label:'Dept', w:90},
  {key:'member',    grp:'plan',   label:'Member', w:130},
  {key:'goal',      grp:'plan',   label:'SMART Goal', w:140},
  {key:'cat',       grp:'plan',   label:'Activity', w:120},
  {key:'subcat',    grp:'plan',   label:'Sub-Activity', w:120},
  {key:'action',    grp:'plan',   label:'Action Point', w:230},
  {key:'planned',   grp:'plan',   label:'Planned', w:70},
  {key:'plannedItems', grp:'plan',label:'Planned Items', w:80},
  {key:'est',       grp:'plan',   label:'Est Hrs', w:70},
  {key:'tgtDate',   grp:'plan',   label:'Target Date', w:110},
  {key:'compDate',  grp:'status', label:'Comp Date', w:115},
  {key:'actualHrs', grp:'status', label:'Actual Hrs', w:85},
  {key:'actualItems',grp:'status',label:'Actual Items', w:90},
  {key:'status',    grp:'status', label:'Status', w:120},
  {key:'deviation', grp:'status', label:'Deviation', w:140},
  {key:'helpNeeded',grp:'status', label:'Help Needed', w:140},
  {key:'revisedTgtDate', grp:'status', label:'Revised Date', w:110},
  {key:'managerGrade',   grp:'mgr', label:'Mgr Grade', w:95},
  {key:'managerComment', grp:'mgr', label:'Mgr Comment', w:110},
  {key:'actions',   grp:'act',    label:'Actions', w:130}
];
const GRP_LABEL = {plan:'Plan', status:'Status Update', mgr:'Manager', act:'Actions'};
const GRP_CLASS = {plan:'plan', status:'status', mgr:'mgr', act:'act'};

function isColHidden(key) { return (DB.uiPrefs.hiddenPlanCols||[]).includes(key); }
function toggleColumn(key, show) {
  if (!DB.uiPrefs) DB.uiPrefs = { hiddenPlanCols: [] };
  const set = new Set(DB.uiPrefs.hiddenPlanCols||[]);
  if (show) set.delete(key); else set.add(key);
  DB.uiPrefs.hiddenPlanCols = [...set];
  saveUiPrefs();   // persist the choice immediately (per-user), survives refresh
  save(); renderPlan();
}
function toggleColsPanel() {
  const panel = document.getElementById('cols-panel');
  if (!panel.classList.contains('open')) renderColsPanel();
  panel.classList.toggle('open');
}
document.addEventListener('click', e => {
  const wrap = document.querySelector('.cols-panel-wrap');
  if (wrap && !wrap.contains(e.target)) document.getElementById('cols-panel')?.classList.remove('open');
});
function renderColsPanel() {
  let html = '';
  ['plan','status'].forEach(grp => {
    html += `<div class="cols-panel-group">${GRP_LABEL[grp]}</div>`;
    COL_DEFS.filter(c=>c.grp===grp).forEach(c => {
      html += `<label><input type="checkbox" ${isColHidden(c.key)?'':'checked'} onchange="toggleColumn('${c.key}', this.checked)"> ${esc(c.label)}</label>`;
    });
  });
  document.getElementById('cols-panel').innerHTML = html;
}

// Manager Grade/Comment columns are visible ONLY to admins, dept heads, and
// anyone who is a reporting manager (has reportees). Plain members never see them.
function canSeeMgrCols() {
  return currentUser.role === ROLES.ADMIN || currentUser.role === ROLES.DEPT_HEAD || amIManager();
}
function visibleCols() {
  return COL_DEFS.filter(c => {
    if (c.grp === 'mgr') return true;   // Manager columns visible to all; members see them view-only
    return c.grp === 'act' || !isColHidden(c.key);
  });
}

function renderPlanHead() {
  const cols = visibleCols();
  const grpCounts = {};
  cols.forEach(c => grpCounts[c.grp] = (grpCounts[c.grp]||0)+1);
  let grpRow = '<tr class="grp-hd">';
  ['plan','status','mgr','act'].forEach(g => { if (grpCounts[g]) grpRow += `<th class="g-${g}" colspan="${grpCounts[g]}">${GRP_LABEL[g]}</th>`; });
  grpRow += '</tr>';
  let colRow = '<tr class="col-hd">' + cols.map(c => `<th class="h-${c.grp==='act'?'act':c.grp}" data-col="${c.key}">${esc(c.label)}</th>`).join('') + '</tr>';
  // Fixed column widths: colgroup + table-layout:fixed so columns never grow/shrink
  // with content; long text wraps to the next line instead.
  const tbl = document.getElementById('plan-thead').parentElement;
  if (tbl) {
    let cg = tbl.querySelector('colgroup.plan-cg');
    if (!cg) { cg = document.createElement('colgroup'); cg.className = 'plan-cg'; tbl.insertBefore(cg, tbl.firstChild); }
    cg.innerHTML = cols.map(c => `<col style="width:${c.w||100}px">`).join('');
    tbl.style.tableLayout = 'fixed';
    tbl.style.width = cols.reduce((a,c)=>a+(c.w||100),0) + 'px';
  }
  document.getElementById('plan-thead').innerHTML = grpRow + colRow;
}

function dateChip(val) { return `<span style="font-size:11px;color:var(--text2);white-space:nowrap">${val?formatDate(val):'—'}</span>`; }
function dateCellEditable(id, field, val) {
  const label = val ? formatDate(val) : 'Set date';
  return `<td class="c-status" style="white-space:nowrap">
    <button type="button" class="sg-date-btn" onclick="sgToggleDate(this)" title="Set date">${sgIc('calendar')} <span class="sg-date-val">${label}</span></button>
    <input class="tbl-input sg-date-input" type="date" value="${val||''}" data-id="${id}" data-field="${field}" onchange="sgSyncDate(this)" style="display:none;min-width:130px">
  </td>`;
}

function planCellHtml(t, key) {
  const ed = canEditTask(t);
  switch(key) {
    case 'year': return `<td class="c-plan" style="font-size:11px;color:var(--text3)">${esc(t.year)}</td>`;
    case 'month': return `<td class="c-plan" style="white-space:nowrap;font-size:12px">${esc(t.month)}</td>`;
    case 'week': return `<td class="c-plan" style="white-space:nowrap;font-size:12px;font-weight:600">${esc(t.week)}</td>`;
    case 'dept': return `<td class="c-plan" style="font-size:11px;color:var(--text2)">${esc(t.dept)}</td>`;
    case 'member': return `<td class="c-plan" style="font-weight:500">${esc(t.member)}</td>`;
    case 'goal': return `<td class="c-plan"><span class="goal-pill ${goalColor(t.goal)}">${esc(t.goal)}</span></td>`;
    case 'cat': return `<td class="c-plan" style="font-size:11px;color:var(--text2)">${esc(t.cat||'—')}</td>`;
    case 'subcat': return `<td class="c-plan" style="font-size:11px">${esc(t.subcat||'—')}</td>`;
    case 'action': return `<td class="c-plan" style="font-size:12px">${esc(t.action)}</td>`;
    case 'planned': return `<td class="c-plan">${planBadge(t.planned)}</td>`;
    case 'plannedItems': return `<td class="c-plan" style="text-align:right">${t.plannedItems===''||t.plannedItems==null?'—':t.plannedItems}</td>`;
    case 'est': return `<td class="c-plan" style="text-align:right;font-weight:600">${t.est||0}</td>`;
    case 'tgtDate': return `<td class="c-plan" style="font-size:11px;white-space:nowrap;color:var(--text2)">${formatDate(t.tgtDate)}</td>`;
    case 'compDate': return ed ? dateCellEditable(t.id,'compDate',t.compDate)
      : `<td class="c-status" style="white-space:nowrap">${dateChip(t.compDate)}</td>`;
    case 'actualHrs': return ed
      ? `<td class="c-status"><input class="tbl-input" type="number" step="0.5" min="0" value="${t.actualHrs||0}" data-id="${t.id}" data-field="actualHrs" style="width:100%"></td>`
      : `<td class="c-status" style="text-align:right">${t.actualHrs||0}</td>`;
    case 'actualItems': return ed
      ? `<td class="c-status"><input class="tbl-input" type="number" min="0" value="${t.actualItems===''||t.actualItems==null?'':t.actualItems}" data-id="${t.id}" data-field="actualItems" style="width:100%"></td>`
      : `<td class="c-status" style="text-align:right">${t.actualItems===''||t.actualItems==null?'—':t.actualItems}</td>`;
    case 'status': return ed
      ? `<td class="c-status"><select class="tbl-select" data-id="${t.id}" data-field="status" style="width:100%">${['Planned','Completed','In Process','Pending','On Hold','Cancelled'].map(s=>`<option value="${s}"${t.status===s?' selected':''}>${s}</option>`).join('')}</select></td>`
      : `<td class="c-status">${statusBadge(t.status)}</td>`;
    case 'deviation': return ed
      ? `<td class="c-status"><input class="tbl-input" type="text" value="${esc(t.deviation||'')}" placeholder="Deviation…" data-id="${t.id}" data-field="deviation" style="width:100%"></td>`
      : `<td class="c-status" style="font-size:11px;color:var(--text2)">${esc(t.deviation||'—')}</td>`;
    case 'helpNeeded': return ed
      ? `<td class="c-status"><input class="tbl-input" type="text" value="${esc(t.helpNeeded||'')}" placeholder="Help needed…" data-id="${t.id}" data-field="helpNeeded" style="width:100%"></td>`
      : `<td class="c-status" style="font-size:11px;color:var(--text2)">${esc(t.helpNeeded||'—')}</td>`;
    case 'managerGrade': {
      const _gt = gradeTitle(t.managerGrade);
      if (canEditMgrTaskFields(t)) {
        return `<td class="c-mgr" style="text-align:center" title="${esc(_gt)}"><select class="tbl-select" onchange="sgSetGrade('${t.id}',this.value)" style="width:100%">${['','A','B','C'].map(x=>`<option value="${x}"${t.managerGrade===x?' selected':''}>${x||'—'}</option>`).join('')}</select></td>`;
      }
      return `<td class="c-mgr" style="text-align:center">${t.managerGrade?`<span title="${esc(_gt)}" style="display:inline-block;min-width:22px;padding:2px 8px;border-radius:20px;font-weight:700;font-size:11px;background:var(--surface2);border:1px solid var(--border2)">${esc(t.managerGrade)}</span>`:`<span style="color:var(--text3)" title="No grade">—</span>`}</td>`;
    }
    case 'managerComment': {
      const _has = !!(t.managerComment && String(t.managerComment).trim());
      const _ed = canEditMgrTaskFields(t);
      const _icon = _ed ? sgIc('edit') : sgIc('eye');
      const _ttl = _ed ? 'View / edit manager comment' : 'View manager comment';
      return `<td class="c-mgr" style="text-align:center"><button type="button" class="btn btn-secondary btn-sm" onclick="openMgrComment('${t.id}')" title="${_ttl}" style="padding:2px 9px">${_icon}${_has?' •':''}</button></td>`;
    }
    case 'revisedTgtDate': return ed ? dateCellEditable(t.id,'revisedTgtDate',t.revisedTgtDate)
      : `<td class="c-status" style="white-space:nowrap">${dateChip(t.revisedTgtDate)}</td>`;
    case 'actions': return ed ? `<td class="c-act">
      <div class="actions-cell">
        <button class="btn btn-save btn-sm" onclick="saveInlineRow('${t.id}')" title="Save row">${sgIc('save')}</button>
        <button class="btn btn-secondary btn-sm" onclick="openEditTask('${t.id}')" title="Edit task">${sgIc('edit')}</button>
        <button class="btn btn-danger btn-sm" onclick="deleteTask('${t.id}')" title="Delete">${sgIc('trash')}</button>
      </div>
    </td>` : `<td class="c-act"><span style="font-size:11px;color:var(--text3)">View only</span></td>`;
    default: return '<td></td>';
  }
}

function renderPlan() {
  const year=document.getElementById('mp-year').value;
  const month=document.getElementById('mp-month').value;
  const week=document.getElementById('mp-week').value;
  const dept=document.getElementById('mp-dept').value;
  const tbody=document.getElementById('plan-tbody');

  // Academic Year, Month and Department are mandatory; Week is optional (All Weeks).
  if (!year || !month || !dept) {
    document.getElementById('plan-thead').innerHTML='';
    tbody.innerHTML=`<tr><td colspan="23"><div class="empty"><div class="empty-icon">${sgIc('calendar')}</div><p>Select <b>Academic Year</b>, <b>Month</b> and <b>Department</b> above to view the plan.</p></div></td></tr>`;
    return;
  }

  renderPlanHead();
  const goal=document.getElementById('mp-goal').value;
  const member=document.getElementById('mp-member').value;
  const status=document.getElementById('mp-status').value;
  const search=document.getElementById('mp-search').value.toLowerCase();

  // Everyone can view the plan; who can edit each row is enforced per-row.
  let tasks=DB.tasks.filter(t=>t.year===year && t.month===month && t.dept===dept);
  if(week) tasks=tasks.filter(t=>t.week===week);
  if(goal) tasks=tasks.filter(t=>t.goal===goal);
  if(member) tasks=tasks.filter(t=>t.member===member);
  if(status) tasks=tasks.filter(t=>t.status===status);
  if(search) tasks=tasks.filter(t=>t.action.toLowerCase().includes(search)||(t.subcat||'').toLowerCase().includes(search)||(t.cat||'').toLowerCase().includes(search));

  // Sort: Week 1 → 2 → 3 …, and within each week newest-added first.
  tasks.sort((a,b)=>{
    const wa=WEEKS.indexOf(a.week), wb=WEEKS.indexOf(b.week);
    if (wa!==wb) return wa-wb;
    const ca=a.createdAt||'', cb=b.createdAt||'';
    if (ca!==cb) return ca<cb?1:-1;
    return 0;
  });

  const cols = visibleCols();
  if(!tasks.length){tbody.innerHTML=`<tr><td colspan="${cols.length}"><div class="empty"><div class="empty-icon">${sgIc('clipboard')}</div><p>No tasks for this selection.</p></div></td></tr>`;return;}

  tbody.innerHTML=tasks.map(t=>`<tr id="row-${t.id}">${cols.map(c=>planCellHtml(t,c.key)).join('')}</tr>`).join('') + planTotalRowHtml(tasks, cols);
}

// Total row — shown at the bottom of the Monthly Plan table.
// Only these four numeric columns are summed: Planned Items, Est Hrs, Actual Hrs, Actual Items.
// All other columns in the Total row are left blank; the first eligible column carries the "Total" label.
function planTotalRowHtml(tasks, cols) {
  const sumKeys = ['plannedItems','est','actualHrs','actualItems'];
  const totals = {};
  sumKeys.forEach(k => totals[k] = tasks.reduce((a,t)=>a + (parseFloat(t[k])||0), 0));
  const fmt = v => { const r = Math.round(v*100)/100; return r % 1 === 0 ? r : r.toFixed(2); };
  const labelIdx = cols.findIndex(c => c.grp !== 'act' && !sumKeys.includes(c.key));
  const cells = cols.map((c,i) => {
    if (sumKeys.includes(c.key)) return `<td class="plan-total-cell" style="text-align:right">${fmt(totals[c.key])}</td>`;
    if (i === labelIdx) return `<td class="plan-total-cell">Total</td>`;
    return `<td class="plan-total-cell"></td>`;
  }).join('');
  return `<tr class="plan-total-row">${cells}</tr>`;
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
    case 'revisedTgtDate': return t.revisedTgtDate ? formatDate(t.revisedTgtDate) : '';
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
  const cols = visibleCols().filter(c => c.grp !== 'act');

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


function saveInlineRow(id) {
  const t=DB.tasks.find(x=>x.id===id); if(!t){toast('Task not found');return;}
  if(!canEditTask(t)){toast('You can only edit your own plan');return;}
  const row=document.getElementById('row-'+id); if(!row){toast('Row not found');return;}
  row.querySelectorAll('[data-id]').forEach(el=>{
    const field=el.dataset.field;
    if (field==='actualHrs') t[field]=parseFloat(el.value)||0;
    else if (field==='actualItems') t[field]= el.value===''?'':parseFloat(el.value)||0;
    else t[field]=el.value;
  });
  save();
  toast('Row saved');
  row.style.outline='2px solid #7FA6F0';
  setTimeout(()=>row.style.outline='',1200);
}

// ── Manager Comment popup (Monthly Plan) ──
let _mgrCommentTaskId = null;
function openMgrComment(id) {
  const t = DB.tasks.find(x=>x.id===id); if (!t) { toast('Task not found'); return; }
  const editable = canEditMgrTaskFields(t);
  _mgrCommentTaskId = id;
  document.getElementById('mc-title').textContent = editable ? 'Manager Comment' : 'Manager Comment (view only)';
  document.getElementById('mc-sub').textContent = (t.member||'') + (t.action ? (' — ' + t.action) : (t.goal ? (' — ' + t.goal) : ''));
  const ta = document.getElementById('mc-text');
  ta.value = t.managerComment || '';
  ta.readOnly = !editable;
  document.getElementById('mc-save').style.display = editable ? '' : 'none';
  openModal('mgr-comment-modal');
}
function saveMgrComment() {
  const t = DB.tasks.find(x=>x.id===_mgrCommentTaskId); if (!t) return;
  if (!canEditMgrTaskFields(t)) { toast('Not allowed'); return; }
  t.managerComment = document.getElementById('mc-text').value;
  save(); closeModal('mgr-comment-modal'); renderPlan(); toast('Comment saved');
}
// Manager Grade auto-saves on change (a reporting manager may not have the row's save button).
function sgSetGrade(id, val) {
  const t = DB.tasks.find(x=>x.id===id); if (!t) return;
  if (!canEditMgrTaskFields(t)) { toast('Not allowed'); renderPlan(); return; }
  t.managerGrade = val || '';
  save(); renderPlan(); toast('Grade saved');
}

// Compact date field: chip shows the value; clicking expands the picker in-cell.
function sgToggleDate(btn) {
  const cell = btn.parentNode;
  const input = cell.querySelector('.sg-date-input');
  if (!input) return;
  btn.style.display = 'none';
  input.style.display = '';
  try { if (typeof input.showPicker === 'function') input.showPicker(); else input.focus(); } catch (e) { input.focus(); }
}
function sgSyncDate(input) {
  const cell = input.closest('td'); if (!cell) return;
  const btn = cell.querySelector('.sg-date-btn');
  const span = cell.querySelector('.sg-date-val');
  if (span) span.textContent = input.value ? formatDate(input.value) : 'Set date';
  input.style.display = 'none';
  if (btn) btn.style.display = '';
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
function openAddTask() {
  editingTaskId=null;
  document.getElementById('task-modal-title').textContent='Add Task';
  const mp = id => (document.getElementById(id) || {}).value || '';
  const now = new Date(), thisMonth = MONTHS[now.getMonth()];
  if (!sgPickOption('tf-year', mp('mp-year'))) document.getElementById('tf-year').value = currentAcademicYearGuess();
  if (!sgPickOption('tf-month', mp('mp-month'))) document.getElementById('tf-month').value = thisMonth;
  if (!sgPickOption('tf-week', mp('mp-week'))) {
    // no week picked: this week when planning the current month, otherwise Week 1
    document.getElementById('tf-week').value = document.getElementById('tf-month').value === thisMonth
      ? 'Week ' + Math.min(5, Math.ceil(now.getDate()/7)) : 'Week 1';
  }
  document.getElementById('tf-subcat').value='';
  document.getElementById('tf-action').value='';
  document.getElementById('tf-planneditems').value='';
  document.getElementById('tf-est').value='';
  document.getElementById('tf-planned').value='Yes';
  document.getElementById('tf-tgtdate').value='';
  const deptEl = document.getElementById('tf-dept');
  deptEl.value = (currentUser.role === ROLES.MEMBER || currentUser.role === ROLES.DEPT_HEAD) ? (currentUser.dept || currentDept || '') : (currentDept || '');
  populateTaskMemberDropdown();
  document.getElementById('tf-member').value = (currentUser.role === ROLES.MEMBER) ? currentUser.name : '';
  if (currentUser.role !== ROLES.MEMBER) sgPickOption('tf-member', mp('mp-member'));
  document.getElementById('tf-goal').value = '';
  populateTaskGoalDropdown();
  if (sgPickOption('tf-goal', mp('mp-goal'))) populateCatDropdown();
  openModal('task-modal');
}

function openEditTask(id) {
  const t=DB.tasks.find(x=>x.id===id); if(!t) return;
  if(!canEditTask(t)){toast('You can only edit your own plan');return;}
  editingTaskId=id;
  document.getElementById('task-modal-title').textContent='Edit Task';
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
  document.getElementById('tf-subcat').value=t.subcat||'';
  document.getElementById('tf-action').value=t.action;
  document.getElementById('tf-planned').value=t.planned;
  document.getElementById('tf-planneditems').value=t.plannedItems===''||t.plannedItems==null?'':t.plannedItems;
  document.getElementById('tf-est').value=t.est||'';
  document.getElementById('tf-tgtdate').value=t.tgtDate||'';
  openModal('task-modal');
}

function saveTask() {
  const year=document.getElementById('tf-year').value;
  const month=document.getElementById('tf-month').value;
  const week=document.getElementById('tf-week').value;
  const dept=document.getElementById('tf-dept').value;
  const member=document.getElementById('tf-member').value;
  const goal=document.getElementById('tf-goal').value;
  const cat=document.getElementById('tf-cat').value;
  const action=document.getElementById('tf-action').value.trim();
  const planned=document.getElementById('tf-planned').value;
  const est=document.getElementById('tf-est').value;
  const tgtDate=document.getElementById('tf-tgtdate').value;
  if(!year||!month||!week||!dept||!member||!goal||!cat||!action||!planned||est===''||!tgtDate){toast('Please fill all mandatory fields (*)');return;}
  if(!canEditTask({dept:dept, member:member})){toast('You can only add or edit your own plan');return;}
  const existing=editingTaskId?DB.tasks.find(x=>x.id===editingTaskId):null;
  const plannedItemsVal = document.getElementById('tf-planneditems').value;
  const t={
    id:editingTaskId||uid(), year, month, week, dept, member, goal, cat,
    subcat:document.getElementById('tf-subcat').value||'',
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
  if(editingTaskId){const i=DB.tasks.findIndex(x=>x.id===editingTaskId);if(i>-1) DB.tasks[i]=t;}
  else DB.tasks.push(t);
  save();populateAllSelects();closeModal('task-modal');renderPlan();renderSidebar();
  toast(editingTaskId?'Task updated':'Task added');
}

function deleteTask(id) {
  const t0=DB.tasks.find(t=>t.id===id);
  if(t0 && !canEditTask(t0)){toast('You can only delete your own plan');return;}
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete task', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.tasks=DB.tasks.filter(t=>t.id!==id);
    save();renderPlan();toast('Task deleted');
  });
}

// ── REVIEWS ──
function onRvDeptChange() {
  const dept = document.getElementById('rv-dept').value;
  populateSelect('rv-member', reviewScopedMemberNames(dept), 'Select Member…');
  document.getElementById('rv-member').value = '';
  renderReviews();
}

function renderReviews() {
  const addBtn = document.getElementById('rv-add-btn');
  // Plain Member (no reportees): self-review, filters hidden. Anyone who can
  // view others' reviews (Admin, Dept Head, or a Manager with reportees) gets
  // the Department/Member filters to choose whose review to open.
  const viewOthers = (currentUser.role === ROLES.ADMIN || currentUser.role === ROLES.DEPT_HEAD || amIManager());
  addBtn.textContent = (currentUser.role === ROLES.MEMBER) ? '+ Submit Self Review' : '+ New Review';
  document.getElementById('rv-dept').style.display = viewOthers ? '' : 'none';
  document.getElementById('rv-member').style.display = viewOthers ? '' : 'none';

  const yearF = document.getElementById('rv-year').value;
  const monthF = document.getElementById('rv-month').value;
  // A Manager who is a plain Member has no home-dept lock — folding currentDept
  // in would hide a reportee who sits in another department.
  // Any manager (a plain member OR a dept head who also manages someone in
  // another department) must not have the review list locked to a home dept.
  const mgrView = amIManager();
  const deptF = document.getElementById('rv-dept').value || (mgrView ? '' : currentDept);
  const memberF = document.getElementById('rv-member').value;

  // Default view is blank — Dept Head / Admin must pick a Member (via filters) before anything shows.
  // Members viewing their own reviews (dept/member filters hidden) see their data immediately.
  if (viewOthers && !memberF) {
    document.getElementById('review-list').innerHTML = `<div class="empty"><div class="empty-icon">${sgIc('search')}</div><p>Select a Member from the filters above to view their review.</p></div>`;
    return;
  }

  // Visibility = own + dept-head's own dept + reportees (any dept) + admin(all).
  let reviews = DB.reviews.filter(canViewReview);
  if (yearF) reviews = reviews.filter(r => r.year === yearF);
  if (monthF) reviews = reviews.filter(r => r.month === monthF);
  if (deptF) reviews = reviews.filter(r => r.dept === deptF);
  if (memberF) reviews = reviews.filter(r => r.member === memberF);

  if (!reviews.length) {
    document.getElementById('review-list').innerHTML = `<div class="empty"><div class="empty-icon">${sgIc('chart')}</div><p>${!viewOthers ? 'You have no reviews yet. Click "+ Submit Self Review" to submit yours.' : 'No reviews found for this selection.'}</p></div>`;
    return;
  }

  reviews.sort(sgReviewSortKey);
  let html = '';
  reviews.forEach(r => {
    const items = r.items || [];
    const totalMax  = items.reduce((a,i) => a + (parseFloat(i.maxScore)||0), 0);
    const totalMem  = items.reduce((a,i) => a + (parseFloat(i.memberScore)||0), 0);
    const totalMgr  = items.reduce((a,i) => a + (parseFloat(i.mgrScore)||0), 0);
    const mgrDone = items.some(i => sgScoreEntered(i.mgrScore));
    const memDone = items.some(i => sgScoreEntered(i.memberScore));
    const statusPill = mgrDone
      ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--green-lt);color:var(--green);border:1px solid var(--green)">${sgIc('check')} Mgr Scored</span>`
      : memDone
        ? `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--blue-lt);color:var(--blue);border:1px solid var(--blue)">${sgIc('hourglass')} Awaiting Mgr Score</span>`
        : `<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--surface2);color:var(--text3);border:1px solid var(--border2)">Draft</span>`;

    const groups = groupByGoal(items);

    // ── Summary of Review table with each SMART Goal's detail table nested directly beneath its row ──
    const canEditRemark = canEditMemberScore(r) || canEditMgrScore(r);
    let bodyRows = '';
    let totalWeightage = 0, totalPerformance = 0;
    groups.forEach((grp,gi) => {
      const gMax = grp.rows.reduce((a,x)=>a+(parseFloat(x.maxScore)||0),0);
      const gMgr = grp.rows.reduce((a,x)=>a+(parseFloat(x.mgrScore)||0),0);
      const gMem = grp.rows.reduce((a,x)=>a+(parseFloat(x.memberScore)||0),0);
      const weightage = parseFloat(grp.weightage)||0;
      const ratio = gMax>0 ? (gMgr/gMax) : 0;
      const performance = Math.round(ratio * weightage);
      totalWeightage += weightage;
      totalPerformance += performance;
      const desc = grp.rows[0].description || '';

      const detailBody = grp.rows.map(i=>{
        const hasRemark = !!(i.remark && String(i.remark).trim());
        const itemIndex = items.indexOf(i);
        return `<tr>
          <td>${esc(i.cat)}</td>
          <td>${esc(i.particulars||'—')}</td>
          <td style="text-align:center">${esc(i.target||'—')}</td>
          <td style="text-align:center">${esc(i.actual||'—')}</td>
          <td style="text-align:center"><button type="button" class="remark-icon-btn ${hasRemark?'has-remark':''}" title="${hasRemark?'View / edit remark':(canEditRemark?'Add remark':'No remark')}" onclick="sgOpenItemRemarkModal('${r.id}',${itemIndex})">${hasRemark?sgIc('note'):sgIc('edit')}</button></td>
          <td style="text-align:center;font-weight:700">${i.maxScore}</td>
          <td style="text-align:center"><span class="score-badge ${scoreClass(i.memberScore,i.maxScore)}">${sgScoreEntered(i.memberScore)?i.memberScore:'—'}</span></td>
          <td style="text-align:center">${sgScoreEntered(i.mgrScore)?`<span class="score-badge ${scoreClass(i.mgrScore,i.maxScore)}">${i.mgrScore}</span>`:'<span style="font-size:11px;color:var(--text3)">—</span>'}</td>
        </tr>`;
      }).join('');

      const detailTable = `<table class="tbl tbl-fixed tbl-grouped">
        <colgroup>
          <col style="width:13%"><col style="width:33%"><col style="width:8%"><col style="width:8%">
          <col style="width:8%"><col style="width:8%"><col style="width:11%"><col style="width:11%">
        </colgroup>
        <thead><tr>
          <th>Activity</th><th>Particulars</th>
          <th class="sg-th-nowrap" style="text-align:center">Target</th>
          <th class="sg-th-nowrap" style="text-align:center">Actual</th>
          <th class="sg-th-nowrap" style="text-align:center">Remark</th>
          <th class="sg-th-nowrap" style="text-align:center">Max</th>
          <th class="sg-th-nowrap" style="text-align:center">Member Score</th>
          <th class="sg-th-nowrap" style="text-align:center">Manager Score</th>
        </tr></thead>
        <tbody>
          ${detailBody}
          <tr class="sg-total-row" style="font-weight:700">
            <td colspan="5">Total</td>
            <td style="text-align:center">${gMax}</td>
            <td style="text-align:center"><span class="score-badge ${scoreClass(gMem,gMax)}">${gMem}</span></td>
            <td style="text-align:center">${gMgr>0?`<span class="score-badge ${scoreClass(gMgr,gMax)}">${gMgr}</span>`:'<span style="color:var(--text3)">—</span>'}</td>
          </tr>
        </tbody>
      </table>`;

      // Summary rows are a CSS grid (not a <table>): header, rows and total share
      // one grid-template-columns, so a row can never be laid out narrower than
      // the header, and each goal's detail panel sits between rows as a plain block.
      bodyRows += `<div class="sg-sum-row ${gi%2?'alt':''}" role="row" id="sgsum-${r.id}-${gi}" onclick="sgToggleGoalDetail('${r.id}',${gi})" style="display:grid !important">
          <div class="c" style="color:var(--text3)">${gi+1}</div>
          <div style="font-weight:600"><span class="sg-sum-caret">▸</span>${esc(grp.goal)}</div>
          <div class="c">${sgSuccessEyeBtn(r.year, r.dept, r.member, grp.goal, grp.rows[0].goalItemId)}</div>
          <div style="color:var(--text2)">${esc(desc||'—')}</div>
          <div class="c" style="font-weight:600">${weightage}%</div>
          <div class="c" style="font-weight:700;background:${pctColor(performance)}22;color:${pctColor(performance)}">${performance}%</div>
        </div>
        <div class="sg-detail-wrap" id="sgd-${r.id}-${gi}"><div class="sg-detail-inner"><div class="sg-detail-panel">${detailTable}</div></div></div>`;
    });

    const overallHtml = sgOverallHtml(r.remarks);
    const sheetBHtml = sgSheetBLinkHtml(r.sheetBLink);
    const helpHtml = sgReviewNoteHtml(sgIc('help'), 'Help Needed', r.helpNeeded);
    const areasHtml = sgReviewNoteHtml(sgIc('trend'), 'Areas of Improvement', r.areasOfImprovement);
    const summaryHtml = `<div style="margin-bottom:18px">
      <div class="review-section-hd">Summary of Review — ${monthYearLabel(r.year,r.month)} <span style="font-weight:400;font-size:11px;color:var(--text3);text-transform:none;letter-spacing:0">— click a SMART Goal to view its details</span></div>
      ${(overallHtml || sheetBHtml) ? `<div style="margin:10px 0 8px;display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:8px;align-items:start">${overallHtml||'<span></span>'}${sheetBHtml||'<span></span>'}</div>` : ''}
      <div class="tbl-wrap"><div class="sg-sum" role="table">
        <div class="sg-sum-hd" role="row">
          <div class="c">#</div><div>SMART Goal</div><div class="c">Success Measures</div><div>Description</div>
          <div class="c">Weightage</div><div class="c">Performance</div>
        </div>
        ${bodyRows}
        <div class="sg-sum-total" role="row">
          <div class="sg-sum-total-lbl">Total</div>
          <div class="c">${totalWeightage}%</div>
          <div class="c">${totalPerformance}%</div>
        </div>
      </div></div>
      ${(helpHtml || areasHtml) ? `<div style="margin:12px 0 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:start">${helpHtml||'<span></span>'}${areasHtml||'<span></span>'}</div>` : ''}
    </div>`;

    // Collapsed by default: only this header line shows. Click the row to expand details.
    html += `<div class="card sg-review-card" style="margin-bottom:16px">
      <div class="card-header sg-review-hd" onclick="toggleReviewCard(this)" style="flex-wrap:wrap;gap:8px">
        <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
          <span class="sg-review-chevron">▶</span>
          <span class="card-title" style="font-weight:700">${esc(academicYearShort(r.year))}</span>
          <span class="card-title">${esc(r.member)}</span>
          <span style="font-size:12px;color:var(--text2)">${esc(monthYearLabel(r.year,r.month))}</span>
          <span style="font-size:11px;color:var(--text3)">${r.date?formatDate(r.date):'—'}</span>
          <span style="font-size:11px;color:var(--text3)">${esc(r.dept||'')}</span>
          ${statusPill}
        </div>
        <div style="font-size:11px;color:var(--text3)">Reviewer: ${esc(r.reviewer||'—')}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap" onclick="event.stopPropagation()">
          <span class="score-badge" style="background:${pctColor(totalPerformance)}22;color:${pctColor(totalPerformance)};border:1px solid ${pctColor(totalPerformance)}55">Performance: ${totalPerformance}%</span>
          ${(canEditMemberScore(r)||canEditMgrScore(r))?`<button class="btn btn-secondary btn-sm" onclick="openReviewModal('${r.id}')">${sgIc('edit')} Edit</button>`:''}
          ${currentUser.role===ROLES.ADMIN||currentUser.role===ROLES.DEPT_HEAD?`<button class="btn btn-danger btn-sm" onclick="deleteReview('${r.id}')">Delete</button>`:''}
        </div>
      </div>
      <div class="card-body" style="display:none">
        ${summaryHtml}
      </div>
    </div>`;
  });
  document.getElementById('review-list').innerHTML = html;
}

// Reviews render collapsed (header line only); clicking the header expands the detail.
function toggleReviewCard(hdEl) {
  const card = hdEl.closest('.sg-review-card');
  if (!card) return;
  const body = card.querySelector('.card-body');
  const chev = hdEl.querySelector('.sg-review-chevron');
  const isOpen = card.classList.toggle('sg-open');
  if (body) body.style.display = isOpen ? '' : 'none';
  if (chev) chev.textContent = isOpen ? '▼' : '▶';
}

function openReviewModal(id) {
  editingReviewId = id || null;
  ['rf-reviewer','rf-remarks','rf-sheetb'].forEach(fid => document.getElementById(fid).value = '');
  document.getElementById('rf-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('review-score-table').innerHTML = '';
  var _ra=document.getElementById('review-assist'); if(_ra) _ra.innerHTML='';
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
      document.getElementById('rf-reviewer').value = r.reviewer||'';
      document.getElementById('rf-date').value = r.date||'';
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
    document.getElementById('rf-reviewer').value = currentUser.role !== ROLES.ADMIN ? currentUser.name : '';
  }

  // lock member field for member role
  const lockMember = currentUser.role === ROLES.MEMBER;
  memberEl.disabled = lockMember;
  deptEl.disabled = lockMember;
  document.getElementById('rf-reviewer-row').style.display = lockMember ? 'none' : '';

  openModal('review-modal');
  if (id) loadGoalsForReview();
}

function loadGoalsForReview() {
  const year = document.getElementById('rf-year').value;
  const dept = document.getElementById('rf-dept').value;
  const member = document.getElementById('rf-member').value;
  if (!year || !dept || !member) { toast('Select Academic Year, Department and Member first'); return; }

  let goalRows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member);
  if (!goalRows.length) {
    document.getElementById('review-score-table').innerHTML = `<p style="color:var(--red);font-size:12px;padding:8px">No SMART Goals found for <strong>${esc(member)}</strong> in <strong>${esc(dept)}</strong> — <strong>${esc(year)}</strong>. Please add SMART Goals for this member first.</p>`;
    return;
  }

  // pull existing saved values, if editing
  const existing = editingReviewId ? DB.reviews.find(x=>x.id===editingReviewId) : null;
  const isMember = currentUser.role === ROLES.MEMBER;
  // Enable each score column by actual permission on THIS review's member:
  //  Member score  -> the member themselves, or Admin.
  //  Manager score -> Admin, that dept's Dept Head, or the assigned Manager.
  const _scopeRef = { member: member, dept: dept };
  const memberDisabled = canEditMemberScore(_scopeRef) ? '' : 'disabled';
  const mgrDisabled   = canEditMgrScore(_scopeRef)   ? '' : 'disabled';

  // group exactly like the SMART Goals tab: one mini-section per SMART Goal (header = goal + weightage bold)
  const groups = groupByGoal(goalRows);
  let html = '';
  groups.forEach(grp => {
    html += `<div class="review-section">
      <div class="review-section-hd">${esc(grp.goal)} <b>(${grp.weightage}%)</b></div>
      <div class="tbl-wrap"><table class="tbl tbl-fixed">
        <colgroup>
          <col style="width:13%"><col style="width:27%"><col style="width:8%"><col style="width:8%">
          <col style="width:16%"><col style="width:8%"><col style="width:10%"><col style="width:10%">
        </colgroup>
        <thead><tr>
          <th>Activity</th><th>Particulars</th>
          <th style="text-align:center">Target</th><th style="text-align:center">Actual</th><th style="text-align:center">Remark</th>
          <th style="text-align:center">Max Score</th>
          <th style="text-align:center">Member Score</th>
          <th style="text-align:center">Manager Score</th>
        </tr></thead>
        <tbody class="review-score-group" data-goal="${esc(grp.goal)}" data-max="${grp.rows.reduce((a,g)=>a+(g.maxScore||0),0)}">`;
    grp.rows.forEach(g => {
      const ex = existing?.items?.find(i => i.goalItemId === g.id);
      const maxVal = (ex && typeof ex.maxScore !== 'undefined') ? ex.maxScore : g.maxScore;
      html += `<tr class="review-score-row" data-goal-id="${g.id}" data-goal-name="${esc(g.goal)}" data-weightage="${g.weightage}" data-default-max="${g.maxScore}">
        <td>${esc(g.cat)}</td>
        <td>${esc(g.particulars||'—')}</td>
        <td style="text-align:center"><input type="text" class="item-target" value="${esc(ex?.target||'')}" style="width:100%;border:1px solid var(--border2);border-radius:4px;padding:3px 6px;font-size:12px;font-family:inherit;text-align:center"></td>
        <td style="text-align:center"><input type="text" class="item-actual" value="${esc(ex?.actual||'')}" style="width:100%;border:1px solid var(--border2);border-radius:4px;padding:3px 6px;font-size:12px;font-family:inherit;text-align:center"></td>
        <td style="text-align:center"><input type="text" placeholder="Remark…" class="item-remark" value="${esc(ex?.remark||'')}" style="width:100%;border:1px solid var(--border2);border-radius:4px;padding:3px 7px;font-size:12px;font-family:inherit"></td>
        <td style="text-align:center"><input class="score-input-sm item-maxscore" type="number" min="0" value="${maxVal}" title="Max Score is fetched from SMART Goals, but can be adjusted here" style="width:100%;max-width:64px"></td>
        <td style="text-align:center"><input class="score-input-sm item-memberscore" type="number" min="0" value="${(ex && sgScoreEntered(ex.memberScore))?ex.memberScore:''}" ${memberDisabled} style="width:100%;max-width:64px"></td>
        <td style="text-align:center"><input class="score-input-sm item-mgrscore" type="number" min="0" value="${(ex && sgScoreEntered(ex.mgrScore))?ex.mgrScore:''}" ${mgrDisabled} style="width:100%;max-width:64px"></td>
      </tr>`;
    });
    html += `<tr style="background:var(--surface2);font-weight:700">
          <td colspan="5">Total</td>
          <td style="text-align:center;font-size:11px;font-weight:400;color:var(--text3)">recalculated on save</td>
          <td style="text-align:center;font-weight:400;font-size:11px;color:var(--text3)">saved on submit</td>
          <td style="text-align:center;font-weight:400;font-size:11px;color:var(--text3)">saved on submit</td>
        </tr>`;
    html += `</tbody></table></div></div>`;
  });
  document.getElementById('review-score-table').innerHTML = html;
  renderReviewAssist();
}

function saveReview() {
  const year = document.getElementById('rf-year').value;
  const month = document.getElementById('rf-month').value;
  const dept = document.getElementById('rf-dept').value;
  const member = document.getElementById('rf-member').value;
  if (!year||!month||!dept||!member) { toast('Academic Year, Month, Department and Member are required'); return; }
  const rows = document.querySelectorAll('.review-score-row');
  if (!rows.length) { toast('Load goals first'); return; }
  const items = [];
  rows.forEach(row => {
    const gid = row.dataset.goalId;
    const g = DB.goals.find(x=>x.id===gid); if (!g) return;
    const maxScoreVal = parseFloat(row.querySelector('.item-maxscore').value);
    items.push({
      goalItemId: gid, goal: g.goal, weightage: g.weightage, description: g.description||'', cat: g.cat, particulars: g.particulars,
      maxScore: isNaN(maxScoreVal) ? g.maxScore : maxScoreVal,
      target: row.querySelector('.item-target').value,
      actual: row.querySelector('.item-actual').value,
      remark: row.querySelector('.item-remark').value,
      memberScore: sgReadScore(row.querySelector('.item-memberscore').value),
      mgrScore: sgReadScore(row.querySelector('.item-mgrscore').value)
    });
  });

  // avoid duplicate review records for the same year/month/dept/member
  let existingId = editingReviewId;
  if (!existingId) {
    const dup = DB.reviews.find(r=>r.year===year && r.month===month && r.dept===dept && r.member===member);
    if (dup) existingId = dup.id;
  }
  const rec = {
    id: existingId||uid(), year, month, dept, member,
    reviewer: document.getElementById('rf-reviewer').value,
    date: document.getElementById('rf-date').value,
    remarks: document.getElementById('rf-remarks').value,
    sheetBLink: (document.getElementById('rf-sheetb').value||'').trim(),
    helpNeeded: (document.getElementById('rf-helpneeded').value||'').trim(),
    areasOfImprovement: (document.getElementById('rf-areas').value||'').trim(),
    items
  };
  if (existingId) { const i=DB.reviews.findIndex(x=>x.id===existingId); if(i>-1) DB.reviews[i]=rec; }
  else DB.reviews.push(rec);
  closeModal('review-modal'); sgShowReviewInFilters(rec); renderReviews();
  save();   // sync after the list shows the review, so the page answers at once
}

// ── Progressive disclosure of a review's per-SMART-Goal detail tables ──
// Each detail table renders collapsed (max-height:0) directly beneath its Summary row. Clicking the row
// toggles it with a smooth max-height transition. Rows are located by id so any review id is safe.
function sgToggleGoalDetail(reviewId, groupIndex) {
  const wrap = document.getElementById('sgd-' + reviewId + '-' + groupIndex);
  if (!wrap) return;
  const row = document.getElementById('sgsum-' + reviewId + '-' + groupIndex);
  const caret = row ? row.querySelector('.sg-sum-caret') : null;
  const willOpen = !wrap.classList.contains('open');

  // clear any pending post-open handler from a previous rapid toggle
  if (wrap._sgEnd) { wrap.removeEventListener('transitionend', wrap._sgEnd); wrap._sgEnd = null; }

  if (willOpen) {
    wrap.classList.add('open');
    if (row) row.classList.add('open');
    if (caret) caret.textContent = '▾';
    wrap.style.maxHeight = wrap.scrollHeight + 'px';   // animate 0 → content height
    const onEnd = function (e) {
      if (e.propertyName !== 'max-height') return;
      if (wrap.classList.contains('open')) wrap.style.maxHeight = 'none'; // allow natural growth after open
      wrap.removeEventListener('transitionend', onEnd);
      wrap._sgEnd = null;
    };
    wrap._sgEnd = onEnd;
    wrap.addEventListener('transitionend', onEnd);
  } else {
    wrap.style.maxHeight = wrap.scrollHeight + 'px';   // pin concrete height (in case it was 'none')
    void wrap.offsetHeight;                            // force reflow so the next change animates
    wrap.classList.remove('open');
    if (row) row.classList.remove('open');
    if (caret) caret.textContent = '▸';
    wrap.style.maxHeight = '0px';                      // animate content height → 0
  }
}

// ── Success Measures popup (eye icon on the Review summary and the SMART Goals tab) ──
// Success Measures are stored per SMART Goal (copied on every activity row of that
// goal, like Description) as plain text. Display rules, so plain text still reads
// like the Org Chart annexures:
//   a line with " | " is a table row (the first row of a run, if it does not start
//   with "•", is the header); "▸ text" is a section row; a line starting with
//   "Grading Schema" or "Annexure X —" is a heading; any other line is a bullet.
function sgGoalGroupRows(year, dept, member, goal, goalItemId) {
  let rows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member && g.goal===goal);
  if (!rows.length) rows = DB.goals.filter(g => g.year===year && g.member===member && g.goal===goal);
  if (!rows.length && goalItemId) {
    const g0 = DB.goals.find(g => g.id===goalItemId);
    if (g0) rows = DB.goals.filter(g => g.year===g0.year && g.dept===g0.dept && g.member===g0.member && g.goal===g0.goal);
  }
  return rows;
}
function sgSmKey(year, member, goal) { return [year, member, goal].join('\u0001'); }
function sgSuccessMeasuresOf(rows) { const r = rows.find(x => x.successMeasures); return r ? r.successMeasures : ''; }
const SG_EYE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
function sgSuccessEyeBtn(year, dept, member, goal, goalItemId) {
  const has = !!sgSuccessMeasuresOf(sgGoalGroupRows(year, dept, member, goal, goalItemId));
  return `<button type="button" class="sm-eye-btn ${has?'has-sm':''}" data-smk="${esc(sgSmKey(year, member, goal))}" title="${has?'View Success Measures':'No Success Measures yet'}" onclick="event.stopPropagation();sgOpenSuccessMeasures('${escJs(year)}','${escJs(dept)}','${escJs(member)}','${escJs(goal)}','${escJs(goalItemId||'')}')">${SG_EYE_SVG}</button>`;
}
// ── Success Measures model ───────────────────────────────────────────────────
// The stored text is parsed into ONE structure that both the view and the editor
// use, so what you edit is exactly what you see:
//   { points: ['…', …],                         ← free-text success measures
//     blocks: [ { title: 'Annexure C — …',      ← one grading schema each
//                 items: [ {type:'text', text, sub}            ← note / sub-heading
//                        | {type:'table', head:[…]|null,
//                           rows:[ {cells:[…]} | {section:'…'} ]} ] } ] }
// Storage format (unchanged, plain text): a "Grading Schema — <title>" line starts a
// block; inside a block "a | b | c" is a header row, "• a | b | c" a table row,
// "▸ text" a section row (inside a table) or a sub-heading (outside one).
function sgSmIsHeading(t) { return /^grading schema\b/i.test(t) || /^annexure\s+[a-z0-9]+\s*[—–-]/i.test(t); }
function sgSmParse(text) {
  const model = { points: [], blocks: [] };
  let block = null, table = null;
  const closeTable = () => { table = null; };
  String(text || '').split(/\r?\n/).forEach(raw => {
    const t = raw.trim();
    if (!t) { closeTable(); return; }
    if (sgSmIsHeading(t)) {
      closeTable();
      block = { title: t.replace(/^grading schema\s*[—–:-]?\s*/i, ''), items: [] };
      model.blocks.push(block);
      return;
    }
    if (!block) { model.points.push(t.replace(/^[•●▸]\s*/, '')); return; }
    const isBullet = /^•/.test(t), isSection = /^▸/.test(t);
    if (t.indexOf(' | ') > -1 || (table && isSection)) {
      if (!table) { table = { type: 'table', head: null, rows: [] }; block.items.push(table); }
      if (isSection) { table.rows.push({ section: t.replace(/^▸\s*/, '') }); return; }
      // keep the spaces after the bullet so empty first cells ("•  | x") survive the split
      const cells = (isBullet ? raw.replace(/^\s*•/, '') : raw).replace(/\s+$/, ' ').split(' | ').map(c => c.trim());
      while (cells.length > 1 && cells[cells.length - 1] === '' && /\|\s*$/.test(raw)) cells.pop();
      if (!isBullet && !table.head && !table.rows.length) table.head = cells;
      else table.rows.push({ cells });
      return;
    }
    closeTable();
    block.items.push({ type: 'text', text: t.replace(/^[▸•●]\s*/, ''), sub: isSection });
  });
  model.blocks.forEach(b => b.items.forEach(it => { if (it.type === 'table') sgSmNormTable(it); }));
  return model;
}
function sgSmCols(tb) {
  let n = tb.head ? tb.head.length : 0;
  tb.rows.forEach(r => { if (r.cells) n = Math.max(n, r.cells.length); });
  return Math.max(n, 2);
}
function sgSmNormTable(tb) {
  const n = sgSmCols(tb);
  if (tb.head) while (tb.head.length < n) tb.head.push('');
  tb.rows.forEach(r => { if (r.cells) while (r.cells.length < n) r.cells.push(''); });   // rows under a merged (rowspan) cell
  return tb;
}
function sgSmSerialize(model) {
  const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').replace(/ \| /g, ' / ').trim();
  const out = [];
  (model.points || []).forEach(p => { p = clean(p); if (p) out.push(p); });
  (model.blocks || []).forEach(b => {
    const items = [];
    (b.items || []).forEach(it => {
      if (it.type === 'text') {
        const lines = String(it.text || '').split(/\r?\n/).map(clean).filter(Boolean);
        if (!lines.length) return;
        items.push(lines.map((l, i) => (it.sub && i === 0 ? '▸ ' : '') + l).join('\n'));
      } else {
        const n = sgSmCols(it), rows = [];
        const pad = a => { a = (a || []).map(clean); while (a.length < n) a.push(''); return a.slice(0, n); };
        if (it.head && it.head.some(c => clean(c))) rows.push(pad(it.head).join(' | '));
        (it.rows || []).forEach(r => {
          if (r.section != null) { const s = clean(r.section); if (s) rows.push('▸ ' + s); return; }
          const c = pad(r.cells);
          if (!c.some(Boolean)) return;
          while (c.length > 1 && c[c.length - 1] === '') c.pop();   // trailing blanks come back as padding
          rows.push('• ' + c.join(' | '));
        });
        if (rows.length) items.push(rows.join('\n'));
      }
    });
    const title = clean(b.title);
    if (!title && !items.length) return;
    out.push('');
    out.push('Grading Schema — ' + (title || 'Untitled'));
    items.forEach((s, i) => { if (i) out.push(''); out.push(s); });
  });
  return out.join('\n').replace(/^\n+/, '').replace(/\s+$/, '');
}
function sgSmIsEmpty(model) { return !sgSmSerialize(model); }

// ── View ──
function sgSuccessMeasuresHtml(text) {
  const m = typeof text === 'string' ? sgSmParse(text) : text;
  let html = '';
  if (m.points.length) html += `<div class="sm-label">Success Measures</div>` + m.points.map(p => `<div class="sm-bullet">${esc(p)}</div>`).join('');
  m.blocks.forEach(b => {
    html += `<div class="sm-head">Grading Schema — ${esc(b.title || 'Untitled')}</div>`;
    b.items.forEach(it => {
      if (it.type === 'text') { html += it.sub ? `<div class="sm-sub">${esc(it.text)}</div>` : `<p class="sm-note">${esc(it.text)}</p>`; return; }
      const n = sgSmCols(it);
      let t = '<div class="sm-tbl-wrap"><table class="sm-tbl">';
      if (it.head) t += `<thead><tr>${it.head.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>`;
      t += '<tbody>' + it.rows.map(r => r.section != null
        ? `<tr class="sm-sec"><td colspan="${n}">${esc(r.section)}</td></tr>`
        : `<tr>${r.cells.map(c => `<td${c.length && c.length <= 8 ? ' class="nw"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('') + '</tbody>';
      html += t + '</table></div>';
    });
  });
  return html;
}

// ── Editor (free text in a text box, every table as an editable table) ──
let sgSmTarget = null, sgSmModel = null;
function sgOpenSuccessMeasures(year, dept, member, goal, goalItemId, startInEdit) {
  const rows = sgGoalGroupRows(year, dept, member, goal, goalItemId);
  const g0 = rows[0] || { year, dept, member, goal };
  const editable = rows.length > 0 && canEditSuccessMeasures(g0);
  sgSmTarget = { year: g0.year, dept: g0.dept, member: g0.member, goal: g0.goal, editable };
  const text = sgSuccessMeasuresOf(rows);
  sgSmModel = sgSmParse(text);
  document.getElementById('sm-context').textContent = [g0.goal, g0.member, academicYearShort(g0.year)].filter(Boolean).join(' · ');
  document.getElementById('sm-view').innerHTML = text ? sgSuccessMeasuresHtml(sgSmModel)
    : `<p class="sm-empty">${rows.length ? 'No Success Measures have been added for this SMART Goal yet.' : 'This SMART Goal no longer exists in SMART Goals, so its Success Measures are not available.'}</p>`;
  sgSmSetMode(startInEdit && editable ? 'edit' : 'view');
  openModal('success-measures-modal');
}
function sgSmSetMode(mode) {
  const edit = mode === 'edit' && sgSmTarget && sgSmTarget.editable;
  document.getElementById('sm-view').style.display = edit ? 'none' : '';
  document.getElementById('sm-edit').style.display = edit ? '' : 'none';
  document.getElementById('sm-save-btn').style.display = edit ? '' : 'none';
  document.getElementById('sm-edit-btn').style.display = (!edit && sgSmTarget && sgSmTarget.editable) ? '' : 'none';
  document.getElementById('success-measures-modal-title').textContent = edit ? 'Edit Success Measures' : 'Success Measures';
  const box = document.querySelector('#success-measures-modal .modal');
  if (box) box.style.maxWidth = edit ? '1100px' : '760px';
  if (edit) { sgSmRenderEditor(); setTimeout(() => { try { document.getElementById('sm-points').focus(); } catch (e) {} }, 30); }
}
function sgEditSuccessMeasures() { sgSmSetMode('edit'); }

function sgSmCellBox(val, path, cls) {
  return `<textarea rows="1" class="sm-cell ${cls || ''}" data-p="${path}" oninput="sgSmInput(this)">${esc(val)}</textarea>`;
}
function sgSmRenderEditor() {
  const m = sgSmModel || (sgSmModel = { points: [], blocks: [] });
  let h = `<div class="sm-ed-sec">
      <div class="sm-label">Success Measures <span class="sm-hint">— one point per line</span></div>
      <textarea id="sm-points" class="sm-points" rows="5" placeholder="e.g. &gt; 95% LAR (Light and Right) score for academic reports and forms." oninput="sgSmPoints(this)">${esc(m.points.join('\n'))}</textarea>
    </div>`;
  m.blocks.forEach((b, bi) => {
    h += `<div class="sm-ed-block">
      <div class="sm-ed-blockhd">
        <span class="sm-label" style="margin:0">Grading Schema —</span>
        <input class="sm-title" value="${esc(b.title)}" placeholder="e.g. Annexure C — Light and Right Academic Reports and Forms" data-p="${bi}.t" oninput="sgSmInput(this)">
        <button type="button" class="btn btn-danger btn-sm" onclick="sgSmAct('delBlock',${bi})" title="Remove this grading schema">${sgIc('trash')}</button>
      </div>`;
    b.items.forEach((it, ii) => {
      if (it.type === 'text') {
        h += `<div class="sm-ed-item">
          <div class="sm-ed-itemhd"><span>${it.sub ? 'Sub-heading' : 'Note'}</span>
            <button type="button" class="sm-mini" onclick="sgSmAct('toggleSub',${bi},${ii})">${it.sub ? 'Make note' : 'Make sub-heading'}</button>
            <button type="button" class="sm-mini sm-del" onclick="sgSmAct('delItem',${bi},${ii})" title="Remove">✕</button></div>
          <textarea rows="2" class="sm-note-box ${it.sub ? 'is-sub' : ''}" data-p="${bi}.${ii}.x" oninput="sgSmInput(this)">${esc(it.text)}</textarea>
        </div>`;
        return;
      }
      const n = sgSmCols(it);
      let t = `<div class="sm-ed-item"><div class="sm-ed-itemhd"><span>Table</span>
          <button type="button" class="sm-mini" onclick="sgSmAct('addCol',${bi},${ii})">+ Column</button>
          <button type="button" class="sm-mini" onclick="sgSmAct('delCol',${bi},${ii})" ${n <= 2 ? 'disabled' : ''}>− Column</button>
          <button type="button" class="sm-mini sm-del" onclick="sgSmAct('delItem',${bi},${ii})" title="Remove table">✕ Table</button></div>
        <div class="sm-tbl-wrap"><table class="sm-etbl">${sgSmColgroup(it)}<thead><tr>`;
      for (let c = 0; c < n; c++) t += `<th>${sgSmCellBox(it.head ? it.head[c] : '', `${bi}.${ii}.h.${c}`, 'is-head')}</th>`;
      t += `<th class="sm-x"></th></tr></thead><tbody>`;
      it.rows.forEach((r, ri) => {
        if (r.section != null) t += `<tr class="sm-sec"><td colspan="${n}">${sgSmCellBox(r.section, `${bi}.${ii}.${ri}.s`, 'is-sec')}</td>`;
        else { t += '<tr>'; for (let c = 0; c < n; c++) t += `<td>${sgSmCellBox(r.cells[c], `${bi}.${ii}.${ri}.${c}`)}</td>`; }
        t += `<td class="sm-x"><button type="button" class="sm-mini sm-del" onclick="sgSmAct('delRow',${bi},${ii},${ri})" title="Remove row">✕</button></td></tr>`;
      });
      t += `</tbody></table></div>
        <div class="sm-ed-actions"><button type="button" class="sm-mini" onclick="sgSmAct('addRow',${bi},${ii})">+ Row</button>
          <button type="button" class="sm-mini" onclick="sgSmAct('addSec',${bi},${ii})">+ Section row</button></div></div>`;
      h += t;
    });
    h += `<div class="sm-ed-actions"><button type="button" class="btn btn-secondary btn-sm" onclick="sgSmAct('addTable',${bi})">+ Table</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="sgSmAct('addNote',${bi})">+ Note</button></div></div>`;
  });
  h += `<div class="sm-ed-actions" style="margin-top:14px"><button type="button" class="btn btn-secondary btn-sm" onclick="sgSmAct('addBlock')">+ Add Grading Schema</button></div>`;
  const box = document.getElementById('sm-edit');
  box.innerHTML = h;
  box.querySelectorAll('textarea.sm-cell, textarea.sm-note-box').forEach(sgSmAutoGrow);
}
// Column widths follow the content (a short "#" column stays narrow), with the
// last 30px kept for the row's remove button.
function sgSmColgroup(tb) {
  const n = sgSmCols(tb), w = [];
  for (let c = 0; c < n; c++) {
    let mx = tb.head ? String(tb.head[c] || '').length : 0;
    tb.rows.forEach(r => { if (r.cells) mx = Math.max(mx, String(r.cells[c] || '').length); });
    w.push(Math.min(60, Math.max(9, mx)));
  }
  const tot = w.reduce((a, x) => a + x, 0);
  return '<colgroup>' + w.map(x => `<col style="width:${(x / tot * 100).toFixed(1)}%">`).join('') + '<col style="width:30px"></colgroup>';
}
function sgSmAutoGrow(el) { el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; }
function sgSmPoints(el) { sgSmModel.points = el.value.split(/\r?\n/); }
function sgSmInput(el) {
  const p = el.getAttribute('data-p').split('.');
  const b = sgSmModel.blocks[+p[0]];
  if (el.tagName === 'TEXTAREA') sgSmAutoGrow(el);
  if (!b) return;
  if (p[1] === 't') { b.title = el.value; return; }
  const it = b.items[+p[1]];
  if (!it) return;
  if (p[2] === 'x') { it.text = el.value; return; }
  if (p[2] === 'h') { it.head = it.head || new Array(sgSmCols(it)).fill(''); it.head[+p[3]] = el.value; return; }
  const r = it.rows[+p[2]];
  if (!r) return;
  if (p[3] === 's') r.section = el.value; else r.cells[+p[3]] = el.value;
}
function sgSmAct(act, bi, ii, ri) {
  const m = sgSmModel, b = m.blocks[bi], it = b && b.items[ii];
  switch (act) {
    case 'addBlock': m.blocks.push({ title: '', items: [{ type: 'table', head: ['#', 'Objective', 'Weightage'], rows: [{ cells: ['1', '', ''] }] }] }); break;
    case 'delBlock': m.blocks.splice(bi, 1); break;
    case 'addTable': b.items.push({ type: 'table', head: ['#', 'Objective', 'Weightage'], rows: [{ cells: ['1', '', ''] }] }); break;
    case 'addNote':  b.items.push({ type: 'text', text: '', sub: false }); break;
    case 'delItem':  b.items.splice(ii, 1); break;
    case 'toggleSub': it.sub = !it.sub; break;
    case 'addRow':   it.rows.push({ cells: new Array(sgSmCols(it)).fill('') }); break;
    case 'addSec':   it.rows.push({ section: '' }); break;
    case 'delRow':   it.rows.splice(ri, 1); break;
    case 'addCol':   if (it.head) it.head.push(''); else it.head = new Array(sgSmCols(it) + 1).fill(''); it.rows.forEach(r => { if (r.cells) r.cells.push(''); }); break;
    case 'delCol': {
      const n = sgSmCols(it); if (n <= 2) break;
      if (it.head) it.head.length = n - 1;
      it.rows.forEach(r => { if (r.cells) r.cells.length = n - 1; });
      break;
    }
  }
  if (it && it.type === 'table') sgSmNormTable(it);
  sgSmRenderEditor();
}
function sgSaveSuccessMeasures() {
  if (!sgSmTarget || !sgSmTarget.editable) return;
  const { year, dept, member, goal } = sgSmTarget;
  const text = sgSmSerialize(sgSmModel);
  const rows = DB.goals.filter(g => g.year===year && g.dept===dept && g.member===member && g.goal===goal);
  if (!rows.length) { toast('This SMART Goal no longer exists'); return; }
  rows.forEach(g => { g.successMeasures = text; });
  save();
  closeModal('success-measures-modal');
  // Refresh the eye icons in place, so open review cards / goal groups stay open.
  const key = sgSmKey(year, member, goal);
  document.querySelectorAll('#sg-app .sm-eye-btn').forEach(b => {
    if (b.getAttribute('data-smk') !== key) return;
    b.classList.toggle('has-sm', !!text);
    b.title = text ? 'View Success Measures' : 'No Success Measures yet';
  });
  const smBtn = document.getElementById('gg-success-btn');
  if (smBtn && editingGoalGroup) smBtn.innerHTML = text ? sgIc('eye') + ' View / Edit Success Measures' : '+ Add Success Measures';
  toast('Success Measures saved');
}
// From the Edit SMART Goal form: open the same structured editor.
function sgEditGroupSuccessMeasures() {
  if (!editingGoalGroup) return;
  const g = editingGoalGroup;
  sgOpenSuccessMeasures(g.year, g.dept, g.member, g.goal, '', true);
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

function renderSettings() {
  document.getElementById('settings-depts').innerHTML =
    DB.settings.depts.map((item,i)=>{
      const active = item === currentDept;
      return `<div onclick="selectSettingsDept('${escJs(item)}')" title="Click to view this department's team members"
        style="display:flex;align-items:center;gap:8px;padding:9px 10px;border-bottom:1px solid var(--border);cursor:pointer;border-radius:var(--radius);${active?'background:var(--brand-lt);':''}">
        <span style="flex:1;font-size:13px;font-weight:${active?'700':'400'};color:${active?'var(--brand)':'var(--text)'}">${esc(item)}</span>
        ${active?'<span style="font-size:10px;font-weight:700;color:var(--brand);letter-spacing:.04em">SELECTED</span>':''}
        <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();removeDept(${i})">✕</button>
      </div>`;
    }).join('') || '<p style="font-size:12px;color:var(--text3)">None added yet</p>';

  var membersEl = document.getElementById('settings-members');
  if (!currentDept) {
    membersEl.innerHTML = '<p style="font-size:12.5px;color:var(--text3);padding:6px 0">Select a department from the left to view and manage its team members.</p>';
  } else {
    var rowsHtml = DB.settings.members
      .map(function (m, i) { return { m: m, i: i }; })
      .filter(function (x) { return x.m.dept === currentDept; })
      .map(function (x) {
        var m = x.m, i = x.i;
        var roleLabel = m.role === 'dept_head' ? 'Dept Head' : 'Member';
        return `<div style="display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--border)">
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:13.5px;font-weight:700;color:var(--text)">${esc(m.name)}</span>
            <span style="font-size:10px;font-weight:700;padding:1px 7px;border-radius:20px;background:var(--brand-lt);color:var(--brand);border:1px solid var(--brand-border)">${roleLabel}</span>
          </div>
          <div style="font-size:11.5px;color:var(--text3);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${esc(m.dept || '— No Dept —')} · ${esc(m.email || 'no email')}
          </div>
          <div style="font-size:11px;color:var(--text3);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m.managerName ? ('Mgr: ' + esc(m.managerName)) : 'Mgr: —'}</div>
        </div>
        <button class="btn btn-secondary btn-sm" title="Edit member" onclick="openEditMemberModal(${i})">${sgIc('edit')} Edit</button>
        <button class="btn btn-danger btn-sm" title="Delete member permanently" onclick="removeMember(${i})">${sgIc('trash')}</button>
      </div>`;
      }).join('');
    membersEl.innerHTML = rowsHtml || '<p style="font-size:12px;color:var(--text3)">No team members in '+esc(currentDept)+' yet. Use “+ Add Member”.</p>';
  }

  document.getElementById('settings-admins').innerHTML =
    DB.settings.admins.map((a,i) => `
      <div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border)">
        <span style="font-size:13px;font-weight:600;min-width:100px">${esc(a.name)}</span>
        <span style="font-size:12px;color:var(--text3);flex:1">${esc(a.email||'—')}</span>
        <button class="btn btn-danger btn-sm" onclick="removeAdmin(${i})">✕</button>
      </div>`).join('') || '<p style="font-size:12px;color:var(--text3)">None added yet</p>';
}

function updateMemberField(idx, field, val) {
  DB.settings.members[idx][field] = val;
  save(); populateAllSelects(); renderSidebar();
  toast(field==='dept'?'Department updated':field==='email'?'Email updated':'Role updated');
}

function removeDept(idx) {
  sgConfirm('Are you sure you want to delete this record?', {title:'Delete department', danger:true, okText:'Delete'}).then(function (ok) {
    if (!ok) return;
    DB.settings.depts.splice(idx,1); save(); populateAllSelects(); renderSettings(); renderSidebar();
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
  const a = DB.settings.admins[idx];
  sgConfirm('Are you sure you want to delete this record?', {title:'Remove admin', danger:true, okText:'Remove'}).then(function (ok) {
    if (!ok) return;
    DB.settings.admins.splice(idx,1); save(); renderSettings();
    if (a && a.email && window.PlanAdmins && window.PlanAdmins.remove) {
      window.PlanAdmins.remove(a.email)
        .then(function () { toast('Admin removed (access revoked)'); })
        .catch(function () { toast('Removed from list, but revoking access failed'); });
    }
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

// ── ADD ADMIN MODAL ──
function openAddAdminModal() {
  document.getElementById('aa-name').value = '';
  document.getElementById('aa-email').value = '';
  openModal('add-admin-modal');
}
function saveNewAdmin() {
  const name = document.getElementById('aa-name').value.trim();
  const email = document.getElementById('aa-email').value.trim();
  if (!name) { toast('Name is required'); return; }
  if (!email) { toast('Email is required — it grants Settings access'); return; }
  DB.settings.admins.push({id:uid(), name, email});
  save(); renderSettings();
  closeModal('add-admin-modal');
  // Grant real access by writing to the Firestore "Plan Admin" collection.
  if (window.PlanAdmins && window.PlanAdmins.add) {
    window.PlanAdmins.add(email)
      .then(function () { toast(name + ' added as Admin (access granted)'); })
      .catch(function (e) { toast('Saved, but granting access failed: ' + ((e && e.message) || e)); });
  } else {
    toast(name + ' added — grant access in Firestore "Plan Admin" manually');
  }
}

// ── MODALS ──
function openModal(id) { document.getElementById(id).classList.add('open'); }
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
// Every change queued in the last few minutes, kept after the server confirms it.
// A background refresh that was already reading when the change was saved returns
// data without it; these are laid back on top so a just-saved row never vanishes.
var _recentWrites = {};
var RECENT_WRITE_MS = 5 * 60 * 1000;

// Sync baseline: the last-synced state of every record as its JSON text (by id),
// plus copies of the small name lists. Building it costs one JSON.stringify per
// record; the diff then reuses the text it just made, instead of copying the whole
// data set and stringifying both sides again on every save (that froze the page).
function _jsonById(arr) { var m = {}; (arr || []).forEach(function (x) { if (x) m[x.id] = JSON.stringify(x); }); return m; }
function makeShadow(db) {
  db = db || {}; var s = db.settings || {};
  return {
    goal: _jsonById(db.goals), task: _jsonById(db.tasks), review: _jsonById(db.reviews),
    member: _jsonById(s.members), admin: _jsonById(s.admins),
    depts: (s.depts || []).slice(), goalNames: (s.goalNames || []).slice(), categories: (s.categories || []).slice()
  };
}
// Snapshot write (localStorage, for instant paint next time) is slow on big data,
// so it is batched to once a second and done when the page is hidden.
var _snapTimer = null;
function scheduleSnapshot() {
  if (_snapTimer) return;
  _snapTimer = setTimeout(function () { _snapTimer = null; saveSnapshot(); }, 1000);
}
try {
  window.addEventListener('pagehide', function () { if (_snapTimer) { clearTimeout(_snapTimer); _snapTimer = null; saveSnapshot(); } });
} catch (e) {}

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
  if (m) currentUser = { name: m.name, dept: m.dept || '', role: m.role || ROLES.MEMBER };
  else   currentUser = { name: (u.email || 'Viewer'), dept: '', role: ROLES.MEMBER };
}

// ── DATA LOAD ──
function _uiPrefsKey() {
  var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon';
  return 'sg_uiPrefs_' + u;
}
function loadUiPrefs() {
  try {
    var raw = localStorage.getItem(_uiPrefsKey());
    if (raw == null) raw = localStorage.getItem('sg_uiPrefs'); // migrate old global key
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
  return 'sg_snapshot_' + u;
}
function saveSnapshot() {
  try {
    localStorage.setItem(_snapKey(), JSON.stringify({
      settings: DB.settings, goals: DB.goals, tasks: DB.tasks, reviews: DB.reviews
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
  var readFrom = 0;   // when this server read started
  return flushOutbox().then(function () {
    readFrom = Date.now();
    return api('getAll', fresh ? { fresh: 1 } : null);
  }).then(function (data) {
    data = data || {};
    var s = data.settings || {};
    var next = {
      settings: {
        depts:      s.depts || [],
        members:    s.members || [],
        admins:     s.admins || [],
        goalNames:  s.goalNames || [],
        categories: s.categories || []
      },
      goals:   data.goals   || [],
      tasks:   data.tasks   || [],
      reviews: data.reviews || [],
      uiPrefs: loadUiPrefs()
    };
    // SAFETY: an empty server read while we already hold data locally is
    // treated as a transient glitch — keep the local data rather than wipe it.
    var serverEmpty = !next.settings.members.length && !next.settings.depts.length &&
                      !next.goals.length && !next.tasks.length && !next.reviews.length;
    var haveLocal = DB && ((DB.settings && DB.settings.members && DB.settings.members.length) ||
                    (DB.goals && DB.goals.length) || (DB.tasks && DB.tasks.length) || (DB.reviews && DB.reviews.length));
    if (serverEmpty && haveLocal) {
      console.warn('[SmartGoals] empty server read ignored to protect local data');
      syncEnabled = true; loadedOnce = true; updateUnsavedBanner();
      return;
    }
    // Lay recent writes back on top first: a change saved while this read was in
    // flight (or just before it, while a flush was still sending) may be missing
    // from what the server returned, even though it is saved. Then the still-pending
    // writes, so a refresh never hides an unsaved edit either.
    var since = (readFrom || Date.now()) - 2 * 60 * 1000, recent = {}, cutoff = Date.now() - RECENT_WRITE_MS;
    Object.keys(_recentWrites).forEach(function (k) {
      var e = _recentWrites[k];
      if (!e || e.ts < cutoff) { delete _recentWrites[k]; return; }
      if (e.ts >= since) recent[k] = e;
    });
    applyOutboxTo(next, recent);
    applyOutboxTo(next);
    DB = next;
    _shadow = makeShadow(DB);
    syncEnabled = true;
    loadedOnce = true;
    scheduleSnapshot();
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
function _outboxKey() { var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon'; return 'sg_outbox_' + u; }
function _outboxLoad() { try { var v = JSON.parse(localStorage.getItem(_outboxKey()) || 'null'); return (v && typeof v === 'object') ? v : {}; } catch (e) { return {}; } }
function _outboxSave(m) { try { localStorage.setItem(_outboxKey(), JSON.stringify(m)); } catch (e) { /* quota — keep in-memory copy */ } }
function outbox() { if (!_outbox) _outbox = _outboxLoad(); return _outbox; }
function outboxCount() { return Object.keys(outbox()).length; }
function outboxAdd(key, action, payload) { var m = outbox(); var ts = Date.now(); m[key] = { action: action, payload: payload, ts: ts, tries: 0 }; _outboxSave(m); _recentWrites[key] = { action: action, payload: payload, ts: ts }; }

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
function applyOutboxTo(db, entries) {
  var m = entries || outbox();
  Object.keys(m).forEach(function (key) {
    var e = m[key]; if (!e) return; var a = e.action, p = e.payload || {};
    try {
      if (a === 'saveGoal') _upsertInto(db.goals, p);
      else if (a === 'deleteGoal') _removeFrom(db.goals, p.id);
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
// prevJson: { id: JSON text } from the sync baseline. Returns the same map for cur,
// which becomes the new baseline, so each record is stringified once per save.
function diffById(saveAction, delAction, kind, cur, prevJson) {
  cur = cur || []; prevJson = prevJson || {};
  var curJson = {};
  cur.forEach(function (x) {
    if (!x) return;
    var j = JSON.stringify(x);
    curJson[x.id] = j;
    if (prevJson[x.id] !== j) outboxAdd(kind + ':' + x.id, saveAction, x);
  });
  var prevIds = Object.keys(prevJson);
  var dels = prevIds.filter(function (id) { return !Object.prototype.hasOwnProperty.call(curJson, id); });
  // SAFETY GUARD: real deletions happen one row at a time via the UI. A pass
  // that would delete many rows at once (or wipe a whole collection) is almost
  // certainly a bad refresh or bug, so we refuse it — no saved data is lost.
  if (dels.length >= 5 || (cur.length === 0 && prevIds.length >= 3)) {
    console.warn('[SmartGoals] safety: skipped bulk delete of ' + dels.length + ' ' + kind + ' record(s)');
    try { toast('Safety guard: skipped an unexpected bulk delete (' + dels.length + ' ' + kind + '). Your data is intact.'); } catch (e) {}
    return curJson;
  }
  dels.forEach(function (id) { outboxAdd(kind + ':' + id, delAction, { id: JSON.parse(prevJson[id]).id }); });
  return curJson;
}
function diffList(type, cur, prev) {
  cur = cur || []; prev = prev || [];
  cur.forEach(function (v) { if (prev.indexOf(v) === -1) outboxAdd('list:' + type + ':' + v, 'addListItem', { type: type, value: v }); });
  prev.forEach(function (v) { if (cur.indexOf(v) === -1) outboxAdd('list:' + type + ':' + v, 'removeListItem', { type: type, value: v }); });
}
function syncDiff() {
  if (!_shadow) { _shadow = makeShadow(DB); return; }
  var _obBefore = {}; try { var _oB = outbox(); Object.keys(_oB).forEach(function (k) { _obBefore[k] = _oB[k].ts; }); } catch (e) {}
  var next = null;
  try {
    var st = DB.settings || {};
    next = {
      goal:   diffById('saveGoal', 'deleteGoal', 'goal', DB.goals, _shadow.goal),
      task:   diffById('saveTask', 'deleteTask', 'task', DB.tasks, _shadow.task),
      review: diffById('saveReview', 'deleteReview', 'review', DB.reviews, _shadow.review),
      member: diffById('saveMember', 'removeMember', 'member', st.members, _shadow.member),
      admin:  diffById('saveAdmin', 'removeAdmin', 'admin', st.admins, _shadow.admin)
    };
    diffList('dept',     st.depts,      _shadow.depts);
    diffList('goalName', st.goalNames,  _shadow.goalNames);
    diffList('category', st.categories, _shadow.categories);
    next.depts = (st.depts || []).slice(); next.goalNames = (st.goalNames || []).slice(); next.categories = (st.categories || []).slice();
  } catch (e) { console.warn('[SmartGoals] sync error', e); next = null; }
  // Shadow can advance now: the change is durably queued in the outbox, which
  // keeps retrying until the server confirms it — so nothing is lost even if
  // the write below fails.
  try {
    var _touched = [], _oA = outbox();
    Object.keys(_oA).forEach(function (k) { if (_obBefore[k] !== _oA[k].ts) _touched.push({ key: k, ts: _oA[k].ts }); });
    if (_touched.length && typeof sgSaveToast === 'function') sgSaveToast(_touched);
  } catch (e) {}
  _shadow = next || makeShadow(DB);
  flushOutbox();
}

// ── read-only user badge (no role switcher in production) ──
renderUserBadge = function () {
  var el = document.getElementById('user-badge');
  if (el) {
    var labels = { admin: 'Admin', dept_head: 'Dept Head', member: 'Member' };
    el.innerHTML =
      '<span style="font-size:11px;color:var(--text3);margin-right:6px">' + esc(currentUser.name || '') + '</span>' +
      '<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--brand-lt);color:var(--brand);border:1px solid var(--brand-border)">' + (labels[currentUser.role] || '') + '</span>';
  }
  var st = document.getElementById('nav-tab-settings'); if (st) st.style.display = canAccessSettings() ? '' : 'none';
  var rv = document.getElementById('nav-tab-reviews');  if (rv) rv.style.display = '';
  if (currentUser.role === ROLES.MEMBER) currentDept = '';
  else if (currentUser.role === ROLES.DEPT_HEAD && !currentDept) currentDept = currentUser.dept;
};

// ── destructive bulk ops are unsafe on shared data ──
clearAll = function () { try { toast('Clear all is disabled in shared mode.'); } catch (e) {} };
importData = function () { try { toast('Import is disabled in shared mode.'); } catch (e) {} };

// ── MOUNT / PUBLIC API ──
function afterLoadRender() {
  resolveUser();
  populateAllSelects();
  renderUserBadge();
  applyFilterDefaults();
  renderSidebar();
  renderPage(getCurrentPageId());
  tfInit();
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
        members:    (snap.settings && snap.settings.members)    || [],
        admins:     (snap.settings && snap.settings.admins)     || [],
        goalNames:  (snap.settings && snap.settings.goalNames)  || [],
        categories: (snap.settings && snap.settings.categories) || []
      },
      goals:   snap.goals   || [],
      tasks:   snap.tasks   || [],
      reviews: snap.reviews || [],
      uiPrefs: loadUiPrefs()
    };
    _shadow = makeShadow(DB);   // baseline so any edit during refresh diffs correctly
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
try { window.sgOpenSuccessMeasures = sgOpenSuccessMeasures; } catch(e){}
try { window.sgEditSuccessMeasures = sgEditSuccessMeasures; } catch(e){}
try { window.sgSaveSuccessMeasures = sgSaveSuccessMeasures; } catch(e){}
try { window.sgSmSetMode = sgSmSetMode; } catch(e){}
try { window.sgSmInput = sgSmInput; } catch(e){}
try { window.sgSmPoints = sgSmPoints; } catch(e){}
try { window.sgSmAct = sgSmAct; } catch(e){}
try { window.sgEditGroupSuccessMeasures = sgEditGroupSuccessMeasures; } catch(e){}
try { window.sgSaveItemRemark = sgSaveItemRemark; } catch(e){}
try { window.sgToggleGoalDetail = sgToggleGoalDetail; } catch(e){}
try { window.deleteTask = deleteTask; } catch(e){}
try { window.esc = esc; } catch(e){}
try { window.escJs = escJs; } catch(e){}
try { window.exportData = exportData; } catch(e){}
try { window.importData = importData; } catch(e){}
try { window.loadGoalsForReview = loadGoalsForReview; } catch(e){}
try { window.onRvDeptChange = onRvDeptChange; } catch(e){}
try { window.onSgDeptChange = onSgDeptChange; } catch(e){}
try { window.openAddAdminModal = openAddAdminModal; } catch(e){}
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
  var pd=document.getElementById('page-dashboard'); if(pd) pd.classList.toggle('tf-wide', which==='flow');
  if(which==='flow') tfShow();
  var btns=document.querySelectorAll('#sg-app .dash-subtab-btn');
  Array.prototype.forEach.call(btns, function(b){ b.classList.toggle('active', b.getAttribute('data-subtab')===which); });
}
try { window.switchDashSubtab = switchDashSubtab; } catch(e){}
try { window.renderDashboard = renderDashboard; } catch(e){}
try { window.openMemberAnalytics = openMemberAnalytics; } catch(e){}
try { window.renderPlan = renderPlan; } catch(e){}
try { window.openMgrComment = openMgrComment; } catch(e){}
try { window.saveMgrComment = saveMgrComment; } catch(e){}
try { window.sgSetGrade = sgSetGrade; } catch(e){}
try { window.renderReviews = renderReviews; } catch(e){}
try { window.renderSmartGoals = renderSmartGoals; } catch(e){}
try { window.toggleReviewCard = toggleReviewCard; } catch(e){}
try { window.sgRefresh = sgRefresh; } catch(e){}
try { window.saveGoal = saveGoal; } catch(e){}
try { window.saveInlineRow = saveInlineRow; } catch(e){}
try { window.exportPlanExcel = exportPlanExcel; } catch(e){}
try { window.sgToggleDate = sgToggleDate; } catch(e){}
try { window.sgSyncDate = sgSyncDate; } catch(e){}
try { window.saveNewAdmin = saveNewAdmin; } catch(e){}
try { window.saveNewMember = saveNewMember; } catch(e){}
try { window.saveReview = saveReview; } catch(e){}
try { window.saveTask = saveTask; } catch(e){}
try { window.selectDept = selectDept; } catch(e){}
try { window.selectSettingsDept = selectSettingsDept; } catch(e){}
try { window.selectDeptAndMember = selectDeptAndMember; } catch(e){}
try { window.showPage = showPage; } catch(e){}
try { window.switchRole = switchRole; } catch(e){}
try { window.toggleColsPanel = toggleColsPanel; } catch(e){}
try { window.toggleColumn = toggleColumn; } catch(e){}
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
function tfSnapKey() { var u = (window.SMART_GOALS_USER && window.SMART_GOALS_USER.email) || 'anon'; return 'tf_snap_v2_' + u; }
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
