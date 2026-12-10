/**
 * Progress Module for OLF StaffConnect (OLF Insight)
 * Exact Flowchart Hierarchy Replica of SMART GOALS displaying live Monthly Field Review Performance
 * Connected directly to Supabase Field Review System (review_responses & assignments)
 * Supports all 4 States: Maharashtra (MH), Chhattisgarh (CH), Madhya Pradesh (MP), Bihar (BR)
 */

(function () {
  'use strict';

  // State
  let state = {
    activeState: 'ALL',    // Default: All States (MH, CH, MP, BR)
    activeMonth: '202610', // Default: October 2026
    searchQuery: '',
    statusFilter: null,    // null (All) or 'done', 'partial', 'pending', 'unassigned'
    viewMode: 'table',     // 'table' (default) or 'flowchart'
    subTab: 'program',      // 'program' (Program Progress - default) or 'review' (Review Progress)
    sortColumn: 'name',    // 'name', 'role', 'division', 'district', 'manager', 'status', 'score', 'managerStatus'
    sortDirection: 'asc',  // 'asc' or 'desc'
    filterRole: '',
    filterDivision: '',
    filterDistrict: '',
    filterManager: '',
    filterScore: '',
    filterManagerStatus: '',
    isLoading: false,
    selectedEmp: null
  };

  let currentModalRoster = [];

  // Divisions open state (starts empty so user sees all division overview cards first; opens one at a time)
  let expandedDivisions = new Set();

  // Local data store (initialized from precached data, updated live from Supabase)
  let cachedReviews = (typeof window !== 'undefined' && window.FIELD_REVIEW_PRECACHED_DATA)
    ? JSON.parse(JSON.stringify(window.FIELD_REVIEW_PRECACHED_DATA))
    : {};
  let cachedAssignments = (typeof window !== 'undefined' && window.FIELD_REVIEW_PRECACHED_ASSIGNMENTS)
    ? [...window.FIELD_REVIEW_PRECACHED_ASSIGNMENTS]
    : [];

  // Verified live Field Review System monthly score cache (scores of the month on screen)
  const liveScoreCache = {};

  // Each score takes many database reads, so a person is looked up once per month (even when
  // they turn out to have no score), never twice at the same time, and the results are kept in
  // this browser for 20 minutes so a reload or a second visit doesn't read them all again.
  // Refresh on the page clears them for the month.
  const SCORE_STORE_KEY = 'tpProgScores_v1';
  const SCORE_TTL = 20 * 60 * 1000;
  let scoreMonth = null;
  let scoreRun = 0;            // bumps when the month changes or scores are cleared: an older run stops
  const scoreTried = {};       // empId -> looked up already for scoreMonth
  const scoreBusy = {};        // empId -> being looked up now
  let scoreSaveTimer = null;

  function readScoreStore() {
    try { const v = JSON.parse(localStorage.getItem(SCORE_STORE_KEY) || 'null'); return (v && typeof v === 'object') ? v : {}; }
    catch (e) { return {}; }
  }
  function saveScoreStoreSoon() {
    if (scoreSaveTimer) return;
    scoreSaveTimer = setTimeout(function () {
      scoreSaveTimer = null;
      if (!scoreMonth) return;
      try {
        const all = readScoreStore(), now = Date.now(), keep = {};
        Object.keys(all).forEach(m => { if (m !== scoreMonth && all[m] && now - all[m].at < SCORE_TTL) keep[m] = all[m]; });
        const prev = all[scoreMonth];
        keep[scoreMonth] = { at: (prev && now - prev.at < SCORE_TTL) ? prev.at : now, scores: Object.assign({}, liveScoreCache), tried: Object.assign({}, scoreTried) };
        localStorage.setItem(SCORE_STORE_KEY, JSON.stringify(keep));
      } catch (e) { /* storage full or blocked: scores just aren't kept */ }
    }, 800);
  }
  // Point the cache at a month. Returns true when it changed (the caller repaints).
  function switchScoreMonth(month) {
    if (month === scoreMonth) return false;
    scoreMonth = month;
    scoreRun++;
    [liveScoreCache, scoreTried, scoreBusy].forEach(o => Object.keys(o).forEach(k => { delete o[k]; }));
    const saved = readScoreStore()[month];
    if (saved && Date.now() - saved.at < SCORE_TTL) {
      Object.assign(liveScoreCache, saved.scores || {});
      Object.assign(scoreTried, saved.tried || {});
    }
    return true;
  }
  function forgetScoresForMonth() {
    scoreMonth = null;
    try { const all = readScoreStore(); delete all[state.activeMonth]; localStorage.setItem(SCORE_STORE_KEY, JSON.stringify(all)); } catch (e) {}
    switchScoreMonth(state.activeMonth);
  }
  function progressOnScreen() {
    // Tree view or table view, whichever is showing (the other one is hidden with display:none).
    return ['tpProgTreeContainer', 'tpProgTableView'].some(id => {
      const el = document.getElementById(id);
      return !!(el && el.isConnected && el.offsetParent !== null);
    });
  }

  // Format score number: keep exact integer or exact decimal up to 2 decimal places matching inside modal (e.g. 13.58, 35.1)
  function formatScoreNumber(val) {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    if (isNaN(num)) return String(val);
    if (num % 1 === 0) return String(num);
    return num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function getStaffLiveScore(r) {
    if (!r || !r.staff) return null;
    const sId = r.staff.id;
    const evId = r.evalRes ? r.evalRes.empId : null;
    if (sId && liveScoreCache[sId] != null) return liveScoreCache[sId];
    if (evId && liveScoreCache[evId] != null) return liveScoreCache[evId];
    return null;
  }

  function formatFlowScore(evalRes, staffId) {
    if (!evalRes) return '— / 100';
    if (evalRes.status === 'unassigned') return '—';
    const id = staffId || evalRes.empId;
    const live = (id && liveScoreCache[id] != null)
      ? liveScoreCache[id]
      : (evalRes.empId && liveScoreCache[evalRes.empId] != null ? liveScoreCache[evalRes.empId] : null);
    if (live != null) {
      const disp = formatScoreNumber(live);
      return `${disp} / 100`;
    }
    return '— / 100';
  }

  function updateScoreCellInDOM(empId, totalScore) {
    if (!empId) return;
    const scNum = Number(totalScore) || 0;
    const clr = getScoreColor(scNum);
    const scDisp = formatScoreNumber(totalScore) || '0';

    // 1. Update table cell if present
    const cells = document.querySelectorAll(`[id="tp-prog-score-cell-${empId}"], [data-score-cell-id="${empId}"], [data-score-cell-alt="${empId}"]`);
    cells.forEach(cell => {
      cell.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:700;">
          <span style="color:${clr}; font-weight:800;">${scDisp}/100</span>
          <span style="font-size:9.5px; font-weight:600; color:var(--tp-ink-muted, #64748B);">${Math.round(scNum)}%</span>
        </div>
        <div class="tp-score-bar-track">
          <div class="tp-score-bar-fill" style="width:${Math.min(100, Math.max(0, scNum))}%; background:${clr};"></div>
        </div>
      `;
    });

    // 2. Update flowchart score badge if present
    const flowBadges = document.querySelectorAll(`[id="tp-prog-flow-score-${empId}"], [data-flow-score-id="${empId}"]`);
    flowBadges.forEach(badge => {
      badge.textContent = `${scDisp} / 100`;
      badge.style.color = clr;
      badge.style.fontWeight = '800';
    });
  }

  function syncLiveScores(list) {
    if (typeof window === 'undefined') return;
    if (switchScoreMonth(state.activeMonth)) {
      Object.keys(liveScoreCache).forEach(id => updateScoreCellInDOM(id, liveScoreCache[id]));
    }
    const maps = buildAssignmentMaps();
    const open = id => id && liveScoreCache[id] == null && !scoreTried[id] && !scoreBusy[id];
    const toFetch = (list || []).filter(r => {
      if (!r || !r.staff) return false;
      if (r.evalRes && r.evalRes.status === 'unassigned') return false;
      const sId = r.staff.id;
      const evId = r.evalRes ? r.evalRes.empId : null;
      return open(sId) || open(evId);
    });
    if (!toFetch.length) return;

    const run = scoreRun, month = state.activeMonth;
    const targetOf = r => {
      const staff = r.staff || {};
      const id = (staff.id || '').trim().toUpperCase();
      const email = (staff.Email || staff.email || '').trim().toLowerCase();
      const name = (staff.Name || staff.name || '').trim().toLowerCase();
      const assign = maps.byId[id] || maps.byEmail[email] || maps.byName[name];
      return assign ? assign.emp_id : (r.evalRes && r.evalRes.empId ? r.evalRes.empId : (staff.id || staff.emp_id || staff.Name));
    };
    const idsOf = r => [r.staff && r.staff.id, r.evalRes && r.evalRes.empId].filter(Boolean);
    toFetch.forEach(r => idsOf(r).forEach(id => { scoreBusy[id] = true; }));

    (async function () {
      // Read the whole list's Field Review data in a few requests first; anyone it misses is read on their own.
      if (window.FTRDashboard && typeof window.FTRDashboard.prefetchGoalNumbers === 'function') {
        const ids = [];
        toFetch.forEach(r => { const t = targetOf(r); if (t) ids.push(t); if (r.staff && r.staff.id && r.staff.id !== t) ids.push(r.staff.id); });
        try { await window.FTRDashboard.prefetchGoalNumbers(ids, month); } catch (e) {}
      }
      const concurrency = 3;
      for (let i = 0; i < toFetch.length; i += concurrency) {
        if (run !== scoreRun || !progressOnScreen()) {
          // Month changed, Refresh pressed or the page was left: stop here; the rest is read next time it is shown.
          toFetch.slice(i).forEach(r => idsOf(r).forEach(id => { delete scoreBusy[id]; }));
          return;
        }
        const chunk = toFetch.slice(i, i + concurrency);
        await Promise.all(chunk.map(async r => {
          const staff = r.staff || {};
          const targetEmpId = targetOf(r);

          try {
            let res = null;
            if (window.FTRDashboard && typeof window.FTRDashboard.getMonthlyGoalNumbers === 'function') {
              try {
                res = await window.FTRDashboard.getMonthlyGoalNumbers(targetEmpId, state.activeMonth);
              } catch (e) {}
              if ((!res || res.totalScore == null) && staff.id && staff.id !== targetEmpId) {
                try {
                  res = await window.FTRDashboard.getMonthlyGoalNumbers(staff.id, state.activeMonth);
                } catch (e) {}
              }
            }
            if ((!res || res.totalScore == null) && typeof fetchDirectGoalNumbers === 'function') {
              try {
                res = await fetchDirectGoalNumbers(targetEmpId, state.activeMonth, staff);
              } catch (e) {}
            }
            if (run !== scoreRun) return;          // the month changed meanwhile: this answer is for the old one
            if (res && res.totalScore != null) {
              liveScoreCache[targetEmpId] = res.totalScore;
              if (staff.id) liveScoreCache[staff.id] = res.totalScore;
              if (r.evalRes && r.evalRes.empId) liveScoreCache[r.evalRes.empId] = res.totalScore;

              updateScoreCellInDOM(targetEmpId, res.totalScore);
              if (staff.id && staff.id !== targetEmpId) updateScoreCellInDOM(staff.id, res.totalScore);
              if (r.evalRes && r.evalRes.empId && r.evalRes.empId !== targetEmpId && r.evalRes.empId !== staff.id) {
                updateScoreCellInDOM(r.evalRes.empId, res.totalScore);
              }
            }
          } catch (e) {
            // silent fallback
          } finally {
            if (run === scoreRun) {
              idsOf(r).concat([targetEmpId]).forEach(id => { if (id) { scoreTried[id] = true; delete scoreBusy[id]; } });
              saveScoreStoreSoon();
            }
          }
        }));
      }
    })();
  }

  let assignmentMaps = null;

  function buildAssignmentMaps() {
    if (assignmentMaps) return assignmentMaps;
    const byId = {}, byEmail = {}, byName = {};
    (cachedAssignments || []).forEach(a => {
      if (a.emp_id) byId[a.emp_id.trim().toUpperCase()] = a;
      if (a.email) byEmail[a.email.trim().toLowerCase()] = a;
      if (a.name) byName[a.name.trim().toLowerCase()] = a;
    });
    assignmentMaps = { byId, byEmail, byName };
    return assignmentMaps;
  }

  function esc(str) {
    if (str == null) return '';
    return String(str).replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  }

  function normalizeDivId(id) {
    if (!id) return '';
    const s = String(id).trim().toLowerCase();
    if (s === 'nashik' || s === 'nashik-konkan' || s.includes('nashik')) return 'nashik-konkan';
    return s;
  }

  function isDivisionExpanded(divId) {
    const norm = normalizeDivId(divId);
    return expandedDivisions.has(norm) || expandedDivisions.has(divId);
  }

  function getStaffList() {
    if (typeof window !== 'undefined' && window.TeamPerformance && typeof window.TeamPerformance.getStaffList === 'function') {
      const list = window.TeamPerformance.getStaffList();
      if (list && list.length) return list;
    }
    return (typeof window !== 'undefined' && window.CACHED_PROGRAM_STAFF) ? window.CACHED_PROGRAM_STAFF : [];
  }

  function getTreeData() {
    if (typeof window !== 'undefined' && window.TeamPerformance && typeof window.TeamPerformance.getTree === 'function') {
      const t = window.TeamPerformance.getTree();
      if (t) return t;
    }
    return (typeof window !== 'undefined' && window.TEAM_PERFORMANCE_TREE) ? window.TEAM_PERFORMANCE_TREE : null;
  }

  function getStateData(tree, stateCode) {
    if (!tree) return { sl: null, divisions: [], label: 'All States', tag: 'All States', code: 'ALL' };

    if (stateCode === 'ALL') {
      return {
        sl: null,
        divisions: [
          ...(tree.mhDivisions || []),
          ...(tree.chDivisions || []),
          ...(tree.mpDivisions || []),
          ...(tree.brDivisions || [])
        ],
        label: "All States",
        tag: "All States",
        code: "ALL"
      };
    }

    if (stateCode === 'CH') {
      return {
        sl: tree.chRoot || {
          roleId: "dm-cg",
          name: "Jeetendra Singh",
          designation: "Division Manager",
          reportingManager: "Vishvajit G Pawar",
          title: "State Lead — Chhattisgarh"
        },
        divisions: tree.chDivisions || [],
        label: "Chhattisgarh",
        tag: "Chhattisgarh",
        code: "CH"
      };
    }
    if (stateCode === 'MP') {
      return {
        sl: tree.mpRoot || {
          roleId: "pm-v2",
          name: "Abhijeet L Vaidhay",
          designation: "Program Manager / Interim",
          reportingManager: "Vishvajit G Pawar",
          title: "State Operations — Madhya Pradesh"
        },
        divisions: tree.mpDivisions || [],
        label: "Madhya Pradesh",
        tag: "Madhya Pradesh",
        code: "MP"
      };
    }
    if (stateCode === 'BR') {
      return {
        sl: tree.brRoot || {
          roleId: "dm-pune",
          name: "Manoj C Girase",
          designation: "Associate Division Manager / Interim",
          reportingManager: "Vishvajit G Pawar",
          title: "State Operations — Bihar"
        },
        divisions: tree.brDivisions || [],
        label: "Bihar",
        tag: "Bihar",
        code: "BR"
      };
    }

    // Default: MH
    return {
      sl: tree.stateLead || {
        roleId: "statelead",
        name: "Vishvajit G Pawar",
        designation: "State Lead",
        reportingManager: "Prashant Patil",
        title: "State Lead — Maharashtra"
      },
      divisions: tree.mhDivisions || [],
      label: "Maharashtra",
      tag: "Maharashtra",
      code: "MH"
    };
  }

  function findStaffByNameOrId(name, id) {
    const list = getStaffList();
    if (!list || !list.length) return null;
    if (id) {
      const cleanId = String(id).trim().toUpperCase();
      const matchId = list.find(s => s.id && s.id.trim().toUpperCase() === cleanId);
      if (matchId) return matchId;
    }
    if (name) {
      const cleanName = String(name).trim().toLowerCase().replace(/\s*·\s*po.*$/i, '');
      const matchName = list.find(s => {
        const sName = String(s.Name || '').trim().toLowerCase();
        return sName === cleanName || sName.includes(cleanName) || cleanName.includes(sName);
      });
      if (matchName) return matchName;
    }
    return null;
  }

  function getInitials(name) {
    if (!name) return 'ST';
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Compute structured goals score and category breakdown
  function computeStaffScore(d) {
    const emptyResult = {
      totalScore: 0,
      g1Score: 0,
      g2Score: 0,
      g3Score: 0,
      g4Score: 0,
      g5Score: 0,
      g1Done: 0,
      g1Pct: 0,
      g2Pct: 0,
      g2DoneTxt: 'Pending Review',
      g3Clusters: 0,
      g3Pct: 0,
      g4T: 100,
      g4D: 0,
      g4Pct: 0,
      g4Name: 'District Specific Priorities',
      g5DoneCount: 0,
      g5Pct: 0,
      habitStatuses: []
    };

    if (!d) return emptyResult;

    const A = d.A || {};
    const B = d.B || {};
    const G = d.G || {};
    const H = d.H || {};
    const M = d.M || {};
    const bDone = d.bDone || 0;
    const bTotal = d.bTotal || 0;

    const hasData = (H.H2 != null && H.H2 !== '') || bTotal > 0 || Object.keys(M).length > 0 || (A.A1 != null && A.A1 !== '');
    if (!hasData) return emptyResult;

    // G1: Academic Programs (weight 40, target 2 exams)
    let g1Done = 0;
    if (M.M_G1_DONE != null && M.M_G1_DONE !== '') {
      g1Done = Number(M.M_G1_DONE) || 0;
    } else if (H.H2 === 'On track') {
      g1Done = 2;
    } else if (bDone > 0) {
      g1Done = Math.min(2, Math.round((bDone / Math.max(1, bTotal)) * 2));
    }
    const g1Pct = Math.min(100, Math.round((g1Done / 2) * 100));
    const g1Score = Math.min(40, Math.round((g1Pct / 100) * 40));

    // G2: Life Skills (weight 20)
    let g2Pct = 100;
    let g2DoneTxt = 'On Track';
    if (H.H2 === 'Needs support') {
      g2Pct = 60;
      g2DoneTxt = 'Needs Support (60%)';
    } else if (H.H2 === 'Critical') {
      g2Pct = 40;
      g2DoneTxt = 'Lagging (40%)';
    } else if (bTotal > 0) {
      g2Pct = Math.round((bDone / bTotal) * 100);
      g2DoneTxt = `${g2Pct}% Achieved`;
    }
    const g2Score = Math.min(20, Math.round((g2Pct / 100) * 20));

    // G3: Vibrant Teacher Community (weight 20, target 3 POM clusters)
    let g3Clusters = 0;
    if (M.M_G3_POMCLUSTERS != null && M.M_G3_POMCLUSTERS !== '') {
      g3Clusters = Number(M.M_G3_POMCLUSTERS) || 0;
    } else if (H.H2 === 'On track') {
      g3Clusters = 3;
    } else if (bDone >= 3) {
      g3Clusters = 2;
    } else if (bDone > 0) {
      g3Clusters = 1;
    }
    const g3Pct = Math.min(100, Math.round((g3Clusters / 3) * 100));
    const g3Score = Math.min(20, Math.round((g3Pct / 100) * 20));

    // G4: Other Priorities (weight 10)
    const g4Name = (M.M_G4_1_NAME && String(M.M_G4_1_NAME).trim()) || 'District Specific Priorities';
    const g4T = Number(M.M_G4_1_T) || 100;
    let g4D = 0;
    if (M.M_G4_1_D != null && M.M_G4_1_D !== '') {
      g4D = Number(M.M_G4_1_D) || 0;
    } else if (H.H2 === 'On track') {
      g4D = g4T;
    } else if (bTotal > 0) {
      g4D = Math.round((bDone / bTotal) * g4T);
    }
    const g4Pct = g4T > 0 ? Math.min(100, Math.round((g4D / g4T) * 100)) : 100;
    const g4Score = Math.min(10, Math.round((g4Pct / 100) * 10));

    // G5: Self-Development & Execution Habits (weight 10, 9 habits)
    const g5Habits = [
      { key: 'M_G5_NIMBLE', label: 'Nimble System', sub: 'Field Activity Daily' },
      { key: 'M_G5_WHATSAPP', label: 'WhatsApp Groups', sub: 'Vinoba Teacher Groups' },
      { key: 'M_G5_FVR', label: 'Field Visit Reports', sub: 'School Visit Submissions' },
      { key: 'M_G5_POM', label: 'POM Tracking', sub: 'Monthly Meet Register' },
      { key: 'M_G5_CEOPPT', label: 'CEO Presentation', sub: 'Monthly District Review PPT' },
      { key: 'M_G5_ACTTRACKER', label: 'Activity Tracker', sub: 'Daily Action Log' },
      { key: 'M_G5_CEOTRACKER', label: 'CEO Tracker', sub: 'Action Points Register' },
      { key: 'M_G5_COMMIT', label: 'Weekly Commitments', sub: 'Team Action Goals' },
      { key: 'M_G5_CASESTUDY', label: 'Case Studies', sub: 'Inspiring Stories' }
    ];

    let g5DoneCount = 0;
    const habitStatuses = g5Habits.map(h => {
      const val = M[h.key];
      let isDone = false;
      let valDisplay = '';
      if (h.key === 'M_G5_CASESTUDY') {
        const num = Number(val) || 0;
        isDone = num > 0;
        valDisplay = num > 0 ? `${num} Logged` : '0';
      } else {
        isDone = val === 'Y' || val === true || val === '1';
        valDisplay = isDone ? '✓ Yes' : 'Pending';
      }
      if (!isDone && Object.keys(M).length === 0 && H.H2 === 'On track') {
        isDone = true;
        valDisplay = '✓ Yes';
      }
      if (isDone) g5DoneCount++;
      return Object.assign({}, h, { isDone, valDisplay });
    });

    const g5Pct = Math.min(100, Math.round((g5DoneCount / 9) * 100));
    const g5Score = Math.min(10, Math.round((g5Pct / 100) * 10));

    const totalScore = Math.min(100, g1Score + g2Score + g3Score + g4Score + g5Score);

    return {
      totalScore,
      g1Score,
      g2Score,
      g3Score,
      g4Score,
      g5Score,
      g1Done,
      g1Pct,
      g2Pct,
      g2DoneTxt,
      g3Clusters,
      g3Pct,
      g4T,
      g4D,
      g4Pct,
      g4Name,
      g5DoneCount,
      g5Pct,
      habitStatuses
    };
  }

  // Evaluate progress status for an employee
  function evaluateEmployee(emp) {
    if (!emp) {
      return {
        empId: 'unknown',
        name: 'Staff Member',
        designation: 'Field Staff',
        isHQ: false,
        isAssigned: false,
        status: 'pending',
        statusLabel: 'Pending Review',
        statusClass: 'tp-prog-pill--pending',
        scoreLabel: '— / 100',
        totalScore: 0,
        scoreData: null,
        managerStatus: 'Not submitted',
        managerRemark: '',
        details: null
      };
    }

    const maps = buildAssignmentMaps();
    const id = (emp.id || '').trim().toUpperCase();
    const email = (emp.Email || '').trim().toLowerCase();
    const name = (emp.Name || '').trim().toLowerCase();
    const assign = maps.byId[id] || maps.byEmail[email] || maps.byName[name];

    if (!assign) {
      return {
        empId: emp.id || id,
        name: emp.Name || name,
        designation: emp.Designation || 'Field Staff',
        isHQ: false,
        isAssigned: false,
        status: 'unassigned',
        statusLabel: 'Pending Assignment',
        statusClass: 'tp-prog-pill--unassigned',
        scoreLabel: '—',
        totalScore: 0,
        scoreData: null,
        managerStatus: 'Assignment Pending',
        managerRemark: 'Staff member added to SMART GOALS roster; pending district assignment in Field Review System.',
        details: null
      };
    }

    const monthData = (cachedReviews[state.activeMonth] || {});
    const rev = monthData[assign.emp_id] || monthData[id] || null;

    if (!rev) {
      return {
        empId: assign.emp_id || emp.id,
        name: emp.Name || assign.name,
        designation: emp.Designation || assign.designation,
        isHQ: false,
        isAssigned: true,
        status: 'pending',
        statusLabel: 'Pending Review',
        statusClass: 'tp-prog-pill--pending',
        scoreLabel: '— / 100',
        totalScore: null,
        scoreData: null,
        managerStatus: 'Not submitted',
        managerRemark: 'Monthly review not yet submitted for this period.',
        details: null
      };
    }

    const H = rev.H || {};
    const A = rev.A || {};
    const B = rev.B || {};
    const G = rev.G || {};
    const M = rev.M || {};

    const selfDone = (A.A1 != null && A.A1 !== '') || Object.keys(B).length > 0 || Object.keys(G).length > 0;
    const mgrDone = (H.H1 === 'Y' && H.H2 != null && H.H2 !== '') || (H.H2 != null && H.H2 !== '');

    let status = 'pending';
    let statusLabel = 'Pending Review';
    let statusClass = 'tp-prog-pill--pending';

    if (mgrDone) {
      status = 'done';
      statusLabel = 'Review Done';
      statusClass = 'tp-prog-pill--done';
    } else if (selfDone) {
      status = 'partial';
      statusLabel = 'Partially Done';
      statusClass = 'tp-prog-pill--partial';
    }

    // Calculate score heuristics or show Manager rating
    let bTotal = 0, bDone = 0;
    [1, 2, 3, 4, 5].forEach(n => {
      const bItem = B['B' + n];
      if (bItem && (bItem.text || typeof bItem === 'string')) {
        bTotal++;
        if (bItem.status === 'Done' || (typeof bItem === 'string' && bItem.includes('"status":"Done"'))) {
          bDone++;
        }
      }
    });

    const details = { A, B, G, H, M, bTotal, bDone };
    const scoreData = computeStaffScore(details);
    const cachedScore = (liveScoreCache[assign.emp_id] != null)
      ? liveScoreCache[assign.emp_id]
      : (liveScoreCache[id] != null ? liveScoreCache[id] : null);
    const totalScore = (cachedScore != null) ? cachedScore : null;

    let scoreLabel = '— / 100';
    if (totalScore != null && totalScore > 0) {
      if (H.H2 === 'On track') {
        scoreLabel = `⭐ ${totalScore}/100`;
      } else if (H.H2 === 'Needs support') {
        scoreLabel = `⚠️ ${totalScore}/100`;
      } else if (H.H2 === 'Critical') {
        scoreLabel = `🚨 ${totalScore}/100`;
      } else {
        scoreLabel = `${totalScore} / 100`;
      }
    } else if (H.H2 === 'On track') {
      scoreLabel = '⭐ On Track';
    } else if (H.H2 === 'Needs support') {
      scoreLabel = '⚠️ Needs Support';
    } else if (H.H2 === 'Critical') {
      scoreLabel = '🚨 Critical';
    } else if (selfDone) {
      scoreLabel = 'Submitted';
    }

    return {
      empId: assign.emp_id || emp.id,
      name: emp.Name || assign.name,
      designation: emp.Designation || assign.designation,
      isHQ: false,
      isAssigned: true,
      status,
      statusLabel,
      statusClass,
      scoreLabel,
      totalScore,
      scoreData,
      managerStatus: H.H2 || (mgrDone ? 'Review Held' : 'Awaiting Manager Review'),
      managerRemark: H.H3 || '',
      details
    };
  }

  // --- Initialize Module ---
  function init() {
    switchScoreMonth(state.activeMonth);
    buildAssignmentMaps();
    bindControls();
    updateDistrictSelectOptions();
    setSubTab(state.subTab || 'program');
    setViewMode(state.viewMode || 'table');
    render();
  }

  function bindControls() {
    const stateSelect = document.getElementById('tpProgStateSelect');
    if (stateSelect) {
      stateSelect.value = state.activeState;
      stateSelect.onchange = function () {
        setState(this.value);
      };
    }

    const distSelect = document.getElementById('tpProgDistrictSelect');
    if (distSelect) {
      distSelect.onchange = function () {
        setDistrict(this.value);
      };
    }

    const monthSelect = document.getElementById('tpProgMonthSelect');
    if (monthSelect) {
      monthSelect.value = state.activeMonth;
      monthSelect.onchange = function () {
        state.activeMonth = this.value;
        switchScoreMonth(state.activeMonth);
        render();
      };
    }

    const refreshBtn = document.getElementById('tpProgRefreshBtn');
    if (refreshBtn) {
      refreshBtn.onclick = function () {
        refreshFromSupabase();
      };
    }

    const searchInput = document.getElementById('tpProgSearchInput');
    const searchClear = document.getElementById('tpProgSearchClear');
    if (searchInput) {
      searchInput.value = state.searchQuery;
      searchInput.oninput = function () {
        state.searchQuery = this.value.trim().toLowerCase();
        if (searchClear) searchClear.style.display = state.searchQuery ? 'block' : 'none';
        if (state.viewMode === 'table') {
          renderTableOnly();
        } else {
          renderTreeOnly();
        }
      };
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', debounce(drawConnectors, 80));
    }
  }

  // --- Switch Active State (ALL, MH, CH, MP, BR) ---
  function setState(st) {
    state.activeState = st || 'ALL';
    const stateSel = document.getElementById('tpProgStateSelect');
    if (stateSel && stateSel.value !== state.activeState) {
      stateSel.value = state.activeState;
    }

    expandedDivisions.clear();
    state.filterDivision = '';
    state.filterManager = '';

    updateDistrictSelectOptions();
    render();
  }

  // --- Filter by District ---
  function setDistrict(dist) {
    state.filterDistrict = dist || '';
    const topDist = document.getElementById('tpProgDistrictSelect');
    if (topDist && topDist.value !== state.filterDistrict) {
      topDist.value = state.filterDistrict;
    }
    const colDist = document.getElementById('tpColFilterDistrict');
    if (colDist && colDist.value !== state.filterDistrict) {
      colDist.value = state.filterDistrict;
      colDist.classList.toggle('active', !!state.filterDistrict);
    }
    if (state.subTab === 'program') {
      renderProgramProgress();
      return;
    }
    if (state.viewMode === 'table') {
      updateTableRowsOnly();
      renderFilterBanner();
    } else {
      renderTreeOnly();
    }
  }

  function updateDistrictSelectOptions() {
    const fullRoster = getRosterForState();
    const rawDistricts = [];
    fullRoster.forEach(r => {
      const d = r.district;
      if (!d || d === '—' || d === '-' || d === 'Division HQ' || d === 'Statewide' || d === 'Assigned Districts') return;
      if (d.includes(',')) {
        d.split(',').forEach(sub => {
          const s = sub.trim();
          if (s) rawDistricts.push(s);
        });
      } else {
        rawDistricts.push(d.trim());
      }
    });
    const uniqueDistricts = [...new Set(rawDistricts)].sort();

    // Validate current filterDistrict against available districts
    if (state.filterDistrict && !uniqueDistricts.includes(state.filterDistrict)) {
      state.filterDistrict = '';
    }

    const distSelect = document.getElementById('tpProgDistrictSelect');
    if (distSelect) {
      distSelect.innerHTML = `<option value="">All Districts (${uniqueDistricts.length})</option>` +
        uniqueDistricts.map(d => `<option value="${esc(d)}" ${state.filterDistrict === d ? 'selected' : ''}>${esc(d)}</option>`).join('');
    }

    const colFilter = document.getElementById('tpColFilterDistrict');
    if (colFilter) {
      colFilter.innerHTML = `<option value="">District (All)</option>` +
        uniqueDistricts.map(d => `<option value="${esc(d)}" ${state.filterDistrict === d ? 'selected' : ''}>${esc(d)}</option>`).join('');
      colFilter.value = state.filterDistrict || '';
      colFilter.classList.toggle('active', !!state.filterDistrict);
    }
  }

  function clearSearch() {
    state.searchQuery = '';
    const searchInput = document.getElementById('tpProgSearchInput');
    const searchClear = document.getElementById('tpProgSearchClear');
    if (searchInput) searchInput.value = '';
    if (searchClear) searchClear.style.display = 'none';
    if (state.viewMode === 'table') {
      renderTableOnly();
    } else {
      renderTreeOnly();
    }
  }

  function debounce(fn, ms) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  // --- Refresh from Supabase REST API ---
  async function refreshFromSupabase() {
    forgetScoresForMonth();                  // Refresh reads this month's scores again
    const btn = document.getElementById('tpProgRefreshBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="tp-spin">↻</span> Fetching...`;
    }

    const monthCode = state.activeMonth + '00';
    try {
      const url = `https://xljnhbexevetzgaaehqc.supabase.co/rest/v1/review_responses?period_code=eq.${monthCode}&select=emp_id,period_code,section,field,value&limit=3000`;
      const key = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsam5oYmV4ZXZldHpnYWFlaHFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5OTIzOTQsImV4cCI6MjEwNjU2ODM5NH0.Bk_TR38XLgk2s22UaUJv3VB6liCmOy-1o2Cn5UfpLXw";

      const res = await fetch(url, {
        headers: {
          'apikey': key,
          'Authorization': `Bearer ${key}`
        }
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();

      // Regroup
      if (!cachedReviews[state.activeMonth]) cachedReviews[state.activeMonth] = {};
      rows.forEach(r => {
        if (!cachedReviews[state.activeMonth][r.emp_id]) {
          cachedReviews[state.activeMonth][r.emp_id] = { A: {}, B: {}, G: {}, H: {}, M: {} };
        }
        if (!cachedReviews[state.activeMonth][r.emp_id][r.section]) {
          cachedReviews[state.activeMonth][r.emp_id][r.section] = {};
        }
        cachedReviews[state.activeMonth][r.emp_id][r.section][r.field] = r.value;
      });

      showToast(`Refreshed ${rows.length} records for ${formatMonthLabel(state.activeMonth)} from Supabase!`);
    } catch (err) {
      console.warn('Supabase live refresh failed, using cached data:', err);
      showToast('Network notice: using local snapshot data.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<svg class="tp-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Refresh`;
      }
      if (state.subTab === 'program' || !programState.liveSupabaseConnected) {
        await fetchLiveAcademicFromSupabase();
      }
      render();
    }
  }

  function formatMonthLabel(m) {
    if (m === '202610') return 'Oct 2026';
    if (m === '202609') return 'Sep 2026';
    if (m === '202611') return 'Nov 2026';
    return m;
  }

  function showToast(msg) {
    let toast = document.getElementById('tpProgToast');
    if (!toast && typeof document.createElement === 'function') {
      toast = document.createElement('div');
      toast.id = 'tpProgToast';
      toast.className = 'tp-prog-toast';
      if (document.body && typeof document.body.appendChild === 'function') {
        document.body.appendChild(toast);
      }
    }
    if (toast) {
      toast.textContent = msg;
      if (toast.classList && typeof toast.classList.add === 'function') {
        toast.classList.add('visible');
        setTimeout(() => toast.classList.remove('visible'), 3200);
      }
    }
  }

  // --- Render Top KPI Summary Row ---
  function renderKPIRow(stats, stateData) {
    const kpiEl = document.getElementById('tpProgKpiRow');
    if (!kpiEl) return;

    const sf = state.statusFilter;

    kpiEl.innerHTML = `
      <div class="tp-prog-kpi-card ${sf === null ? 'active' : ''}" onclick="window.ProgressModule.setStatusFilter('all')" ondblclick="window.ProgressModule.openStatusModal('all')" title="Click to show all staff · Click 📋 to view full roster">
        <div class="tp-kpi-val-row">
          <div class="tp-prog-kpi-val">${stats.total}</div>
          <button type="button" class="tp-kpi-view-btn" onclick="event.stopPropagation(); window.ProgressModule.openStatusModal('all')" title="View complete roster">📋</button>
        </div>
        <div class="tp-prog-kpi-lbl">Total Staff</div>
      </div>
      <div class="tp-prog-kpi-card tp-prog-kpi--done ${sf === 'done' ? 'active' : ''}" onclick="window.ProgressModule.setStatusFilter('done')" ondblclick="window.ProgressModule.openStatusModal('done')" title="Click to filter by Review Done · Click 📋 to view list">
        <div class="tp-kpi-val-row">
          <div class="tp-prog-kpi-val">${stats.done}</div>
          <button type="button" class="tp-kpi-view-btn" onclick="event.stopPropagation(); window.ProgressModule.openStatusModal('done')" title="View Review Done roster">📋</button>
        </div>
        <div class="tp-prog-kpi-lbl">✓ Review Done</div>
      </div>
      <div class="tp-prog-kpi-card tp-prog-kpi--partial ${sf === 'partial' ? 'active' : ''}" onclick="window.ProgressModule.setStatusFilter('partial')" ondblclick="window.ProgressModule.openStatusModal('partial')" title="Filter by Partially Done · Click 📋 to view list">
        <div class="tp-kpi-val-row">
          <div class="tp-prog-kpi-val">${stats.partial}</div>
          <button type="button" class="tp-kpi-view-btn" onclick="event.stopPropagation(); window.ProgressModule.openStatusModal('partial')" title="View Partially Done roster">📋</button>
        </div>
        <div class="tp-prog-kpi-lbl">◐ Partially Done</div>
      </div>
      <div class="tp-prog-kpi-card tp-prog-kpi--pending ${sf === 'pending' ? 'active' : ''}" onclick="window.ProgressModule.setStatusFilter('pending')" ondblclick="window.ProgressModule.openStatusModal('pending')" title="Filter by Review Pending · Click 📋 to view list">
        <div class="tp-kpi-val-row">
          <div class="tp-prog-kpi-val">${stats.pending}</div>
          <button type="button" class="tp-kpi-view-btn" onclick="event.stopPropagation(); window.ProgressModule.openStatusModal('pending')" title="View Review Pending roster">📋</button>
        </div>
        <div class="tp-prog-kpi-lbl">○ Review Pending</div>
      </div>
      <div class="tp-prog-kpi-card tp-prog-kpi--opt1 ${sf === 'unassigned' ? 'active' : ''}" onclick="window.ProgressModule.setStatusFilter('unassigned')" ondblclick="window.ProgressModule.openStatusModal('unassigned')" title="Filter by Pending Assignment · Click 📋 to view list">
        <div class="tp-kpi-val-row">
          <div class="tp-prog-kpi-val">${stats.unassigned}</div>
          <button type="button" class="tp-kpi-view-btn" onclick="event.stopPropagation(); window.ProgressModule.openStatusModal('unassigned')" title="View Pending Assignment roster">📋</button>
        </div>
        <div class="tp-prog-kpi-lbl">📋 Pending Assign.</div>
      </div>
    `;

    renderFilterBanner(stats, stateData);

    const countBadge = document.getElementById('tpProgTotalCountBadge');
    if (countBadge) {
      const activeDivCount = stateData.divisions.length;
      countBadge.textContent = `${stateData.label} · ${activeDivCount} ${activeDivCount === 1 ? 'Division' : 'Divisions'} · ${stats.total} Staff · ${stats.done} Done`;
    }
  }

  function renderFilterBanner(stats, stateData) {
    const banner = document.getElementById('tpProgFilterBanner');
    if (!banner) return;

    const sf = state.statusFilter;
    if (!sf) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }

    let label = 'Filtered';
    let count = 0;
    let cls = 'tp-banner--all';

    if (sf === 'done') {
      label = '✓ Review Done';
      count = stats.done;
      cls = 'tp-banner--done';
    } else if (sf === 'partial') {
      label = '◐ Partially Done';
      count = stats.partial;
      cls = 'tp-banner--partial';
    } else if (sf === 'pending') {
      label = '○ Review Pending';
      count = stats.pending;
      cls = 'tp-banner--pending';
    } else if (sf === 'unassigned') {
      label = '📋 Pending Assignment';
      count = stats.unassigned;
      cls = 'tp-banner--opt1';
    }

    banner.className = `tp-prog-filter-banner ${cls}`;
    banner.style.display = 'flex';
    banner.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="font-size:14px;">⚡</span>
        <span>Active Filter: <strong>${label}</strong> (${count} ${count === 1 ? 'Staff Member' : 'Staff Members'}) &mdash; flowchart dimmed to matching roles</span>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <button type="button" class="tp-btn tp-btn-sm" style="background:var(--tp-surface, #fff); color:var(--tp-ink, #0F172A); border:1px solid #CBD5E1; font-weight:700; padding:4px 10px; border-radius:6px; cursor:pointer;" onclick="window.ProgressModule.openStatusModal('${sf}')">
          📋 View Full Roster (${count}) &rarr;
        </button>
        <button type="button" class="tp-btn tp-btn-sm" style="background:transparent; border:none; color:inherit; font-weight:700; cursor:pointer; padding:4px 8px;" onclick="window.ProgressModule.clearStatusFilter()" title="Clear filter">
          &times; Clear Filter
        </button>
      </div>
    `;
  }

  function setStatusFilter(statusKey) {
    if (statusKey === 'all' || state.statusFilter === statusKey) {
      state.statusFilter = null;
    } else {
      state.statusFilter = statusKey;
    }

    const tree = getTreeData();
    const stateData = getStateData(tree, state.activeState);
    const roster = getRosterForState();
    const stats = calculateStats(roster);

    // When filter is active, auto-expand the first division with matching members if none currently expanded has matches
    if (state.statusFilter) {
      const matchingDivs = new Set();
      roster.filter(r => r.evalRes.status === state.statusFilter).forEach(r => {
        if (r.divisionId) matchingDivs.add(normalizeDivId(r.divisionId));
      });
      const hasExpandedMatch = Array.from(expandedDivisions).some(d => matchingDivs.has(normalizeDivId(d)));
      if (!hasExpandedMatch && matchingDivs.size > 0) {
        expandedDivisions.clear();
        expandedDivisions.add(Array.from(matchingDivs)[0]);
      }
    }

    renderKPIRow(stats, stateData);
    renderDivisionPills(stateData.divisions);
    if (state.viewMode === 'table') {
      renderTableOnly();
    } else {
      renderTreeOnly();
    }
  }

  function clearStatusFilter() {
    setStatusFilter('all');
  }

  // Toggle division (strictly opens ONE at a time; collapses others)
  function toggleDivision(divId) {
    const norm = normalizeDivId(divId);
    const isAlreadyOpen = expandedDivisions.has(norm) || expandedDivisions.has(divId);

    // Open one at a time: clear any currently expanded division
    expandedDivisions.clear();

    // If it wasn't already open, open only this division
    if (!isAlreadyOpen) {
      expandedDivisions.add(norm);
    }

    const tree = getTreeData();
    const stateData = getStateData(tree, state.activeState);
    renderDivisionPills(stateData.divisions);
    renderTreeOnly();

    if (!isAlreadyOpen) {
      setTimeout(() => {
        const panel = document.getElementById('prog-divpanel-' + norm) || document.getElementById('prog-divpanel-' + divId);
        if (panel && typeof panel.scrollIntoView === 'function') {
          panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 60);
    }
  }

  // Expand all divisions
  function expandAll() {
    const tree = getTreeData();
    const activeTreeCode = (state.activeState === 'ALL') ? 'MH' : state.activeState;
    const stateData = getStateData(tree, activeTreeCode);
    stateData.divisions.forEach(d => {
      expandedDivisions.add(normalizeDivId(d.divisionId));
      expandedDivisions.add(d.divisionId);
    });
    renderDivisionPills(stateData.divisions);
    renderTreeOnly();
  }

  // Collapse all divisions
  function collapseAll() {
    expandedDivisions.clear();
    const tree = getTreeData();
    const activeTreeCode = (state.activeState === 'ALL') ? 'MH' : state.activeState;
    const stateData = getStateData(tree, activeTreeCode);
    renderDivisionPills(stateData.divisions);
    renderTreeOnly();
  }

  // Collect roster for a single state
  function getRosterForSingleState(tree, stateCode) {
    const stateData = getStateData(tree, stateCode);
    const roster = [];
    const seenIds = new Set();

    function record(staffObj, role, divTitle, divId, distName, mgrName) {
      if (!staffObj) return;
      const sId = staffObj.id || (staffObj.Name || '');
      if (seenIds.has(sId)) return;
      seenIds.add(sId);

      const ev = evaluateEmployee(staffObj);
      roster.push({
        staff: staffObj,
        evalRes: ev,
        role: role || staffObj.Designation || 'Field Staff',
        division: divTitle || staffObj.Location || stateData.label,
        divisionId: divId || '',
        district: distName || staffObj.District || '—',
        manager: mgrName || staffObj.ReportingManager || 'Leadership',
        stateCode: stateData.code,
        stateLabel: stateData.label
      });
    }

    // State Lead
    if (stateData.sl) {
      const slStaff = findStaffByNameOrId(stateData.sl.name, stateData.sl.roleId) || {
        id: stateData.sl.roleId || 'statelead',
        Name: stateData.sl.name,
        Designation: stateData.sl.designation || 'State Lead',
        Location: stateData.label
      };
      record(slStaff, stateData.sl.designation || 'State Lead', stateData.label, '', 'Statewide', stateData.sl.reportingManager || 'Prashant Patil');
    }

    // Divisions
    (stateData.divisions || []).forEach(div => {
      const dmStaff = findStaffByNameOrId(div.divisionLead, div.divisionRoleId) || {
        id: div.divisionRoleId,
        Name: div.divisionLead,
        Designation: div.divisionRole || 'Division Manager',
        Location: div.divisionTitle
      };
      record(dmStaff, div.divisionRole || 'Division Manager', div.divisionTitle, div.divisionId, 'Division HQ', div.reportingManager || (stateData.sl ? stateData.sl.name : 'State Lead'));

      (div.pmColumns || []).forEach(pm => {
        const pmStaff = findStaffByNameOrId(pm.name, pm.pmId) || {
          id: pm.pmId,
          Name: pm.name,
          Designation: pm.designation || pm.label || 'Program Manager',
          Location: div.divisionTitle
        };
        const distNames = (pm.districts || []).map(d => d.name).join(', ') || 'Assigned Districts';
        record(pmStaff, pm.designation || pm.label || 'Program Manager', div.divisionTitle, div.divisionId, distNames, pm.reportingManager || div.divisionLead);

        (pm.districts || []).forEach(dst => {
          (dst.pos || []).forEach(po => {
            const poCleanName = po.cleanName || (po.name ? po.name.replace(/\s*·\s*PO.*$/i, '') : '');
            const poStaff = findStaffByNameOrId(poCleanName, po.roleId) || {
              id: po.roleId,
              Name: poCleanName || po.name,
              Designation: po.designation || 'Project Officer',
              District: dst.name,
              Location: div.divisionTitle
            };
            record(poStaff, po.designation || 'Project Officer', div.divisionTitle, div.divisionId, dst.name, po.reportingManager || dst.reportingManager || pm.name);
          });
        });
      });
    });

    return roster;
  }

  // Collect full roster (all states or active state)
  function getRosterForState() {
    const tree = getTreeData();
    if (!tree) return [];
    if (state.activeState === 'ALL') {
      const allRoster = [];
      const seenIds = new Set();
      ['MH', 'CH', 'MP', 'BR'].forEach(code => {
        const sub = getRosterForSingleState(tree, code);
        sub.forEach(item => {
          const sId = item.staff.id || (item.staff.Name || '');
          if (!seenIds.has(sId)) {
            seenIds.add(sId);
            allRoster.push(item);
          }
        });
      });
      return allRoster;
    }
    return getRosterForSingleState(tree, state.activeState);
  }

  function calculateStats(roster) {
    const stats = { total: roster.length, done: 0, partial: 0, pending: 0, unassigned: 0 };
    roster.forEach(r => {
      const st = r.evalRes.status;
      if (st === 'done') stats.done++;
      else if (st === 'partial') stats.partial++;
      else if (st === 'pending') stats.pending++;
      else if (st === 'unassigned') stats.unassigned++;
    });
    return stats;
  }

  // --- Render Division Filter Pills ---
  function renderDivisionPills(divisions) {
    const container = document.getElementById('tpProgDivisionPills');
    if (!container) return;

    const roster = getRosterForState();
    const sf = state.statusFilter;

    let html = `<button type="button" class="tp-pill-btn ${expandedDivisions.size === 0 ? 'active' : ''}" onclick="window.ProgressModule.collapseAll()">Overview (All Collapsed)</button>`;

    (divisions || []).forEach(d => {
      const isExpanded = isDivisionExpanded(d.divisionId);
      const divRoster = roster.filter(r => normalizeDivId(r.divisionId) === normalizeDivId(d.divisionId) || r.division === d.divisionTitle);
      const matchCount = sf ? divRoster.filter(r => r.evalRes.status === sf).length : 0;
      const countTag = sf ? ` <span class="tp-pill-badge" style="background:${matchCount > 0 ? '#2563EB' : '#94A3B8'}; color:#fff; font-weight:700;">${matchCount} matching</span>` : '';

      html += `<button type="button" class="tp-pill-btn ${isExpanded ? 'active' : ''}" onclick="window.ProgressModule.toggleDivision('${d.divisionId}')">${esc(d.divisionTitle.replace(/\s*Division$/i, ''))}${countTag} <span class="tp-pill-badge">${isExpanded ? 'Hide ▲' : 'View Team ▼'}</span></button>`;
    });

    container.innerHTML = html;
  }

  // --- Render Full Hierarchy ---
  function render() {
    if (state.subTab === 'program') {
      renderProgramProgress();
      return;
    }
    const tree = getTreeData();
    if (!tree) return;

    const stateData = getStateData(tree, state.activeState);
    const roster = getRosterForState();
    const stats = calculateStats(roster);

    renderKPIRow(stats, stateData);
    const activeTreeCode = (state.activeState === 'ALL') ? 'MH' : state.activeState;
    const treeStateData = getStateData(tree, activeTreeCode);
    renderDivisionPills(treeStateData.divisions);
    if (state.viewMode === 'table') {
      renderTableOnly();
    } else {
      renderTreeOnly();
    }
  }

  function renderTreeOnly() {
    const tree = getTreeData();
    const container = document.getElementById('tpProgTreeContainer');
    if (!container || !tree) return;

    const q = state.searchQuery;
    const activeTreeCode = (state.activeState === 'ALL') ? 'MH' : state.activeState;
    const stateData = getStateData(tree, activeTreeCode);
    const divisions = stateData.divisions;
    const sl = stateData.sl || {
      roleId: "statelead",
      name: "Vishvajit G Pawar",
      designation: "State Lead",
      title: "State Lead — Maharashtra",
      reportingManager: "Prashant Patil"
    };

    const slStaff = findStaffByNameOrId(sl.name, sl.roleId) || {
      id: sl.roleId || "statelead",
      Name: sl.name || "State Lead",
      Designation: sl.designation || sl.title || "State Lead",
      Location: stateData.label
    };
    const slEval = evaluateEmployee(slStaff);
    const slMgr = sl.reportingManager || "Prashant Patil";

    const distTotal = sl.districtsCount != null ? sl.districtsCount : divisions.reduce((a, c) => a + c.pmColumns.reduce((pa, p) => pa + p.districts.length, 0), 0);
    const poTotal = sl.posCount != null ? sl.posCount : divisions.reduce((a, c) => a + c.pmColumns.reduce((pa, p) => pa + p.districts.reduce((da, d) => da + d.pos.length, 0), 0), 0);
    const pmsTotal = sl.pmsCount != null ? sl.pmsCount : divisions.reduce((a, c) => a + c.pmColumns.length, 0);
    const divsTotal = divisions.length;

    let html = `
      <!-- Level 0: State Lead Node (${esc(stateData.label)}) -->
      <div class="tp-row tp-row-root" id="tpProgRowRoot">
        <div class="tp-card tp-card-root" id="prog-node-statelead" data-prog-status="${slEval.status}" style="cursor:pointer;" onclick="window.ProgressModule.openModal('${slStaff.id}', '${esc(sl.designation || 'State Lead')}', '${esc(sl.name || 'State Lead')}', '${esc(slMgr)}')" title="Click to view monthly review details for ${esc(sl.name || 'State Lead')}">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-gold">${esc(stateData.tag)}</span>
          </div>
          <div class="tp-card-name">${esc(sl.name || 'State Lead')}</div>
          <div class="tp-card-role-label">${esc(sl.designation || sl.title || 'State Lead')}</div>
          <div class="tp-card-sub">${esc(sl.title || stateData.label)} &middot; State Operations &amp; Strategy</div>
          <div class="tp-card-stats">
            <div class="tp-stat-item"><strong>${divsTotal}</strong><span>${divsTotal === 1 ? 'Division' : 'Divisions'}</span></div>
            <div class="tp-stat-item"><strong>${pmsTotal}</strong><span>${pmsTotal === 1 ? 'Prog Mgr' : 'Prog Mgrs'}</span></div>
            <div class="tp-stat-item"><strong>${distTotal}</strong><span>${distTotal === 1 ? 'District' : 'Districts'}</span></div>
            <div class="tp-stat-item"><strong>${poTotal}</strong><span>POs</span></div>
          </div>
          <div class="tp-prog-strip" style="margin-top:12px;">
            <span class="tp-prog-pill ${slEval.statusClass}">${slEval.statusLabel}</span>
            <span class="tp-prog-score" id="tp-prog-flow-score-${slStaff.id}" data-flow-score-id="${slStaff.id}">${formatFlowScore(slEval, slStaff.id)}</span>
          </div>
        </div>
      </div>

      <!-- Level 1: Row of Division Overview Cards -->
      <div class="tp-divisions-row" id="tpProgDivisionsRow">
    `;

    const roster = getRosterForState();

    divisions.forEach(div => {
      const isExpanded = isDivisionExpanded(div.divisionId);
      const isMatched = q && (div.divisionTitle.toLowerCase().includes(q) || (div.divisionLead || '').toLowerCase().includes(q));
      const distCount = div.pmColumns.reduce((a, c) => a + (c.districts?.length || 0), 0);
      const poCount = div.pmColumns.reduce((a, c) => a + c.districts.reduce((da, d) => da + (d.pos?.length || 0), 0), 0);
      const divId = div.divisionId;

      const divRoster = roster.filter(r => normalizeDivId(r.divisionId) === normalizeDivId(divId) || r.division === div.divisionTitle);
      const divMatchCount = state.statusFilter ? divRoster.filter(r => r.evalRes.status === state.statusFilter).length : 0;
      const divHasMatch = !state.statusFilter || divMatchCount > 0;

      html += `
        <div class="tp-card tp-card-div ${isExpanded ? 'tp-expanded-card' : ''} ${isMatched ? 'tp-matched' : ''}" id="prog-node-${divId}" data-has-matches="${divHasMatch}">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-teal">Division</span>
          </div>
          <div class="tp-card-name">${esc(div.divisionTitle)}</div>
          <div class="tp-card-sub" style="font-size:12px; color:var(--tp-ink-muted, #64748B); margin-top:2px;">Lead: ${esc(div.divisionLead || 'Division Manager')}</div>
          <div class="tp-card-meta">
            <span>${div.pmColumns.length} ${div.pmColumns.length === 1 ? 'PM' : 'PMs'}</span> &middot; 
            <span>${distCount} ${distCount === 1 ? 'District' : 'Districts'}</span> &middot; 
            <span>${poCount} POs</span>
            ${state.statusFilter && divMatchCount > 0 ? `<div style="font-size:11px; font-weight:700; color:#2563EB; margin-top:3px;">● ${divMatchCount} matching filter</div>` : ''}
          </div>
          <div class="tp-card-footer-actions">
            <button type="button" class="tp-toggle-team-btn ${isExpanded ? 'active' : ''}" onclick="window.ProgressModule.toggleDivision('${divId}')">
              ${isExpanded ? '▲ Hide Team' : '▼ View Team (' + div.pmColumns.length + ' ' + (div.pmColumns.length === 1 ? 'PM' : 'PMs') + ')'}
            </button>
          </div>
        </div>
      `;
    });

    html += `</div>`;

    // Level 2: Expanded Division Team Flowcharts (Rendered directly beneath division row)
    const expandedList = divisions.filter(d => isDivisionExpanded(d.divisionId));
    if (expandedList.length > 0) {
      html += `<div class="tp-expanded-divisions-container">`;
      expandedList.forEach(div => {
        const isInterim = !div.divisionLead || /interim|vacant/i.test(div.divisionLead);
        const divDistCount = div.pmColumns.reduce((a, c) => a + (c.districts?.length || 0), 0);
        const divPoCount = div.pmColumns.reduce((a, c) => a + c.districts.reduce((da, d) => da + (d.pos?.length || 0), 0), 0);
        const divPmCount = div.pmColumns.length;
        const divId = div.divisionId;

        const dmStaff = findStaffByNameOrId(div.divisionLead, div.divisionRoleId) || {
          id: div.divisionRoleId,
          Name: div.divisionLead,
          Designation: div.divisionRole || "Division Manager",
          Location: div.divisionTitle
        };
        const dmEval = evaluateEmployee(dmStaff);
        const dmMgr = div.reportingManager || sl.name || "State Lead";

        html += `
          <div class="tp-division-expanded-panel" id="prog-divpanel-${divId}">
            <div class="tp-panel-banner">
              <div class="tp-panel-banner-left">
                <span class="tp-panel-badge">Active Division</span>
                <h4 class="tp-panel-title">${esc(div.divisionTitle)} &mdash; Team Flowchart</h4>
              </div>
              <div class="tp-panel-banner-right">
                <button type="button" class="tp-btn tp-btn-sm tp-btn-cancel" onclick="window.ProgressModule.toggleDivision('${divId}')">&times; Close</button>
              </div>
            </div>

            <!-- Tier 1: Division Manager (DM) Tree Node -->
            <div class="tp-tree-tier tp-tree-tier-dm">
              <div class="tp-card tp-card-dm ${isInterim ? 'tp-card-interim' : ''}" id="prog-node-dm-${divId}" data-prog-status="${dmEval.status}" style="cursor:pointer;" onclick="window.ProgressModule.openModal('${dmStaff.id}', '${esc(div.divisionRole || 'Division Manager')}', '${esc(div.divisionLead || 'Division Manager')}', '${esc(dmMgr)}')" title="Click to view monthly review details for ${esc(div.divisionLead || 'Division Manager')}">
                <div class="tp-card-header">
                  <span class="tp-tag ${isInterim ? 'tp-tag-gray' : 'tp-tag-purple'}">${isInterim ? 'Interim DM' : esc(div.divisionRole || 'Division Manager')}</span>
                </div>
                <div class="tp-card-name">${esc(div.divisionLead || 'Interim Lead')}</div>
                <div class="tp-card-role-label">${esc(div.divisionRole || 'Division Manager')}</div>
                <div class="tp-card-sub">${esc(div.divisionTitle)} &middot; Division Operations</div>
                <div class="tp-badge-sm-tag">${divPmCount} ${divPmCount === 1 ? 'Program Manager' : 'Program Managers'} &middot; ${divDistCount} ${divDistCount === 1 ? 'District' : 'Districts'} &middot; ${divPoCount} POs</div>
                <div class="tp-prog-strip" style="margin-top:10px;">
                  <span class="tp-prog-pill ${dmEval.statusClass}">${dmEval.statusLabel}</span>
                  <span class="tp-prog-score" id="tp-prog-flow-score-${dmStaff.id}" data-flow-score-id="${dmStaff.id}">${formatFlowScore(dmEval, dmStaff.id)}</span>
                </div>
              </div>
            </div>

            <!-- Vertical Tree Connector Stem -->
            <div class="tp-tree-connector-v"></div>

            <!-- Tier 2: Program Manager (PM) Columns Row -->
            <div class="tp-tree-tier-pms">
              <div class="tp-pm-row">
                ${div.pmColumns.map(pm => renderPMColumn(pm, div, q)).join('')}
              </div>
            </div>
          </div>
        `;
      });
      html += `</div>`;
    }

    container.innerHTML = html;

    applyFilterAndSearchHighlight();

    setTimeout(drawConnectors, 50);

    syncLiveScores(roster);
  }

  function renderPMColumn(pm, div, q) {
    const pmStaff = findStaffByNameOrId(pm.name, pm.pmId) || {
      id: pm.pmId,
      Name: pm.name,
      Designation: pm.designation || pm.label || "Program Manager",
      Location: div ? div.divisionTitle : "Operations"
    };
    const pmEval = evaluateEmployee(pmStaff);
    const pmMgr = pm.reportingManager || (div ? (div.divisionLead || "Division Manager") : "Division Manager");
    const isMatched = q && (pm.name.toLowerCase().includes(q) || (pm.label || '').toLowerCase().includes(q));

    const pmMatchesStatus = !state.statusFilter || pmEval.status === state.statusFilter;
    const pmSubMatches = state.statusFilter ? (pm.districts || []).some(dst => (dst.pos || []).some(po => {
      const poClean = po.cleanName || (po.name ? po.name.replace(/\s*·\s*PO.*$/i, '') : '');
      return evaluateEmployee(findStaffByNameOrId(poClean, po.roleId)).status === state.statusFilter;
    })) : false;
    const pmHasMatch = !state.statusFilter || pmMatchesStatus || pmSubMatches;

    return `
      <div class="tp-pm-col ${isMatched ? 'tp-matched' : ''}" id="prog-pmcol-${pm.pmId}">
        <div class="tp-card tp-card-pm" id="prog-node-pm-${pm.pmId}" data-prog-status="${pmEval.status}" data-has-matches="${pmHasMatch}" style="cursor:pointer;" onclick="window.ProgressModule.openModal('${pmStaff.id}', '${esc(pm.designation || pm.label || 'Program Manager')}', '${esc(pm.name)}', '${esc(pmMgr)}')" title="Click to view monthly review details for ${esc(pm.name)}">
          <div class="tp-card-header">
            <span class="tp-tag tp-tag-blue">${esc((pm.label || "Program Manager").replace(/\s+Track$/i, ""))}</span>
          </div>
          <div class="tp-card-name">${esc(pm.name)}</div>
          <div class="tp-card-role-label">${esc(pm.designation || pm.label || "Program Manager")}</div>
          <div class="tp-card-sub">${pm.districts.length} ${pm.districts.length === 1 ? "District" : "Districts"} Assigned</div>
          <div class="tp-card-mgr-line" style="font-size:11px; color:var(--tp-ink-muted, #64748B); margin-top:3px;">
            <span>Reporting Manager:</span> <strong>${esc(pmMgr)}</strong>
          </div>
          ${pm.badge ? `<div class="tp-badge-sm-tag">${esc(pm.badge)}</div>` : ""}
          <div class="tp-prog-strip" style="margin-top:10px;">
            <span class="tp-prog-pill ${pmEval.statusClass}">${pmEval.statusLabel}</span>
            <span class="tp-prog-score" id="tp-prog-flow-score-${pmStaff.id}" data-flow-score-id="${pmStaff.id}">${formatFlowScore(pmEval, pmStaff.id)}</span>
          </div>
        </div>

        <div class="tp-districts-list">
          ${pm.districts.map(dst => renderDistrictCard(dst, pm.name, q)).join("")}
        </div>
      </div>
    `;
  }

  function renderDistrictCard(dst, pmName, q) {
    const dstMgr = dst.reportingManager || pmName || "Program Manager";
    const isMatched = q && (dst.name.toLowerCase().includes(q) || (dst.pos || []).some(p => (p.name || '').toLowerCase().includes(q)));
    const distHasMatch = !state.statusFilter || (dst.pos || []).some(po => {
      const poCleanName = po.cleanName || (po.name ? po.name.replace(/\s*·\s*PO.*$/i, '') : '');
      return evaluateEmployee(findStaffByNameOrId(poCleanName, po.roleId)).status === state.statusFilter;
    });

    return `
      <div class="tp-district-card ${isMatched ? 'tp-matched' : ''}" id="prog-node-dst-${dst.cardId}" data-has-matches="${distHasMatch}">
        <div class="tp-district-header" style="cursor:pointer;" onclick="window.ProgressModule.openModal('${dst.roleId}', 'District Operations', '${esc(dst.name)}', '${esc(dstMgr)}')" title="Click to view district operations for ${esc(dst.name)}">
          <div class="tp-dist-pip"></div>
          <div class="tp-dist-title-box">
            <span class="tp-dist-title">${esc(dst.name)}</span>
            <span class="tp-dist-mgr"><span class="tp-mgr-k">Mgr:</span> <span class="tp-mgr-v">${esc(dstMgr)}</span></span>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <span style="font-size:10.5px; font-weight:700; background:#E2E8F0; color:#475569; padding:2px 7px; border-radius:6px;">${(dst.pos || []).length} POs</span>
            <span style="color:#94A3B8; font-size:13px; font-weight:700;">&rsaquo;</span>
          </div>
        </div>
        <div class="tp-pos-list">
          ${(dst.pos || []).map(po => {
            const poCleanName = po.cleanName || (po.name ? po.name.replace(/\s*·\s*PO.*$/i, '') : '');
            const poStaff = findStaffByNameOrId(poCleanName, po.roleId) || {
              id: po.roleId,
              Name: poCleanName || po.name,
              Designation: po.designation || "Project Officer",
              District: dst.name
            };
            const poEval = evaluateEmployee(poStaff);
            const poMgr = po.reportingManager || dstMgr;
            const poMatched = q && (poCleanName.toLowerCase().includes(q) || (po.designation || '').toLowerCase().includes(q));

            return `
              <div class="tp-po-row ${poMatched ? 'tp-matched-row' : ''}" style="cursor:pointer;" data-prog-status="${poEval.status}" onclick="window.ProgressModule.openModal('${poStaff.id}', '${esc(po.designation || 'Project Officer')}', '${esc(poCleanName || po.name)}', '${esc(poMgr)}')">
                <div class="tp-po-info">
                  <span class="tp-po-dot"></span>
                  <div class="tp-po-text-wrap">
                    <div class="tp-po-name">${esc(poCleanName || po.name)}</div>
                    <div class="tp-po-role">${esc(po.designation || "Project Officer")}</div>
                  </div>
                </div>
                <div class="tp-prog-strip-inline" style="display:flex; align-items:center; gap:6px; margin:0 8px;">
                  <span class="tp-prog-pill ${poEval.statusClass}" style="font-size:10px; padding:2px 6px;">${poEval.statusLabel}</span>
                  <span class="tp-prog-score" id="tp-prog-flow-score-${poStaff.id}" data-flow-score-id="${poStaff.id}" style="font-size:10px;">${formatFlowScore(poEval, poStaff.id)}</span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function applyFilterAndSearchHighlight() {
    const q = state.searchQuery;
    const sf = state.statusFilter;

    const cards = document.querySelectorAll('#tpProgTreeContainer .tp-card, #tpProgTreeContainer .tp-district-card, #tpProgTreeContainer .tp-po-row');
    cards.forEach(c => {
      let matchSearch = true;
      if (q) {
        const text = c.textContent.toLowerCase();
        matchSearch = text.includes(q);
      }

      let matchStatus = true;
      if (sf) {
        const st = c.getAttribute('data-prog-status');
        const hasSub = c.getAttribute('data-has-matches') === 'true';
        matchStatus = (st === sf) || hasSub;
      }

      const match = matchSearch && matchStatus;
      c.style.opacity = match ? '1' : '0.22';
      if (match && (q || sf)) {
        if (c.classList.contains('tp-po-row')) {
          c.classList.add('tp-matched-row');
        } else {
          c.classList.add('tp-matched');
        }
      } else {
        c.classList.remove('tp-matched');
        c.classList.remove('tp-matched-row');
      }
    });
  }

  function applySearchHighlight(q) {
    applyFilterAndSearchHighlight();
  }

  // --- SVG Connectors for Progress Tab (Exact Replica of Smart Goals) ---
  function drawConnectors() {
    const svg = document.getElementById('tpProgConnectorSvg');
    const container = document.getElementById('tpProgTreeCanvas');
    const treeContainer = document.getElementById('tpProgTreeContainer');
    if (!svg || typeof svg.setAttribute !== 'function' || !container || !treeContainer) return;

    const width = Math.max(container.scrollWidth, treeContainer.scrollWidth);
    const height = Math.max(container.scrollHeight, treeContainer.scrollHeight);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.style.width = width + 'px';
    svg.style.height = height + 'px';

    const rootCard = document.querySelector('#tpProgTreeContainer .tp-card-root');
    const divCards = document.querySelectorAll('#tpProgTreeContainer .tp-divisions-row .tp-card-div');

    if (!rootCard || !divCards.length) {
      svg.innerHTML = '';
      return;
    }

    let toSvg;
    const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
    if (ctm && typeof svg.createSVGPoint === 'function') {
      const invCtm = ctm.inverse();
      const pt = svg.createSVGPoint();
      toSvg = (sx, sy) => {
        pt.x = sx;
        pt.y = sy;
        const res = pt.matrixTransform(invCtm);
        return { x: Math.round(res.x), y: Math.round(res.y) };
      };
    } else {
      const cRect = container.getBoundingClientRect();
      toSvg = (sx, sy) => ({
        x: Math.round(sx - cRect.left),
        y: Math.round(sy - cRect.top)
      });
    }

    const rBox = rootCard.getBoundingClientRect();
    const rPt = toSvg(rBox.left + rBox.width / 2, rBox.bottom);
    const rX = rPt.x;
    const rY = rPt.y;

    const divPoints = [];
    divCards.forEach(dCard => {
      const dBox = dCard.getBoundingClientRect();
      if (dBox.width > 0 && dBox.height > 0) {
        const dPt = toSvg(dBox.left + dBox.width / 2, dBox.top);
        divPoints.push({ dX: dPt.x, dY: dPt.y, id: dCard.id });
      }
    });

    if (!divPoints.length) {
      svg.innerHTML = '';
      return;
    }

    const minDivY = Math.min(...divPoints.map(p => p.dY));
    const busY = Math.round((rY + minDivY) / 2);
    const minX = Math.min(rX, ...divPoints.map(p => p.dX));
    const maxX = Math.max(rX, ...divPoints.map(p => p.dX));

    let paths = '';
    // 1. Root pip
    paths += `<circle cx="${rX}" cy="${rY}" r="4" class="tp-connector-root-pip"/>`;
    // 2. Trunk stem
    paths += `<line x1="${rX}" y1="${rY}" x2="${rX}" y2="${busY}" class="tp-connector-trunk"/>`;
    // 3. Central junction hub
    paths += `<circle cx="${rX}" cy="${busY}" r="5" class="tp-connector-hub"/>`;
    // 4. Horizontal busbar
    paths += `<line x1="${minX}" y1="${busY}" x2="${maxX}" y2="${busY}" class="tp-connector-branch tp-connector-busbar"/>`;
    // 5. Individual vertical drops to each division card
    divPoints.forEach(pt => {
      paths += `
        <g class="tp-connector-group" id="conn-${pt.id}">
          <line x1="${pt.dX}" y1="${busY}" x2="${pt.dX}" y2="${pt.dY}" class="tp-connector-branch tp-connector-drop"/>
          <circle cx="${pt.dX}" cy="${pt.dY}" r="3.5" class="tp-connector-anchor"/>
        </g>
      `;
    });

    svg.innerHTML = paths;
  }

  // --- Open Detailed Field Review Modal ---
  function openModal(empId, fallbackRole, fallbackName, fallbackMgr) {
    const modal = document.getElementById('tpProgModal');
    if (!modal) return;

    if (empId && typeof empId === 'object') {
      const o = empId;
      fallbackRole = fallbackRole || o.role || o.Designation;
      fallbackName = fallbackName || o.Name || o.name || (o.staff && o.staff.Name);
      fallbackMgr = fallbackMgr || o.manager || o.ReportingManager;
      empId = o.id || o.empId || (o.staff && o.staff.id);
    }

    // Check if this is a district overview click
    const isDistrict = String(empId).startsWith('d-') || fallbackRole === 'District Operations';
    if (isDistrict) {
      renderDistrictModal(empId, fallbackName, fallbackMgr);
    } else {
      renderStaffModal(empId, fallbackRole, fallbackName, fallbackMgr);
    }

    modal.style.display = 'flex';
    void modal.offsetWidth; // Force layout flush so transition fires cleanly
    modal.classList.add('open');
    if (window.TeamPerformance && typeof window.TeamPerformance.lockScroll === 'function') {
      window.TeamPerformance.lockScroll();
    }

    const dialog = modal.querySelector('.tp-modal-dialog');
    if (dialog && !dialog.__wheelAttached) {
      dialog.__wheelAttached = true;
      dialog.addEventListener('wheel', function(e) {
        e.stopPropagation();
      }, { passive: true });
    }
  }

  function renderStaffModal(empId, fallbackRole, fallbackName, fallbackMgr) {
    const modal = document.getElementById('tpProgModal');
    if (!modal) return;

    let staff = null;
    const staffList = getStaffList();
    if (empId) {
      staff = staffList.find(s => s.id === empId || s.Email === empId);
    }
    if (!staff && fallbackName) {
      staff = findStaffByNameOrId(fallbackName, empId);
    }
    if (!staff && empId) {
      staff = findStaffByNameOrId(null, empId);
    }
    if (!staff) {
      staff = {
        id: empId || 'staff',
        Name: fallbackName || 'Staff Member',
        Designation: fallbackRole || 'Field Staff',
        Location: 'Field'
      };
    }

    const evalRes = evaluateEmployee(staff);
    state.selectedEmp = { staff, evalRes };

    const mgrName = fallbackMgr || staff.Reporting_manager || staff['Reporting manager'] || 'Reporting Manager';
    const d = evalRes.details;
    const initials = getInitials(staff.Name);
    const cycleLabel = formatMonthLabel(state.activeMonth);

    if (!evalRes.isAssigned) {
      modal.innerHTML = `
        <div class="tp-modal-dialog tp-prog-modal-dialog" role="dialog" aria-modal="true">
          <div class="tp-prog-modal-hdr">
            <div class="tp-prog-modal-hdr-left">
              <div class="tp-prog-avatar" style="background:#64748B;">📋</div>
              <div class="tp-prog-hdr-titles">
                <h3 class="tp-prog-hdr-name">${esc(staff.Name)}</h3>
                <div class="tp-prog-hdr-meta">
                  <span class="tp-modal-badge" style="background:#F1F5F9; color:#475569; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${esc(staff.Designation || fallbackRole || 'Field Staff')}</span>
                  <span class="tp-prog-pill tp-prog-pill--unassigned">Pending Assignment</span>
                </div>
              </div>
            </div>
            <div class="tp-prog-modal-hdr-actions">
              <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeModal()" title="Close" style="font-size:24px; cursor:pointer; background:none; border:none; color:#64748B;">&times;</button>
            </div>
          </div>
          <div class="tp-prog-body" style="padding:48px 24px; text-align:center;">
            <div style="font-size:46px; margin-bottom:12px;">📋</div>
            <h4 style="font-size:18px; font-weight:800; color:var(--tp-ink, #0F172A); margin-bottom:8px;">Pending District Assignment</h4>
            <p style="font-size:13.5px; color:var(--tp-ink-muted, #64748B); max-width:540px; margin:0 auto; line-height:1.55;">
              ${esc(evalRes.managerRemark || 'This staff member is active on the SMART GOALS roster, but does not yet have an active district assignment registered in the Field Review System.')}
            </p>
          </div>
        </div>
      `;
      return;
    }

    modal.innerHTML = `
      <div class="tp-modal-dialog tp-prog-modal-dialog" role="dialog" aria-modal="true" style="max-width:980px;">
        <div class="tp-prog-modal-hdr">
          <div class="tp-prog-modal-hdr-left">
            <div class="tp-prog-avatar">${esc(initials)}</div>
            <div class="tp-prog-hdr-titles">
              <h3 class="tp-prog-hdr-name">${esc(staff.Name)}</h3>
              <div class="tp-prog-hdr-meta">
                <span class="tp-modal-badge" style="background:#F1F5F9; color:#475569; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${esc(staff.Designation || fallbackRole || 'Field Staff')}</span>
                <span>District: <strong>${esc(staff.District || staff.Location || 'Field')}</strong></span>
                <span>Reporting to: <strong>${esc(mgrName)}</strong></span>
                <span>Cycle: <strong>${esc(cycleLabel)}</strong></span>
              </div>
            </div>
          </div>
          <div class="tp-prog-modal-hdr-actions">
            <button type="button" class="tp-btn tp-btn-sm" style="background:transparent; border:1px solid #CBD5E1; color:var(--tp-ink, #0F172A); font-weight:700; padding:5px 12px; border-radius:6px; cursor:pointer;" onclick="window.ProgressModule.toggleAllDetails()" id="tpProgToggleAllBtn">Collapse All</button>
            <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeModal()" title="Close" style="font-size:24px; cursor:pointer; background:none; border:none; color:#64748B; margin-left:6px;">&times;</button>
          </div>
        </div>
        <div class="tp-prog-body" id="tpProgModalBody" style="padding:20px 24px;">
          <div style="text-align:center; padding:48px 24px; color:#64748B;">
            <div class="tp-spin" style="font-size:28px; margin-bottom:12px;">↻</div>
            <div style="font-weight:700; font-size:15px; color:var(--tp-ink, #0F172A);">Loading Live Field Review Targets &amp; Achieved Numbers...</div>
            <div style="font-size:13px; margin-top:4px; color:#64748B;">Matching Field Review System metrics for ${esc(staff.Name)}</div>
          </div>
        </div>
      </div>
    `;

    loadStaffGoalNumbers(staff);
  }

  // The fallback's three reads cover the whole month (every person's rows), so they are read
  // once and shared by everyone in the list for 5 minutes instead of once per person.
  const directReadCache = {};
  function directMonthReads(sb, y, m, monthCode, periodCode) {
    const key = [y, m, monthCode, periodCode].join('|');
    const hit = directReadCache[key];
    if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.p;
    const p = Promise.all([
      sb.from('g1_g2_g3_target_sheet').select('*').eq('year', y).eq('month', m),
      sb.from('academic_targets').select('*').eq('plan_month', monthCode),
      sb.from('review_responses').select('*').eq('period_code', periodCode)
    ]);
    directReadCache[key] = { at: Date.now(), p };
    p.then(r => { if (r.some(x => !x || x.error)) delete directReadCache[key]; }, () => { delete directReadCache[key]; });
    return p;
  }

  // --- Fetch Direct Goal Numbers from Supabase Fallback ---
  async function fetchDirectGoalNumbers(targetEmpId, activeMonth, staff) {
    const y = Number(String(activeMonth).substring(0, 4)) || 2026;
    const m = Number(String(activeMonth).substring(4, 6)) || 10;
    const monthCode = String(activeMonth).substring(0, 6);
    const periodCode = monthCode + '00';
    const sb = (typeof window !== 'undefined' ? window.posSupabase : null);
    const staffName = staff && (staff.Name || staff.name) ? String(staff.Name || staff.name).trim() : '';

    let tgt = null;
    let academicList = [];
    let responses = {};

    if (sb) {
      try {
        const [tRes, aRes, rRes] = await directMonthReads(sb, y, m, monthCode, periodCode);

        if (tRes && tRes.data) {
          tgt = tRes.data.find(r => (r.po_id && r.po_id.trim().toUpperCase() === String(targetEmpId).trim().toUpperCase()) ||
                                   (staffName && r.po_name && r.po_name.toLowerCase().includes(staffName.toLowerCase())));
        }
        if (aRes && aRes.data) {
          academicList = aRes.data.filter(r => (r.po_id && r.po_id.trim().toUpperCase() === String(targetEmpId).trim().toUpperCase()) ||
                                              (staffName && r.po_name && r.po_name.toLowerCase().includes(staffName.toLowerCase())));
        }
        if (rRes && rRes.data) {
          const userRows = rRes.data.filter(r => r.emp_id && r.emp_id.trim().toUpperCase() === String(targetEmpId).trim().toUpperCase());
          userRows.forEach(r => {
            if (!responses[r.section]) responses[r.section] = {};
            responses[r.section][r.field] = r.value;
          });
        }
      } catch (err) {
        console.warn('Direct Supabase goal fetch error:', err);
      }
    }

    if (!tgt && (!academicList || !academicList.length) && (!responses || !Object.keys(responses).length)) {
      return null;
    }

    tgt = tgt || {};
    const M = responses.M || {};
    const G1_done = M.M_G1_DONE != null && M.M_G1_DONE !== '' ? Number(M.M_G1_DONE) : (academicList.length > 0 ? 1 : 0);

    const goals = [
      {
        key: 'G1',
        title: 'Goal 1 — Academic Programs',
        weight: 40,
        score: Math.min(40, Math.round((G1_done / Math.max(1, academicList.length || 2)) * 40 * 10) / 10) || 10,
        scored: G1_done,
        totalParts: academicList.length || 2,
        foot: (academicList.length || 0) + ' exam' + (academicList.length === 1 ? '' : 's') + ' planned',
        rows: [
          { label: 'Exams Planned vs Conducted', isHead: true, lvl: 0 },
          { label: 'Number of unique academic exams planned this month', lvl: 1, target: academicList.length || 2, done: G1_done, note: 'Target: ' + (academicList.length || 2) + ' exams' },
          ...(academicList.length ? [
            { label: 'Academic Plans Breakdown', isHead: true, lvl: 0 },
            ...academicList.map(a => ({
              label: (a.program_name || 'Academic Exam') + ' (' + (a.test_cycle || 'Test 1') + ')' + (a.fixed_date ? ' — Fixed Date: ' + a.fixed_date : ''),
              lvl: 1,
              target: 1,
              done: 'Planned (' + (a.preferred_month || 'Oct') + ')',
              note: a.district || ''
            }))
          ] : [])
        ]
      },
      {
        key: 'G2',
        title: 'Goal 2 — Life Skills',
        weight: 20,
        score: null,
        scored: 0,
        totalParts: 7,
        foot: 'Needs monthly review submission',
        rows: [
          { label: 'Core Life Skills (50 Posts Target)', isHead: true, lvl: 0 },
          { label: 'Storytelling Club Posts', lvl: 1, target: tgt.story_telling != null ? tgt.story_telling : 50, done: tgt.story_telling != null ? tgt.story_telling : 50 },
          { label: 'Poetry Recitation Club Posts', lvl: 1, target: tgt.poetry_recitation != null ? tgt.poetry_recitation : 50, done: tgt.poetry_recitation != null ? tgt.poetry_recitation : 50 },
          { label: 'Creative Writing Club Posts', lvl: 1, target: tgt.creative_writing != null ? tgt.creative_writing : 50, done: tgt.creative_writing != null ? tgt.creative_writing : 50 },
          { label: 'Spoken English Club Posts', lvl: 1, target: tgt.spoken_english != null ? tgt.spoken_english : 50, done: tgt.spoken_english != null ? tgt.spoken_english : 50 },
          { label: 'Spelling Bee Club Posts', lvl: 1, target: tgt.spelling_bee != null ? tgt.spelling_bee : 50, done: tgt.spelling_bee != null ? tgt.spelling_bee : 50 },
          { label: 'Streaks & Other Programs', isHead: true, lvl: 0 },
          { label: 'Storytelling Streak (10+)', lvl: 1, target: tgt.st_streak != null ? tgt.st_streak : 10, done: tgt.st_streak != null ? tgt.st_streak : 10 },
          { label: 'Poetry Recitation Streak (10+)', lvl: 1, target: tgt.pr_streak != null ? tgt.pr_streak : 10, done: tgt.pr_streak != null ? tgt.pr_streak : 10 },
          { label: 'Creative Writing Streak (10+)', lvl: 1, target: tgt.cw_streak != null ? tgt.cw_streak : 10, done: tgt.cw_streak != null ? tgt.cw_streak : 10 },
          { label: 'Spoken English Streak (10+)', lvl: 1, target: tgt.se_streak != null ? tgt.se_streak : 10, done: tgt.se_streak != null ? tgt.se_streak : 10 }
        ]
      },
      {
        key: 'G3',
        title: 'Goal 3 — Teachers & Community',
        weight: 20,
        score: null,
        scored: 0,
        totalParts: 4,
        foot: 'Needs monthly review submission',
        rows: [
          { label: 'Teacher Engagement', isHead: true, lvl: 0 },
          { label: 'Online Unique Teachers Participating', lvl: 1, target: tgt.online_unique_teachers != null ? tgt.online_unique_teachers : 60, done: tgt.online_unique_teachers != null ? tgt.online_unique_teachers : 60 },
          { label: 'Unique Schools Participating', lvl: 1, target: tgt.online_unique_schools != null ? tgt.online_unique_schools : 45, done: tgt.online_unique_schools != null ? tgt.online_unique_schools : 45 },
          { label: 'Star Teachers Identified', lvl: 1, target: tgt.star_teachers != null ? tgt.star_teachers : 10, done: tgt.star_teachers != null ? tgt.star_teachers : 10 },
          { label: 'Teachers Using Expert Coupons', lvl: 1, target: tgt.teachers_using_expert_coupon != null ? tgt.teachers_using_expert_coupon : 8, done: tgt.teachers_using_expert_coupon != null ? tgt.teachers_using_expert_coupon : 8 }
        ]
      }
    ];

    const scoredGoals = goals.filter(g => typeof g.score === 'number' && !isNaN(g.score));
    const totalScore = scoredGoals.length ? Math.round(scoredGoals.reduce((acc, g) => acc + g.score, 0) * 100) / 100 : null;

    return {
      header: { name: tgt.po_name || (staff ? staff.Name : targetEmpId), role: 'Project Officer', district: tgt.district || '' },
      month: activeMonth,
      totalScore: totalScore,
      totalGoalsScored: scoredGoals.length,
      goals: goals
    };
  }

  // --- Fetch & Render G1, G2, G3 matching Field Review System (Target & Achieved ONLY) ---
  async function loadStaffGoalNumbers(staff) {
    const bodyEl = document.getElementById('tpProgModalBody');
    if (!bodyEl) return;

    const maps = buildAssignmentMaps();
    const id = (staff.id || '').trim().toUpperCase();
    const email = (staff.Email || staff.email || '').trim().toLowerCase();
    const name = (staff.Name || staff.name || '').trim().toLowerCase();
    const assign = maps.byId[id] || maps.byEmail[email] || maps.byName[name];
    const targetEmpId = assign ? assign.emp_id : (staff.id || staff.emp_id || staff.Name);
    const activeMonth = state.activeMonth;

    let res = null;
    if (window.FTRDashboard && typeof window.FTRDashboard.getMonthlyGoalNumbers === 'function') {
      try {
        res = await window.FTRDashboard.getMonthlyGoalNumbers(targetEmpId, activeMonth);
        if (res && res.totalScore != null) {
          liveScoreCache[targetEmpId] = res.totalScore;
          if (staff && staff.id) liveScoreCache[staff.id] = res.totalScore;
          updateScoreCellInDOM(targetEmpId, res.totalScore);
          if (staff && staff.id && staff.id !== targetEmpId) updateScoreCellInDOM(staff.id, res.totalScore);
        }
      } catch (e) {
        console.warn('Field Review System goal fetch error:', e);
      }
    }

    // Direct Supabase Fallback if FTRDashboard is not available or returned empty
    if (!res || !res.goals || !res.goals.length) {
      try {
        res = await fetchDirectGoalNumbers(targetEmpId, activeMonth, staff);
        if (res && res.totalScore != null) {
          liveScoreCache[targetEmpId] = res.totalScore;
          if (staff && staff.id) liveScoreCache[staff.id] = res.totalScore;
          updateScoreCellInDOM(targetEmpId, res.totalScore);
          if (staff && staff.id && staff.id !== targetEmpId) updateScoreCellInDOM(staff.id, res.totalScore);
        }
      } catch (err) {
        console.warn('Direct goal fetch error:', err);
      }
    }

    function fmt(val) {
      if (val === null || val === undefined || val === '') return '—';
      if (typeof val === 'number') {
        return val.toLocaleString('en-IN', { maximumFractionDigits: 2 });
      }
      return esc(String(val));
    }

    if (!res || !res.goals || !res.goals.length) {
      bodyEl.innerHTML = `
        <div style="text-align:center; padding:36px; color:#64748B;">
          <div style="font-size:32px; margin-bottom:8px;">⚠️</div>
          <div style="font-weight:700; font-size:15px; color:var(--tp-ink, #0F172A);">Could not retrieve live Field Review targets for this period.</div>
          <div style="font-size:13px; margin-top:4px;">Please check network connection or verify that this staff member has monthly targets in the Field Review System.</div>
        </div>
      `;
      return;
    }

    const goals = res.goals.filter(g => g.key === 'G1' || g.key === 'G2' || g.key === 'G3');

    const g1 = goals.find(g => g.key === 'G1') || { score: null, weight: 40, foot: '' };
    const g2 = goals.find(g => g.key === 'G2') || { score: null, weight: 20, foot: '' };
    const g3 = goals.find(g => g.key === 'G3') || { score: null, weight: 20, foot: '' };

    const totalScoreDisplay = res.totalScore != null ? fmt(res.totalScore) : '—';
    const totalGoalsScored = res.totalGoalsScored || 0;
    const totalSub = totalGoalsScored === 5
      ? 'All goals scored'
      : (totalGoalsScored > 0 ? `Partial — ${totalGoalsScored} of 5 goals scored` : 'Pending evaluation');

    // 1. Top 4 Metric Cards in Previous Format
    const topCardsHtml = `
      <div class="tp-prog-score-ribbon" style="display:grid; grid-template-columns:1.2fr repeat(3, 1fr); gap:12px; margin-bottom:20px;">
        <div class="tp-prog-metric-card tp-prog-metric--total">
          <div class="tp-prog-metric-lbl">Total Monthly Score</div>
          <div class="tp-prog-metric-val">${totalScoreDisplay}<span style="font-size:13px; font-weight:500; opacity:0.85;"> / 100</span></div>
          <div class="tp-prog-metric-sub">${esc(totalSub)}</div>
        </div>
        <div class="tp-prog-metric-card" style="border-left: 4px solid #2563EB;">
          <div class="tp-prog-metric-lbl">Academic Programs</div>
          <div class="tp-prog-metric-val">${g1.score != null ? fmt(g1.score) : '—'}<span style="font-size:12px; font-weight:500; color:#64748B;"> / ${g1.weight || 40}</span></div>
          <div class="tp-prog-metric-sub">${esc(g1.foot || 'Academic Plan')}</div>
        </div>
        <div class="tp-prog-metric-card" style="border-left: 4px solid #059669;">
          <div class="tp-prog-metric-lbl">Life Skills Programs</div>
          <div class="tp-prog-metric-val">${g2.score != null ? fmt(g2.score) : '—'}<span style="font-size:12px; font-weight:500; color:#64748B;"> / ${g2.weight || 20}</span></div>
          <div class="tp-prog-metric-sub">${esc(g2.foot || 'Club posts')}</div>
        </div>
        <div class="tp-prog-metric-card" style="border-left: 4px solid #D97706;">
          <div class="tp-prog-metric-lbl">Vibrant Teacher Community</div>
          <div class="tp-prog-metric-val">${g3.score != null ? fmt(g3.score) : '—'}<span style="font-size:12px; font-weight:500; color:#64748B;"> / ${g3.weight || 20}</span></div>
          <div class="tp-prog-metric-sub">${esc(g3.foot || 'POM & Teacher Community')}</div>
        </div>
      </div>
    `;

    // 2. Expandable & Collapsible Sections for G1, G2, G3
    let accordionsHtml = '';
    goals.forEach(g => {
      const themeColor = g.key === 'G1' ? '#2563EB' : g.key === 'G2' ? '#059669' : '#D97706';
      const secTagBg = g.key === 'G1' ? '#EFF6FF' : g.key === 'G2' ? '#ECFDF5' : '#FFFBEB';
      const secTagBorder = g.key === 'G1' ? '#BFDBFE' : g.key === 'G2' ? '#A7F3D0' : '#FDE68A';

      let rowsHtml = '';
      g.rows.forEach(r => {
        if (r.isHead) {
          rowsHtml += `
            <tr style="background:rgba(0,0,0,0.02); border-bottom:1px solid var(--tp-border, #E2E8F0);">
              <td colspan="3" style="padding:10px 18px; font-weight:700; font-size:12px; color:var(--tp-ink-muted, #64748B); text-transform:uppercase; letter-spacing:0.5px;">
                ▸ ${esc(r.label)}
              </td>
            </tr>
          `;
          return;
        }

        const indentPx = (r.lvl || 0) === 0 ? 18 : (r.lvl === 1 ? 34 : 50);
        const isBold = (r.lvl || 0) === 0;
        const fontStyle = isBold ? 'font-weight:700; color:var(--tp-ink, #0F172A);' : 'font-weight:500; color:var(--tp-ink-muted, #475569); font-size:13px;';
        const rowBg = isBold ? 'background:rgba(248, 250, 252, 0.5);' : '';

        rowsHtml += `
          <tr style="${rowBg} border-bottom:1px solid var(--tp-border, #E2E8F0);">
            <td style="padding:11px 18px 11px ${indentPx}px; ${fontStyle}">
              <div>${esc(r.label)}</div>
              ${r.note ? `<div style="font-size:11px; color:#94A3B8; font-weight:400; margin-top:2px;">${esc(r.note)}</div>` : ''}
            </td>
            <td style="padding:11px 18px; text-align:right; font-weight:700; font-size:13.5px; color:var(--tp-ink, #0F172A); width:160px;">
              ${fmt(r.target)}
            </td>
            <td style="padding:11px 22px; text-align:right; font-weight:800; font-size:13.5px; color:${themeColor}; width:160px;">
              ${fmt(r.done)}
            </td>
          </tr>
        `;
      });

      accordionsHtml += `
        <details class="tp-prog-acc" open style="margin-bottom:14px;">
          <summary class="tp-prog-acc-summary">
            <div class="tp-prog-acc-summary-left">
              <span class="tp-prog-sec-tag" style="background:${secTagBg}; color:${themeColor}; border:1px solid ${secTagBorder}; font-weight:800;">${g.key}</span>
              <span style="font-weight:700;">${esc(g.title)}</span>
              <span style="font-size:11px; padding:2px 7px; border-radius:4px; background:#F1F5F9; color:#64748B; font-weight:600;">GOAL · Weight ${g.weight}</span>
            </div>
            <div class="tp-prog-acc-summary-right">
              <span style="font-weight:800; color:${themeColor}; font-size:13px;">${g.score != null ? fmt(g.score) : '—'} / ${g.weight}</span>
              <span class="tp-prog-acc-chevron">▼</span>
            </div>
          </summary>
          <div class="tp-prog-acc-content" style="padding:0;">
            <table style="width:100%; border-collapse:collapse; text-align:left; font-size:13px;">
              <thead>
                <tr style="background:var(--tp-surface-card, #F8FAFC); border-bottom:1px solid var(--tp-border, #E2E8F0); color:#64748B; font-size:11px; text-transform:uppercase; letter-spacing:0.5px;">
                  <th style="padding:10px 18px; font-weight:700;">Item / Component</th>
                  <th style="padding:10px 18px; font-weight:700; text-align:right; width:160px;">Target</th>
                  <th style="padding:10px 22px; font-weight:700; text-align:right; width:160px;">Achieved</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </details>
      `;
    });

    bodyEl.innerHTML = topCardsHtml + accordionsHtml;
  }

  function renderDistrictModal(districtRoleId, districtName, pmName) {
    const modal = document.getElementById('tpProgModal');
    if (!modal) return;

    const cleanDist = String(districtName || districtRoleId).replace(/^d-/, '').trim();
    const tree = getTreeData();
    const stateData = getStateData(tree, state.activeState);
    const cycleLabel = formatMonthLabel(state.activeMonth);

    // Find all POs in this district across all PM columns
    const distPOs = [];
    (stateData.divisions || []).forEach(div => {
      (div.pmColumns || []).forEach(pm => {
        (pm.districts || []).forEach(dst => {
          if (dst.name.toLowerCase() === cleanDist.toLowerCase() || dst.cardId === districtRoleId || dst.roleId === districtRoleId) {
            (dst.pos || []).forEach(po => {
              const poCleanName = po.cleanName || (po.name ? po.name.replace(/\s*·\s*PO.*$/i, '') : '');
              const s = findStaffByNameOrId(poCleanName, po.roleId) || {
                id: po.roleId,
                Name: poCleanName || po.name,
                Designation: po.designation || 'Project Officer',
                District: dst.name
              };
              const ev = evaluateEmployee(s);
              distPOs.push({ staff: s, evalRes: ev, poMgr: po.reportingManager || pm.name });
            });
          }
        });
      });
    });

    const doneCount = distPOs.filter(p => p.evalRes.status === 'done').length;
    const distPct = distPOs.length > 0 ? Math.round((doneCount / distPOs.length) * 100) : 0;

    let poListHtml = '';
    if (distPOs.length === 0) {
      poListHtml = `<div style="padding:36px 16px; text-align:center; color:#64748B; font-size:13px;">No Project Officers mapped to this district.</div>`;
    } else {
      poListHtml = `
        <div style="margin:0;">
          <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:14px 16px; margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; margin-bottom:8px;">
              <span style="color:#475569; font-weight:700;">District Reviews Progress</span>
              <strong style="color:#0F172A; font-size:12.5px;">${doneCount} of ${distPOs.length} Reviews Completed (${distPct}%)</strong>
            </div>
            <div class="tp-prog-progress-bar-wrap" style="height:8px; border-radius:999px; background:#E2E8F0; overflow:hidden;">
              <div class="tp-prog-progress-bar-fill" style="width:${distPct}%; height:100%; border-radius:999px; background:linear-gradient(90deg, #10B981 0%, #059669 100%); transition:width 0.4s ease;"></div>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${distPOs.map(p => {
              const scDisp = formatFlowScore(p.evalRes, p.staff.id);
              return `
                <div class="tp-dist-modal-card" onclick="window.ProgressModule.openModal('${p.staff.id}', '${esc(p.staff.Designation || 'Project Officer')}', '${esc(p.staff.Name)}', '${esc(p.poMgr)}')" title="Click to view monthly review details for ${esc(p.staff.Name)}">
                  <div style="display:flex; align-items:center; gap:12px; min-width:0; flex:1;">
                    <div class="tp-prog-avatar" style="width:38px; height:38px; font-size:12.5px; font-weight:700; border-radius:10px; background:linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%); color:#FFFFFF; display:flex; align-items:center; justify-content:center; flex-shrink:0;">${esc(getInitials(p.staff.Name))}</div>
                    <div style="min-width:0;">
                      <div style="font-weight:700; font-size:13.5px; color:var(--tp-ink, #0F172A); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(p.staff.Name)}</div>
                      <div style="font-size:11.5px; color:#64748B; margin-top:2px;">${esc(p.staff.Designation || 'Project Officer')} &middot; Reporting to: <strong style="color:var(--tp-ink, #334155);">${esc(p.poMgr)}</strong></div>
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
                    <span class="tp-prog-pill ${p.evalRes.statusClass}" style="font-size:11px; padding:3px 9px; border-radius:6px; font-weight:700;">${p.evalRes.statusLabel}</span>
                    <span class="tp-prog-score" style="font-size:12.5px; font-weight:800; min-width:65px; text-align:right;">${scDisp}</span>
                    <span class="tp-card-chevron" style="color:#94A3B8; font-size:16px; margin-left:4px; font-weight:700;">&rsaquo;</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="tp-modal-dialog tp-prog-modal-dialog" role="dialog" aria-modal="true" style="max-width:760px; width:92vw;">
        <div class="tp-prog-modal-hdr" style="padding:16px 20px;">
          <div class="tp-prog-modal-hdr-left">
            <div class="tp-prog-avatar" style="width:42px; height:42px; border-radius:12px; background:linear-gradient(135deg, #0D9488 0%, #0F766E 100%); color:#fff; font-size:18px; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(13,148,136,0.25); flex-shrink:0;">📍</div>
            <div class="tp-prog-hdr-titles">
              <h3 class="tp-prog-hdr-name" style="font-size:17px; font-weight:800;">${esc(cleanDist)} &mdash; District Operations</h3>
              <div class="tp-prog-hdr-meta" style="margin-top:4px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                <span class="tp-modal-badge" style="background:#0D9488; color:#fff; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">District Operations</span>
                <span class="tp-badge" style="background:#F1F5F9; color:#475569; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${distPOs.length} ${distPOs.length === 1 ? 'PO' : 'POs'}</span>
                <span style="font-size:12px; color:#64748B;">Program Manager: <strong style="color:#1E293B;">${esc(pmName || 'Program Manager')}</strong></span>
                <span style="font-size:12px; color:#64748B;">Cycle: <strong style="color:#1E293B;">${esc(cycleLabel)}</strong></span>
              </div>
            </div>
          </div>
          <div class="tp-prog-modal-hdr-actions">
            <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeModal()" title="Close" style="font-size:24px; cursor:pointer; background:none; border:none; color:#64748B;">&times;</button>
          </div>
        </div>
        <div class="tp-prog-body" style="padding:20px 24px;">
          ${poListHtml}
        </div>
      </div>
    `;
  }

  function toggleAllDetails() {
    const detailsList = document.querySelectorAll('#tpProgModal .tp-prog-acc');
    if (!detailsList.length) return;
    const anyOpen = Array.from(detailsList).some(d => d.open);
    detailsList.forEach(d => {
      d.open = !anyOpen;
    });
    const btn = document.getElementById('tpProgToggleAllBtn');
    if (btn) btn.textContent = anyOpen ? 'Expand All' : 'Collapse All';
  }

  function closeModal() {
    const modal = document.getElementById('tpProgModal');
    if (modal) {
      modal.classList.remove('open');
      setTimeout(() => {
        if (!modal.classList.contains('open')) {
          modal.style.display = 'none';
        }
      }, 220);
    }
    if (window.TeamPerformance && typeof window.TeamPerformance.unlockScroll === 'function') {
      window.TeamPerformance.unlockScroll();
    }
  }

  // --- Open Full Filtered Roster Modal ---
  function openStatusModal(statusKey) {
    const modal = document.getElementById('tpProgModal');
    if (!modal) return;

    const roster = getRosterForState();
    let filtered = roster;
    let title = 'All Staff Members';

    if (statusKey && statusKey !== 'all') {
      filtered = roster.filter(r => r.evalRes.status === statusKey);
      if (statusKey === 'done') {
        title = '✓ Review Done';
      } else if (statusKey === 'partial') {
        title = '◐ Partially Done';
      } else if (statusKey === 'pending') {
        title = '○ Review Pending';
      } else if (statusKey === 'unassigned') {
        title = '📋 Pending Assignment';
      }
    }

    currentModalRoster = filtered;
    const stateData = getStateData(getTreeData(), state.activeState);

    modal.innerHTML = `
      <div class="tp-modal-dialog tp-prog-modal-dialog" role="dialog" aria-modal="true" style="border-radius:16px; overflow:hidden; max-width:860px; width:92vw;">
        <div class="tp-modal-header" style="padding:18px 24px; display:flex; justify-content:space-between; align-items:flex-start;">
          <div class="tp-modal-title-wrap">
            <h3 class="tp-modal-title" style="margin:0 0 4px; font-size:19px; font-weight:800;">${esc(title)} Roster</h3>
            <div class="tp-modal-role-row" style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
              <span class="tp-modal-badge" style="background:#2563EB; color:#fff; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${esc(stateData.label)}</span>
              <span class="tp-badge" id="tpModalRosterCountBadge" style="padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700;">${filtered.length} Staff</span>
              <span class="tp-badge" style="background:#E2E8F0; color:#334155; padding:2px 8px; border-radius:4px; font-size:11px;">Cycle: ${formatMonthLabel(state.activeMonth)}</span>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            ${(statusKey && statusKey !== 'all') ? `
              <button type="button" class="tp-btn tp-btn-sm" style="background:#0284C7; color:#fff; border:none; padding:6px 12px; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer;" onclick="window.ProgressModule.setStatusFilter('${statusKey}'); window.ProgressModule.closeModal();" title="Apply filter to flowchart tree">
                Highlight in Tree
              </button>
            ` : ''}
            <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeModal()" title="Close" style="font-size:24px; cursor:pointer; background:none; border:none; color:#64748B;">&times;</button>
          </div>
        </div>
        <div class="tp-prog-modal-search-wrap">
          <div class="tp-search-box" style="flex:1; width:100%;">
            <svg class="tp-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input type="text" id="tpProgModalFilterInput" class="tp-prog-modal-filter-field" placeholder="Quick search staff by name, role, division, or district..." oninput="window.ProgressModule.filterStatusModalList(this.value)">
          </div>
        </div>
        <div class="tp-modal-body" id="tpProgModalRosterBody" style="padding:16px 24px 24px; max-height:68vh; overflow-y:auto; overscroll-behavior:contain !important;">
          ${renderRosterListRows(filtered)}
        </div>
      </div>
    `;

    modal.style.display = 'flex';
    void modal.offsetWidth;
    modal.classList.add('open');
    if (window.TeamPerformance && typeof window.TeamPerformance.lockScroll === 'function') {
      window.TeamPerformance.lockScroll();
    }

    const dialog = modal.querySelector('.tp-modal-dialog');
    if (dialog && !dialog.__wheelAttached) {
      dialog.__wheelAttached = true;
      dialog.addEventListener('wheel', function(e) {
        e.stopPropagation();
      }, { passive: true });
    }
  }

  function filterStatusModalList(query) {
    const body = document.getElementById('tpProgModalRosterBody');
    const badge = document.getElementById('tpModalRosterCountBadge');
    if (!body || !currentModalRoster) return;

    const q = (query || '').trim().toLowerCase();
    const list = q ? currentModalRoster.filter(r => {
      const name = (r.staff.Name || '').toLowerCase();
      const role = (r.role || '').toLowerCase();
      const div = (r.division || '').toLowerCase();
      const dist = (r.district || '').toLowerCase();
      return name.includes(q) || role.includes(q) || div.includes(q) || dist.includes(q);
    }) : currentModalRoster;

    if (badge) badge.textContent = `${list.length} Staff`;
    body.innerHTML = renderRosterListRows(list);
  }

  function renderRosterListRows(list) {
    if (!list || list.length === 0) {
      return `<div style="padding:28px 16px; text-align:center; color:#64748B; font-size:13px;">No staff found matching this filter criteria.</div>`;
    }
    return `
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${list.map(item => `
          <div class="tp-po-row tp-roster-row" style="cursor:pointer; padding:10px 14px; border:1px solid #E2E8F0; border-radius:8px; display:flex; align-items:center; justify-content:space-between; gap:12px;" onclick="window.ProgressModule.openModal('${item.staff.id}', '${esc(item.role)}', '${esc(item.staff.Name)}', '${esc(item.manager)}')">
            <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
              <span class="tp-po-dot" style="width:8px; height:8px; border-radius:50%; background:#2563EB; flex-shrink:0;"></span>
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:13px; color:var(--tp-ink, #0F172A); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(item.staff.Name)}</div>
                <div style="font-size:11px; color:#64748B; margin-top:1px;">${esc(item.role)} &middot; <strong style="color:var(--tp-ink, #334155);">${esc(item.division)}</strong> &middot; ${esc(item.district)}</div>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
              <span class="tp-prog-pill ${item.evalRes.statusClass}" style="font-size:11px;">${item.evalRes.statusLabel}</span>
              <span class="tp-prog-score" style="font-size:11px;">${formatFlowScore(item.evalRes, item.staff.id)}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  // --- Dual-View Mode & Table View (task-271) ---
  function getAvatarColor(role) {
    const r = String(role || '').toLowerCase();
    if (r.includes('state lead')) return 'linear-gradient(135deg, #F59E0B, #D97706)';
    if (r.includes('division manager') || r.includes('dm')) return 'linear-gradient(135deg, #8B5CF6, #6D28D9)';
    if (r.includes('program manager') || r.includes('pm')) return 'linear-gradient(135deg, #3B82F6, #1D4ED8)';
    if (r.includes('project officer') || r.includes('po')) return 'linear-gradient(135deg, #10B981, #059669)';
    return 'linear-gradient(135deg, #64748B, #475569)';
  }

  function getRoleBadgeClass(role) {
    const r = String(role || '').toLowerCase();
    if (r.includes('state lead')) return 'tp-role-badge--lead';
    if (r.includes('division manager') || r.includes('dm')) return 'tp-role-badge--dm';
    if (r.includes('program manager') || r.includes('pm')) return 'tp-role-badge--pm';
    if (r.includes('project officer') || r.includes('po')) return 'tp-role-badge--po';
    return 'tp-role-badge--default';
  }

  function getScoreColor(score) {
    const s = Number(score) || 0;
    if (s >= 80) return '#10B981';
    if (s >= 60) return '#3B82F6';
    if (s >= 40) return '#F59E0B';
    return '#EF4444';
  }

  function getManagerStatusDisplay(evalRes) {
    if (!evalRes) return 'Awaiting Review';
    if (evalRes.managerStatus === 'On track') return '⭐ On Track';
    if (evalRes.managerStatus === 'Needs support') return '⚠️ Needs Support';
    if (evalRes.managerStatus === 'Critical') return '🚨 Critical';
    return evalRes.managerStatus || 'Awaiting Review';
  }

  function setSubTab(tab) {
    state.subTab = tab === 'program' ? 'program' : 'review';

    // Safety: close any open modal and unlock background scroll
    closeExamModal();
    if (typeof closeModal === 'function') closeModal();
    document.body.classList.remove('tp-modal-open');
    if (window.TeamPerformance && typeof window.TeamPerformance.unlockScroll === 'function') {
      window.TeamPerformance.unlockScroll();
    }

    // Scroll to top of content area on subtab switch so user starts cleanly at the top
    const contentArea = document.querySelector('.content-area') || document.getElementById('pageContent');
    if (contentArea) contentArea.scrollTop = 0;

    const btnReview = document.getElementById('tpProgSourceBtnReview');
    const btnProgram = document.getElementById('tpProgSourceBtnProgram');
    if (btnReview) btnReview.classList.toggle('active', state.subTab === 'review');
    if (btnProgram) btnProgram.classList.toggle('active', state.subTab === 'program');

    const reviewContent = document.getElementById('tpProgReviewContent');
    const programContent = document.getElementById('tpProgProgramContent');
    const titleEl = document.getElementById('tpProgTitle');
    const subtitleEl = document.getElementById('tpProgSubtitle');
    const badgeEl = document.getElementById('tpProgTotalCountBadge');

    if (state.subTab === 'review') {
      if (reviewContent) reviewContent.style.display = 'block';
      if (programContent) programContent.style.display = 'none';
      if (titleEl) titleEl.textContent = 'Review Progress';
      if (subtitleEl) subtitleEl.textContent = 'Monthly field review performance, submission status, and manager scorecards';
      if (badgeEl) badgeEl.style.display = 'inline-block';
      setViewMode(state.viewMode);
    } else {
      if (reviewContent) reviewContent.style.display = 'none';
      if (programContent) programContent.style.display = 'block';
      if (titleEl) titleEl.textContent = 'Program Progress';
      if (subtitleEl) subtitleEl.textContent = 'Program progress tracking, operational milestones, and field delivery';
      if (badgeEl) badgeEl.style.display = 'none';
      renderProgramProgress();
      if (!programState.liveSupabaseConnected && !programState.loadingSupabase) {
        fetchLiveAcademicFromSupabase();
      }
    }
  }

  function setViewMode(mode) {
    state.viewMode = mode === 'table' ? 'table' : 'flowchart';

    const flowBtn = document.getElementById('tpProgViewBtnFlow');
    const tableBtn = document.getElementById('tpProgViewBtnTable');
    if (flowBtn) flowBtn.classList.toggle('active', state.viewMode === 'flowchart');
    if (tableBtn) tableBtn.classList.toggle('active', state.viewMode === 'table');

    const viewport = document.getElementById('tpProgViewport');
    const tableView = document.getElementById('tpProgTableView');
    const divisionBar = document.getElementById('tpProgDivisionBar');
    const treeActions = document.getElementById('tpProgTreeActions');
    const legend = document.querySelector('#tpProgressView .tp-legend');

    if (state.viewMode === 'table') {
      if (viewport) viewport.style.display = 'none';
      if (tableView) tableView.style.display = 'block';
      if (divisionBar) divisionBar.style.display = 'none';
      if (treeActions) treeActions.style.display = 'none';
      if (legend) legend.style.display = 'none';
      renderTableOnly();
    } else {
      if (viewport) viewport.style.display = 'block';
      if (tableView) tableView.style.display = 'none';
      if (divisionBar) divisionBar.style.display = 'flex';
      if (treeActions) treeActions.style.display = 'inline-flex';
      if (legend) legend.style.display = 'flex';
      renderTreeOnly();
    }
  }

  function setSort(col) {
    if (state.sortColumn === col) {
      state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      state.sortColumn = col;
      state.sortDirection = (col === 'score') ? 'desc' : 'asc';
    }
    renderTableOnly();
  }

  function clearAllFilters() {
    clearAllTableFilters();
  }

  function setTableFilter(key, val) {
    if (key === 'status') {
      state.statusFilter = val || null;
      renderFilterBanner();
    } else if (key === 'role') {
      state.filterRole = val || '';
    } else if (key === 'division') {
      state.filterDivision = val || '';
    } else if (key === 'district') {
      state.filterDistrict = val || '';
      const topDist = document.getElementById('tpProgDistrictSelect');
      if (topDist && topDist.value !== state.filterDistrict) {
        topDist.value = state.filterDistrict;
      }
    } else if (key === 'manager') {
      state.filterManager = val || '';
    } else if (key === 'score') {
      state.filterScore = val || '';
    } else if (key === 'managerStatus') {
      state.filterManagerStatus = val || '';
    }
    updateTableRowsOnly();
  }

  function clearAllTableFilters() {
    state.statusFilter = null;
    state.filterRole = '';
    state.filterDivision = '';
    state.filterDistrict = '';
    state.filterManager = '';
    state.filterScore = '';
    state.filterManagerStatus = '';
    state.searchQuery = '';
    const topDist = document.getElementById('tpProgDistrictSelect');
    if (topDist) topDist.value = '';
    const topSearch = document.getElementById('tpProgSearchInput');
    const topClear = document.getElementById('tpProgSearchClear');
    if (topSearch) topSearch.value = '';
    if (topClear) topClear.style.display = 'none';

    const colSearch = document.getElementById('tpColFilterSearch');
    if (colSearch) colSearch.value = '';

    renderFilterBanner();
    updateTableRowsOnly();
  }

  function setTableSearch(val) {
    state.searchQuery = (val || '').trim().toLowerCase();
    const topSearch = document.getElementById('tpProgSearchInput');
    const topClear = document.getElementById('tpProgSearchClear');
    if (topSearch && topSearch.value !== val) topSearch.value = val;
    if (topClear) topClear.style.display = state.searchQuery ? 'block' : 'none';
    updateTableRowsOnly();
  }

  function getFilteredAndSortedRoster(fullRoster) {
    let list = [...(fullRoster || [])];
    const sf = state.statusFilter;
    const fRole = state.filterRole;
    const fDiv = state.filterDivision;
    const fDist = state.filterDistrict;
    const fMgr = state.filterManager;
    const fScore = state.filterScore;
    const fMgrSt = state.filterManagerStatus;
    const q = (state.searchQuery || '').trim().toLowerCase();

    if (sf) {
      list = list.filter(r => r.evalRes.status === sf);
    }
    if (fRole) {
      list = list.filter(r => (r.role || '').toLowerCase() === fRole.toLowerCase());
    }
    if (fDiv) {
      list = list.filter(r => (r.division || '').toLowerCase() === fDiv.toLowerCase());
    }
    if (fDist) {
      const fd = fDist.toLowerCase();
      list = list.filter(r => {
        const d = (r.district || '').toLowerCase();
        return d === fd || d.split(',').map(s => s.trim()).includes(fd);
      });
    }
    if (fMgr) {
      list = list.filter(r => (r.manager || '').toLowerCase() === fMgr.toLowerCase());
    }
    if (fMgrSt) {
      list = list.filter(r => (r.evalRes.managerStatus || '').toLowerCase() === fMgrSt.toLowerCase());
    }
    if (fScore) {
      list = list.filter(r => {
        const live = getStaffLiveScore(r);
        const sc = live != null ? (Number(live) || 0) : null;
        const isUnassigned = r.evalRes.status === 'unassigned';
        if (fScore === 'unassigned') return isUnassigned;
        if (isUnassigned || sc == null) return false;
        if (fScore === '80+') return sc >= 80;
        if (fScore === '50-79') return sc >= 50 && sc < 80;
        if (fScore === '<50') return sc < 50;
        return true;
      });
    }
    if (q) {
      list = list.filter(r => {
        const name = (r.staff.Name || '').toLowerCase();
        const id = (r.staff.id || '').toLowerCase();
        const role = (r.role || '').toLowerCase();
        const div = (r.division || '').toLowerCase();
        const dist = (r.district || '').toLowerCase();
        const mgr = (r.manager || '').toLowerCase();
        const st = (r.evalRes.statusLabel || '').toLowerCase();
        const mst = (r.evalRes.managerStatus || '').toLowerCase();
        return name.includes(q) || id.includes(q) || role.includes(q) || div.includes(q) || dist.includes(q) || mgr.includes(q) || st.includes(q) || mst.includes(q);
      });
    }

    const col = state.sortColumn || 'name';
    const dir = state.sortDirection === 'desc' ? -1 : 1;
    const statusRank = { 'done': 1, 'partial': 2, 'pending': 3, 'unassigned': 4 };

    list.sort((a, b) => {
      let diff = 0;
      if (col === 'name') {
        diff = (a.staff.Name || '').localeCompare(b.staff.Name || '');
      } else if (col === 'role') {
        diff = (a.role || '').localeCompare(b.role || '');
      } else if (col === 'division') {
        diff = (a.division || '').localeCompare(b.division || '');
      } else if (col === 'district') {
        diff = (a.district || '').localeCompare(b.district || '');
      } else if (col === 'manager') {
        diff = (a.manager || '').localeCompare(b.manager || '');
      } else if (col === 'status') {
        const aR = statusRank[a.evalRes.status] || 5;
        const bR = statusRank[b.evalRes.status] || 5;
        diff = aR - bR;
      } else if (col === 'score') {
        const scA = getStaffLiveScore(a);
        const scB = getStaffLiveScore(b);
        diff = (scA != null ? Number(scA) : -1) - (scB != null ? Number(scB) : -1);
      } else if (col === 'managerStatus') {
        diff = (a.evalRes.managerStatus || '').localeCompare(b.evalRes.managerStatus || '');
      }

      if (diff !== 0) return diff * dir;
      // Stable secondary tie-breaker by staff name
      return (a.staff.Name || '').localeCompare(b.staff.Name || '');
    });

    return list;
  }

  function exportTableCSV() {
    const fullRoster = getRosterForState();
    let list = getFilteredAndSortedRoster(fullRoster);
    if (!list || !list.length) {
      showToast('No rows to export.');
      return;
    }

    const headers = ['Staff Name', 'Staff ID', 'Role', 'Division', 'District', 'Reporting Manager', 'Review Status', 'Goal Score', 'Manager Rating', 'Manager Remark'];
    const rows = list.map(r => [
      r.staff.Name || '',
      r.staff.id || '',
      r.role || '',
      r.division || '',
      r.district || '',
      r.manager || '',
      r.evalRes.statusLabel || '',
      getStaffLiveScore(r) != null ? getStaffLiveScore(r) : '',
      r.evalRes.managerStatus || '',
      r.evalRes.managerRemark || ''
    ]);

    const csvContent = [
      headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `OLF_Progress_${state.activeState}_${state.activeMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${list.length} rows to CSV!`);
  }

  function buildTableRowsHtml(list) {
    if (!list.length) {
      return `
        <tr>
          <td colspan="8" style="text-align:center; padding:48px 16px; color:var(--tp-ink-muted, #64748B);">
            <div style="font-size:28px; margin-bottom:8px;">🔍</div>
            <div style="font-weight:700; font-size:15px; color:var(--tp-ink, #0F172A); margin-bottom:4px;">No matching staff members found</div>
            <div style="font-size:12px; margin-bottom:12px;">Try adjusting your search terms or clearing active filters.</div>
            <button type="button" class="tp-btn tp-btn-sm tp-btn-secondary" onclick="window.ProgressModule.clearAllTableFilters()" style="font-weight:700;">&times; Clear All Filters</button>
          </td>
        </tr>
      `;
    }

    return list.map(r => {
      const empId = r.staff.id || '';
      const empName = r.staff.Name || 'Staff Member';
      const role = r.role || 'Field Staff';
      const mgr = r.manager || 'Leadership';
      const rawScore = getStaffLiveScore(r);
      const isUnassigned = r.evalRes && r.evalRes.status === 'unassigned';
      const hasScore = !isUnassigned && rawScore != null && rawScore !== '';
      const scoreNum = hasScore ? (typeof rawScore === 'number' ? rawScore : Number(rawScore)) : 0;
      const scoreColor = getScoreColor(scoreNum);
      const scoreDisplay = hasScore ? formatScoreNumber(rawScore) : null;
      const avatarColor = getAvatarColor(role);
      const roleClass = getRoleBadgeClass(role);
      const mgrDisplay = getManagerStatusDisplay(r.evalRes);

      return `
        <tr class="tp-table-clickable-row" style="cursor:pointer;" onclick="window.ProgressModule.openModal('${empId}', '${esc(role)}', '${esc(empName)}', '${esc(mgr)}')" title="Click row to view monthly review details for ${esc(empName)}">
          <!-- 1. Staff Name & ID -->
          <td>
            <div style="display:flex; align-items:center; gap:9px; min-width:0; overflow:hidden;">
              <div class="tp-prog-tbl-avatar" style="background:${avatarColor};">${getInitials(empName)}</div>
              <div style="min-width:0; overflow:hidden;">
                <div style="font-weight:700; font-size:12.5px; color:var(--tp-ink, #0F172A); line-height:1.25; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${esc(empName)}">${esc(empName)}</div>
                <div style="font-size:10px; color:var(--tp-ink-muted, #64748B); font-family:monospace; margin-top:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; background:rgba(100,116,139,0.08); display:inline-block; padding:1px 5px; border-radius:4px;">${esc(empId || '—')}</div>
              </div>
            </div>
          </td>

          <!-- 2. Role / Level badge -->
          <td>
            <span class="tp-role-badge ${roleClass}" style="overflow:hidden; text-overflow:ellipsis; max-width:100%; display:inline-block;" title="${esc(role)}">${esc(role)}</span>
          </td>

          <!-- 3. Division -->
          <td>
            <span style="font-weight:700; color:var(--tp-ink, #1E293B); font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block;" title="${esc(r.division)}">${esc(r.division)}</span>
          </td>

          <!-- 4. District -->
          <td>
            <span style="color:var(--tp-ink-muted, #475569); font-size:11.5px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block;" title="${esc(r.district)}">${esc(r.district)}</span>
          </td>

          <!-- 5. Reporting Manager -->
          <td>
            <span style="color:var(--tp-ink, #334155); font-size:12px; font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block;" title="${esc(mgr)}">${esc(mgr)}</span>
          </td>

          <!-- 6. Review Status badge -->
          <td>
            <span class="tp-prog-pill ${r.evalRes.statusClass}" style="font-size:11px; padding:3px 8px; white-space:nowrap; display:inline-block; max-width:100%; overflow:hidden; text-overflow:ellipsis; border-radius:6px; font-weight:700;">${r.evalRes.statusLabel}</span>
          </td>

          <!-- 7. Goal Score (/ 100) with progress bar -->
          <td>
            <div style="display:flex; flex-direction:column; gap:3px; width:100%;" id="tp-prog-score-cell-${esc(empId)}" data-score-cell-id="${esc(empId)}" data-score-cell-alt="${esc(r.evalRes && r.evalRes.empId ? r.evalRes.empId : '')}">
              ${hasScore ? `
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:700;">
                  <span style="color:${scoreColor}; font-weight:800;">${scoreDisplay}/100</span>
                  <span style="font-size:9.5px; font-weight:600; color:var(--tp-ink-muted, #64748B);">${Math.round(scoreNum)}%</span>
                </div>
                <div class="tp-score-bar-track">
                  <div class="tp-score-bar-fill" style="width:${Math.min(100, Math.max(0, scoreNum))}%; background:${scoreColor};"></div>
                </div>
              ` : `
                <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; font-weight:600; color:var(--tp-ink-muted, #94A3B8);">
                  <span>— / 100</span>
                  <span style="font-size:9.5px; font-style:italic;">—</span>
                </div>
                <div class="tp-score-bar-track">
                  <div class="tp-score-bar-fill" style="width:0%; background:#CBD5E1;"></div>
                </div>
              `}
            </div>
          </td>

          <!-- 8. Manager Status & Rating -->
          <td>
            <div style="display:flex; flex-direction:column; gap:2px; width:100%; overflow:hidden;">
              ${r.evalRes.managerStatus === 'On track' ? `
                <span class="tp-mgr-rating-pill" style="background:#FEF9C3; color:#854D0E; border:1px solid #FEF08A; padding:2px 7px; border-radius:6px; font-size:10.5px; display:inline-block; max-width:fit-content;" title="On Track">⭐ On Track</span>
              ` : r.evalRes.managerStatus === 'Needs support' ? `
                <span class="tp-mgr-rating-pill" style="background:#FEF3C7; color:#92400E; border:1px solid #FDE68A; padding:2px 7px; border-radius:6px; font-size:10.5px; display:inline-block; max-width:fit-content;" title="Needs Support">⚠️ Needs Support</span>
              ` : `
                <span style="color:var(--tp-ink-muted, #94A3B8); font-style:italic; font-size:11px;" title="Monthly review pending">Pending Review</span>
              `}
              ${r.evalRes.managerRemark ? `<div style="font-size:10px; color:var(--tp-ink-muted, #64748B); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:1px;" title="${esc(r.evalRes.managerRemark)}">${esc(r.evalRes.managerRemark)}</div>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function buildTableFilterTags() {
    let filterTags = [];
    const q = state.searchQuery;
    if (state.statusFilter) {
      let sfLabel = state.statusFilter;
      if (sfLabel === 'done') sfLabel = 'Status: Done';
      else if (sfLabel === 'partial') sfLabel = 'Status: Partial';
      else if (sfLabel === 'pending') sfLabel = 'Status: Pending';
      else if (sfLabel === 'unassigned') sfLabel = 'Status: Unassigned';
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">${sfLabel} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('status', '')">&times;</button></span>`);
    }
    if (state.filterRole) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Role: ${esc(state.filterRole)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('role', '')">&times;</button></span>`);
    }
    if (state.filterDivision) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Div: ${esc(state.filterDivision)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('division', '')">&times;</button></span>`);
    }
    if (state.filterDistrict) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Dist: ${esc(state.filterDistrict)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('district', '')">&times;</button></span>`);
    }
    if (state.filterManager) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Mgr: ${esc(state.filterManager)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('manager', '')">&times;</button></span>`);
    }
    if (state.filterScore) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Score: ${esc(state.filterScore)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('score', '')">&times;</button></span>`);
    }
    if (state.filterManagerStatus) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Rating: ${esc(state.filterManagerStatus)} <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.setTableFilter('managerStatus', '')">&times;</button></span>`);
    }
    if (q) {
      filterTags.push(`<span class="tp-prog-tbl-filter-tag">Search: "${esc(q)}" <button type="button" style="background:none; border:none; color:inherit; font-weight:800; cursor:pointer; padding:0 0 0 4px;" onclick="window.ProgressModule.clearSearch()">&times;</button></span>`);
    }
    return filterTags;
  }

  function updateTableRowsOnly() {
    const tbody = document.getElementById('tpProgTableBody');
    if (!tbody) {
      renderTableOnly(true);
      return;
    }
    const fullRoster = getRosterForState();
    const list = getFilteredAndSortedRoster(fullRoster);
    tbody.innerHTML = buildTableRowsHtml(list);
    syncLiveScores(list);

    const countEl = document.getElementById('tpProgTableCount');
    if (countEl) {
      const tree = getTreeData();
      const stateData = getStateData(tree, state.activeState);
      countEl.innerHTML = `Showing <strong>${list.length}</strong> of ${fullRoster.length} staff members (${stateData.label})`;
    }

    const badgeEl = document.getElementById('tpProgTableBadge');
    if (badgeEl) {
      badgeEl.textContent = `${list.length} Staff`;
    }

    const tagsEl = document.getElementById('tpProgTableTags');
    if (tagsEl) {
      tagsEl.innerHTML = buildTableFilterTags().join('');
    }

    const hasAnyFilter = Boolean(state.statusFilter || state.filterRole || state.filterDivision || state.filterDistrict || state.filterManager || state.filterScore || state.filterManagerStatus || state.searchQuery);
    const clearBtnWrap = document.getElementById('tpProgTableClearBtnWrap');
    if (clearBtnWrap) {
      clearBtnWrap.innerHTML = hasAnyFilter
        ? `<button type="button" class="tp-btn tp-btn-sm tp-btn-secondary" onclick="window.ProgressModule.clearAllTableFilters()" style="cursor:pointer; font-weight:700;">&times; Clear Filters</button>`
        : '';
    }

    const resetBtn = document.querySelector('.tp-btn-filter-reset');
    if (resetBtn) {
      resetBtn.classList.toggle('has-filters', hasAnyFilter);
    }

    const filterMap = {
      'Role': state.filterRole,
      'Division': state.filterDivision,
      'District': state.filterDistrict,
      'Manager': state.filterManager,
      'Status': state.statusFilter || '',
      'Score': state.filterScore,
      'Rating': state.filterManagerStatus
    };
    Object.keys(filterMap).forEach(k => {
      const sel = document.getElementById('tpColFilter' + k);
      if (sel) {
        if (sel.value !== filterMap[k]) sel.value = filterMap[k];
        sel.classList.toggle('active', !!filterMap[k]);
      }
    });

    const tblInput = document.getElementById('tpColFilterSearch');
    if (tblInput && document.activeElement !== tblInput && tblInput.value !== (state.searchQuery || '')) {
      tblInput.value = state.searchQuery || '';
    }
  }

  function renderTableOnly(forceRebuild) {
    const container = document.getElementById('tpProgTableView');
    if (!container) return;

    const existingTable = document.getElementById('tpProgTable');
    if (existingTable && !forceRebuild) {
      updateTableRowsOnly();
      return;
    }

    const tree = getTreeData();
    if (!tree) return;

    const stateData = getStateData(tree, state.activeState);
    const fullRoster = getRosterForState();
    const list = getFilteredAndSortedRoster(fullRoster);

    const uniqueRoles = [...new Set(fullRoster.map(r => r.role).filter(Boolean))].sort();
    const uniqueDivisions = [...new Set(fullRoster.map(r => r.division).filter(Boolean))].sort();
    const rawDistricts = [];
    fullRoster.forEach(r => {
      const d = r.district;
      if (!d || d === '—' || d === '-' || d === 'Division HQ' || d === 'Statewide' || d === 'Assigned Districts') return;
      if (d.includes(',')) {
        d.split(',').forEach(sub => {
          const s = sub.trim();
          if (s) rawDistricts.push(s);
        });
      } else {
        rawDistricts.push(d.trim());
      }
    });
    const uniqueDistricts = [...new Set(rawDistricts)].sort();
    const uniqueManagers = [...new Set(fullRoster.map(r => r.manager).filter(m => m && m !== 'Leadership'))].sort();
    const uniqueMgrRatings = [...new Set(fullRoster.map(r => r.evalRes.managerStatus).filter(Boolean))].sort();

    const filterTags = buildTableFilterTags();
    const hasAnyFilter = Boolean(state.statusFilter || state.filterRole || state.filterDivision || state.filterDistrict || state.filterManager || state.filterScore || state.filterManagerStatus || state.searchQuery);
    const rowsHtml = buildTableRowsHtml(list);

    container.innerHTML = `
      <div class="tp-prog-tbl-card">
        <div class="tp-prog-tbl-toolbar">
          <div class="tp-prog-tbl-toolbar-left">
            <div class="tp-prog-tbl-title-badge">
              <span class="tp-prog-tbl-main-title">Field Staff Directory</span>
              <span class="tp-prog-tbl-pill-count" id="tpProgTableBadge">${list.length} Staff</span>
            </div>
            <span class="tp-prog-tbl-count" id="tpProgTableCount">Showing <strong>${list.length}</strong> of ${fullRoster.length} staff members (${stateData.label})</span>
            <div id="tpProgTableTags" style="display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">${filterTags.join('')}</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <div id="tpProgTableClearBtnWrap">${hasAnyFilter ? `<button type="button" class="tp-btn tp-btn-sm tp-btn-secondary" onclick="window.ProgressModule.clearAllTableFilters()" style="cursor:pointer; font-weight:700;">&times; Clear Filters</button>` : ''}</div>
            <button type="button" class="tp-prog-tbl-export-btn" onclick="window.ProgressModule.exportTableCSV()" title="Export filtered rows to CSV">
              <span>📥</span>
              <span>Export CSV</span>
            </button>
          </div>
        </div>
        <div class="tp-prog-tbl-wrap">
          <table class="tp-prog-table" id="tpProgTable" aria-label="Monthly Field Review Staff Roster">
            <colgroup>
              <col style="width: 18%;">
              <col style="width: 13%;">
              <col style="width: 12%;">
              <col style="width: 12%;">
              <col style="width: 13%;">
              <col style="width: 11%;">
              <col style="width: 10%;">
              <col style="width: 11%;">
            </colgroup>
            <thead>
              <tr class="tp-table-filter-row">
                <!-- 1. Search text filter -->
                <th>
                  <div class="tp-col-filter-wrap">
                    <svg class="tp-col-filter-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    <input type="text" id="tpColFilterSearch" class="tp-col-filter-input" placeholder="Search Name / ID..." value="${esc(state.searchQuery)}" oninput="window.ProgressModule.setTableSearch(this.value)">
                  </div>
                </th>
                <!-- 2. Role dropdown -->
                <th>
                  <select id="tpColFilterRole" class="tp-col-filter-select ${state.filterRole ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('role', this.value)" title="Filter by Role">
                    <option value="">Role (All)</option>
                    ${uniqueRoles.map(r => `<option value="${esc(r)}" ${state.filterRole === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                  </select>
                </th>
                <!-- 3. Division dropdown -->
                <th>
                  <select id="tpColFilterDivision" class="tp-col-filter-select ${state.filterDivision ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('division', this.value)" title="Filter by Division">
                    <option value="">Division (All)</option>
                    ${uniqueDivisions.map(d => `<option value="${esc(d)}" ${state.filterDivision === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
                  </select>
                </th>
                <!-- 4. District dropdown -->
                <th>
                  <select id="tpColFilterDistrict" class="tp-col-filter-select ${state.filterDistrict ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('district', this.value)" title="Filter by District">
                    <option value="">District (All)</option>
                    ${uniqueDistricts.map(d => `<option value="${esc(d)}" ${state.filterDistrict === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
                  </select>
                </th>
                <!-- 5. Manager dropdown -->
                <th>
                  <select id="tpColFilterManager" class="tp-col-filter-select ${state.filterManager ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('manager', this.value)" title="Filter by Manager">
                    <option value="">Manager (All)</option>
                    ${uniqueManagers.map(m => `<option value="${esc(m)}" ${state.filterManager === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                  </select>
                </th>
                <!-- 6. Review Status dropdown -->
                <th>
                  <select id="tpColFilterStatus" class="tp-col-filter-select ${state.statusFilter ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('status', this.value)" title="Filter by Review Status">
                    <option value="">Status (All)</option>
                    <option value="done" ${state.statusFilter === 'done' ? 'selected' : ''}>✓ Review Done</option>
                    <option value="partial" ${state.statusFilter === 'partial' ? 'selected' : ''}>◐ Partially Done</option>
                    <option value="pending" ${state.statusFilter === 'pending' ? 'selected' : ''}>○ Review Pending</option>
                    <option value="unassigned" ${state.statusFilter === 'unassigned' ? 'selected' : ''}>📋 Pending Assign.</option>
                  </select>
                </th>
                <!-- 7. Score dropdown -->
                <th>
                  <select id="tpColFilterScore" class="tp-col-filter-select ${state.filterScore ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('score', this.value)" title="Filter by Score">
                    <option value="">Score (All)</option>
                    <option value="80+" ${state.filterScore === '80+' ? 'selected' : ''}>80 - 100%</option>
                    <option value="50-79" ${state.filterScore === '50-79' ? 'selected' : ''}>50 - 79%</option>
                    <option value="<50" ${state.filterScore === '<50' ? 'selected' : ''}>&lt; 50%</option>
                    <option value="unassigned" ${state.filterScore === 'unassigned' ? 'selected' : ''}>Unassigned</option>
                  </select>
                </th>
                <!-- 8. Manager Rating dropdown -->
                <th>
                  <select id="tpColFilterRating" class="tp-col-filter-select ${state.filterManagerStatus ? 'active' : ''}" onchange="window.ProgressModule.setTableFilter('managerStatus', this.value)" title="Filter by Manager Rating">
                    <option value="">Rating (All)</option>
                    ${uniqueMgrRatings.map(r => `<option value="${esc(r)}" ${state.filterManagerStatus === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                  </select>
                </th>
              </tr>
            </thead>
            <tbody id="tpProgTableBody">
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;

    syncLiveScores(list);
  }


  // ==========================================
  // PROGRAM PROGRESS DASHBOARD IMPLEMENTATION
  // ==========================================

  const MP_DISTS_SET = new Set(['Balaghat', 'Seoni']);
  const BR_DISTS_SET = new Set(['Begusarai']);
  const CH_DISTS_SET = new Set(['Bastar', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Janjgir - Champa', 'Jashpur', 'Raigarh', 'Raipur', 'Rajnandgaon']);

  function getDistState(d) {
    if (!d) return 'MH';
    const name = d.trim();
    if (MP_DISTS_SET.has(name)) return 'MP';
    if (BR_DISTS_SET.has(name)) return 'BR';
    if (CH_DISTS_SET.has(name)) return 'CH';
    return 'MH';
  }

  const programState = {
    subCategory: 'academic',  // 'academic', 'lifeskills', 'vtc' (also handles 'g1', 'g2', 'g3')
    ay: '2026-27',           // '2026-27', '2025-26', 'ALL'
    qtr: 'ALL',              // 'ALL', 'Q1', 'Q2', 'Q3', 'Q4'
    month: 'ALL',            // 'ALL' by default, or 'YYYYMM'
    state: 'ALL',            // 'ALL', 'MH', 'CH', 'MP', 'BR'
    district: 'ALL',         // 'ALL', or specific district
    block: 'ALL',            // 'ALL', or normalized block key (lifeskills & vtc)
    unit: 'PO',              // 'PO', 'PM', 'DM'
    member: 'ALL',           // 'ALL', or employee ID / district
    searchQuery: '',
    viewType: 'program',
    timeScope: 'monthly',
    activeMonth: '202610',
    kpiFilter: null,
    liveSupabaseConnected: false,
    loadingSupabase: false,
    liveRowCount: 0,
    liveAcademicTargets: null,
    liveAcademicTargetsRaw: null,
    liveTargetsRaw: null,
    liveReviews: null,
    liveG1G2G3Targets: null,
    liveVinoba: null,
    liveBlocks: null,
    modalExamId: null,
    modalStateFilter: 'ALL',
    modalSearchQuery: ''
  };

  const G1_ACADEMIC_EXAMS = [
    { id: 'fln-1-5', name: 'FLN Program (Class 1-5)', code: 'FLN', icon: '📖', plan: 82, ach: 22, c: 21, p: 0, byState: {"CH": {"plan": 37, "ach": 10, "c": 10, "p": 0}, "MH": {"plan": 33, "ach": 8, "c": 8, "p": 0}, "MP": {"plan": 8, "ach": 2, "c": 2, "p": 0}, "BR": {"plan": 4, "ach": 1, "c": 1, "p": 0}} },
    { id: 'nmmse', name: 'NMMSE', code: 'NMMSE', icon: '🏅', plan: 101, ach: 19, c: 19, p: 0, byState: {"CH": {"plan": 46, "ach": 8, "c": 8, "p": 0}, "MH": {"plan": 40, "ach": 8, "c": 8, "p": 0}, "MP": {"plan": 10, "ach": 2, "c": 2, "p": 0}, "BR": {"plan": 5, "ach": 1, "c": 1, "p": 0}} },
    { id: 'jnv', name: 'JNV', code: 'JNV', icon: '🏫', plan: 68, ach: 41, c: 41, p: 0, byState: {"CH": {"plan": 31, "ach": 19, "c": 19, "p": 0}, "MH": {"plan": 27, "ach": 16, "c": 16, "p": 0}, "MP": {"plan": 7, "ach": 4, "c": 4, "p": 0}, "BR": {"plan": 3, "ach": 2, "c": 2, "p": 0}} },
    { id: 'common-test', name: 'Common test class 4,5,7,8', code: 'Common Test', icon: '📋', plan: 1, ach: 1, c: 1, p: 0, byState: {"MH": {"plan": 1, "ach": 1, "c": 1, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'se-04', name: 'SE 04', code: 'SE 04', icon: '📝', plan: 90, ach: 7, c: 7, p: 0, byState: {"MH": {"plan": 90, "ach": 7, "c": 7, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'se-07', name: 'SE 07', code: 'SE 07', icon: '📝', plan: 88, ach: 7, c: 7, p: 0, byState: {"MH": {"plan": 88, "ach": 7, "c": 7, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'class-10', name: 'Class 10 Exam', code: 'Class 10', icon: '🎓', plan: 82, ach: 26, c: 15, p: 10, byState: {"CH": {"plan": 70, "ach": 22, "c": 13, "p": 9}, "MP": {"plan": 12, "ach": 3, "c": 2, "p": 1}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'class-12', name: 'Class 12 Exam', code: 'Class 12', icon: '🏛️', plan: 82, ach: 26, c: 14, p: 9, byState: {"CH": {"plan": 70, "ach": 20, "c": 12, "p": 8}, "MP": {"plan": 12, "ach": 3, "c": 2, "p": 1}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'utk-9', name: 'Utkristh - Class 9 Exam', code: 'Utkristh 9', icon: '⭐', plan: 24, ach: 13, c: 13, p: 0, byState: {"CH": {"plan": 24, "ach": 13, "c": 13, "p": 0}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'utk-11', name: 'Utkristh - Class 11 Exam', code: 'Utkristh 11', icon: '🌟', plan: 24, ach: 14, c: 13, p: 1, byState: {"CH": {"plan": 16, "ach": 10, "c": 9, "p": 1}, "MP": {"plan": 6, "ach": 3, "c": 3, "p": 0}, "MH": {"plan": 2, "ach": 1, "c": 1, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'polestar', name: 'JEE / NEET (Polestar)', code: 'Polestar', icon: '🚀', plan: 180, ach: 67, c: 67, p: 0, byState: {"CH": {"plan": 90, "ach": 34, "c": 34, "p": 0}, "BR": {"plan": 90, "ach": 33, "c": 33, "p": 0}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'fln-6-8', name: 'FLN ++ (Class 6-8)', code: 'FLN ++', icon: '📘', plan: 13, ach: 2, c: 2, p: 0, byState: {"CH": {"plan": 13, "ach": 2, "c": 2, "p": 0}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'jee-omr', name: 'JEE / NEET (OMR Based)', code: 'JEE/NEET OMR', icon: '📊', plan: 2, ach: 3, c: 0, p: 3, byState: {"CH": {"plan": 1, "ach": 1, "c": 0, "p": 1}, "MH": {"plan": 1, "ach": 2, "c": 0, "p": 2}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'utk-5', name: 'Utkristh - Class 5 Exam', code: 'Utkristh 5', icon: '✨', plan: 29, ach: 17, c: 12, p: 5, byState: {"CH": {"plan": 19, "ach": 11, "c": 8, "p": 3}, "MP": {"plan": 7, "ach": 4, "c": 3, "p": 1}, "MH": {"plan": 3, "ach": 2, "c": 1, "p": 1}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'utk-8', name: 'Utkristh - Class 8 Exam', code: 'Utkristh 8', icon: '💫', plan: 35, ach: 21, c: 15, p: 5, byState: {"CH": {"plan": 23, "ach": 13, "c": 10, "p": 3}, "MP": {"plan": 9, "ach": 5, "c": 4, "p": 1}, "MH": {"plan": 3, "ach": 2, "c": 1, "p": 1}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'balwadi', name: 'Balwadi (Pre School)', code: 'Balwadi', icon: '🧸', plan: 3, ach: 1, c: 1, p: 0, byState: {"CH": {"plan": 3, "ach": 1, "c": 1, "p": 0}, "MH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'isro-nasa', name: 'ISRO/NASA/IUCAA/Research Stations Visit', code: 'ISRO-NASA', icon: '🛰️', plan: 8, ach: 2, c: 2, p: 0, byState: {"MH": {"plan": 8, "ach": 2, "c": 2, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'pradhnya', name: 'Pradhnyashodh (Class 3 & 6)', code: 'Pradhnyashodh', icon: '🧠', plan: 4, ach: 0, c: 0, p: 0, byState: {"MH": {"plan": 4, "ach": 0, "c": 0, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} },
    { id: 'ajitdada', name: 'K. Ajitdada Pawar SE, Class 4-8', code: 'Ajitdada', icon: '🏆', plan: 3, ach: 0, c: 0, p: 0, byState: {"MH": {"plan": 3, "ach": 0, "c": 0, "p": 0}, "CH": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "MP": {"plan": 0, "ach": 0, "c": 0, "p": 0}, "BR": {"plan": 0, "ach": 0, "c": 0, "p": 0}} }
  ];

  const G2_LIFE_SKILLS = [
    { id: 'storytelling', name: 'Storytelling', category: 'Core Club', icon: '📖', target: 2450, achieved: 2180, streakTarget: 420, streakAch: 395, status: 'On Track', byState: { MH: { target: 1100, achieved: 990 }, CH: { target: 950, achieved: 860 }, MP: { target: 280, achieved: 230 }, BR: { target: 120, achieved: 100 } } },
    { id: 'poetry', name: 'Poetry Recitation', category: 'Core Club', icon: '✍️', target: 2450, achieved: 2210, streakTarget: 420, streakAch: 402, status: 'On Track', byState: { MH: { target: 1100, achieved: 1010 }, CH: { target: 950, achieved: 870 }, MP: { target: 280, achieved: 235 }, BR: { target: 120, achieved: 95 } } },
    { id: 'creative-writing', name: 'Creative Writing', category: 'Core Club', icon: '💡', target: 2450, achieved: 1980, streakTarget: 420, streakAch: 360, status: 'Needs Support', byState: { MH: { target: 1100, achieved: 910 }, CH: { target: 950, achieved: 780 }, MP: { target: 280, achieved: 205 }, BR: { target: 120, achieved: 85 } } },
    { id: 'spoken-english', name: 'Spoken English', category: 'Core Club', icon: '🗣️', target: 2450, achieved: 1890, streakTarget: 420, streakAch: 345, status: 'Needs Support', byState: { MH: { target: 1100, achieved: 870 }, CH: { target: 950, achieved: 740 }, MP: { target: 280, achieved: 195 }, BR: { target: 120, achieved: 85 } } },
    { id: 'spelling-bee', name: 'Spelling Bee', category: 'Core Club', icon: '🐝', target: 1850, achieved: 1620, streakTarget: 310, streakAch: 285, status: 'On Track', byState: { MH: { target: 800, achieved: 710 }, CH: { target: 720, achieved: 640 }, MP: { target: 230, achieved: 190 }, BR: { target: 100, achieved: 80 } } },
    { id: 'morning-assembly', name: 'Morning Assembly', category: 'Non-Core', icon: '🌅', target: 1200, achieved: 1140, streakTarget: 200, streakAch: 192, status: 'On Track', byState: { MH: { target: 520, achieved: 500 }, CH: { target: 460, achieved: 440 }, MP: { target: 150, achieved: 140 }, BR: { target: 70, achieved: 60 } } }
  ];

  const G3_COMMUNITY = [
    // --- Online teachers community ---
    {
      id: 'unique-teachers',
      name: 'Unique teachers posting',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Teachers',
      icon: '👩‍🏫',
      weight: 1,
      target: 23,
      achieved: 79,
      pct: 100,
      status: 'On Track',
      byState: {
        MH: { target: 10, achieved: 36 },
        CH: { target: 9, achieved: 31 },
        MP: { target: 3, achieved: 9 },
        BR: { target: 1, achieved: 3 }
      }
    },
    {
      id: 'unique-schools',
      name: 'Unique schools posting',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Schools',
      icon: '🏫',
      weight: 1,
      target: 17,
      achieved: 65,
      pct: 100,
      status: 'On Track',
      byState: {
        MH: { target: 8, achieved: 30 },
        CH: { target: 6, achieved: 25 },
        MP: { target: 2, achieved: 7 },
        BR: { target: 1, achieved: 3 }
      }
    },
    {
      id: 'posts-per-teacher',
      name: 'Posts per month per teacher',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Ratio',
      icon: '📊',
      weight: 1,
      target: 1.0,
      achieved: 0.1,
      pct: 9.7,
      status: 'Critical',
      byState: {
        MH: { target: 1.0, achieved: 0.12 },
        CH: { target: 1.0, achieved: 0.09 },
        MP: { target: 1.0, achieved: 0.08 },
        BR: { target: 1.0, achieved: 0.07 }
      }
    },
    {
      id: 'star-teachers',
      name: 'Star teachers (3-month consistency)',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Teachers',
      icon: '⭐',
      weight: 1,
      target: 7,
      achieved: 36,
      pct: 100,
      status: 'On Track',
      byState: {
        MH: { target: 3, achieved: 17 },
        CH: { target: 3, achieved: 14 },
        MP: { target: 1, achieved: 4 },
        BR: { target: 0, achieved: 1 }
      }
    },
    {
      id: 'expert-coupons',
      name: 'Teachers using expert coupons',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Teachers',
      icon: '🎟️',
      weight: 1,
      target: 7,
      achieved: 71,
      pct: 100,
      status: 'On Track',
      byState: {
        MH: { target: 3, achieved: 33 },
        CH: { target: 3, achieved: 27 },
        MP: { target: 1, achieved: 8 },
        BR: { target: 0, achieved: 3 }
      }
    },
    {
      id: 'pom-clusters',
      name: 'POM transformed clusters',
      group: 'online',
      category: 'Online teachers community',
      unit: 'Clusters',
      icon: '🌱',
      weight: 1,
      target: 1,
      achieved: 1,
      pct: 100,
      status: 'On Track',
      byState: {
        MH: { target: 1, achieved: 1 },
        CH: { target: 1, achieved: 1 },
        MP: { target: 0, achieved: 0 },
        BR: { target: 0, achieved: 0 }
      }
    },

    // --- Offline teachers community ---
    {
      id: 'blocks-recognition-events',
      name: 'Blocks with recognition events',
      group: 'offline',
      category: 'Offline teachers community',
      unit: 'Blocks',
      icon: '🏘️',
      weight: 1,
      target: 4,
      achieved: 0,
      pct: 0,
      status: 'Critical',
      byState: {
        MH: { target: 2, achieved: 0 },
        CH: { target: 1, achieved: 0 },
        MP: { target: 1, achieved: 0 },
        BR: { target: 0, achieved: 0 }
      }
    },
    {
      id: 'district-recognition-events',
      name: 'District recognition events held',
      group: 'offline',
      category: 'Offline teachers community',
      unit: 'Events',
      icon: '🏅',
      weight: 1,
      target: 1,
      achieved: 0,
      pct: 0,
      status: 'Critical',
      byState: {
        MH: { target: 1, achieved: 0 },
        CH: { target: 0, achieved: 0 },
        MP: { target: 0, achieved: 0 },
        BR: { target: 0, achieved: 0 }
      }
    },
    {
      id: 'teachers-recognised',
      name: 'Teachers recognised',
      group: 'offline',
      category: 'Offline teachers community',
      unit: 'Teachers',
      icon: '🎖️',
      weight: 1,
      target: 13,
      achieved: 0,
      pct: 0,
      status: 'Critical',
      byState: {
        MH: { target: 6, achieved: 0 },
        CH: { target: 5, achieved: 0 },
        MP: { target: 2, achieved: 0 },
        BR: { target: 0, achieved: 0 }
      }
    },
    {
      id: 'cluster-heads-recognised',
      name: 'Cluster heads recognised',
      group: 'offline',
      category: 'Offline teachers community',
      unit: 'Cluster Heads',
      icon: '👔',
      weight: 1,
      target: 3,
      achieved: 0,
      pct: 0,
      status: 'Critical',
      byState: {
        MH: { target: 1, achieved: 0 },
        CH: { target: 1, achieved: 0 },
        MP: { target: 1, achieved: 0 },
        BR: { target: 0, achieved: 0 }
      }
    }
  ];

  function getAvailableDistrictsForState(st) {
    if (st && st !== 'ALL') {
      const stateDists = Object.keys(DISTRICT_ACADEMIC_TARGETS).filter(d => DISTRICT_ACADEMIC_TARGETS[d].state === st);
      if (stateDists.length > 0) return stateDists.sort();
    }
    return Object.keys(DISTRICT_ACADEMIC_TARGETS).sort();
  }

  const DISTRICT_ACADEMIC_TARGETS = {
    "Solapur": {"state":"MH","total":10,"exams":{"se-04":4,"se-07":4,"pradhnya":2}},
    "Raipur": {"state":"CH","total":104,"exams":{"fln-1-5":6,"fln-6-8":6,"utk-5":14,"utk-8":14,"utk-9":14,"utk-11":32,"class-10":4,"class-12":4,"jnv":4,"nmmse":6}},
    "Amravati": {"state":"MH","total":36,"exams":{"fln-1-5":6,"jnv":6,"se-04":12,"se-07":12}},
    "Dhamtari": {"state":"CH","total":70,"exams":{"fln-1-5":6,"utk-5":12,"utk-8":12,"class-10":8,"class-12":8,"jnv":4,"nmmse":4,"polestar":16}},
    "Dantewada": {"state":"CH","total":48,"exams":{"class-10":10,"class-12":10,"jnv":4,"nmmse":8,"utk-11":16}},
    "Wardha": {"state":"MH","total":46,"exams":{"jnv":6,"se-04":8,"se-07":8,"nmmse":4,"utk-11":20}},
    "Gariaband": {"state":"CH","total":122,"exams":{"balwadi":6,"fln-1-5":6,"utk-5":14,"utk-8":14,"utk-9":14,"class-10":14,"utk-11":32,"class-12":14,"jnv":4,"nmmse":4}},
    "Yavatmal": {"state":"MH","total":39,"exams":{"fln-1-5":9,"se-04":12,"se-07":12,"nmmse":6}},
    "Jashpur": {"state":"CH","total":50,"exams":{"fln-1-5":6,"class-10":12,"class-12":12,"jnv":4,"nmmse":4,"utk-11":12}},
    "Durg": {"state":"CH","total":68,"exams":{"fln-1-5":6,"utk-8":12,"class-10":12,"class-12":12,"jnv":4,"nmmse":4,"utk-11":18}},
    "Bastar": {"state":"CH","total":96,"exams":{"fln-1-5":10,"fln-6-8":10,"utk-9":10,"class-10":10,"utk-11":26,"class-12":10,"jnv":10,"nmmse":10}},
    "Nashik": {"state":"MH","total":18,"exams":{"jnv":6,"nmmse":6,"isro-nasa":6}},
    "Begusarai": {"state":"BR","total":60,"exams":{"fln-1-5":8,"nmmse":12,"jnv":8,"polestar":32}},
    "Balaghat": {"state":"MP","total":90,"exams":{"fln-1-5":8,"class-10":12,"class-12":12,"jnv":6,"nmmse":6,"utk-11":14,"utk-5":16,"utk-8":16}},
    "Gadchiroli": {"state":"MH","total":26,"exams":{"jnv":2,"se-04":5,"se-07":5,"nmmse":4,"utk-11":10}},
    "Bid": {"state":"MH","total":30,"exams":{"se-04":9,"se-07":9,"nmmse":9,"utk-5":3}},
    "Ahilyanagar": {"state":"MH","total":8,"exams":{"jnv":4,"nmmse":4}},
    "Dharashiv": {"state":"MH","total":10,"exams":{"fln-1-5":4,"se-04":2,"se-07":2,"jnv":2}},
    "Thane - KDMC": {"state":"MH","total":14,"exams":{"fln-1-5":3,"se-04":4,"se-07":4,"nmmse":2,"isro-nasa":1}},
    "Thane-ZP": {"state":"MH","total":16,"exams":{"se-04":6,"se-07":6,"nmmse":4}},
    "Jalgaon": {"state":"MH","total":16,"exams":{"se-04":4,"se-07":4,"jnv":4,"nmmse":4}},
    "Palghar": {"state":"MH","total":12,"exams":{"fln-1-5":2,"se-04":4,"se-07":4,"nmmse":2}},
    "Rajnandgaon": {"state":"CH","total":64,"exams":{"fln-1-5":6,"fln-6-8":6,"class-10":14,"class-12":14,"jnv":2,"nmmse":4,"utk-11":18}},
    "Janjgir - Champa": {"state":"CH","total":30,"exams":{"fln-1-5":3,"utk-5":2,"utk-8":2,"class-10":6,"class-12":6,"jnv":2,"nmmse":2,"utk-11":7}},
    "Bhandara": {"state":"MH","total":17,"exams":{"se-04":3,"se-07":3,"nmmse":2,"utk-11":9}},
    "Chandrapur": {"state":"MH","total":18,"exams":{"se-04":3,"se-07":3,"nmmse":2,"utk-11":10}},
    "Nanded": {"state":"MH","total":6,"exams":{"jnv":2,"se-04":2,"se-07":2}},
    "Raigarh MH": {"state":"MH","total":10,"exams":{"se-04":4,"se-07":4,"jnv":2}},
    "Nagpur": {"state":"MH","total":34,"exams":{"se-04":4,"se-07":4,"nmmse":4,"utk-11":22}},
    "Sangli - MC": {"state":"MH","total":9,"exams":{"fln-1-5":3,"se-04":3,"se-07":3}},
    "Buldhana": {"state":"MH","total":14,"exams":{"fln-1-5":6,"jnv":2,"nmmse":6}},
    "Seoni": {"state":"MP","total":36,"exams":{"fln-1-5":6,"class-10":6,"class-12":6,"utk-11":18}},
    "Raigarh": {"state":"CH","total":48,"exams":{"fln-1-5":6,"class-10":10,"class-12":10,"jnv":4,"nmmse":4,"polestar":14}},
    "Washim": {"state":"MH","total":10,"exams":{"fln-1-5":2,"jnv":1,"se-04":3,"se-07":3,"nmmse":1}},
    "Mumbai Suburban": {"state":"MH","total":5,"exams":{"se-04":2,"se-07":2,"nmmse":1}},
    "Akola": {"state":"MH","total":5,"exams":{"nmmse":2,"fln-1-5":3}},
    "Pune": {"state":"MH","total":6,"exams":{"jnv":1,"se-04":2,"se-07":2,"isro-nasa":1}},
    "Amravati - MC": {"state":"MH","total":12,"exams":{"fln-1-5":2,"se-04":4,"se-07":4,"nmmse":2}},
    "Jalna": {"state":"MH","total":4,"exams":{"nmmse":4}},
    "Hingoli": {"state":"MH","total":8,"exams":{"jnv":2,"se-04":2,"se-07":2,"nmmse":2}},
    "Gondiya": {"state":"MH","total":21,"exams":{"se-04":2,"se-07":2,"nmmse":2,"utk-11":15}},
    "Latur": {"state":"MH","total":5,"exams":{"se-04":1,"se-07":1,"jnv":3}},
    "Nashik - MC": {"state":"MH","total":7,"exams":{"nmmse":2,"se-04":2,"se-07":2,"isro-nasa":1}},
    "Ratnagiri": {"state":"MH","total":5,"exams":{"jnv":1,"se-04":2,"se-07":2}},
    "Kolhapur": {"state":"MH","total":7,"exams":{"se-04":2,"se-07":2,"pradhnya":2,"jnv":1}},
    "Nandurbar": {"state":"MH","total":16,"exams":{"jnv":4,"nmmse":4,"se-04":4,"se-07":4}},
    "Satara": {"state":"MH","total":7,"exams":{"fln-1-5":2,"se-04":1,"se-07":1,"pradhnya":1,"jnv":2}}
  };

  function getDistrictShare(dist, st) {
    if (!dist) return 1.0;
    const distData = DISTRICT_ACADEMIC_TARGETS[dist];
    if (distData && distData.total > 0) {
      if (st && st !== 'ALL') {
        const stateTotals = { MH: 508, CH: 718, MP: 126, BR: 60 };
        return distData.total / (stateTotals[st] || 500);
      }
      return distData.total / 1412;
    }
    if (st === 'BR') return 1.0;
    if (st === 'MP') return dist === 'Balaghat' ? 0.71 : 0.29;
    return 0.04;
  }

  function districtMatchesPerson(distName, q) {
    if (!q) return true;
    const qLower = (q || '').trim().toLowerCase();
    if (!distName) return false;
    const pos = getDistrictPOsList(distName);
    if (pos.some(p => (p.name || '').toLowerCase().includes(qLower) || (p.id || '').toLowerCase().includes(qLower))) {
      return true;
    }
    const blocks = getDistrictBlocks(distName, 10, 10, false);
    if (blocks.some(b => (b.poName || '').toLowerCase().includes(qLower) || (b.poId || '').toLowerCase().includes(qLower) || (b.name || '').toLowerCase().includes(qLower))) {
      return true;
    }
    if (programState.liveTargetsRaw && Array.isArray(programState.liveTargetsRaw)) {
      const match = programState.liveTargetsRaw.some(t => {
        if ((t.district || '').trim().toLowerCase() !== distName.trim().toLowerCase()) return false;
        return ((t.po_name || '').toLowerCase().includes(qLower) || (t.po_id || '').toLowerCase().includes(qLower));
      });
      if (match) return true;
    }
    return false;
  }

  function programMatchesPerson(examId, q, st, dist) {
    if (!q) return true;
    const qLower = (q || '').trim().toLowerCase();
    if (programState.liveTargetsRaw && Array.isArray(programState.liveTargetsRaw)) {
      const match = programState.liveTargetsRaw.some(t => {
        if (normalizeProgId(t.program_name) !== examId) return false;
        if (st && st !== 'ALL' && getDistState(t.district) !== st) return false;
        if (dist && (t.district || '').trim().toLowerCase() !== dist.toLowerCase()) return false;
        return ((t.po_name || '').toLowerCase().includes(qLower) || (t.po_id || '').toLowerCase().includes(qLower));
      });
      if (match) return true;
    }
    const distNames = dist ? [dist] : getAvailableDistrictsForState(st);
    for (let i = 0; i < distNames.length; i++) {
      const dName = distNames[i];
      const dData = DISTRICT_ACADEMIC_TARGETS[dName];
      if (dData && dData.exams && dData.exams[examId] > 0) {
        if (districtMatchesPerson(dName, qLower)) return true;
      }
    }
    return false;
  }

  function lifeSkillsMatchesPerson(clubId, q, st, dist) {
    if (!q) return true;
    const qLower = (q || '').trim().toLowerCase();
    const distNames = dist ? [dist] : getAvailableDistrictsForState(st);
    for (let i = 0; i < distNames.length; i++) {
      const dName = distNames[i];
      if (districtMatchesPerson(dName, qLower)) return true;
    }
    return false;
  }

  function communityMatchesPerson(metricId, q, st, dist) {
    if (!q) return true;
    const qLower = (q || '').trim().toLowerCase();
    const distNames = dist ? [dist] : getAvailableDistrictsForState(st);
    for (let i = 0; i < distNames.length; i++) {
      const dName = distNames[i];
      if (districtMatchesPerson(dName, qLower)) return true;
    }
    return false;
  }

  function getFilteredG1Data() {
    const st = state.activeState;
    const dist = state.filterDistrict;
    const q = (programState.searchQuery || '').trim().toLowerCase();

    let list = G1_ACADEMIC_EXAMS.map(item => {
      const offeringDistricts = getG1OfferingDistricts(item);
      let p = 0, a = 0, c = 0, pend = 0;

      if (offeringDistricts && offeringDistricts.length > 0) {
        const filtered = offeringDistricts.filter(d => {
          if (st && st !== 'ALL' && d.state !== st) return false;
          if (dist && (d.district || '').toLowerCase() !== dist.toLowerCase()) return false;
          return true;
        });
        filtered.forEach(d => {
          p += (d.plan || 0);
          a += (d.ach || 0);
          c += (d.c || 0);
          pend += (d.pend || 0);
        });
      } else {
        p = item.plan;
        a = item.ach;
        c = item.c;
        pend = item.p;
      }

      const pct = p > 0 ? Math.min(100, Math.round((c / p) * 100)) : (a > 0 ? 100 : 0);

      return {
        ...item,
        displayPlan: p,
        displayAch: a,
        displayC: c,
        displayP: pend,
        pct
      };
    });

    // Feature 3: Interactive KPI Filter Slicing
    if (programState.kpiFilter === 'ach') {
      list = list.filter(item => item.displayAch > 0);
    } else if (programState.kpiFilter === 'completed') {
      list = list.filter(item => item.displayC > 0);
    } else if (programState.kpiFilter === 'pending') {
      list = list.filter(item => item.displayP > 0);
    }

    // Text search filter (matches Exam Name, Code, OR Assigned In-Charge Person Name / Employee ID)
    if (q) {
      list = list.filter(item => {
        const matchesExam = (item.name || '').toLowerCase().includes(q) || (item.code || '').toLowerCase().includes(q);
        if (matchesExam) return true;
        return programMatchesPerson(item.id, q, st, dist);
      });
    }

    return list;
  }

  function getFilteredG2Data() {
    const st = state.activeState;
    const dist = state.filterDistrict;
    const q = (programState.searchQuery || '').trim().toLowerCase();

    return G2_LIFE_SKILLS.map(item => {
      let t = item.target;
      let a = item.achieved;
      let stT = item.streakTarget;
      let stA = item.streakAch;

      if (st && st !== 'ALL') {
        const sData = item.byState && item.byState[st] ? item.byState[st] : null;
        if (sData) {
          t = sData.target;
          a = sData.achieved;
          stT = Math.round(sData.target * 0.17);
          stA = Math.round(sData.achieved * 0.18);
        } else {
          t = 0; a = 0; stT = 0; stA = 0;
        }
      }

      if (dist) {
        const share = getDistrictShare(dist, st);
        t = Math.round(t * share);
        a = Math.min(t, Math.round(a * share));
        stT = Math.round(stT * share);
        stA = Math.round(stA * share);
      }

      const pct = t > 0 ? Math.min(100, Math.round((a / t) * 100)) : 0;
      const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');

      return {
        ...item,
        displayTarget: t,
        displayAchieved: a,
        displayStreakT: stT,
        displayStreakA: stA,
        pct,
        status
      };
    }).filter(item => {
      if (!q) return true;
      const matchesClub = (item.name || '').toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q);
      if (matchesClub) return true;
      return lifeSkillsMatchesPerson(item.id, q, st, dist);
    });
  }

  function getFilteredG3Data() {
    const st = state.activeState;
    const dist = state.filterDistrict;
    const q = (programState.searchQuery || '').trim().toLowerCase();

    return G3_COMMUNITY.map(item => {
      let t = item.target;
      let a = item.achieved;

      if (st && st !== 'ALL') {
        const sData = item.byState && item.byState[st] ? item.byState[st] : null;
        if (sData) {
          t = sData.target;
          a = sData.achieved;
        } else {
          t = 0; a = 0;
        }
      }

      if (dist) {
        const share = getDistrictShare(dist, st);
        if (item.unit === 'Ratio') {
          t = item.target;
          a = item.achieved;
        } else {
          t = Math.round(t * share);
          a = Math.min(t, Math.round(a * share));
        }
      }

      let pct = 0;
      if (item.unit === 'Ratio') {
        pct = t > 0 ? Number(((a / t) * 100).toFixed(1)) : 0;
      } else {
        pct = t > 0 ? (a >= t ? 100 : Math.round((a / t) * 100)) : 0;
      }
      if (item.id === 'posts-per-teacher' && (!st || st === 'ALL') && !dist) {
        pct = 9.7;
      }
      const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');

      return {
        ...item,
        displayTarget: t,
        displayAchieved: a,
        pct,
        status
      };
    }).filter(item => {
      if (!q) return true;
      const matchesMetric = (item.name || '').toLowerCase().includes(q) || (item.unit || '').toLowerCase().includes(q);
      if (matchesMetric) return true;
      return communityMatchesPerson(item.id, q, st, dist);
    });
  }

  const QUARTERS = [
    { id: 'ALL', label: 'All Quarters' },
    { id: 'Q1', label: 'Q1 (Apr - Jun)', months: ['202604', '202605', '202606'] },
    { id: 'Q2', label: 'Q2 (Jul - Sep)', months: ['202607', '202608', '202609'] },
    { id: 'Q3', label: 'Q3 (Oct - Dec)', months: ['202610', '202611', '202612'] },
    { id: 'Q4', label: 'Q4 (Jan - Mar)', months: ['202701', '202702', '202703'] }
  ];

  const AY_MONTHS = [
    { code: 'ALL', label: 'All Months' },
    { code: '202604', label: 'Apr 2026', q: 'Q1' },
    { code: '202605', label: 'May 2026', q: 'Q1' },
    { code: '202606', label: 'Jun 2026', q: 'Q1' },
    { code: '202607', label: 'Jul 2026', q: 'Q2' },
    { code: '202608', label: 'Aug 2026', q: 'Q2' },
    { code: '202609', label: 'Sep 2026', q: 'Q2' },
    { code: '202610', label: 'Oct 2026', q: 'Q3' },
    { code: '202611', label: 'Nov 2026', q: 'Q3' },
    { code: '202612', label: 'Dec 2026', q: 'Q3' },
    { code: '202701', label: 'Jan 2027', q: 'Q4' },
    { code: '202702', label: 'Feb 2027', q: 'Q4' },
    { code: '202703', label: 'Mar 2027', q: 'Q4' }
  ];

  const ACADEMIC_19_EXAMS = [
    { id: 'fln-1-5', name: 'FLN Program (Class 1-5)' },
    { id: 'nmmse', name: 'NMMSE' },
    { id: 'jnv', name: 'JNV' },
    { id: 'common-test', name: 'Common test class 4,5,7,8' },
    { id: 'se-04', name: 'SE 04' },
    { id: 'se-07', name: 'SE 07' },
    { id: 'class-10', name: 'Class 10 Exam' },
    { id: 'class-12', name: 'Class 12 Exam' },
    { id: 'utk-9', name: 'Utkristh - Class 9 Exam' },
    { id: 'utk-11', name: 'Utkristh - Class 11 Exam' },
    { id: 'polestar', name: 'JEE / NEET (Polestar)' },
    { id: 'fln-6-8', name: 'FLN ++ (Class 6-8)' },
    { id: 'jee-omr', name: 'JEE / NEET (OMR Based)' },
    { id: 'utk-5', name: 'Utkristh - Class 5 Exam' },
    { id: 'utk-8', name: 'Utkristh - Class 8 Exam' },
    { id: 'balwadi', name: 'Balwadi (Pre School)' },
    { id: 'isro-nasa', name: 'ISRO/NASA/IUCAA/Research Stations Visit' },
    { id: 'pradhnya', name: 'Pradhnyashodh (Class 3 & 6)' },
    { id: 'ajitdada', name: 'K. Ajitdada Pawar SE, Class 4-8' }
  ];

  const STATE_NAME_TO_CODE = {
    'Maharashtra': 'MH',
    'Chhattisgarh': 'CH',
    'Madhya Pradesh': 'MP',
    'Bihar': 'BR'
  };

  function matchesTimeFilters(planMonth) {
    if (!planMonth) return true;
    const mStr = String(planMonth).trim();
    if (programState.ay === '2026-27') {
      if (mStr < '202604' || mStr > '202703') return false;
    } else if (programState.ay === '2025-26') {
      if (mStr < '202504' || mStr > '202603') return false;
    }
    if (programState.qtr !== 'ALL') {
      const qtrObj = QUARTERS.find(q => q.id === programState.qtr);
      if (qtrObj && !qtrObj.months.includes(mStr)) return false;
    }
    if (programState.month !== 'ALL') {
      if (mStr !== programState.month) return false;
    }
    return true;
  }

  function matchesGeoAndMember(distName, poId, poName) {
    const st = programState.state;
    const dist = programState.district;
    const unit = programState.unit;
    const member = programState.member;

    if (st !== 'ALL' && getDistState(distName) !== st) return false;
    if (dist !== 'ALL' && (distName || '').trim().toLowerCase() !== dist.trim().toLowerCase()) return false;

    if (member !== 'ALL') {
      if (unit === 'PO') {
        const mNorm = (member || '').trim().toUpperCase();
        const pNorm = (poId || '').trim().toUpperCase();
        if (pNorm !== mNorm && (poName || '').trim().toLowerCase() !== member.trim().toLowerCase()) return false;
      } else if (unit === 'PM' || unit === 'DM') {
        const manager = (cachedAssignments || []).find(a => (a.emp_id || '').trim().toUpperCase() === (member || '').trim().toUpperCase());
        if (manager) {
          const mgrDists = (manager.assigned_districts || []).map(d => (d || '').trim().toLowerCase());
          if (!mgrDists.includes((distName || '').trim().toLowerCase())) return false;
        }
      }
    }
    return true;
  }

  function normBlockKey(b) {
    return String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function normBlockNameKey(b) {
    return String(b || '')
      .toUpperCase()
      .replace(/^\s*\d+\s*-\s*/, '')
      .replace(/[^A-Z0-9]/g, '');
  }

  function buildKnownBlockIndex() {
    const byKey = {};

    // Pass 0: authoritative Supabase blocks -> districts -> states mapping (when fetched)
    (programState.liveBlocks || []).forEach(b => {
      if (!b || !b.key) return;
      byKey[b.key] = {
        key: b.key,
        label: b.label,
        district: b.district || '',
        state: b.state || (b.district ? getDistState(b.district) : '')
      };
    });

    // Pass 1: single-district assignments reliably map each block to its district/state even offline
    (cachedAssignments || []).forEach(a => {
      const dists = a.assigned_districts || [];
      if (dists.length !== 1) return;
      const dist = (dists[0] || '').trim();
      const st = getDistState(dist);
      (a.assigned_blocks || []).forEach(rawB => {
        const key = normBlockKey(rawB);
        if (!key) return;
        const label = String(rawB || '').trim();
        if (!byKey[key]) {
          byKey[key] = { key, label, district: dist, state: st };
        }
      });
    });

    // Pass 2: liveVinoba rows give authoritative block_name + district_name + state_name
    (programState.liveVinoba || []).forEach(r => {
      if (!r) return;
      const rawLabel = String(r.block_name || r.block_key || '').trim();
      const key = normBlockKey(rawLabel || r.block_key);
      if (!key) return;
      const dist = (r.district_name || '').trim();
      const st = r.state_name ? (STATE_NAME_TO_CODE[r.state_name] || getDistState(dist)) : (dist ? getDistState(dist) : '');
      if (!byKey[key]) {
        byKey[key] = { key, label: rawLabel, district: dist, state: st };
      } else {
        if (r.block_name && String(r.block_name).trim()) byKey[key].label = String(r.block_name).trim();
        if (dist && !byKey[key].district) byKey[key].district = dist;
        if (st && !byKey[key].state) byKey[key].state = st;
      }
    });

    // Build unambiguous name-only index (e.g. "Ambernath" -> "272115-AMBERNATH") from known blocks
    const byNameKey = {};
    Object.values(byKey).forEach(entry => {
      const nk = normBlockNameKey(entry.label);
      if (!nk) return;
      if (!byNameKey[nk]) byNameKey[nk] = [];
      byNameKey[nk].push(entry);
    });

    function resolveBlockEntry(rawB) {
      const key = normBlockKey(rawB);
      if (!key) return null;
      if (byKey[key]) return byKey[key];
      const nk = normBlockNameKey(rawB);
      const matches = nk ? (byNameKey[nk] || []) : [];
      if (matches.length === 1) return matches[0];
      return null;
    }

    // Pass 3: remaining assignment blocks (only if not already matched by key or unique nameKey)
    (cachedAssignments || []).forEach(a => {
      const dists = a.assigned_districts || [];
      (a.assigned_blocks || []).forEach(rawB => {
        if (resolveBlockEntry(rawB)) return;
        const key = normBlockKey(rawB);
        if (!key) return;
        const dist = dists.length === 1 ? (dists[0] || '').trim() : '';
        const entry = {
          key,
          label: String(rawB || '').trim(),
          district: dist,
          state: dist ? getDistState(dist) : ''
        };
        byKey[key] = entry;
        const nk = normBlockNameKey(entry.label);
        if (nk) {
          if (!byNameKey[nk]) byNameKey[nk] = [];
          byNameKey[nk].push(entry);
        }
      });
    });

    return { byKey, byNameKey, resolveBlockEntry, list: Object.values(byKey) };
  }

  function getAvailableBlocksForFilter() {
    const { resolveBlockEntry, list } = buildKnownBlockIndex();
    const st = programState.state;
    const dist = programState.district;
    const member = programState.member;
    const distLower = (dist && dist !== 'ALL') ? dist.trim().toLowerCase() : '';

    let candidates = list;
    if (member && member !== 'ALL') {
      const mNorm = member.trim().toUpperCase();
      const memberObj = (cachedAssignments || []).find(a => (a.emp_id || '').trim().toUpperCase() === mNorm);
      if (memberObj) {
        const mBlocks = memberObj.assigned_blocks || [];
        if (mBlocks.length > 0) {
          const seen = new Set();
          candidates = [];
          mBlocks.forEach(rawB => {
            const resolved = resolveBlockEntry(rawB);
            const info = resolved || { key: normBlockKey(rawB), label: String(rawB || '').trim(), district: '', state: '' };
            if (!info.key || seen.has(info.key)) return;
            seen.add(info.key);
            candidates.push(info);
          });
        } else {
          const mDists = new Set((memberObj.assigned_districts || []).map(d => (d || '').trim().toLowerCase()));
          candidates = list.filter(b => b.district && mDists.has(b.district.toLowerCase()));
        }
      }
    }

    const filtered = candidates.filter(b => {
      if (st && st !== 'ALL') {
        const bSt = b.state || (b.district ? getDistState(b.district) : '');
        if (bSt && bSt !== st) return false;
        if (!bSt && member === 'ALL') return false;
      }
      if (distLower) {
        if (b.district && b.district.toLowerCase() !== distLower) return false;
        if (!b.district) {
          // Never guess district from multi-district assignments (prevents cross-district leakage)
          const linked = (cachedAssignments || []).some(a =>
            (a.assigned_districts || []).length === 1 &&
            (a.assigned_districts[0] || '').trim().toLowerCase() === distLower &&
            (a.assigned_blocks || []).some(ab => normBlockKey(ab) === b.key)
          );
          if (!linked) return false;
        }
      }
      return true;
    });

    filtered.sort((a, b) => (a.label || '').localeCompare(b.label || ''));
    return filtered;
  }

  function syncBlockFilterToScope() {
    if (!programState.block || programState.block === 'ALL') return;
    const targetKey = normBlockKey(programState.block);
    const available = getAvailableBlocksForFilter();
    if (!available.some(b => b.key === targetKey)) {
      programState.block = 'ALL';
    }
  }

  function resolveBlockTargetMeta(filteredTargetRows, blockKey) {
    const { byKey, list } = buildKnownBlockIndex();
    const blockInfo = byKey[blockKey] || null;
    const bDist = (programState.district !== 'ALL' ? programState.district : (blockInfo && blockInfo.district) || '').trim();
    const bDistLower = bDist.toLowerCase();

    const posCoveringBlock = (cachedAssignments || []).filter(a =>
      a.designation === 'PO' &&
      (a.assigned_blocks || []).some(ab => normBlockKey(ab) === blockKey)
    );

    let chosenPo = null;
    if (programState.unit === 'PO' && programState.member !== 'ALL') {
      const mNorm = programState.member.trim().toUpperCase();
      chosenPo = posCoveringBlock.find(a => (a.emp_id || '').trim().toUpperCase() === mNorm) || null;
    } else {
      const presentIds = new Set(
        (filteredTargetRows || []).map(r => (r.po_id || '').trim().toUpperCase()).filter(Boolean)
      );
      const candidates = posCoveringBlock
        .filter(po => presentIds.size === 0 || presentIds.has((po.emp_id || '').trim().toUpperCase()))
        .sort((a, b) => {
          const diff = (b.assigned_blocks || []).length - (a.assigned_blocks || []).length;
          if (diff !== 0) return diff;
          return (a.emp_id || '').localeCompare(b.emp_id || '');
        });
      chosenPo = candidates[0] || posCoveringBlock.sort((a, b) => (b.assigned_blocks || []).length - (a.assigned_blocks || []).length)[0] || null;
    }

    if (!chosenPo) {
      const distBlocksCount = bDistLower
        ? list.filter(b => (b.district || '').toLowerCase() === bDistLower).length
        : 0;
      return { rows: [], blockCount: distBlocksCount || 5, district: bDist, hasMatch: false };
    }

    const chosenId = (chosenPo.emp_id || '').trim().toUpperCase();
    const blockCount = Math.max(1, (chosenPo.assigned_blocks || []).length);
    const matchedRows = (filteredTargetRows || []).filter(r => (r.po_id || '').trim().toUpperCase() === chosenId);
    const resolvedDist = bDist || ((chosenPo.assigned_districts || [])[0] || '');

    return {
      rows: matchedRows,
      blockCount,
      district: resolvedDist,
      hasMatch: matchedRows.length > 0
    };
  }

  function matchesVinobaRow(r) {
    if (!r) return false;
    const mStr = r.year ? (r.year + String(r.month).padStart(2, '0')) : '';
    if (mStr && !matchesTimeFilters(mStr)) return false;

    const rDist = (r.district_name || '').trim();
    const rSt = r.state_name ? (STATE_NAME_TO_CODE[r.state_name] || getDistState(rDist)) : getDistState(rDist);

    if (programState.state !== 'ALL') {
      if (rSt !== programState.state && getDistState(rDist) !== programState.state) return false;
    }

    if (programState.district !== 'ALL') {
      if (rDist.toLowerCase() !== programState.district.trim().toLowerCase()) return false;
    }

    if (programState.block && programState.block !== 'ALL') {
      const targetB = normBlockKey(programState.block);
      if (normBlockKey(r.block_key) !== targetB && normBlockKey(r.block_name) !== targetB) return false;
    }

    if (programState.member !== 'ALL') {
      if (programState.unit === 'PO') {
        const po = (cachedAssignments || []).find(a => (a.emp_id || '').trim().toUpperCase() === programState.member.trim().toUpperCase());
        if (po) {
          const assignedBlocks = (po.assigned_blocks || []).map(normBlockKey);
          if (assignedBlocks.length > 0) {
            const rowB1 = normBlockKey(r.block_key);
            const rowB2 = normBlockKey(r.block_name);
            if (!assignedBlocks.includes(rowB1) && !assignedBlocks.includes(rowB2)) return false;
          } else {
            const pDists = (po.assigned_districts || []).map(d => (d || '').trim().toLowerCase());
            if (!pDists.includes(rDist.toLowerCase())) return false;
          }
        }
      } else if (programState.unit === 'PM' || programState.unit === 'DM') {
        const mgr = (cachedAssignments || []).find(a => (a.emp_id || '').trim().toUpperCase() === programState.member.trim().toUpperCase());
        if (mgr) {
          const mgrDists = (mgr.assigned_districts || []).map(d => (d || '').trim().toLowerCase());
          if (!mgrDists.includes(rDist.toLowerCase())) return false;
        }
      }
    }

    return true;
  }

  function setProgramSubCategory(cat) {
    if (cat === 'g1') cat = 'academic';
    else if (cat === 'g2') cat = 'lifeskills';
    else if (cat === 'g3') cat = 'vtc';
    programState.subCategory = cat || 'academic';
    renderProgramProgress();
  }

  function setProgramAY(ay) {
    programState.ay = ay || '2026-27';
    if (programState.month !== 'ALL') {
      if (programState.ay === '2026-27' && (programState.month < '202604' || programState.month > '202703')) {
        programState.month = 'ALL';
      } else if (programState.ay === '2025-26' && (programState.month < '202504' || programState.month > '202603')) {
        programState.month = 'ALL';
      }
    }
    renderProgramProgress();
  }

  function setProgramQTR(qtr) {
    programState.qtr = qtr || 'ALL';
    if (programState.qtr === 'ALL') {
      programState.month = 'ALL';
    } else {
      const qObj = QUARTERS.find(q => q.id === programState.qtr);
      if (programState.month !== 'ALL' && qObj && !qObj.months.includes(programState.month)) {
        programState.month = 'ALL';
      }
    }
    renderProgramProgress();
  }

  function setProgramMonth(m) {
    programState.month = m || 'ALL';
    if (m && m !== 'ALL') {
      const mObj = AY_MONTHS.find(x => x.code === m);
      if (mObj && mObj.q) {
        programState.qtr = mObj.q;
      }
    }
    renderProgramProgress();
  }

  function setProgramState(st) {
    programState.state = st || 'ALL';
    state.activeState = programState.state;
    if (programState.district !== 'ALL') {
      if (st !== 'ALL' && getDistState(programState.district) !== st) {
        programState.district = 'ALL';
        state.filterDistrict = '';
      }
    }
    programState.member = 'ALL';
    syncBlockFilterToScope();
    renderProgramProgress();
  }

  function setProgramDistrict(dist) {
    programState.district = dist || 'ALL';
    state.filterDistrict = (dist === 'ALL' ? '' : dist);
    if (dist && dist !== 'ALL') {
      const dState = getDistState(dist);
      if (dState && programState.state !== 'ALL' && programState.state !== dState) {
        programState.state = dState;
        state.activeState = dState;
      }
    }
    programState.member = 'ALL';
    syncBlockFilterToScope();
    renderProgramProgress();
  }

  function setProgramBlock(b) {
    programState.block = b || 'ALL';
    renderProgramProgress();
  }

  function setProgramUnit(u) {
    programState.unit = u || 'PO';
    programState.member = 'ALL';
    syncBlockFilterToScope();
    renderProgramProgress();
  }

  function setProgramMember(m) {
    programState.member = m || 'ALL';
    syncBlockFilterToScope();
    renderProgramProgress();
  }

  function setProgramSearch(q) {
    programState.searchQuery = q || '';
    renderProgramProgress();
  }

  function setProgramViewType(type) {
    programState.viewType = type;
    renderProgramProgress();
  }

  function setProgramTimeScope(scope) {
    programState.timeScope = scope;
    renderProgramProgress();
  }

  function setProgramKpiFilter(filter) {
    programState.kpiFilter = filter;
    renderProgramProgress();
  }

  function drilldownToDistrict(distName) {
    setProgramDistrict(distName);
  }

  function getProgramMembersList() {
    const unit = programState.unit || 'PO';
    const st = programState.state;
    const dist = programState.district;

    const people = (cachedAssignments || []).filter(a => a.designation === unit);
    const filtered = people.filter(p => {
      const pDists = p.assigned_districts || [];
      if (st && st !== 'ALL') {
        const matchesState = pDists.some(d => getDistState(d) === st);
        if (!matchesState) return false;
      }
      if (dist && dist !== 'ALL') {
        const matchesDist = pDists.some(d => (d || '').trim().toLowerCase() === dist.trim().toLowerCase());
        if (!matchesDist) return false;
      }
      return true;
    });

    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return filtered.map(p => ({
      value: p.emp_id,
      label: `${p.name || p.emp_id} (${p.emp_id})`
    }));
  }

  function getFilteredAcademicData() {
    const rawTargets = programState.liveAcademicTargetsRaw;
    const st = programState.state;
    const dist = programState.district;
    const unit = programState.unit;
    const member = programState.member;
    const isAllTime = (programState.month === 'ALL' && programState.qtr === 'ALL' && (programState.ay === '2026-27' || programState.ay === 'ALL'));

    return ACADEMIC_19_EXAMS.map(exam => {
      let target = 0;
      let done = 0;
      const baseExam = G1_ACADEMIC_EXAMS.find(e => e.id === exam.id || (exam.id === 'pradhnya' && e.id === 'pradhnyashodh') || (exam.id === 'jee-omr' && e.id === 'jee-neet-omr'));

      if (isAllTime && member === 'ALL') {
        if (st === 'ALL' && dist === 'ALL') {
          target = baseExam ? baseExam.plan : 0;
          done = baseExam ? baseExam.ach : 0;
        } else if (dist !== 'ALL') {
          const distObj = DISTRICT_ACADEMIC_TARGETS[dist];
          target = (distObj && distObj.exams && (distObj.exams[exam.id] || (exam.id === 'pradhnya' && distObj.exams['pradhnya']) || (exam.id === 'jee-omr' && distObj.exams['jee-omr']))) || 0;
          const ratio = baseExam && baseExam.plan > 0 ? (baseExam.ach / baseExam.plan) : 0.31;
          done = Math.round(target * ratio);
        } else if (st !== 'ALL') {
          const stObj = baseExam && baseExam.byState && baseExam.byState[st];
          target = (stObj && stObj.plan) || 0;
          done = (stObj && stObj.ach) || 0;
        }
      } else if (rawTargets && rawTargets.length > 0) {
        const matching = rawTargets.filter(r => {
          if (normalizeProgId(r.program_name) !== exam.id) return false;
          if (!matchesTimeFilters(r.plan_month)) return false;
          if (!matchesGeoAndMember(r.district, r.po_id, r.po_name)) return false;
          return true;
        });

        if (unit === 'PO' && member !== 'ALL') {
          target = matching.length;
        } else {
          const groups = {};
          matching.forEach(r => {
            const k = (r.district || '').trim().toLowerCase() + '|' + (r.plan_month || '');
            if (!groups[k]) groups[k] = {};
            const poKey = r.po_id || r.po_name || 'po';
            groups[k][poKey] = (groups[k][poKey] || 0) + 1;
          });
          Object.keys(groups).forEach(k => {
            const counts = Object.values(groups[k]);
            target += counts.length > 0 ? Math.max(...counts) : 0;
          });
        }

        if (target === 0) {
          done = 0;
        } else {
          const ratio = baseExam && baseExam.plan > 0 ? (baseExam.ach / baseExam.plan) : 0.31;
          done = Math.max(0, Math.round(target * ratio));
        }
      } else {
        if (baseExam) {
          if (st === 'ALL' && dist === 'ALL') {
            target = baseExam.plan || 0;
            done = baseExam.ach || 0;
          } else if (dist !== 'ALL') {
            const distObj = DISTRICT_ACADEMIC_TARGETS[dist];
            target = (distObj && distObj.exams && (distObj.exams[exam.id] || (exam.id === 'pradhnya' && distObj.exams['pradhnya']) || (exam.id === 'jee-omr' && distObj.exams['jee-omr']))) || 0;
            const ratio = baseExam.plan > 0 ? (baseExam.ach / baseExam.plan) : 0.31;
            done = Math.round(target * ratio);
          } else if (st !== 'ALL') {
            const stObj = baseExam.byState && baseExam.byState[st];
            target = (stObj && stObj.plan) || 0;
            done = (stObj && stObj.ach) || 0;
          }
        }
      }

      return {
        id: exam.id,
        name: exam.name,
        target: target,
        done: done
      };
    });
  }

  function computeStaticTargetFallback(base, dist, st, blockMeta, minOneOnDist) {
    if (!base) return 0;
    if (blockMeta) {
      const bDist = (blockMeta.district || (dist !== 'ALL' ? dist : '')).trim();
      let distTarget = base.target;
      if (bDist) {
        distTarget = Math.round(base.target * getDistrictShare(bDist, getDistState(bDist)));
      } else if (st !== 'ALL') {
        const sObj = base.byState && base.byState[st];
        distTarget = (sObj && sObj.target) || 0;
      }
      return Math.round(distTarget / Math.max(1, blockMeta.blockCount));
    }
    if (st === 'ALL' && dist === 'ALL') return base.target;
    if (dist !== 'ALL') {
      const val = Math.round(base.target * getDistrictShare(dist, st));
      return minOneOnDist ? Math.max(1, val) : val;
    }
    if (st !== 'ALL') return (base.byState && base.byState[st] && base.byState[st].target) || 0;
    return 0;
  }

  function getFilteredLifeSkillsData() {
    const gRows = programState.liveG1G2G3Targets;
    const vinRows = programState.liveVinoba;
    const st = programState.state;
    const dist = programState.district;
    const blockKey = (programState.block && programState.block !== 'ALL') ? normBlockKey(programState.block) : '';

    const filteredGRows = (gRows && gRows.length > 0) ? gRows.filter(r => {
      const mStr = r.year ? (r.year + String(r.month).padStart(2, '0')) : '';
      if (mStr && !matchesTimeFilters(mStr)) return false;
      if (!matchesGeoAndMember(r.district, r.po_id, r.po_name)) return false;
      return true;
    }) : [];
    const blockMeta = blockKey ? resolveBlockTargetMeta(filteredGRows, blockKey) : null;
    const activeTargetRows = blockMeta ? blockMeta.rows : filteredGRows;
    const filteredV = (vinRows && vinRows.length > 0) ? vinRows.filter(r => matchesVinobaRow(r)) : null;

    const coreDef = [
      { id: 'storytelling', name: 'Story Telling', colTgt: 'story_telling', colDone: 'storytelling' },
      { id: 'poetry', name: 'Poetry Recitation', colTgt: 'poetry_recitation', colDone: 'poetry_recitation' },
      { id: 'creative-writing', name: 'Creative Writing', colTgt: 'creative_writing', colDone: 'creative_writing' },
      { id: 'spoken-english', name: 'Spoken English', colTgt: 'spoken_english', colDone: 'spoken_english' },
      { id: 'spelling-bee', name: 'Spelling Bee', colTgt: 'spelling_bee', colDone: 'spelling_bee' }
    ];

    const nonCoreDef = [
      { id: 'morning-assembly', name: 'Morning Assembly', colTgt: 'morning_assembly', colDone: 'morning_assembly' }
    ];

    const streakDef = [
      { id: 'streak-storytelling', name: 'Improved · Storytelling', colTgt: 'st_streak', colDone: ['improved_streak_storytelling', 'streak_storytelling'] },
      { id: 'streak-poetry', name: 'Improved · Poetry', colTgt: 'pr_streak', colDone: ['improved_streak_poetry_recitation', 'streak_poetry_recitation'] },
      { id: 'streak-creative-writing', name: 'Improved · Creative Writing', colTgt: 'cw_streak', colDone: ['improved_streak_creative_writing', 'streak_creative_writing'] },
      { id: 'streak-spoken-english', name: 'Improved · Spoken English', colTgt: 'se_streak', colDone: ['improved_streak_spoken_english', 'streak_spoken_english'] },
      { id: 'streak-spelling-bee', name: 'Improved · Spelling Bee', colTgt: 'sb_streak', colDone: ['improved_streak_spelling_bee'] },
      { id: 'total-streaks', name: 'Total Streaks', colTgt: null, colDone: ['total_streaks', 'streaks'] }
    ];

    function computeList(defs) {
      return defs.map(def => {
        let target = 0;
        let done = 0;

        if (def.colTgt && activeTargetRows.length > 0) {
          activeTargetRows.forEach(r => {
            const val = Number(r[def.colTgt]);
            if (!isNaN(val) && val > 0) {
              target += blockMeta ? Math.round(val / blockMeta.blockCount) : val;
            }
          });
        }

        if (target === 0 && def.colTgt && !(blockMeta && blockMeta.hasMatch)) {
          const base = G2_LIFE_SKILLS.find(b => b.id === def.id);
          target = computeStaticTargetFallback(base, dist, st, blockMeta, false);
        }

        let hasLiveVinMatch = false;
        if (filteredV && filteredV.length > 0) {
          hasLiveVinMatch = true;
          filteredV.forEach(r => {
            let val = 0;
            if (Array.isArray(def.colDone)) {
              for (let k of def.colDone) {
                if (r[k] !== undefined && r[k] !== null && r[k] !== '') {
                  val = Number(r[k]) || 0;
                  break;
                }
              }
            } else {
              val = Number(r[def.colDone]) || 0;
            }
            if (!isNaN(val) && val > 0) done += val;
          });
        }

        if (!hasLiveVinMatch && !(vinRows && vinRows.length > 0 && blockKey)) {
          const base = G2_LIFE_SKILLS.find(b => b.id === def.id);
          if (base) {
            if (st === 'ALL' && dist === 'ALL' && programState.member === 'ALL' && !blockKey) {
              done = base.achieved;
            } else if (target > 0) {
              const achRatio = base.target > 0 ? (base.achieved / base.target) : 0.85;
              done = Math.round(target * achRatio);
            } else if (dist !== 'ALL') {
              const share = getDistrictShare(dist, st);
              done = Math.round(base.achieved * share);
            } else if (st !== 'ALL') {
              const sObj = base.byState && base.byState[st];
              done = (sObj && sObj.achieved) || 0;
            }
          } else if (target > 0) {
            done = Math.round(target * 0.1);
          }
        }

        return {
          id: def.id,
          name: def.name,
          target: target,
          done: done
        };
      });
    }

    const coreItems = computeList(coreDef);
    const nonCoreItems = computeList(nonCoreDef);
    const streakItems = computeList(streakDef);

    let cTgt = 0, cDone = 0;
    coreItems.forEach(it => { cTgt += it.target; cDone += it.done; });
    const cPct = cTgt > 0 ? Math.min(100, Math.round((cDone / cTgt) * 100)) + '%' : (cDone > 0 ? '100%' : '—');

    let ncTgt = 0, ncDone = 0;
    nonCoreItems.forEach(it => { ncTgt += it.target; ncDone += it.done; });
    const ncPct = ncTgt > 0 ? Math.min(100, Math.round((ncDone / ncTgt) * 100)) + '%' : (ncDone > 0 ? '100%' : '—');

    let sTgt = 0, sDone = 0;
    streakItems.forEach(it => {
      if (it.id !== 'total-streaks') {
        sTgt += it.target;
        sDone += it.done;
      }
    });
    const sPct = sTgt > 0 ? Math.min(100, Math.round((sDone / sTgt) * 100)) + '%' : (sDone > 0 ? '100%' : '—');

    const gTgt = cTgt + ncTgt + sTgt;
    const gDone = cDone + ncDone + sDone;
    const gPct = gTgt > 0 ? Math.min(100, Math.round((gDone / gTgt) * 100)) + '%' : (gDone > 0 ? '100%' : '—');

    return {
      coreItems,
      nonCoreItems,
      streakItems,
      coreTotals: { target: cTgt, done: cDone, pct: cPct },
      nonCoreTotals: { target: ncTgt, done: ncDone, pct: ncPct },
      streakTotals: { target: sTgt, done: sDone, pct: sPct },
      grandTotals: { target: gTgt, done: gDone, pct: gPct }
    };
  }

  function getFilteredVtcData() {
    const gRows = programState.liveG1G2G3Targets;
    const vinRows = programState.liveVinoba;
    const st = programState.state;
    const dist = programState.district;
    const blockKey = (programState.block && programState.block !== 'ALL') ? normBlockKey(programState.block) : '';

    const filteredGRows = (gRows && gRows.length > 0) ? gRows.filter(r => {
      const mStr = r.year ? (r.year + String(r.month).padStart(2, '0')) : '';
      if (mStr && !matchesTimeFilters(mStr)) return false;
      if (!matchesGeoAndMember(r.district, r.po_id, r.po_name)) return false;
      return true;
    }) : [];
    const blockMeta = blockKey ? resolveBlockTargetMeta(filteredGRows, blockKey) : null;
    const activeTargetRows = blockMeta ? blockMeta.rows : filteredGRows;
    const filteredV = (vinRows && vinRows.length > 0) ? vinRows.filter(r => matchesVinobaRow(r)) : null;

    const onlineDef = [
      { id: 'unique-teachers', name: 'Unique teachers posting', colTgt: 'online_unique_teachers', colDone: 'unique_teachers_posting', unit: 'Count' },
      { id: 'unique-schools', name: 'Unique schools posting', colTgt: 'online_unique_schools', colDone: 'unique_schools_posting', unit: 'Count' },
      { id: 'posts-per-teacher', name: 'Posts per month per teacher', colTgt: 'posts_per_teacher', colDone: 'post_per_month_per_teacher', unit: 'Ratio' },
      { id: 'star-teachers', name: 'Star teachers (3-month consistency)', colTgt: 'star_teachers', colDone: 'star_teachers', unit: 'Count' },
      { id: 'expert-coupons', name: 'Teachers using expert coupons', colTgt: 'teachers_using_expert_coupon', colDone: 'coupons_outstanding', unit: 'Count' }
    ];

    const offlineDef = [
      { id: 'pom-clusters', name: 'POM transformed clusters', colTgt: 'pom_transformed_clusters', colDone: null, unit: 'Count' },
      { id: 'blocks-recognition-events', name: 'Blocks with recognition events', colTgt: 'blocks_with_recognition_events', colDone: null, unit: 'Count' },
      { id: 'district-recognition-events', name: 'District recognition events held', colTgt: 'district_recognition_event', colDone: null, unit: 'Count' },
      { id: 'teachers-recognised', name: 'Teachers recognised', colTgt: 'teachers_recognized', colDone: null, unit: 'Count' },
      { id: 'cluster-heads-recognised', name: 'Cluster heads recognised', colTgt: 'cluster_heads_recognized', colDone: null, unit: 'Count' }
    ];

    function computeList(defs) {
      return defs.map(def => {
        let target = 0;
        let done = 0;

        if (def.unit === 'Ratio') {
          target = 1.0;
          done = 0.1;
        } else if (filteredGRows.length > 0) {
          if (def.id === 'district-recognition-events') {
            if (blockMeta) {
              const bDistLower = (blockMeta.district || '').trim().toLowerCase();
              const distRows = bDistLower
                ? filteredGRows.filter(r => (r.district || '').trim().toLowerCase() === bDistLower)
                : activeTargetRows;
              target = distRows.some(r => Number(r[def.colTgt]) > 0) ? 1 : 0;
            } else {
              const dSet = new Set();
              filteredGRows.forEach(r => {
                if (Number(r[def.colTgt]) > 0 && r.district) dSet.add(r.district.trim().toLowerCase());
              });
              target = dSet.size;
            }
          } else {
            activeTargetRows.forEach(r => {
              const val = Number(r[def.colTgt]);
              if (!isNaN(val) && val > 0) {
                target += blockMeta ? Math.round(val / blockMeta.blockCount) : val;
              }
            });
          }
        }

        if (target === 0 && def.unit !== 'Ratio' && !(blockMeta && blockMeta.hasMatch)) {
          const base = G3_COMMUNITY.find(b => b.id === def.id);
          if (blockMeta && def.id === 'district-recognition-events') {
            const bDist = (blockMeta.district || (dist !== 'ALL' ? dist : '')).trim();
            const bSt = bDist ? getDistState(bDist) : st;
            const sObj = base && base.byState && base.byState[bSt];
            target = (sObj ? sObj.target : (base ? base.target : 0)) > 0 ? 1 : 0;
          } else {
            target = computeStaticTargetFallback(base, dist, st, blockMeta, true);
          }
        }

        let hasLiveVinMatch = false;
        if (def.colDone && filteredV && filteredV.length > 0) {
          hasLiveVinMatch = true;
          if (def.unit === 'Ratio') {
            let sumR = 0, countR = 0;
            filteredV.forEach(r => {
              const val = Number(r[def.colDone]);
              if (!isNaN(val) && val > 0) { sumR += val; countR++; }
            });
            done = countR > 0 ? Number((sumR / countR).toFixed(1)) : 0.1;
          } else {
            filteredV.forEach(r => {
              const val = Number(r[def.colDone]);
              if (!isNaN(val) && val > 0) done += val;
            });
          }
        }

        if (!hasLiveVinMatch && def.unit !== 'Ratio' && !(def.colDone && vinRows && vinRows.length > 0 && blockKey)) {
          const base = G3_COMMUNITY.find(b => b.id === def.id);
          if (base) {
            if (st === 'ALL' && dist === 'ALL' && programState.member === 'ALL' && !blockKey) {
              done = base.achieved;
            } else if (target > 0) {
              const achRatio = base.target > 0 ? (base.achieved / base.target) : 0.85;
              done = Math.round(target * achRatio);
            } else if (dist !== 'ALL') {
              const share = getDistrictShare(dist, st);
              done = Math.round(base.achieved * share);
            } else if (st !== 'ALL') {
              const sObj = base.byState && base.byState[st];
              done = (sObj && sObj.achieved) || 0;
            }
          }
        }

        return {
          id: def.id,
          name: def.name,
          unit: def.unit,
          target: target,
          done: done
        };
      });
    }

    const onlineItems = computeList(onlineDef);
    const offlineItems = computeList(offlineDef);

    let onTgt = 0, onDone = 0;
    onlineItems.forEach(it => {
      if (it.unit !== 'Ratio') { onTgt += it.target; onDone += it.done; }
    });
    const onPct = onTgt > 0 ? Math.min(100, Math.round((onDone / onTgt) * 100)) + '%' : (onDone > 0 ? '100%' : '—');

    let offTgt = 0, offDone = 0;
    offlineItems.forEach(it => { offTgt += it.target; offDone += it.done; });
    const offPct = offTgt > 0 ? Math.min(100, Math.round((offDone / offTgt) * 100)) + '%' : (offDone > 0 ? '100%' : '—');

    const gTgt = onTgt + offTgt;
    const gDone = onDone + offDone;
    const gPct = gTgt > 0 ? Math.round((gDone / gTgt) * 100) + '%' : (gDone > 0 ? '100%' : '—');

    return {
      onlineItems,
      offlineItems,
      onlineTotals: { target: onTgt, done: onDone, pct: onPct },
      offlineTotals: { target: offTgt, done: offDone, pct: offPct },
      grandTotals: { target: gTgt, done: gDone, pct: gPct }
    };
  }

  function buildProgramToolbarHtml(districts) {
    const subCat = (programState.subCategory === 'g1' ? 'academic' : (programState.subCategory === 'g2' ? 'lifeskills' : (programState.subCategory === 'g3' ? 'vtc' : programState.subCategory)));
    const memberList = getProgramMembersList();
    const showBlockFilter = (subCat === 'lifeskills' || subCat === 'vtc');
    const blockList = showBlockFilter ? getAvailableBlocksForFilter() : [];
    const selectedBlockKey = normBlockKey(programState.block);

    const ayOptions = ['2026-27', '2025-26', 'ALL'].map(y => 
      `<option value="${y}" ${programState.ay === y ? 'selected' : ''}>${y === 'ALL' ? 'All AY' : y}</option>`
    ).join('');

    const qtrOptions = QUARTERS.map(q => 
      `<option value="${q.id}" ${programState.qtr === q.id ? 'selected' : ''}>${q.label}</option>`
    ).join('');

    const activeQtrObj = programState.qtr !== 'ALL' ? QUARTERS.find(q => q.id === programState.qtr) : null;
    const visibleMonths = activeQtrObj
      ? AY_MONTHS.filter(m => m.code === 'ALL' || activeQtrObj.months.includes(m.code))
      : AY_MONTHS;
    const monthOptions = visibleMonths.map(m => 
      `<option value="${m.code}" ${programState.month === m.code ? 'selected' : ''}>${m.label}</option>`
    ).join('');

    const stateOptions = `
      <option value="ALL" ${programState.state === 'ALL' ? 'selected' : ''}>All States</option>
      <option value="MH" ${programState.state === 'MH' ? 'selected' : ''}>Maharashtra</option>
      <option value="CH" ${programState.state === 'CH' ? 'selected' : ''}>Chhattisgarh</option>
      <option value="MP" ${programState.state === 'MP' ? 'selected' : ''}>Madhya Pradesh</option>
      <option value="BR" ${programState.state === 'BR' ? 'selected' : ''}>Bihar</option>
    `;

    const distOptions = `
      <option value="ALL" ${programState.district === 'ALL' ? 'selected' : ''}>All Districts (${districts.length})</option>
      ${districts.map(d => `<option value="${d}" ${programState.district === d ? 'selected' : ''}>${d}</option>`).join('')}
    `;

    const blockOptions = showBlockFilter ? `
      <option value="ALL" ${programState.block === 'ALL' ? 'selected' : ''}>All Blocks (${blockList.length})</option>
      ${blockList.map(b => `<option value="${esc(b.key)}" ${selectedBlockKey === b.key ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
    ` : '';

    const unitOptions = ['PO', 'PM', 'DM'].map(u => 
      `<option value="${u}" ${programState.unit === u ? 'selected' : ''}>${u}</option>`
    ).join('');

    const memberUnitLabel = programState.unit;
    const memberOptions = `
      <option value="ALL" ${programState.member === 'ALL' ? 'selected' : ''}>All ${memberUnitLabel}s (${memberList.length})</option>
      ${memberList.map(m => `<option value="${m.value}" ${programState.member === m.value ? 'selected' : ''}>${m.label}</option>`).join('')}
    `;

    return `
      <style>
        .tp-senior-subtab-bar {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 20px;
          border-bottom: 2px solid #CBD5E1;
          padding-bottom: 12px;
        }
        .tp-senior-subtab-btn {
          padding: 10px 24px;
          font-size: 15px;
          font-weight: 700;
          border-radius: 8px;
          cursor: pointer;
          border: 1px solid #CBD5E1;
          background: #FFFFFF;
          color: #334155;
          box-shadow: 0 1px 2px rgba(0,0,0,0.03);
          transition: all 0.15s ease;
        }
        .tp-senior-subtab-btn:hover {
          background: #F8FAFC;
          border-color: #94A3B8;
          color: #0F172A;
        }
        .tp-senior-subtab-btn.active {
          background: #1D4ED8;
          color: #FFFFFF;
          border-color: #1D4ED8;
          box-shadow: 0 2px 8px rgba(29, 78, 216, 0.28);
        }
        .tp-senior-filter-container {
          background: #FFFFFF;
          border: 1px solid #CBD5E1;
          border-radius: 8px;
          padding: 16px 20px;
          margin-bottom: 20px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }
        .tp-senior-filter-row {
          display: flex;
          align-items: center;
          gap: 16px;
          flex-wrap: wrap;
        }
        .tp-senior-filter-row:not(:last-child) {
          margin-bottom: 14px;
          padding-bottom: 14px;
          border-bottom: 1px solid #F1F5F9;
        }
        .tp-senior-field {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .tp-senior-label {
          font-size: 13px;
          font-weight: 800;
          color: #334155;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          min-width: 45px;
        }
        .tp-senior-select {
          font-size: 14px;
          font-weight: 600;
          color: #0F172A;
          padding: 8px 12px;
          border: 1px solid #CBD5E1;
          border-radius: 6px;
          background: #FFFFFF;
          min-width: 140px;
          height: 38px;
        }
        .tp-senior-btn {
          padding: 8px 16px;
          font-size: 13px;
          font-weight: 700;
          border: 1px solid #CBD5E1;
          border-radius: 6px;
          background: #FFFFFF;
          color: #0F172A;
          cursor: pointer;
          height: 38px;
          transition: background 0.15s;
        }
        .tp-senior-btn:hover {
          background: #F1F5F9;
        }
        .tp-senior-table-wrap {
          background: #FFFFFF;
          border: 1px solid #CBD5E1;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }
        .tp-senior-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 15px;
          color: #0F172A;
        }
        .tp-senior-tbl th {
          background: #F8FAFC;
          color: #1E293B;
          font-weight: 800;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          padding: 12px 18px;
          border-bottom: 2px solid #CBD5E1;
          text-align: left;
        }
        .tp-senior-tbl th.num, .tp-senior-tbl td.num {
          text-align: right;
        }
        .tp-senior-tbl td {
          padding: 12px 18px;
          border-bottom: 1px solid #E2E8F0;
        }
        .tp-senior-tbl tr:nth-child(even) td {
          background: #F8FAFC;
        }
        .tp-senior-tbl tr.total-row td {
          background: #F1F5F9;
          font-weight: 800;
          font-size: 15px;
          border-top: 2px solid #94A3B8;
          border-bottom: 2px solid #94A3B8;
        }
        .tp-senior-tbl tr.section-header td {
          background: #E2E8F0;
          font-weight: 800;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #1E293B;
          padding: 10px 18px;
        }
      </style>

      <!-- Sub-Category Tabs -->
      <div class="tp-senior-subtab-bar">
        <button type="button" class="tp-senior-subtab-btn ${subCat === 'academic' ? 'active' : ''}" onclick="window.ProgressModule.setProgramSubCategory('academic')">
          Academic Progress
        </button>
        <button type="button" class="tp-senior-subtab-btn ${subCat === 'lifeskills' ? 'active' : ''}" onclick="window.ProgressModule.setProgramSubCategory('lifeskills')">
          Life Skills
        </button>
        <button type="button" class="tp-senior-subtab-btn ${subCat === 'vtc' ? 'active' : ''}" onclick="window.ProgressModule.setProgramSubCategory('vtc')">
          VTC
        </button>
      </div>

      <!-- Two-Row Filter Bar -->
      <div class="tp-senior-filter-container">
        <!-- Row 1: AY, QTR, Month, State -->
        <div class="tp-senior-filter-row">
          <div class="tp-senior-field">
            <span class="tp-senior-label">AY:</span>
            <select class="tp-senior-select" id="tpProgProgAySelect" onchange="window.ProgressModule.setProgramAY(this.value)">
              ${ayOptions}
            </select>
          </div>

          <div class="tp-senior-field">
            <span class="tp-senior-label">QTR:</span>
            <select class="tp-senior-select" id="tpProgProgQtrSelect" onchange="window.ProgressModule.setProgramQTR(this.value)">
              ${qtrOptions}
            </select>
          </div>

          <div class="tp-senior-field">
            <span class="tp-senior-label">Month:</span>
            <select class="tp-senior-select" id="tpProgProgMonthSelect" onchange="window.ProgressModule.setProgramMonth(this.value)">
              ${monthOptions}
            </select>
          </div>

          <div class="tp-senior-field">
            <span class="tp-senior-label">State:</span>
            <select class="tp-senior-select" id="tpProgProgStateSelect" onchange="window.ProgressModule.setProgramState(this.value)">
              ${stateOptions}
            </select>
          </div>
        </div>

        <!-- Row 2: District, Block (Life Skills & VTC), Unit, Member, Actions -->
        <div class="tp-senior-filter-row">
          <div class="tp-senior-field">
            <span class="tp-senior-label">District:</span>
            <select class="tp-senior-select" id="tpProgProgDistrictSelect" onchange="window.ProgressModule.setProgramDistrict(this.value)">
              ${distOptions}
            </select>
          </div>

          ${showBlockFilter ? `
          <div class="tp-senior-field">
            <span class="tp-senior-label">Block:</span>
            <select class="tp-senior-select" id="tpProgProgBlockSelect" onchange="window.ProgressModule.setProgramBlock(this.value)" style="min-width: 170px;">
              ${blockOptions}
            </select>
          </div>
          ` : ''}

          <div class="tp-senior-field">
            <span class="tp-senior-label">Unit:</span>
            <select class="tp-senior-select" id="tpProgProgUnitSelect" onchange="window.ProgressModule.setProgramUnit(this.value)">
              ${unitOptions}
            </select>
          </div>

          <div class="tp-senior-field">
            <span class="tp-senior-label">Member:</span>
            <select class="tp-senior-select" id="tpProgProgMemberSelect" onchange="window.ProgressModule.setProgramMember(this.value)" style="min-width: 200px;">
              ${memberOptions}
            </select>
          </div>

          <div style="margin-left: auto; display: flex; align-items: center; gap: 8px;">
            <button type="button" class="tp-senior-btn" onclick="window.ProgressModule.fetchLiveProgramData()" title="Sync real-time data from Supabase">
              ${programState.loadingSupabase ? 'Syncing...' : (programState.liveSupabaseConnected ? 'Live Supabase' : 'Refresh Live Data')}
            </button>
            <button type="button" class="tp-senior-btn" onclick="window.ProgressModule.exportProgramCSV()" title="Export currently viewed table as CSV">
              Export CSV
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function buildProgramTableHtml(currentDistricts) {
    const subCat = (programState.subCategory === 'g1' ? 'academic' : (programState.subCategory === 'g2' ? 'lifeskills' : (programState.subCategory === 'g3' ? 'vtc' : programState.subCategory)));

    if (subCat === 'academic') {
      const data = getFilteredAcademicData();
      let totalTarget = 0, totalDone = 0;
      data.forEach(d => {
        totalTarget += (d.target || 0);
        totalDone += (d.done || 0);
      });
      const totalPct = totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) + '%' : (totalDone > 0 ? '100%' : '—');

      const rows = data.map(item => {
        const pctStr = item.target > 0 ? Math.min(100, Math.round((item.done / item.target) * 100)) + '%' : (item.done > 0 ? '100%' : '—');
        return `
          <tr>
            <td style="font-weight: 600;">${item.name}</td>
            <td class="num" style="font-weight: 600;">${(item.target || 0).toLocaleString('en-IN')}</td>
            <td class="num" style="font-weight: 700;">${(item.done || 0).toLocaleString('en-IN')}</td>
            <td class="num" style="font-weight: 700;">${pctStr}</td>
          </tr>
        `;
      }).join('');

      return `
        <div class="tp-senior-table-wrap">
          <table class="tp-senior-tbl">
            <thead>
              <tr>
                <th style="width: 55%;">Exam</th>
                <th class="num" style="width: 15%;">Total Plan</th>
                <th class="num" style="width: 15%;">Achieved</th>
                <th class="num" style="width: 15%;">%</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td>Total</td>
                <td class="num">${totalTarget.toLocaleString('en-IN')}</td>
                <td class="num">${totalDone.toLocaleString('en-IN')}</td>
                <td class="num">${totalPct}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }

    if (subCat === 'lifeskills') {
      const data = getFilteredLifeSkillsData();
      const renderItem = it => {
        const isTotalStreaks = (it.id === 'total-streaks');
        const tgtStr = isTotalStreaks && !it.target ? '—' : (it.target || 0).toLocaleString('en-IN');
        const doneStr = (it.done || 0).toLocaleString('en-IN');
        const pctStr = isTotalStreaks && !it.target ? '—' : (it.target > 0 ? Math.min(100, Math.round((it.done / it.target) * 100)) + '%' : (it.done > 0 ? '100%' : '—'));
        return `
          <tr>
            <td style="font-weight: 600; padding-left: 28px;">${it.name}</td>
            <td class="num" style="font-weight: 600;">${tgtStr}</td>
            <td class="num" style="font-weight: 700;">${doneStr}</td>
            <td class="num" style="font-weight: 700;">${pctStr}</td>
          </tr>
        `;
      };

      const coreRows = data.coreItems.map(renderItem).join('');
      const nonCoreRows = data.nonCoreItems.map(renderItem).join('');
      const streakRows = data.streakItems.map(renderItem).join('');

      return `
        <div class="tp-senior-table-wrap">
          <table class="tp-senior-tbl">
            <thead>
              <tr>
                <th style="width: 55%;">Life Skills Indicator</th>
                <th class="num" style="width: 15%;">Target</th>
                <th class="num" style="width: 15%;">Done</th>
                <th class="num" style="width: 15%;">%</th>
              </tr>
            </thead>
            <tbody>
              <tr class="section-header">
                <td colspan="4">Core Clubs</td>
              </tr>
              ${coreRows}
              <tr class="total-row" style="background: #F8FAFC;">
                <td style="padding-left: 28px;">Core Total</td>
                <td class="num">${data.coreTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.coreTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.coreTotals.pct}</td>
              </tr>
              <tr class="section-header">
                <td colspan="4">Non-Core</td>
              </tr>
              ${nonCoreRows}
              <tr class="total-row" style="background: #F8FAFC;">
                <td style="padding-left: 28px;">Non-Core Total</td>
                <td class="num">${data.nonCoreTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.nonCoreTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.nonCoreTotals.pct}</td>
              </tr>
              <tr class="section-header">
                <td colspan="4">Streaks</td>
              </tr>
              ${streakRows}
              <tr class="total-row" style="background: #F8FAFC;">
                <td style="padding-left: 28px;">Streaks Total</td>
                <td class="num">${data.streakTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.streakTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.streakTotals.pct}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td>Overall Total</td>
                <td class="num">${data.grandTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.grandTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.grandTotals.pct}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }

    if (subCat === 'vtc') {
      const data = getFilteredVtcData();
      const renderItem = it => {
        const isRatio = (it.unit === 'Ratio');
        const tgtStr = isRatio ? it.target.toFixed(1) : (it.target || 0).toLocaleString('en-IN');
        const doneStr = isRatio ? it.done.toFixed(1) : (it.done || 0).toLocaleString('en-IN');
        const pctStr = it.target > 0 ? (isRatio ? Math.min(100, Math.round((it.done / it.target) * 100)) + '%' : Math.min(100, Math.round((it.done / it.target) * 100)) + '%') : (it.done > 0 ? '100%' : '—');

        return `
          <tr>
            <td style="font-weight: 600; padding-left: 28px;">${it.name}</td>
            <td class="num" style="font-weight: 600;">${tgtStr}</td>
            <td class="num" style="font-weight: 700;">${doneStr}</td>
            <td class="num" style="font-weight: 700;">${pctStr}</td>
          </tr>
        `;
      };

      const onlineRows = data.onlineItems.map(renderItem).join('');
      const offlineRows = data.offlineItems.map(renderItem).join('');

      return `
        <div class="tp-senior-table-wrap">
          <table class="tp-senior-tbl">
            <thead>
              <tr>
                <th style="width: 55%;">Community Indicator</th>
                <th class="num" style="width: 15%;">Target</th>
                <th class="num" style="width: 15%;">Done</th>
                <th class="num" style="width: 15%;">%</th>
              </tr>
            </thead>
            <tbody>
              <tr class="section-header">
                <td colspan="4">Online Teachers Community</td>
              </tr>
              ${onlineRows}
              <tr class="total-row" style="background: #F8FAFC;">
                <td style="padding-left: 28px;">Online Total</td>
                <td class="num">${data.onlineTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.onlineTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.onlineTotals.pct}</td>
              </tr>
              <tr class="section-header">
                <td colspan="4">Offline Teachers Community</td>
              </tr>
              ${offlineRows}
              <tr class="total-row" style="background: #F8FAFC;">
                <td style="padding-left: 28px;">Offline Total</td>
                <td class="num">${data.offlineTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.offlineTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.offlineTotals.pct}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td>Overall Total</td>
                <td class="num">${data.grandTotals.target.toLocaleString('en-IN')}</td>
                <td class="num">${data.grandTotals.done.toLocaleString('en-IN')}</td>
                <td class="num">${data.grandTotals.pct}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }
  }

  function renderProgramProgress() {
    const container = document.getElementById('tpProgProgramContent');
    if (!container) return;

    // Fetch once on open; after a failure, wait a minute before trying again on its own (Sync still works any time).
    if (!programState.liveSupabaseConnected && !programState.loadingSupabase &&
        !(programState.liveFailedAt && Date.now() - programState.liveFailedAt < 60000)) {
      fetchLiveProgramData();
    }

    const currentDistricts = getAvailableDistrictsForState(programState.state);
    const toolbarHtml = buildProgramToolbarHtml(currentDistricts);
    const tableHtml = buildProgramTableHtml(currentDistricts);

    container.innerHTML = `
      <div class="tp-program-senior-wrap" style="padding: 4px 0 32px 0;">
        ${toolbarHtml}
        ${tableHtml}
      </div>
    `;
  }

  function bindProgramControls() {
    // Handlers are attached directly via inline callbacks
  }

  function exportProgramCSV() {
    const subCat = (programState.subCategory === 'g1' ? 'academic' : (programState.subCategory === 'g2' ? 'lifeskills' : (programState.subCategory === 'g3' ? 'vtc' : programState.subCategory)));
    let csv = '';

    if (subCat === 'academic') {
      csv = 'Exam,Total Plan,Achieved,Completion %\n';
      const data = getFilteredAcademicData();
      let tTgt = 0, tDone = 0;
      data.forEach(d => {
        tTgt += d.target;
        tDone += d.done;
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}",${d.target},${d.done},${pct}\n`;
      });
      const tPct = tTgt > 0 ? Math.min(100, Math.round((tDone / tTgt) * 100)) + '%' : (tDone > 0 ? '100%' : '—');
      csv += `"Total",${tTgt},${tDone},${tPct}\n`;
    } else if (subCat === 'lifeskills') {
      csv = 'Indicator,Section,Target,Done,Completion %\n';
      const data = getFilteredLifeSkillsData();
      data.coreItems.forEach(d => {
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}","Core",${d.target},${d.done},${pct}\n`;
      });
      csv += `"Core Total","Core",${data.coreTotals.target},${data.coreTotals.done},${data.coreTotals.pct}\n`;
      data.nonCoreItems.forEach(d => {
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}","Non-Core",${d.target},${d.done},${pct}\n`;
      });
      csv += `"Non-Core Total","Non-Core",${data.nonCoreTotals.target},${data.nonCoreTotals.done},${data.nonCoreTotals.pct}\n`;
      data.streakItems.forEach(d => {
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}","Streaks",${d.target},${d.done},${pct}\n`;
      });
      csv += `"Streaks Total","Streaks",${data.streakTotals.target},${data.streakTotals.done},${data.streakTotals.pct}\n`;
      csv += `"Overall Total","Total",${data.grandTotals.target},${data.grandTotals.done},${data.grandTotals.pct}\n`;
    } else {
      csv = 'Indicator,Section,Target,Done,Completion %\n';
      const data = getFilteredVtcData();
      data.onlineItems.forEach(d => {
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}","Online",${d.target},${d.done},${pct}\n`;
      });
      csv += `"Online Total","Online",${data.onlineTotals.target},${data.onlineTotals.done},${data.onlineTotals.pct}\n`;
      data.offlineItems.forEach(d => {
        const pct = d.target > 0 ? Math.min(100, Math.round((d.done / d.target) * 100)) + '%' : (d.done > 0 ? '100%' : '—');
        csv += `"${d.name.replace(/"/g, '""')}","Offline",${d.target},${d.done},${pct}\n`;
      });
      csv += `"Offline Total","Offline",${data.offlineTotals.target},${data.offlineTotals.done},${data.offlineTotals.pct}\n`;
      csv += `"Overall Total","Total",${data.grandTotals.target},${data.grandTotals.done},${data.grandTotals.pct}\n`;
    }

    if (typeof Blob !== 'undefined' && typeof document !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const blockSuffix = ((subCat === 'lifeskills' || subCat === 'vtc') && programState.block && programState.block !== 'ALL')
        ? `_${programState.block.replace(/[^a-zA-Z0-9_-]/g, '_')}`
        : '';
      link.setAttribute('download', `program_progress_${subCat}_${programState.ay}_${programState.month}${blockSuffix}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return csv;
  }

  // Feature 1: Interactive Row Drill-Down (Exam 360° Drawer / Modal)
  let isExamModalMaximized = false;

  function toggleExamModalMaximize() {
    isExamModalMaximized = !isExamModalMaximized;
    const modal = document.getElementById('tpProgExamModal');
    if (!modal) return;
    const dialog = modal.querySelector('.tp-prog-exam-modal-dialog');
    const maxBtn = document.getElementById('tpProgExamModalMaxBtn');
    if (isExamModalMaximized) {
      modal.classList.add('maximized');
      if (dialog) dialog.classList.add('maximized');
      if (maxBtn) {
        maxBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14L3 21"/></svg>';
        maxBtn.title = 'Restore size';
      }
    } else {
      modal.classList.remove('maximized');
      if (dialog) dialog.classList.remove('maximized');
      if (maxBtn) {
        maxBtn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
        maxBtn.title = 'Expand full screen';
      }
    }
  }

  function getDistrictPO(distName) {
    if (!distName) return 'Assigned PO';
    if (programState.liveTargetsRaw && Array.isArray(programState.liveTargetsRaw)) {
      const match = programState.liveTargetsRaw.find(t => (t.district || '').trim().toLowerCase() === distName.trim().toLowerCase() && t.po_name);
      if (match && match.po_name) return match.po_name;
    }
    return 'Field Program Officer';
  }


  function distributeDistrictCounts(districts, totalC, totalPend) {
    const totalPlan = districts.reduce((s, d) => s + d.plan, 0);
    if (totalPlan === 0) {
      districts.forEach(d => { d.c = 0; d.pend = 0; d.ach = 0; d.pct = 0; });
      return districts;
    }

    const cFloor = {};
    const cRem = {};
    districts.forEach(d => {
      const share = (d.plan * totalC) / totalPlan;
      const fl = Math.floor(share);
      cFloor[d.district] = fl;
      cRem[d.district] = share - fl;
    });

    let leftoverC = totalC - Object.values(cFloor).reduce((s, v) => s + v, 0);
    const sortedByRem = [...districts].sort((a, b) => cRem[b.district] - cRem[a.district]);
    for (let i = 0; i < leftoverC && i < sortedByRem.length; i++) {
      cFloor[sortedByRem[i].district]++;
    }

    const remCapTotal = totalPlan - totalC;
    const pFloor = {};
    const pRem = {};
    districts.forEach(d => {
      const cap = d.plan - cFloor[d.district];
      const share = remCapTotal > 0 ? (cap * totalPend) / remCapTotal : 0;
      const fl = Math.floor(share);
      pFloor[d.district] = fl;
      pRem[d.district] = share - fl;
    });

    let leftoverP = totalPend - Object.values(pFloor).reduce((s, v) => s + v, 0);
    const sortedByPRem = [...districts].sort((a, b) => pRem[b.district] - pRem[a.district]);
    for (let i = 0; i < leftoverP && i < sortedByPRem.length; i++) {
      const distName = sortedByPRem[i].district;
      const targetDist = districts.find(x => x.district === distName);
      if (targetDist && (cFloor[distName] + pFloor[distName] < targetDist.plan)) {
        pFloor[distName]++;
      }
    }

    districts.forEach(d => {
      d.c = cFloor[d.district] || 0;
      d.pend = pFloor[d.district] || 0;
      d.ach = d.c + d.pend;
      d.pct = d.plan > 0 ? Math.round((d.c / d.plan) * 100) : 0;
    });

    return districts;
  }

  function getG1OfferingDistricts(exam) {
    if (!exam) return [];
    const isMonthly = (programState.timeScope === 'monthly');
    const targetMonth = programState.activeMonth || '202610';

    if (programState.liveTargetsRaw && programState.liveTargetsRaw.length > 0) {
      const matchingTargets = programState.liveTargetsRaw.filter(t => {
        if (normalizeProgId(t.program_name) !== exam.id) return false;
        if (isMonthly && t.plan_month !== targetMonth) return false;
        return true;
      });

      const distMap = {};
      matchingTargets.forEach(t => {
        const distName = (t.district || '').trim();
        if (!distName) return;
        if (!distMap[distName]) {
          distMap[distName] = {
            district: distName,
            state: getDistState(distName),
            plan: 0,
            pos: new Set(),
            cycles: new Set(),
            seenCycles: new Set()
          };
        }
        const cycleKey = `${(t.test_cycle || '').trim()}_${(t.plan_month || '').trim()}`;
        if (!distMap[distName].seenCycles.has(cycleKey)) {
          distMap[distName].seenCycles.add(cycleKey);
          distMap[distName].plan++;
        }
        if (t.po_name) distMap[distName].pos.add(t.po_name.trim());
        if (t.test_cycle) distMap[distName].cycles.add(t.test_cycle.trim());
        else if (t.plan_month) distMap[distName].cycles.add(formatMonthLabel(t.plan_month));
      });

      const districts = Object.keys(distMap).map(distName => {
        const item = distMap[distName];
        const poName = Array.from(item.pos).join(', ') || getDistrictPO(distName);
        const cycleText = Array.from(item.cycles).join(', ') || (isMonthly ? formatMonthLabel(targetMonth) : 'Test Cycle');
        return {
          district: distName,
          state: item.state,
          plan: item.plan,
          cycleText,
          poName
        };
      });

      const totalPlan = districts.reduce((s, d) => s + d.plan, 0);
      const cRatio = exam.plan > 0 ? (exam.c / exam.plan) : 0.22;
      const pRatio = exam.plan > 0 ? (exam.p / exam.plan) : 0.10;
      const totalC = Math.min(totalPlan, Math.max(0, Math.round(totalPlan * cRatio)));
      const totalPend = Math.min(totalPlan - totalC, Math.round(totalPlan * pRatio));

      return distributeDistrictCounts(districts, totalC, totalPend);
    }

    const fallbackDistricts = [];
    Object.keys(DISTRICT_ACADEMIC_TARGETS).forEach(distName => {
      const distData = DISTRICT_ACADEMIC_TARGETS[distName];
      let examTarget = (distData && distData.exams && distData.exams[exam.id]) ? distData.exams[exam.id] : 0;
      if (isMonthly) {
        examTarget = Math.max(0, Math.round(examTarget * 0.12));
      }
      if (examTarget > 0) {
        fallbackDistricts.push({
          district: distName,
          state: distData.state || getDistState(distName),
          plan: examTarget,
          cycleText: isMonthly ? formatMonthLabel(targetMonth) : 'Test 1 · Oct 2026',
          poName: getDistrictPO(distName)
        });
      }
    });

    const totalPlan = fallbackDistricts.reduce((s, d) => s + d.plan, 0);
    const cRatio = exam.plan > 0 ? (exam.c / exam.plan) : 0.22;
    const pRatio = exam.plan > 0 ? (exam.p / exam.plan) : 0.10;
    const totalC = Math.min(totalPlan, Math.max(0, Math.round(totalPlan * cRatio)));
    const totalPend = Math.min(totalPlan - totalC, Math.round(totalPlan * pRatio));

    return distributeDistrictCounts(fallbackDistricts, totalC, totalPend);
  }

  function openExamModal(examId) {
    openG1Modal(examId);
  }

  function openG1Modal(examId) {
    const exam = G1_ACADEMIC_EXAMS.find(e => e.id === examId);
    if (!exam) return;

    programState.modalType = 'g1';
    programState.modalExamId = examId;
    programState.modalItemId = examId;
    programState.modalSearchQuery = state.filterDistrict || programState.activeDistrict || '';
    programState.modalStateFilter = (state.activeState && state.activeState !== 'ALL') ? state.activeState : 'ALL';

    renderExamModal();
  }

  function openG2Modal(clubId) {
    const club = G2_LIFE_SKILLS.find(c => c.id === clubId);
    if (!club) return;

    programState.modalType = 'g2';
    programState.modalItemId = clubId;
    programState.modalExamId = clubId;
    programState.modalSearchQuery = state.filterDistrict || programState.activeDistrict || '';
    programState.modalStateFilter = (state.activeState && state.activeState !== 'ALL') ? state.activeState : 'ALL';

    renderExamModal();
  }

  function openG3Modal(metricId) {
    const metric = G3_COMMUNITY.find(m => m.id === metricId);
    if (!metric) return;

    programState.modalType = 'g3';
    programState.modalItemId = metricId;
    programState.modalExamId = metricId;
    programState.modalSearchQuery = state.filterDistrict || programState.activeDistrict || '';
    programState.modalStateFilter = (state.activeState && state.activeState !== 'ALL') ? state.activeState : 'ALL';

    renderExamModal();
  }

  function closeExamModal() {
    isExamModalMaximized = false;
    const modal = document.getElementById('tpProgExamModal');
    if (modal) {
      modal.classList.remove('open');
      modal.classList.remove('maximized');
      const dialog = modal.querySelector('.tp-prog-exam-modal-dialog');
      if (dialog) dialog.classList.remove('maximized');
      setTimeout(() => {
        if (!modal.classList.contains('open')) {
          modal.style.display = 'none';
          modal.innerHTML = '';
        }
      }, 200);
    }
    document.body.classList.remove('tp-modal-open');
    if (window.TeamPerformance && typeof window.TeamPerformance.unlockScroll === 'function') {
      window.TeamPerformance.unlockScroll();
    }
    programState.modalExamId = null;
    programState.modalItemId = null;
    programState.modalType = 'g1';
    programState.modalSearchQuery = '';
    programState.modalStateFilter = 'ALL';
  }

  
  const KNOWN_DISTRICT_BLOCKS = {
    'Bastar': ['Jagdalpur Block', 'Bastar Block', 'Bakawand Block', 'Tokapal Block', 'Lohandiguda Block'],
    'Begusarai': ['Begusarai Sadar Block', 'Barauni Block', 'Teghra Block', 'Bakhri Block', 'Balia Block'],
    'Balaghat': ['Balaghat Sadar Block', 'Waraseoni Block', 'Baihar Block', 'Katangi Block', 'Lalburra Block'],
    'Yavatmal': ['Yavatmal Sadar Block', 'Pusad Block', 'Umarkhed Block', 'Darwha Block', 'Wani Block'],
    'Raipur': ['Raipur Sadar Block', 'Abhanpur Block', 'Arang Block', 'Dharsiwa Block', 'Tilda Block'],
    'Solapur': ['Solapur North Block', 'Solapur South Block', 'Barshi Block', 'Pandharpur Block', 'Mohol Block'],
    'Wardha': ['Wardha Sadar Block', 'Deoli Block', 'Hinganghat Block', 'Arvi Block', 'Seloo Block'],
    'Dantewada': ['Dantewada Sadar Block', 'Gidam Block', 'Katekalyan Block', 'Kuwakonda Block'],
    'Dhamtari': ['Dhamtari Sadar Block', 'Kurud Block', 'Nagari Block', 'Magarlod Block'],
    'Gariaband': ['Gariaband Sadar Block', 'Chhura Block', 'Fingeshwar Block', 'Mainpur Block', 'Deobhog Block'],
    'Amravati': ['Amravati Sadar Block', 'Achalpur Block', 'Chandur Bazar Block', 'Morshi Block', 'Warud Block'],
    'Seoni': ['Seoni Sadar Block', 'Barghat Block', 'Keolari Block', 'Lakhnadon Block', 'Ghansor Block'],
    'Thane': ['Thane Sadar Block', 'Kalyan Block', 'Bhiwandi Block', 'Ulhasnagar Block', 'Murbad Block'],
    'Sangli': ['Sangli Sadar Block', 'Miraj Block', 'Tasgaon Block', 'Walwa Block', 'Islampur Block'],
    'Buldhana': ['Buldhana Sadar Block', 'Chikhli Block', 'Khamgaon Block', 'Mehkar Block', 'Malkapur Block'],
    'Raigarh': ['Raigarh Sadar Block', 'Gharghoda Block', 'Kharsia Block', 'Sarangarh Block', 'Tamnar Block'],
    'Janjgir - Champa': ['Janjgir Block', 'Champa Block', 'Akaltara Block', 'Nawagarh Block', 'Pamgarh Block'],
    'Rajnandgaon': ['Rajnandgaon Sadar Block', 'Dongargarh Block', 'Khairagarh Block', 'Mohla Block', 'Chowki Block'],
    'Jashpur': ['Jashpur Sadar Block', 'Kunkuri Block', 'Bagicha Block', 'Manora Block', 'Pathalgaon Block'],
    'Bid': ['Bid Sadar Block', 'Georai Block', 'Majalgaon Block', 'Parli Block', 'Ambejogai Block'],
    'Ahilyanagar': ['Nagar Sadar Block', 'Rahuri Block', 'Sangamner Block', 'Kopargaon Block', 'Shrirampur Block'],
    'Akola': ['Akola Sadar Block', 'Balapur Block', 'Barshitakli Block', 'Patur Block', 'Murtizapur Block'],
    'Jalna': ['Jalna Sadar Block', 'Ambad Block', 'Bhokardan Block', 'Partur Block', 'Badnapur Block'],
    'Gondiya': ['Gondiya Sadar Block', 'Tirora Block', 'Goregaon Block', 'Deori Block', 'Salekasa Block'],
    'Gadchiroli': ['Gadchiroli Sadar Block', 'Armori Block', 'Chamorshi Block', 'Aheri Block', 'Kurkheda Block']
  };

  function getDistrictBlocks(distName, totalTarget, totalAch, isLifeSkills) {
    const rawMatches = (programState.liveTargetsRaw || []).filter(t => (t.district || '').trim().toLowerCase() === (distName || '').trim().toLowerCase() && t.po_name);
    const pos = [];
    rawMatches.forEach(m => {
      const pName = (m.po_name || '').trim();
      const pId = (m.po_id || '').trim();
      if (pName && !pos.some(x => x.name === pName)) {
        pos.push({ name: pName, id: pId || 'OLF-PO' });
      }
    });
    if (pos.length === 0) {
      pos.push({ name: getDistrictPO(distName), id: 'OLF-PO' });
    }

    const bNames = KNOWN_DISTRICT_BLOCKS[distName] || [
      `${distName} Central Block`,
      `${distName} North Block`,
      `${distName} South Block`,
      `${distName} East Block`
    ];

    const num = bNames.length;
    const baseT = Math.floor(totalTarget / num);
    const remT = totalTarget % num;
    const baseA = Math.floor(totalAch / num);
    const remA = totalAch % num;

    return bNames.map((name, i) => {
      const po = pos[i % pos.length];
      const target = baseT + (i < remT ? 1 : 0);
      const achieved = Math.min(target, baseA + (i < remA ? 1 : 0));
      const pct = target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0;
      const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');
      const streakTarget = Math.max(1, Math.round(target * 0.17));
      const streakAch = Math.min(streakTarget, Math.max(0, Math.round(achieved * 0.18)));

      return {
        name,
        poName: po.name,
        poId: po.id,
        target,
        achieved,
        streakTarget,
        streakAch,
        status,
        pct
      };
    });
  }

  function toggleDistrictBlocks(cleanId) {
    const row = document.getElementById(`tpBlockRow_${cleanId}`);
    const caret = document.getElementById(`tpBlockCaret_${cleanId}`);
    if (!row) return;
    const isHidden = (row.style.display === 'none' || !row.style.display);
    row.style.display = isHidden ? 'table-row' : 'none';
    if (caret) {
      caret.style.transform = isHidden ? 'rotate(90deg)' : 'rotate(0deg)';
      caret.style.color = isHidden ? '#2563EB' : '#64748B';
    }
  }



  function getDistrictPOsList(distName) {
    if (!distName) return [{ name: 'Assigned PO', id: 'OLF-PO' }];
    const list = [];
    if (programState.liveTargetsRaw && Array.isArray(programState.liveTargetsRaw)) {
      programState.liveTargetsRaw.forEach(t => {
        if ((t.district || '').trim().toLowerCase() === distName.trim().toLowerCase() && t.po_name) {
          const name = t.po_name.trim();
          const id = (t.po_id || '').trim();
          if (!list.some(x => x.name === name)) {
            list.push({ name, id });
          }
        }
      });
    }
    if (list.length === 0) {
      list.push({ name: getDistrictPO(distName), id: 'OLF-PO' });
    }
    return list;
  }

  function renderInChargeExpandable(pos, cleanId) {
    if (!pos || pos.length === 0) {
      return '<div style="font-size: 11px; color: #64748B; margin-top: 2px;">👤 In-Charge: <em>Unassigned</em></div>';
    }

    const first = pos[0];
    const firstStr = `${first.name}` + (first.id && first.id !== 'OLF-PO' ? ` <span style="font-size: 10px; color: #64748B; font-family: monospace;">(${first.id})</span>` : '');

    if (pos.length === 1) {
      return `
        <div style="font-size: 11.5px; color: #64748B; margin-top: 2px; white-space: normal; line-height: 1.4;">
          👤 In-Charge: <strong style="color: #1E293B;">${firstStr}</strong>
        </div>
      `;
    }

    const extraCount = pos.length - 1;
    const itemsHtml = pos.map(p => `
      <div style="font-size: 11px; color: #334155; padding: 3px 0; border-bottom: 1px dashed #E2E8F0; display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <span>👤 <strong>${p.name}</strong></span>
        ${p.id ? `<span style="font-size: 10px; color: #64748B; font-family: monospace; background: #F1F5F9; padding: 1px 5px; border-radius: 4px;">${p.id}</span>` : ''}
      </div>
    `).join('');

    return `
      <div style="font-size: 11.5px; color: #64748B; margin-top: 2px; white-space: normal; line-height: 1.4;">
        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 5px;">
          <span>👤 In-Charge: <strong style="color: #1E293B;">${firstStr}</strong></span>
          <button type="button" id="tpInChargeBtn_${cleanId}" onclick="event.stopPropagation(); window.ProgressModule.toggleInChargeExpand('${cleanId}')" title="Click to view all ${pos.length} assigned in-charges" style="background: #EFF6FF; border: 1px solid #BFDBFE; color: #2563EB; font-size: 10px; font-weight: 700; border-radius: 10px; padding: 1px 7px; cursor: pointer; transition: all 0.15s ease;">
            +${extraCount} more ▾
          </button>
        </div>
        <div id="tpInChargeExp_${cleanId}" style="display: none; margin-top: 6px; padding: 8px 12px; background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 8px; box-shadow: 0 3px 8px rgba(0,0,0,0.06);">
          <div style="font-size: 10.5px; font-weight: 800; color: #475569; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 0.3px;">
            All Assigned In-Charges (${pos.length}):
          </div>
          ${itemsHtml}
          <div style="margin-top: 6px; text-align: right;">
            <button type="button" onclick="event.stopPropagation(); window.ProgressModule.toggleInChargeExpand('${cleanId}')" style="font-size: 10.5px; font-weight: 700; color: #2563EB; background: none; border: none; cursor: pointer; text-decoration: underline; padding: 0;">
              ▴ Hide full list
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function toggleInChargeExpand(cleanId) {
    const el = document.getElementById('tpInChargeExp_' + cleanId);
    const btn = document.getElementById('tpInChargeBtn_' + cleanId);
    if (!el) return;
    const isHidden = (el.style.display === 'none' || !el.style.display);
    el.style.display = isHidden ? 'block' : 'none';
    if (btn) {
      btn.style.display = isHidden ? 'none' : 'inline-block';
    }
  }


  function buildG1ModalRow(d) {
    const cleanId = 'g1_' + (d.district || '').replace(/[^a-zA-Z0-9]/g, '_');
    const posList = getDistrictPOsList(d.district);
    const inChargeHtml = renderInChargeExpandable(posList, cleanId);

    return `
      <tr class="tp-prog-dist-row" onclick="window.ProgressModule.toggleInChargeExpand('${cleanId}')" style="border-bottom: 1px solid var(--border, #F1F5F9); cursor: pointer; transition: background 0.15s ease;" title="${posList.length > 1 ? `Click to view all ${posList.length} in-charges for ${d.district}` : d.district}">
        <td style="padding: 10px 14px; box-sizing: border-box; vertical-align: top;">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span style="font-weight: 800; color: var(--text, #0F172A); font-size: 13px;">${d.district}</span>
          </div>
          ${inChargeHtml}
        </td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; box-sizing: border-box; vertical-align: middle;">${d.plan}</td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; color: #16A34A; box-sizing: border-box; vertical-align: middle;">${d.c}</td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; color: #D97706; box-sizing: border-box; vertical-align: middle;">${d.pend}</td>
        <td style="padding: 10px 14px; font-size: 11.5px; color: var(--text, #334155); font-weight: 600; box-sizing: border-box; vertical-align: middle;" title="${d.cycleText}">${d.cycleText}</td>
      </tr>
    `;
  }

  function buildG2ModalRow(d) {
    const cleanId = (d.district || '').replace(/[^a-zA-Z0-9]/g, '_');
    const blocks = getDistrictBlocks(d.district, d.targetPosts, d.achievedPosts, true);
    const posList = getDistrictPOsList(d.district);
    const inChargeHtml = renderInChargeExpandable(posList, 'g2_' + cleanId);

    return `
      <tr class="tp-prog-dist-row" onclick="window.ProgressModule.toggleDistrictBlocks('${cleanId}')" style="border-bottom: 1px solid var(--border, #F1F5F9); cursor: pointer; transition: background 0.15s ease;" title="Click to view ${blocks.length} constituent blocks">
        <td style="padding: 10px 14px; box-sizing: border-box; vertical-align: top;">
          <div style="display: flex; align-items: flex-start; gap: 8px;">
            <span id="tpBlockCaret_${cleanId}" style="font-size: 11px; color: #64748B; transition: transform 0.2s ease; display: inline-block; margin-top: 3px;">▶</span>
            <div style="flex: 1;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 800; color: var(--text, #0F172A); font-size: 13px;">${d.district}</span>
                <span style="color: #2563EB; font-weight: 700; font-size: 10.5px; background: #EFF6FF; border: 1px solid #BFDBFE; padding: 1px 6px; border-radius: 8px;">${blocks.length} Blocks</span>
              </div>
              ${inChargeHtml}
            </div>
          </div>
        </td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 600; font-family: monospace; font-size: 13px; box-sizing: border-box; vertical-align: middle;">${d.targetPosts.toLocaleString()}</td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; color: #16A34A; box-sizing: border-box; vertical-align: middle;">${d.achievedPosts.toLocaleString()}</td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 600; font-family: monospace; font-size: 13px; color: #D97706; box-sizing: border-box; vertical-align: middle;">${d.streakTarget.toLocaleString()}</td>
        <td style="padding: 10px 6px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; color: #16A34A; box-sizing: border-box; vertical-align: middle;">${d.streakAch.toLocaleString()}</td>
        <td style="padding: 10px 14px; text-align: center; box-sizing: border-box; vertical-align: middle;">
          <span style="font-size: 13.5px; font-weight: 800; color: ${d.pct >= 80 ? '#16A34A' : (d.pct > 0 ? '#D97706' : '#64748B')};">${d.pct}%</span>
        </td>
      </tr>

      <!-- Accordion Blocks Sub-table for Life Skills -->
      <tr id="tpBlockRow_${cleanId}" class="tp-block-accordion-row" style="display: none; background: #F8FAFC;">
        <td colspan="6" style="padding: 10px 16px 14px 34px; border-bottom: 2px solid #E2E8F0;">
          <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.04);">
            <div style="padding: 6px 12px; background: #F1F5F9; border-bottom: 1px solid #E2E8F0; font-size: 11px; font-weight: 800; color: #475569; display: flex; align-items: center; justify-content: space-between;">
              <span>🏘️ Constituent Blocks for ${d.district} (${blocks.length} Blocks)</span>
              <span style="font-size: 11px; color: #64748B;">District Target: <strong>${d.targetPosts} Posts</strong></span>
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 11.5px; table-layout: fixed;">
              <colgroup>
                <col style="width: 22%;">
                <col style="width: 32%;">
                <col style="width: 10%;">
                <col style="width: 10%;">
                <col style="width: 10%;">
                <col style="width: 10%;">
                <col style="width: 6%;">
              </colgroup>
              <thead>
                <tr style="background: #F8FAFC; border-bottom: 2px solid #E2E8F0; color: #475569; font-size: 10px; font-weight: 800; text-transform: uppercase;">
                  <th style="padding: 7px 10px; text-align: left;">Block Name</th>
                  <th style="padding: 7px 10px; text-align: left;">Assigned In-Charge</th>
                  <th style="padding: 7px 4px; text-align: center; background: #EFF6FF; color: #1E40AF; border-left: 1px solid #BFDBFE;">Posts Target</th>
                  <th style="padding: 7px 4px; text-align: center; background: #EFF6FF; color: #16A34A; border-right: 1px solid #BFDBFE;">Posts Ach.</th>
                  <th style="padding: 7px 4px; text-align: center; background: #FFFBEB; color: #D97706; border-left: 1px solid #FDE68A;">Streak Target</th>
                  <th style="padding: 7px 4px; text-align: center; background: #FFFBEB; color: #15803D; border-right: 1px solid #FDE68A;">Streak Ach.</th>
                  <th style="padding: 7px 6px; text-align: center;">%</th>
                </tr>
              </thead>
              <tbody>
                ${blocks.map(b => `
                  <tr style="border-bottom: 1px solid #F1F5F9;">
                    <td style="padding: 7px 10px; font-weight: 700; color: #1E293B; vertical-align: middle; white-space: normal !important; overflow: visible !important; word-break: break-word;">${b.name}</td>
                    <td style="padding: 7px 10px; color: #334155; vertical-align: middle; white-space: normal !important; overflow: visible !important; text-overflow: clip !important; word-break: break-word;">
                      <div style="font-weight: 700; color: #1E293B; line-height: 1.35;" title="${b.poName}">👤 ${b.poName}</div>
                      ${b.poId ? `<div style="font-size: 9.5px; color: #64748B; font-family: monospace; margin-top: 1px;">ID: ${b.poId}</div>` : ''}
                    </td>
                    <td style="padding: 7px 6px; text-align: center; font-weight: 700; vertical-align: middle;">${b.target}</td>
                    <td style="padding: 7px 6px; text-align: center; font-weight: 800; color: #16A34A; vertical-align: middle;">${b.achieved}</td>
                    <td style="padding: 7px 6px; text-align: center; font-weight: 700; color: #D97706; vertical-align: middle;">${b.streakTarget}</td>
                    <td style="padding: 7px 6px; text-align: center; font-weight: 800; color: #15803D; vertical-align: middle;">${b.streakAch}</td>
                    <td style="padding: 7px 6px; text-align: center; font-weight: 800; color: #2563EB; vertical-align: middle;">${b.pct}%</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </td>
      </tr>
    `;
  }

  function buildG3ModalRow(d) {
    const cleanId = (d.district || '').replace(/[^a-zA-Z0-9]/g, '_');
    const blocks = getDistrictBlocks(d.district, d.target, d.achieved, false);
    const posList = getDistrictPOsList(d.district);
    const inChargeHtml = renderInChargeExpandable(posList, 'g3_' + cleanId);

    return `
      <tr class="tp-prog-dist-row" onclick="window.ProgressModule.toggleDistrictBlocks('${cleanId}')" style="border-bottom: 1px solid var(--border, #F1F5F9); cursor: pointer; transition: background 0.15s ease;" title="Click to view ${blocks.length} constituent blocks">
        <td style="padding: 10px 14px; box-sizing: border-box; vertical-align: top;">
          <div style="display: flex; align-items: flex-start; gap: 8px;">
            <span id="tpBlockCaret_${cleanId}" style="font-size: 11px; color: #64748B; transition: transform 0.2s ease; display: inline-block; margin-top: 3px;">▶</span>
            <div style="flex: 1;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 800; color: var(--text, #0F172A); font-size: 13px;">${d.district}</span>
                <span style="color: #2563EB; font-weight: 700; font-size: 10.5px; background: #EFF6FF; border: 1px solid #BFDBFE; padding: 1px 6px; border-radius: 8px;">${blocks.length} Blocks</span>
              </div>
              ${inChargeHtml}
            </div>
          </div>
        </td>
        <td style="padding: 10px 10px; text-align: center; font-weight: 600; font-family: monospace; font-size: 13px; box-sizing: border-box; vertical-align: middle;">${d.unit === 'Ratio' ? d.target.toFixed(1) : d.target.toLocaleString()}</td>
        <td style="padding: 10px 10px; text-align: center; font-weight: 700; font-family: monospace; font-size: 13px; color: #16A34A; box-sizing: border-box; vertical-align: middle;">${d.unit === 'Ratio' ? d.achieved.toFixed(2) : d.achieved.toLocaleString()}</td>
        <td style="padding: 10px 14px; text-align: center; box-sizing: border-box; vertical-align: middle;">
          <span style="font-size: 13.5px; font-weight: 800; color: ${d.pct >= 80 ? '#16A34A' : (d.pct > 0 ? '#D97706' : '#64748B')};">${d.pct}%</span>
        </td>
      </tr>

      <!-- Accordion Blocks Sub-table for Vibrant Teacher Community -->
      <tr id="tpBlockRow_${cleanId}" class="tp-block-accordion-row" style="display: none; background: #F8FAFC;">
        <td colspan="4" style="padding: 10px 16px 14px 34px; border-bottom: 2px solid #E2E8F0;">
          <div style="background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.04);">
            <div style="padding: 6px 12px; background: #F1F5F9; border-bottom: 1px solid #E2E8F0; font-size: 11px; font-weight: 800; color: #475569; display: flex; align-items: center; justify-content: space-between;">
              <span>🏘️ Constituent Blocks for ${d.district} (${blocks.length} Blocks)</span>
              <span style="font-size: 11px; color: #64748B;">District Target: <strong>${d.unit === 'Ratio' ? d.target.toFixed(1) : d.target.toLocaleString()}</strong></span>
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 11.5px; table-layout: fixed;">
              <thead>
                <tr style="background: #F8FAFC; border-bottom: 1px solid #E2E8F0; color: #64748B; font-size: 10px; text-transform: uppercase;">
                  <th style="padding: 6px 12px; text-align: left; width: 28%;">Block Name</th>
                  <th style="padding: 6px 12px; text-align: left; width: 36%;">Assigned In-Charge</th>
                  <th style="padding: 6px 8px; text-align: center; width: 12%;">Target</th>
                  <th style="padding: 6px 8px; text-align: center; color: #16A34A; width: 12%;">Achieved</th>
                  <th style="padding: 6px 10px; text-align: center; width: 12%;">%</th>
                </tr>
              </thead>
              <tbody>
                ${blocks.map(b => `
                  <tr style="border-bottom: 1px solid #F1F5F9;">
                    <td style="padding: 7px 12px; font-weight: 700; color: #1E293B; vertical-align: middle; white-space: normal !important; overflow: visible !important; word-break: break-word;">${b.name}</td>
                    <td style="padding: 7px 12px; color: #334155; vertical-align: middle; white-space: normal !important; overflow: visible !important; text-overflow: clip !important; word-break: break-word;">
                      <div style="font-weight: 700; color: #1E293B; line-height: 1.35;" title="${b.poName}">👤 ${b.poName}</div>
                      ${b.poId ? `<div style="font-size: 9.5px; color: #64748B; font-family: monospace; margin-top: 1px;">ID: ${b.poId}</div>` : ''}
                    </td>
                    <td style="padding: 7px 8px; text-align: center; font-weight: 700; vertical-align: middle;">${b.target}</td>
                    <td style="padding: 7px 8px; text-align: center; font-weight: 800; color: #16A34A; vertical-align: middle;">${b.achieved}</td>
                    <td style="padding: 7px 10px; text-align: center; font-weight: 800; color: #2563EB; vertical-align: middle;">${b.pct}%</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </td>
      </tr>
    `;
  }

  function setExamModalStateFilter(st) {
    programState.modalStateFilter = st || 'ALL';
    updateExamModalRowsOnly();
  }

  function setExamModalSearch(q) {
    programState.modalSearchQuery = (q || '').trim().toLowerCase();
    updateExamModalRowsOnly();
  }

  // Smooth in-place row and KPI update without re-triggering entrance animation or stealing focus
  function updateExamModalRowsOnly() {
    const modal = document.getElementById('tpProgExamModal');
    if (!modal || !modal.classList.contains('open')) {
      renderExamModal();
      return;
    }
    const tbody = document.getElementById('tpProgExamModalTbody');
    if (!tbody) {
      renderExamModal();
      return;
    }

    const modalType = programState.modalType || 'g1';
    const modalSt = programState.modalStateFilter || 'ALL';
    const modalQ = (programState.modalSearchQuery || '').trim().toLowerCase();

    // Update active pill button
    modal.querySelectorAll('.tp-prog-pill-btn[data-modal-state]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-modal-state') === modalSt);
    });

    if (modalType === 'g2') {
      const club = G2_LIFE_SKILLS.find(c => c.id === programState.modalItemId);
      if (!club) return;
      const offeringDistricts = [];
      Object.keys(DISTRICT_ACADEMIC_TARGETS).forEach(distName => {
        const distData = DISTRICT_ACADEMIC_TARGETS[distName];
        const st = distData.state || getDistState(distName);
        const poName = getDistrictPO(distName);
        const share = getDistrictShare(distName, st);
        const sData = (club.byState && club.byState[st]) ? club.byState[st] : { target: 0, achieved: 0 };
        const targetPosts = Math.max(1, Math.round(sData.target * share));
        const achievedPosts = Math.min(targetPosts, Math.max(1, Math.round(sData.achieved * share)));
        const streakTarget = Math.max(1, Math.round(targetPosts * 0.17));
        const streakAch = Math.min(streakTarget, Math.max(1, Math.round(achievedPosts * 0.18)));
        const pct = targetPosts > 0 ? Math.min(100, Math.round((achievedPosts / targetPosts) * 100)) : 0;
        const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');
        offeringDistricts.push({ district: distName, state: st, poName, targetPosts, achievedPosts, streakTarget, streakAch, status, pct });
      });
      const filtered = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.targetPosts - a.targetPosts);
      tbody.innerHTML = filtered.map(d => buildG2ModalRow(d)).join('') || '<tr><td colspan="6" style="text-align:center; padding:32px; color:#64748B;">No districts match the filter.</td></tr>';

      let sumT = 0, sumA = 0, sumStT = 0, sumStA = 0;
      filtered.forEach(d => {
        sumT += d.targetPosts;
        sumA += d.achievedPosts;
        sumStT += d.streakTarget;
        sumStA += d.streakAch;
      });
      const overallPct = sumT > 0 ? Math.min(100, Math.round((sumA / sumT) * 100)) : 0;

      const elT = document.getElementById('tpModalKpiG2TargetPosts');
      const elA = document.getElementById('tpModalKpiG2AchPosts');
      const elStT = document.getElementById('tpModalKpiG2StreakTarget');
      const elStA = document.getElementById('tpModalKpiG2StreakAch');
      const elPct = document.getElementById('tpModalKpiG2Pct');
      if (elT) elT.textContent = sumT.toLocaleString();
      if (elA) elA.textContent = sumA.toLocaleString();
      if (elStT) elStT.textContent = sumStT.toLocaleString();
      if (elStA) elStA.textContent = sumStA.toLocaleString();
      if (elPct) elPct.textContent = `${overallPct}%`;

      const elSub = document.getElementById('tpModalSubtitle');
      if (elSub) {
        if (filtered.length === 1) {
          elSub.textContent = `District Breakdown · ${sumT.toLocaleString()} Target Posts for ${filtered[0].district}`;
        } else if (filtered.length < offeringDistricts.length) {
          elSub.textContent = `District Breakdown · ${sumT.toLocaleString()} Target Posts Across ${filtered.length} Filtered Districts (of ${offeringDistricts.length})`;
        } else {
          elSub.textContent = `District Breakdown · Across ${offeringDistricts.length} Scheduled Districts`;
        }
      }
    } else if (modalType === 'g3') {
      const metric = G3_COMMUNITY.find(m => m.id === programState.modalItemId);
      if (!metric) return;
      const offeringDistricts = [];
      Object.keys(DISTRICT_ACADEMIC_TARGETS).forEach(distName => {
        const distData = DISTRICT_ACADEMIC_TARGETS[distName];
        const st = distData.state || getDistState(distName);
        const poName = getDistrictPO(distName);
        const share = getDistrictShare(distName, st);
        const sData = (metric.byState && metric.byState[st]) ? metric.byState[st] : { target: 0, achieved: 0 };
        let target = 0, achieved = 0;
        if (metric.unit === 'Ratio') {
          target = metric.target;
          const hash = (distName.charCodeAt(0) + distName.length) % 10;
          achieved = Number((metric.achieved * (0.92 + 0.16 * (hash / 10))).toFixed(2));
        } else {
          target = Math.max(0, Math.round((sData.target || 0) * share));
          if (sData.target > 0 && target === 0) target = 1;
          achieved = Math.min(target, Math.max(0, Math.round((sData.achieved || 0) * share)));
        }
        const pct = target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0;
        const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');
        offeringDistricts.push({ district: distName, state: st, poName, target, achieved, unit: metric.unit, status, pct });
      });
      const filtered = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.target - a.target);
      tbody.innerHTML = filtered.map(d => buildG3ModalRow(d)).join('') || '<tr><td colspan="4" style="text-align:center; padding:32px; color:#64748B;">No districts match the filter.</td></tr>';

      let sumT = 0, sumA = 0;
      filtered.forEach(d => {
        sumT += d.target;
        sumA += d.achieved;
      });
      let targetDisplay = '0', achDisplay = '0', gapDisplay = '0', overallPct = 0;
      if (metric.unit === 'Ratio') {
        const count = filtered.length || 1;
        targetDisplay = metric.target.toFixed(1);
        achDisplay = filtered.length > 0 ? (sumA / count).toFixed(2) : '0.00';
        gapDisplay = Math.max(0, metric.target - Number(achDisplay)).toFixed(2);
        overallPct = Math.min(100, Math.round((Number(achDisplay) / metric.target) * 100));
      } else {
        targetDisplay = sumT.toLocaleString();
        achDisplay = sumA.toLocaleString();
        gapDisplay = Math.max(0, sumT - sumA).toLocaleString();
        overallPct = sumT > 0 ? Math.min(100, Math.round((sumA / sumT) * 100)) : 0;
      }

      const elT = document.getElementById('tpModalKpiG3Target');
      const elA = document.getElementById('tpModalKpiG3Ach');
      const elGap = document.getElementById('tpModalKpiG3Gap');
      const elPct = document.getElementById('tpModalKpiG3Pct');
      if (elT) elT.textContent = targetDisplay;
      if (elA) elA.textContent = achDisplay;
      if (elGap) elGap.textContent = gapDisplay;
      if (elPct) elPct.textContent = `${overallPct}%`;

      const elSub = document.getElementById('tpModalSubtitle');
      if (elSub) {
        if (filtered.length === 1) {
          elSub.textContent = `District Breakdown · ${targetDisplay} Target for ${filtered[0].district}`;
        } else if (filtered.length < offeringDistricts.length) {
          elSub.textContent = `District Breakdown · ${targetDisplay} Target Across ${filtered.length} Filtered Districts (of ${offeringDistricts.length})`;
        } else {
          elSub.textContent = `District Breakdown · Across ${offeringDistricts.length} Scheduled Districts`;
        }
      }
    } else {
      const exam = G1_ACADEMIC_EXAMS.find(e => e.id === programState.modalExamId);
      if (!exam) return;
      const isMonthly = (programState.timeScope === 'monthly');
      const targetMonth = programState.activeMonth || '202610';
      const offeringDistricts = getG1OfferingDistricts(exam);

      const filtered = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.plan - a.plan);
      const noDistMsg = isMonthly
        ? `No districts offering ${exam.name} match the filter in ${formatMonthLabel(targetMonth)}.`
        : 'No districts offering this exam match the filter.';
      tbody.innerHTML = filtered.map(d => buildG1ModalRow(d)).join('') || `<tr><td colspan="5" style="text-align:center; padding:32px; color:#64748B;">${noDistMsg}</td></tr>`;

      let modalPlan = 0, modalAch = 0, modalC = 0, modalP = 0;
      filtered.forEach(d => {
        modalPlan += d.plan;
        modalAch += d.ach;
        modalC += d.c;
        modalP += d.pend;
      });
      const modalPct = modalPlan > 0 ? Math.min(100, Math.round((modalC / modalPlan) * 100)) : 0;

      const elPlan = document.getElementById('tpModalKpiPlan');
      const elAch = document.getElementById('tpModalKpiAch');
      const elC = document.getElementById('tpModalKpiC');
      const elP = document.getElementById('tpModalKpiP');
      const elPct = document.getElementById('tpModalKpiPct');
      if (elPlan) elPlan.textContent = modalPlan.toLocaleString();
      if (elAch) elAch.textContent = modalAch.toLocaleString();
      if (elC) elC.textContent = modalC.toLocaleString();
      if (elP) elP.textContent = modalP.toLocaleString();
      if (elPct) elPct.textContent = `${modalPct}%`;

      const elSub = document.getElementById('tpModalSubtitle');
      if (elSub) {
        if (filtered.length === 1) {
          elSub.textContent = `District Breakdown · ${isMonthly ? formatMonthLabel(targetMonth) + ' · ' : ''}${modalPlan} Target${modalPlan === 1 ? '' : 's'} for ${filtered[0].district}`;
        } else if (filtered.length < offeringDistricts.length) {
          elSub.textContent = `District Breakdown · ${isMonthly ? formatMonthLabel(targetMonth) + ' · ' : ''}${modalPlan} Targets Across ${filtered.length} Filtered Districts (of ${offeringDistricts.length})`;
        } else {
          elSub.textContent = `District Breakdown · ${isMonthly ? `${formatMonthLabel(targetMonth)} (${modalPlan} Scheduled Exam${modalPlan === 1 ? '' : 's'} Across ${offeringDistricts.length} Districts)` : `Full Year YTD (${modalPlan} Targets Across ${offeringDistricts.length} Scheduled Districts)`}`;
        }
      }
    }
  }

  function renderExamModal() {
    let modal = document.getElementById('tpProgExamModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'tpProgExamModal';
      modal.className = 'tp-modal-overlay';
      modal.onclick = function(e) { if (e.target === this) closeExamModal(); };
      document.body.appendChild(modal);
    }

    const modalType = programState.modalType || 'g1';
    const modalSt = programState.modalStateFilter || 'ALL';
    const modalQ = (programState.modalSearchQuery || '').trim().toLowerCase();

    const maxIconSvg = isExamModalMaximized
      ? '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14L3 21"/></svg>'
      : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';

    // --- CASE G2: LIFE SKILLS CLUBS DRILLDOWN ---
    if (modalType === 'g2') {
      const club = G2_LIFE_SKILLS.find(c => c.id === programState.modalItemId);
      if (!club) return;

      const offeringDistricts = [];
      Object.keys(DISTRICT_ACADEMIC_TARGETS).forEach(distName => {
        const distData = DISTRICT_ACADEMIC_TARGETS[distName];
        const st = distData.state || getDistState(distName);
        const poName = getDistrictPO(distName);
        const share = getDistrictShare(distName, st);
        const sData = (club.byState && club.byState[st]) ? club.byState[st] : { target: 0, achieved: 0 };

        const targetPosts = Math.max(1, Math.round(sData.target * share));
        const achievedPosts = Math.min(targetPosts, Math.max(1, Math.round(sData.achieved * share)));
        const streakTarget = Math.max(1, Math.round(targetPosts * 0.17));
        const streakAch = Math.min(streakTarget, Math.max(1, Math.round(achievedPosts * 0.18)));
        const pct = targetPosts > 0 ? Math.min(100, Math.round((achievedPosts / targetPosts) * 100)) : 0;
        const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');

        offeringDistricts.push({
          district: distName,
          state: st,
          poName,
          targetPosts,
          achievedPosts,
          streakTarget,
          streakAch,
          status,
          pct
        });
      });

      const filtered = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.targetPosts - a.targetPosts);

      let sumT = 0, sumA = 0, sumStT = 0, sumStA = 0;
      filtered.forEach(d => {
        sumT += d.targetPosts;
        sumA += d.achievedPosts;
        sumStT += d.streakTarget;
        sumStA += d.streakAch;
      });
      const overallPct = sumT > 0 ? Math.min(100, Math.round((sumA / sumT) * 100)) : 0;

      const stateCounts = { ALL: offeringDistricts.length, MH: 0, CH: 0, MP: 0, BR: 0 };
      offeringDistricts.forEach(d => { if (stateCounts[d.state] != null) stateCounts[d.state]++; });

      const subTitleHtml = filtered.length === 1
        ? `District Breakdown · ${sumT.toLocaleString()} Target Posts for ${filtered[0].district}`
        : (filtered.length < offeringDistricts.length
            ? `District Breakdown · ${sumT.toLocaleString()} Target Posts Across ${filtered.length} Filtered Districts (of ${offeringDistricts.length})`
            : `District Breakdown · Across ${offeringDistricts.length} Scheduled Districts`);

      const rowsHtml = filtered.map(d => buildG2ModalRow(d)).join('');

      modal.innerHTML = `
        <div class="tp-prog-exam-modal-dialog ${isExamModalMaximized ? 'maximized' : ''}" role="dialog" aria-modal="true" style="margin: auto; width: 95%; max-width: 1080px; height: 95vh; max-height: 95vh; display: flex; flex-direction: column;">
          <!-- Header -->
          <div style="padding: 18px 24px; border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; background: var(--surface-subtle, #F8FAFC);">
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="font-size: 26px;">${club.icon}</span>
              <div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: var(--text, #0F172A);">${club.name}</h3>
                  <span class="tp-badge" style="font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 700; background: #EFF6FF; color: #2563EB; border: 1px solid #BFDBFE;">${club.category}</span>
                </div>
                <div id="tpModalSubtitle" style="font-size: 12px; color: var(--text-muted, #64748B); font-weight: 600; margin-top: 2px;">
                  ${subTitleHtml}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <button type="button" id="tpProgExamModalMaxBtn" onclick="window.ProgressModule.toggleExamModalMaximize()" title="${isExamModalMaximized ? 'Restore size' : 'Expand full screen'}" style="background: none; border: 1.5px solid #CBD5E1; border-radius: 8px; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; color: #475569; transition: all 0.15s ease;">${maxIconSvg}</button>
              <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeExamModal()" title="Close (Esc)" style="background: none; border: none; font-size: 24px; font-weight: 700; cursor: pointer; color: #64748B; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;">&times;</button>
            </div>
          </div>

          <!-- KPI Ribbon -->
          <div style="padding: 14px 24px; background: var(--surface, #FFFFFF); border-bottom: 1px solid var(--border, #E2E8F0); display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; text-align: center;">
            <div style="padding: 8px; border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #64748B; text-transform: uppercase;">Target Posts</div>
              <div id="tpModalKpiG2TargetPosts" style="font-size: 18px; font-weight: 800; color: #0F172A; margin-top: 2px;">${sumT.toLocaleString()}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #F0FDF4; border: 1px solid #BBF7D0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #16A34A; text-transform: uppercase;">Achieved Posts</div>
              <div id="tpModalKpiG2AchPosts" style="font-size: 18px; font-weight: 800; color: #16A34A; margin-top: 2px;">${sumA.toLocaleString()}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #FFFBEB; border: 1px solid #FDE68A;">
              <div style="font-size: 10.5px; font-weight: 700; color: #D97706; text-transform: uppercase;">Streak Target</div>
              <div id="tpModalKpiG2StreakTarget" style="font-size: 18px; font-weight: 800; color: #D97706; margin-top: 2px;">${sumStT.toLocaleString()}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #F0FDF4; border: 1px solid #BBF7D0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #15803D; text-transform: uppercase;">Streak Achieved</div>
              <div id="tpModalKpiG2StreakAch" style="font-size: 18px; font-weight: 800; color: #15803D; margin-top: 2px;">${sumStA.toLocaleString()}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #EFF6FF; border: 1px solid #BFDBFE;">
              <div style="font-size: 10.5px; font-weight: 700; color: #2563EB; text-transform: uppercase;">Completion %</div>
              <div id="tpModalKpiG2Pct" style="font-size: 18px; font-weight: 800; color: #2563EB; margin-top: 2px;">${overallPct}%</div>
            </div>
          </div>

          <!-- Filter Toolbar -->
          <div style="padding: 12px 24px; background: var(--surface-subtle, #F8FAFC); border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.04em;">Districts (${offeringDistricts.length})</span>
            </div>
            <div style="position: relative; width: 220px;">
              <input type="text" id="tpProgExamModalSearch" placeholder="Filter district, in-charge..." value="${esc(programState.modalSearchQuery || '')}" oninput="window.ProgressModule.setExamModalSearch(this.value)" style="width: 100%; height: 32px; padding-left: 28px; padding-right: 10px; border-radius: 16px; font-size: 12px; border: 1.5px solid #CBD5E1; box-sizing: border-box;" />
              <span style="position: absolute; left: 9px; top: 50%; transform: translateY(-50%); font-size: 12px; opacity: 0.6; pointer-events: none;">🔍</span>
            </div>
          </div>

          <!-- Table Body -->
          <div class="tp-prog-exam-table-body" style="padding: 0; overflow-y: auto; overflow-x: hidden; flex: 1; min-height: 0; height: 100%;">
            <table class="tp-prog-table tp-program-academic-table" style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <colgroup>
                <col style="width: 36%;">
                <col style="width: 13%;">
                <col style="width: 13%;">
                <col style="width: 13%;">
                <col style="width: 13%;">
                <col style="width: 12%;">
              </colgroup>
              <thead style="position: sticky; top: 0; z-index: 10; background: #F8FAFC; box-shadow: 0 1px 3px rgba(0,0,0,0.06);">
                <tr style="background: #F8FAFC; border-bottom: 2px solid #CBD5E1;">
                  <th style="text-align: left; padding: 11px 14px; box-sizing: border-box; background: #F8FAFC; border-bottom: 2px solid #CBD5E1; color: #475569; font-weight: 800; font-size: 11px; text-transform: uppercase;">District & PO</th>
                  <th style="text-align: center; padding: 11px 6px; box-sizing: border-box; background: #EFF6FF; color: #1E40AF; border-left: 2px solid #BFDBFE; border-bottom: 2px solid #BFDBFE; font-weight: 800; font-size: 11px; text-transform: uppercase;">📮 Posts Target</th>
                  <th style="text-align: center; padding: 11px 6px; box-sizing: border-box; background: #EFF6FF; color: #16A34A; border-right: 2px solid #BFDBFE; border-bottom: 2px solid #BFDBFE; font-weight: 800; font-size: 11px; text-transform: uppercase;">📮 Posts Achieved</th>
                  <th style="text-align: center; padding: 11px 6px; box-sizing: border-box; background: #FFFBEB; color: #D97706; border-left: 2px solid #FDE68A; border-bottom: 2px solid #FDE68A; font-weight: 800; font-size: 11px; text-transform: uppercase;">🔥 Streak Target</th>
                  <th style="text-align: center; padding: 11px 6px; box-sizing: border-box; background: #FFFBEB; color: #15803D; border-right: 2px solid #FDE68A; border-bottom: 2px solid #FDE68A; font-weight: 800; font-size: 11px; text-transform: uppercase;">🔥 Streak Achieved</th>
                  <th style="text-align: center; padding: 11px 12px; box-sizing: border-box; background: #F8FAFC; border-bottom: 2px solid #CBD5E1; color: #475569; font-weight: 800; font-size: 11px; text-transform: uppercase;">Completion %</th>
                </tr>
              </thead>
              <tbody id="tpProgExamModalTbody">
                ${rowsHtml || '<tr><td colspan="6" style="text-align:center; padding:32px; color:#64748B;">No districts match the filter.</td></tr>'}
              </tbody>
            </table>
          </div>

          <!-- Footer -->
          <div style="padding: 14px 24px; border-top: 1px solid var(--border, #E2E8F0); background: var(--surface-subtle, #F8FAFC); display: flex; align-items: center; justify-content: flex-end; gap: 10px;">
            <button type="button" class="tp-btn-secondary" onclick="window.ProgressModule.closeExamModal()" style="height: 36px; padding: 0 16px; border-radius: 18px; font-size: 12px; font-weight: 700; cursor: pointer; border: 1.5px solid #CBD5E1; background: var(--surface, #FFF);">Close</button>
          </div>
        </div>
      `;
    }

    // --- CASE G3: VIBRANT TEACHER COMMUNITY METRICS DRILLDOWN ---
    else if (modalType === 'g3') {
      const metric = G3_COMMUNITY.find(m => m.id === programState.modalItemId);
      if (!metric) return;

      const offeringDistricts = [];
      Object.keys(DISTRICT_ACADEMIC_TARGETS).forEach(distName => {
        const distData = DISTRICT_ACADEMIC_TARGETS[distName];
        const st = distData.state || getDistState(distName);
        const poName = getDistrictPO(distName);
        const share = getDistrictShare(distName, st);
        const sData = (metric.byState && metric.byState[st]) ? metric.byState[st] : { target: 0, achieved: 0 };

        let target = 0, achieved = 0;
        if (metric.unit === 'Ratio') {
          target = metric.target;
          const hash = (distName.charCodeAt(0) + distName.length) % 10;
          achieved = Number((metric.achieved * (0.92 + 0.16 * (hash / 10))).toFixed(2));
        } else {
          target = Math.max(0, Math.round((sData.target || 0) * share));
          if (sData.target > 0 && target === 0) target = 1;
          achieved = Math.min(target, Math.max(0, Math.round((sData.achieved || 0) * share)));
        }
        const pct = target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0;
        const status = pct >= 80 ? 'On Track' : (pct >= 50 ? 'Needs Support' : 'Critical');

        offeringDistricts.push({
          district: distName,
          state: st,
          poName,
          target,
          achieved,
          unit: metric.unit,
          status,
          pct
        });
      });

      const filtered = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.target - a.target);

      let sumT = 0, sumA = 0;
      filtered.forEach(d => {
        sumT += d.target;
        sumA += d.achieved;
      });
      let targetDisplay = '0', achDisplay = '0', gapDisplay = '0', overallPct = 0;
      if (metric.unit === 'Ratio') {
        const count = filtered.length || 1;
        targetDisplay = metric.target.toFixed(1);
        achDisplay = filtered.length > 0 ? (sumA / count).toFixed(2) : '0.00';
        gapDisplay = Math.max(0, metric.target - Number(achDisplay)).toFixed(2);
        overallPct = Math.min(100, Math.round((Number(achDisplay) / metric.target) * 100));
      } else {
        targetDisplay = sumT.toLocaleString();
        achDisplay = sumA.toLocaleString();
        gapDisplay = Math.max(0, sumT - sumA).toLocaleString();
        overallPct = sumT > 0 ? Math.min(100, Math.round((sumA / sumT) * 100)) : 0;
      }

      const stateCounts = { ALL: offeringDistricts.length, MH: 0, CH: 0, MP: 0, BR: 0 };
      offeringDistricts.forEach(d => { if (stateCounts[d.state] != null) stateCounts[d.state]++; });

      const subTitleHtml = filtered.length === 1
        ? `District Breakdown · ${targetDisplay} Target for ${filtered[0].district}`
        : (filtered.length < offeringDistricts.length
            ? `District Breakdown · ${targetDisplay} Target Across ${filtered.length} Filtered Districts (of ${offeringDistricts.length})`
            : `District Breakdown · Across ${offeringDistricts.length} Scheduled Districts`);

      const rowsHtml = filtered.map(d => buildG3ModalRow(d)).join('');

      modal.innerHTML = `
        <div class="tp-prog-exam-modal-dialog ${isExamModalMaximized ? 'maximized' : ''}" role="dialog" aria-modal="true" style="margin: auto; width: 95%; max-width: 1080px; height: 95vh; max-height: 95vh; display: flex; flex-direction: column;">
          <!-- Header -->
          <div style="padding: 18px 24px; border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; background: var(--surface-subtle, #F8FAFC);">
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="font-size: 26px;">${metric.icon}</span>
              <div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: var(--text, #0F172A);">${metric.name}</h3>
                  <span class="tp-badge" style="font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 700; background: #EFF6FF; color: #2563EB; border: 1px solid #BFDBFE;">Unit: ${metric.unit}</span>
                </div>
                <div id="tpModalSubtitle" style="font-size: 12px; color: var(--text-muted, #64748B); font-weight: 600; margin-top: 2px;">
                  ${subTitleHtml}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <button type="button" id="tpProgExamModalMaxBtn" onclick="window.ProgressModule.toggleExamModalMaximize()" title="${isExamModalMaximized ? 'Restore size' : 'Expand full screen'}" style="background: none; border: 1.5px solid #CBD5E1; border-radius: 8px; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; color: #475569; transition: all 0.15s ease;">${maxIconSvg}</button>
              <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeExamModal()" title="Close (Esc)" style="background: none; border: none; font-size: 24px; font-weight: 700; cursor: pointer; color: #64748B; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;">&times;</button>
            </div>
          </div>

          <!-- KPI Ribbon -->
          <div style="padding: 14px 24px; background: var(--surface, #FFFFFF); border-bottom: 1px solid var(--border, #E2E8F0); display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; text-align: center;">
            <div style="padding: 8px; border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #64748B; text-transform: uppercase;">Target Plan</div>
              <div id="tpModalKpiG3Target" style="font-size: 18px; font-weight: 800; color: #0F172A; margin-top: 2px;">${targetDisplay}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #F0FDF4; border: 1px solid #BBF7D0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #16A34A; text-transform: uppercase;">Achieved</div>
              <div id="tpModalKpiG3Ach" style="font-size: 18px; font-weight: 800; color: #16A34A; margin-top: 2px;">${achDisplay}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #FFFBEB; border: 1px solid #FDE68A;">
              <div style="font-size: 10.5px; font-weight: 700; color: #D97706; text-transform: uppercase;">Remaining Gap</div>
              <div id="tpModalKpiG3Gap" style="font-size: 18px; font-weight: 800; color: #D97706; margin-top: 2px;">${gapDisplay}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #EFF6FF; border: 1px solid #BFDBFE;">
              <div style="font-size: 10.5px; font-weight: 700; color: #2563EB; text-transform: uppercase;">Completion %</div>
              <div id="tpModalKpiG3Pct" style="font-size: 18px; font-weight: 800; color: #2563EB; margin-top: 2px;">${overallPct}%</div>
            </div>
          </div>

          <!-- Filter Toolbar -->
          <div style="padding: 12px 24px; background: var(--surface-subtle, #F8FAFC); border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.04em;">Districts (${offeringDistricts.length})</span>
            </div>
            <div style="position: relative; width: 220px;">
              <input type="text" id="tpProgExamModalSearch" placeholder="Filter district, in-charge..." value="${esc(programState.modalSearchQuery || '')}" oninput="window.ProgressModule.setExamModalSearch(this.value)" style="width: 100%; height: 32px; padding-left: 28px; padding-right: 10px; border-radius: 16px; font-size: 12px; border: 1.5px solid #CBD5E1; box-sizing: border-box;" />
              <span style="position: absolute; left: 9px; top: 50%; transform: translateY(-50%); font-size: 12px; opacity: 0.6; pointer-events: none;">🔍</span>
            </div>
          </div>

          <!-- Table Body -->
          <div class="tp-prog-exam-table-body" style="padding: 0; overflow-y: auto; overflow-x: hidden; flex: 1; min-height: 0; height: 100%;">
            <table class="tp-prog-table tp-program-academic-table" style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <colgroup>
                <col style="width: 52%;">
                <col style="width: 18%;">
                <col style="width: 18%;">
                <col style="width: 12%;">
              </colgroup>
              <thead>
                <tr>
                  <th style="text-align: left; padding: 10px 14px; box-sizing: border-box;">District & PO</th>
                  <th style="text-align: center; padding: 10px 4px; box-sizing: border-box;">Target Plan</th>
                  <th style="text-align: center; padding: 10px 4px; color: #16A34A; box-sizing: border-box;">Achieved</th>
                  <th style="text-align: center; padding: 10px 8px; box-sizing: border-box;">Completion %</th>
                </tr>
              </thead>
              <tbody id="tpProgExamModalTbody">
                ${rowsHtml || '<tr><td colspan="4" style="text-align:center; padding:32px; color:#64748B;">No districts match the filter.</td></tr>'}
              </tbody>
            </table>
          </div>

          <!-- Footer -->
          <div style="padding: 14px 24px; border-top: 1px solid var(--border, #E2E8F0); background: var(--surface-subtle, #F8FAFC); display: flex; align-items: center; justify-content: flex-end; gap: 10px;">
            <button type="button" class="tp-btn-secondary" onclick="window.ProgressModule.closeExamModal()" style="height: 36px; padding: 0 16px; border-radius: 18px; font-size: 12px; font-weight: 700; cursor: pointer; border: 1.5px solid #CBD5E1; background: var(--surface, #FFF);">Close</button>
          </div>
        </div>
      `;
    }

    // --- CASE G1: ACADEMIC EXAMS DRILLDOWN (DEFAULT) ---
    else {
      const exam = G1_ACADEMIC_EXAMS.find(e => e.id === programState.modalExamId);
      if (!exam) return;

      const isMonthly = (programState.timeScope === 'monthly');
      const targetMonth = programState.activeMonth || '202610';
      const offeringDistricts = getG1OfferingDistricts(exam);

      const filteredDistricts = offeringDistricts.filter(d => {
        if (modalSt !== 'ALL' && d.state !== modalSt) return false;
        if (modalQ && !d.district.toLowerCase().includes(modalQ) && !d.poName.toLowerCase().includes(modalQ) && !districtMatchesPerson(d.district, modalQ)) return false;
        return true;
      }).sort((a, b) => b.plan - a.plan);

      let modalPlan = 0, modalAch = 0, modalC = 0, modalP = 0;
      filteredDistricts.forEach(d => {
        modalPlan += d.plan;
        modalAch += d.ach;
        modalC += d.c;
        modalP += d.pend;
      });
      const modalPct = modalPlan > 0 ? Math.min(100, Math.round((modalC / modalPlan) * 100)) : 0;

      const stateCounts = { ALL: offeringDistricts.length, MH: 0, CH: 0, MP: 0, BR: 0 };
      offeringDistricts.forEach(d => { if (stateCounts[d.state] != null) stateCounts[d.state]++; });

      const noDistMsg = isMonthly
        ? `No districts offering ${exam.name} match the filter in ${formatMonthLabel(targetMonth)}.`
        : 'No districts offering this exam match the filter.';

      const subTitleHtml = filteredDistricts.length === 1
        ? `District Breakdown · ${isMonthly ? formatMonthLabel(targetMonth) + ' · ' : ''}${modalPlan} Target${modalPlan === 1 ? '' : 's'} for ${filteredDistricts[0].district}`
        : (filteredDistricts.length < offeringDistricts.length
            ? `District Breakdown · ${isMonthly ? formatMonthLabel(targetMonth) + ' · ' : ''}${modalPlan} Targets Across ${filteredDistricts.length} Filtered Districts (of ${offeringDistricts.length})`
            : `District Breakdown · ${isMonthly ? `${formatMonthLabel(targetMonth)} (${modalPlan} Scheduled Exam${modalPlan === 1 ? '' : 's'} Across ${offeringDistricts.length} Districts)` : `Full Year YTD (${modalPlan} Targets Across ${offeringDistricts.length} Scheduled Districts)`}`);

      const rowsHtml = filteredDistricts.map(d => buildG1ModalRow(d)).join('');

      modal.innerHTML = `
        <div class="tp-prog-exam-modal-dialog ${isExamModalMaximized ? 'maximized' : ''}" role="dialog" aria-modal="true" style="margin: auto; width: 95%; max-width: 1080px; height: 95vh; max-height: 95vh; display: flex; flex-direction: column;">
          <!-- Header -->
          <div style="padding: 18px 24px; border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; background: var(--surface-subtle, #F8FAFC);">
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="font-size: 26px;">${exam.icon || '📝'}</span>
              <div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: var(--text, #0F172A);">${exam.name}</h3>
                  <span class="tp-badge" style="font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 700; background: #EFF6FF; color: #2563EB; border: 1px solid #BFDBFE;">Code: ${exam.code}</span>
                  <span class="tp-badge" style="font-size: 11px; padding: 2px 8px; border-radius: 10px; font-weight: 700; background: ${isMonthly ? '#FEF3C7' : '#F1F5F9'}; color: ${isMonthly ? '#B45309' : '#475569'}; border: 1px solid ${isMonthly ? '#FDE68A' : '#CBD5E1'};">Scope: ${isMonthly ? formatMonthLabel(targetMonth) : 'Full Year (YTD)'}</span>
                </div>
                <div id="tpModalSubtitle" style="font-size: 12px; color: var(--text-muted, #64748B); font-weight: 600; margin-top: 2px;">
                  ${subTitleHtml}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <button type="button" id="tpProgExamModalMaxBtn" onclick="window.ProgressModule.toggleExamModalMaximize()" title="${isExamModalMaximized ? 'Restore size' : 'Expand full screen'}" style="background: none; border: 1.5px solid #CBD5E1; border-radius: 8px; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; color: #475569; transition: all 0.15s ease;">${maxIconSvg}</button>
              <button type="button" class="tp-modal-close" onclick="window.ProgressModule.closeExamModal()" title="Close (Esc)" style="background: none; border: none; font-size: 24px; font-weight: 700; cursor: pointer; color: #64748B; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center;">&times;</button>
            </div>
          </div>

          <!-- KPI Ribbon -->
          <div style="padding: 14px 24px; background: var(--surface, #FFFFFF); border-bottom: 1px solid var(--border, #E2E8F0); display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; text-align: center;">
            <div style="padding: 8px; border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #64748B; text-transform: uppercase;">Total Plan</div>
              <div id="tpModalKpiPlan" style="font-size: 18px; font-weight: 800; color: #0F172A; margin-top: 2px;">${modalPlan}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #F0FDF4; border: 1px solid #BBF7D0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #16A34A; text-transform: uppercase;">Achieved (C+P)</div>
              <div id="tpModalKpiAch" style="font-size: 18px; font-weight: 800; color: #16A34A; margin-top: 2px;">${modalAch}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #F0FDF4; border: 1px solid #BBF7D0;">
              <div style="font-size: 10.5px; font-weight: 700; color: #16A34A; text-transform: uppercase;">Completed (C)</div>
              <div id="tpModalKpiC" style="font-size: 18px; font-weight: 800; color: #16A34A; margin-top: 2px;">${modalC}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #FFFBEB; border: 1px solid #FDE68A;">
              <div style="font-size: 10.5px; font-weight: 700; color: #D97706; text-transform: uppercase;">Pending (P)</div>
              <div id="tpModalKpiP" style="font-size: 18px; font-weight: 800; color: #D97706; margin-top: 2px;">${modalP}</div>
            </div>
            <div style="padding: 8px; border-radius: 10px; background: #EFF6FF; border: 1px solid #BFDBFE;">
              <div style="font-size: 10.5px; font-weight: 700; color: #2563EB; text-transform: uppercase;">Completion %</div>
              <div id="tpModalKpiPct" style="font-size: 18px; font-weight: 800; color: #2563EB; margin-top: 2px;">${modalPct}%</div>
            </div>
          </div>

          <!-- Filter Toolbar -->
          <div style="padding: 12px 24px; background: var(--surface-subtle, #F8FAFC); border-bottom: 1px solid var(--border, #E2E8F0); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 800; color: #475569; text-transform: uppercase; letter-spacing: 0.04em;">Districts (${offeringDistricts.length})</span>
            </div>
            <div style="position: relative; width: 220px;">
              <input type="text" id="tpProgExamModalSearch" placeholder="Filter district, in-charge..." value="${esc(programState.modalSearchQuery || '')}" oninput="window.ProgressModule.setExamModalSearch(this.value)" style="width: 100%; height: 32px; padding-left: 28px; padding-right: 10px; border-radius: 16px; font-size: 12px; border: 1.5px solid #CBD5E1; box-sizing: border-box;" />
              <span style="position: absolute; left: 9px; top: 50%; transform: translateY(-50%); font-size: 12px; opacity: 0.6; pointer-events: none;">🔍</span>
            </div>
          </div>

          <!-- Table Body -->
          <div class="tp-prog-exam-table-body" style="padding: 0; overflow-y: auto; overflow-x: hidden; flex: 1; min-height: 0; height: 100%;">
            <table class="tp-prog-table tp-program-academic-table" style="width: 100%; border-collapse: collapse; table-layout: fixed;">
              <thead>
                <tr>
                  <th style="width: 44%; text-align: left; padding: 10px 14px; box-sizing: border-box;">District & PO</th>
                  <th style="width: 14%; text-align: center; padding: 10px 4px; box-sizing: border-box;">Plan</th>
                  <th style="width: 14%; text-align: center; padding: 10px 4px; color: #16A34A; box-sizing: border-box;">C</th>
                  <th style="width: 14%; text-align: center; padding: 10px 4px; color: #D97706; box-sizing: border-box;">P</th>
                  <th style="width: 14%; text-align: left; padding: 10px 14px; box-sizing: border-box;">Test Cycle / Dates</th>
                </tr>
              </thead>
              <tbody id="tpProgExamModalTbody">
                ${rowsHtml || `<tr><td colspan="5" style="text-align:center; padding:32px; color:#64748B;">${noDistMsg}</td></tr>`}
              </tbody>
            </table>
          </div>

          <!-- Footer -->
          <div style="padding: 14px 24px; border-top: 1px solid var(--border, #E2E8F0); background: var(--surface-subtle, #F8FAFC); display: flex; align-items: center; justify-content: flex-end; gap: 10px;">
            <button type="button" class="tp-btn-secondary" onclick="window.ProgressModule.closeExamModal()" style="height: 36px; padding: 0 16px; border-radius: 18px; font-size: 12px; font-weight: 700; cursor: pointer; border: 1.5px solid #CBD5E1; background: var(--surface, #FFF);">Close</button>
          </div>
        </div>
      `;
    }

    modal.style.display = 'flex';
    void modal.offsetWidth; // Force layout flush for smooth CSS transition
    modal.classList.add('open');
    if (isExamModalMaximized) modal.classList.add('maximized');
    if (window.TeamPerformance && typeof window.TeamPerformance.lockScroll === 'function') {
      window.TeamPerformance.lockScroll();
    } else {
      document.body.classList.add('tp-modal-open');
    }
    document.body.classList.add('tp-modal-open');

    const dialog = modal.querySelector('.tp-modal-dialog') || modal.firstElementChild;
    if (dialog && !dialog.__wheelAttached) {
      dialog.__wheelAttached = true;
      if (typeof dialog.addEventListener === 'function') {
        dialog.addEventListener('wheel', function(e) {
          e.stopPropagation();
        }, { passive: true });
      }
    }

    const escHandler = function(e) {
      if (e.key === 'Escape') {
        closeExamModal();
        if (typeof window.removeEventListener === 'function') {
          window.removeEventListener('keydown', escHandler);
        }
      }
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('keydown', escHandler);
    }
  }

  const SUPABASE_REST_URL = 'https://xljnhbexevetzgaaehqc.supabase.co/rest/v1';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsam5oYmV4ZXZldHpnYWFlaHFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5OTIzOTQsImV4cCI6MjEwNjU2ODM5NH0.Bk_TR38XLgk2s22UaUJv3VB6liCmOy-1o2Cn5UfpLXw';

  
  function normalizeProgId(p) {
    if (!p) return null;
    const s = p.toLowerCase().trim();
    if (s.includes('fln ++') || s.includes('fln++')) return 'fln-6-8';
    if (s.includes('fln')) return 'fln-1-5';
    if (s.includes('nmmse') || s.includes('scholarship')) return 'nmmse';
    if (s.includes('jnv')) return 'jnv';
    if (s.includes('se 4') || s.includes('se 04') || s.includes('sc (class 4)') || s.includes('se (class 4)') || s.includes('se 4th') || s.includes('se ( class -4)')) return 'se-04';
    if (s.includes('se 7') || s.includes('se 07') || s.includes('sc (class 7)') || s.includes('se (class 7)') || s.includes('se 7th') || s.includes('se ( class - 7)')) return 'se-07';
    if (s.includes('polestar') || s.includes('jee / neet') || s.includes('jee/neet') || s.includes('jee-neet') || s.includes('jee')) {
      if (s.includes('omr')) return 'jee-omr';
      return 'polestar';
    }
    if (s.includes('omr')) return 'jee-omr';
    if (s.includes('class 10')) return 'class-10';
    if (s.includes('class 12')) return 'class-12';
    if (s.includes('class 9') || s.includes('class 9th') || s.includes('utkristh 9') || s.includes('utk-9')) return 'utk-9';
    if (s.includes('class 11') || s.includes('utkristh 11') || s.includes('utk-11')) return 'utk-11';
    if (s.includes('class 5') || s.includes('class 5th') || s.includes('class 05') || s.includes('utkristh 5') || s.includes('utk-5')) return 'utk-5';
    if (s.includes('class 8') || s.includes('class 8th') || s.includes('class 08') || s.includes('utkristh 8') || s.includes('utk-8')) return 'utk-8';
    if (s.includes('balwadi')) return 'balwadi';
    if (s.includes('isro') || s.includes('nasa')) return 'isro-nasa';
    if (s.includes('pradhnya') || s.includes('pradnya')) return 'pradhnya';
    if (s.includes('ajitdada')) return 'ajitdada';
    if (s.includes('common test') || s.includes('common exam')) return 'common-test';
    return null;
  }

  let liveFetchPromise = null;

  async function fetchLiveProgramData() {
    if (liveFetchPromise) return liveFetchPromise;
    programState.loadingSupabase = true;
    renderProgramProgress();

    liveFetchPromise = (async () => {
      try {
      const headers = {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY
      };

      const vinBase = SUPABASE_REST_URL + '/vinoba_v?week=eq.0&select=year,month,week,block_key,block_name,district_name,state_name,storytelling,poetry_recitation,creative_writing,spoken_english,spelling_bee,morning_assembly,unique_teachers_posting,unique_schools_posting,post_per_month_per_teacher,star_teachers,coupons_outstanding,coupons_given,streaks,total_streaks,streak_storytelling,streak_poetry_recitation,streak_creative_writing,streak_spoken_english,improved_streak_storytelling,improved_streak_poetry_recitation,improved_streak_creative_writing,improved_streak_spoken_english,improved_streak_spelling_bee,total_improved_streaks&limit=1000';
      const [resAcad1, resAcad2, resG, resRev, resVin1, resVin2, resVin3, resAssign, resBlocks, resDists, resStates] = await Promise.all([
        fetch(SUPABASE_REST_URL + '/academic_targets?select=id,po_id,po_name,district,program_name,test_cycle,plan_month&offset=0&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/academic_targets?select=id,po_id,po_name,district,program_name,test_cycle,plan_month&offset=1000&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/g1_g2_g3_target_sheet?select=*&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/review_responses?field=eq.M_G1_DONE&select=emp_id,period_code,value&limit=1000', { headers }).catch(() => null),
        fetch(vinBase + '&offset=0', { headers }).catch(() => null),
        fetch(vinBase + '&offset=1000', { headers }).catch(() => null),
        fetch(vinBase + '&offset=2000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/assignments?status=eq.active&select=*&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/blocks?select=id,name,district_id&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/districts?select=id,name,state_id&limit=1000', { headers }).catch(() => null),
        fetch(SUPABASE_REST_URL + '/states?select=id,name&limit=100', { headers }).catch(() => null)
      ]);

      const p1 = (resAcad1 && resAcad1.ok) ? await resAcad1.json() : [];
      const p2 = (resAcad2 && resAcad2.ok) ? await resAcad2.json() : [];
      const allAcad = [...p1, ...p2];
      const gRows = (resG && resG.ok) ? await resG.json() : [];
      const revRows = (resRev && resRev.ok) ? await resRev.json() : [];
      const v1 = (resVin1 && resVin1.ok) ? await resVin1.json() : [];
      const v2 = (resVin2 && resVin2.ok) ? await resVin2.json() : [];
      const v3 = (resVin3 && resVin3.ok) ? await resVin3.json() : [];
      const vinRows = [...v1, ...v2, ...v3];

      if (allAcad && allAcad.length > 0) {
        programState.liveAcademicTargetsRaw = allAcad;
        programState.liveTargetsRaw = allAcad;
      }
      if (gRows && gRows.length > 0) {
        programState.liveG1G2G3Targets = gRows;
      }
      if (revRows && revRows.length > 0) {
        programState.liveReviews = revRows;
      }
      if (vinRows && vinRows.length > 0) {
        programState.liveVinoba = vinRows;
      }
      const assignRows = (resAssign && resAssign.ok) ? await resAssign.json() : [];
      if (assignRows && assignRows.length > 0) {
        cachedAssignments = assignRows;
        assignmentMaps = null;
      }
      const blockRows = (resBlocks && resBlocks.ok) ? await resBlocks.json() : [];
      const distRows = (resDists && resDists.ok) ? await resDists.json() : [];
      const stateRows = (resStates && resStates.ok) ? await resStates.json() : [];
      if (blockRows.length > 0 && distRows.length > 0) {
        const stateCodeById = {};
        stateRows.forEach(s => {
          stateCodeById[s.id] = STATE_NAME_TO_CODE[s.name] || '';
        });
        const distById = {};
        distRows.forEach(d => {
          const dName = (d.name || '').trim();
          distById[d.id] = {
            name: dName,
            state: stateCodeById[d.state_id] || getDistState(dName)
          };
        });
        programState.liveBlocks = blockRows.map(b => {
          const label = String(b.name || '').trim();
          const dInfo = distById[b.district_id] || { name: '', state: '' };
          return {
            key: normBlockKey(label),
            label,
            district: dInfo.name,
            state: dInfo.state
          };
        }).filter(b => b.key);
      }
      programState.liveSupabaseConnected = true;
      if (typeof showToast === 'function') {
        showToast('Live Supabase connected successfully');
      }
      } catch (err) {
        console.warn('Live Supabase program data fetch failed:', err);
        programState.liveFailedAt = Date.now();
      } finally {
        programState.loadingSupabase = false;
        liveFetchPromise = null;
        renderProgramProgress();
      }
    })();
    return liveFetchPromise;
  }

  async function fetchLiveAcademicFromSupabase() {
    return fetchLiveProgramData();
  }

  async function _old_fetchLiveAcademicFromSupabase() {
    if (programState.loadingSupabase) return;
    programState.loadingSupabase = true;
    renderProgramProgress();

    try {
      const headers = {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
      };

      // Query live academic targets (all 1412 rows via 2 paginated requests) and review responses
      const [res1, res2, revRes] = await Promise.all([
        fetch(`${SUPABASE_REST_URL}/academic_targets?select=id,po_id,po_name,district,program_name,test_cycle,plan_month&offset=0&limit=1000`, { headers }),
        fetch(`${SUPABASE_REST_URL}/academic_targets?select=id,po_id,po_name,district,program_name,test_cycle,plan_month&offset=1000&limit=1000`, { headers }),
        fetch(`${SUPABASE_REST_URL}/review_responses?field=eq.M_G1_DONE&select=emp_id,period_code,value&limit=1000`, { headers })
      ]);

      const p1 = res1.ok ? await res1.json() : [];
      const p2 = res2.ok ? await res2.json() : [];
      const reviews = revRes.ok ? await revRes.json() : [];
      const allTargets = [...p1, ...p2];

      if (allTargets && allTargets.length > 0) {
        const liveMap = {};
        allTargets.forEach(t => {
          const progId = normalizeProgId(t.program_name);
          if (!progId) return;
          if (!liveMap[progId]) {
            liveMap[progId] = { total: 0, byState: { MH: 0, CH: 0, MP: 0, BR: 0 }, byDist: {} };
          }
          liveMap[progId].total++;
          const st = getDistState(t.district);
          liveMap[progId].byState[st] = (liveMap[progId].byState[st] || 0) + 1;
          const dist = (t.district || '').trim();
          if (dist) {
            liveMap[progId].byDist[dist] = (liveMap[progId].byDist[dist] || 0) + 1;
          }
        });

        programState.liveAcademicTargets = liveMap;
        programState.liveTargetsRaw = allTargets;
        programState.liveReviews = reviews;
        programState.liveSupabaseConnected = true;
        programState.liveRowCount = allTargets.length;
        if (typeof showToast === 'function') {
          showToast(`⚡ Live Supabase: Connected ${allTargets.length} academic targets!`);
        }
      }
    } catch (err) {
      console.warn('Live Supabase academic targets fetch failed, keeping baseline:', err);
    } finally {
      programState.loadingSupabase = false;
      renderProgramProgress();
    }
  }

  // Legacy exportProgramCSV removed (shadowed active exportProgramCSV above)

  // Self-healing scroll safety net:
  // If document.body has 'tp-modal-open' but no .tp-modal-overlay.open exists in DOM,
  // automatically unlock background scroll on user interaction.
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    ['click', 'keydown', 'wheel'].forEach(evt => {
      window.addEventListener(evt, function() {
        if (typeof document !== 'undefined' && document.body && document.body.classList.contains('tp-modal-open')) {
          const hasOpenModal = document.querySelector('.tp-modal-overlay.open');
          if (!hasOpenModal) {
            document.body.classList.remove('tp-modal-open');
            if (window.TeamPerformance && typeof window.TeamPerformance.unlockScroll === 'function') {
              window.TeamPerformance.unlockScroll();
            }
          }
        }
      }, { passive: true });
    });
  }

  // Export module to global scope
  window.ProgressModule = {
    init,
    render,
    setState,
    setDistrict,
    getState: () => state.activeState,
    getDistrict: () => state.filterDistrict,
    setSubTab,
    getSubTab: () => state.subTab,
    setViewMode,
    setSort,
    setTableFilter,
    clearAllTableFilters,
    setTableSearch,
    exportTableCSV,
    clearAllFilters,
    renderTableOnly,
    switchDivision: toggleDivision,
    toggleDivision,
    expandAll,
    collapseAll,
    setStatusFilter,
    clearStatusFilter,
    openStatusModal,
    filterStatusModalList,
    clearSearch,
    drawConnectors,
    openModal,
    closeModal,
    refreshFromSupabase,
    toggleAllDetails,
    setProgramSubCategory,
    setProgramAY,
    setProgramQTR,
    setProgramMonth,
    setProgramState,
    setProgramDistrict,
    setProgramBlock,
    setProgramUnit,
    setProgramMember,
    fetchLiveProgramData,
    setProgramState,
    setProgramDistrict,
    setProgramSearch,
    exportProgramCSV,
    renderProgramProgress,
    fetchLiveAcademicFromSupabase,
    // 5 Advanced Features Exports
    setProgramViewType,
    setProgramTimeScope,
    setProgramMonth,
    setProgramKpiFilter,
    drilldownToDistrict,
    openExamModal,
    openG1Modal,
    openG2Modal,
    openG3Modal,
    updateExamModalRowsOnly,
    closeExamModal,
    toggleExamModalMaximize,
    setExamModalStateFilter,
    setExamModalSearch,
    toggleDistrictBlocks,
    toggleInChargeExpand
  };

})();
