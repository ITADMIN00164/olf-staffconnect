// Train Report page logic (same as the Claude dashboard). Runs each time the page is opened: TrainReportPage.mount().
window.trdMountApp = function () {
// ---------- where the programs come from: the latest upload on the Admin tab, else the attached file ----------
dash.calc('programs', {
  inputs: ['train_uploads', 'program_file'],
  title: 'Programs in use',
  description: 'The latest Train Report uploaded on the Admin tab; until one is uploaded, the report Claude attached.',
  fn: (uploads, file) => {
    const rowsOf = (v) => (typeof v === 'string' ? JSON.parse(v) : Array.isArray(v) ? v : []);
    const batches = new Map();
    for (const part of uploads || []) {
      if (!part.batch) continue;
      if (!batches.has(part.batch)) batches.set(part.batch, []);
      batches.get(part.batch).push(part);
    }
    const complete = [...batches.values()]
      .filter((parts) => parts.length === Number(parts[0].parts))
      .sort((a, b) => String(b[0].uploaded_at).localeCompare(String(a[0].uploaded_at)));
    const rows = complete.length ? complete[0].slice().sort((a, b) => a.part - b.part).flatMap((p) => rowsOf(p.rows)) : file || [];
    return rows.map((r) => (r.group ? r : {...r, group: r.program_type}));
  },
});

dash.calc('data_info', {
  inputs: ['train_uploads', 'program_file'],
  title: 'Data in use',
  description: 'Which Train Report the dashboard shows, its data date and number of programs.',
  fn: (uploads, file) => {
    const batches = new Map();
    for (const part of uploads || []) {
      if (!part.batch) continue;
      if (!batches.has(part.batch)) batches.set(part.batch, []);
      batches.get(part.batch).push(part);
    }
    const complete = [...batches.values()]
      .filter((parts) => parts.length === Number(parts[0].parts))
      .sort((a, b) => String(b[0].uploaded_at).localeCompare(String(a[0].uploaded_at)));
    if (complete.length) {
      const p = complete[0][0];
      const on = new Date(p.uploaded_at);
      return [{as_of: p.as_of, programs: Number(p.programs), file: p.file, updated_on: Number.isNaN(on.getTime()) ? '' : on.toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric'}), source: 'Uploaded on the Admin tab'}];
    }
    return [{as_of: null, programs: 0, file: 'No report uploaded yet', updated_on: '', source: ''}];
  },
});

// ---------- counts (all follow the State, District and Program group filters) ----------
dash.calc('kpi', {
  inputs: ['programs'],
  title: 'Status counts',
  description: 'Programs by status, after the State, District and Program group filters.',
  fn: (programs) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    const count = (s) => rows.filter((r) => r.status === s).length;
    const completed = count('Completed'), on_time = count('On time'), stuck = count('Stuck');
    const late_start = count('Late to start'), not_due = count('Not due yet');
    return [{
      total: rows.length, started: completed + on_time + stuck, completed, on_time, stuck,
      not_started: late_start + not_due, late_start, not_due, late: stuck + late_start,
      as_of: programs.length ? programs[0].as_of : null,
    }];
  },
});

dash.calc('by_type', {
  inputs: ['programs'],
  title: 'Programs by program type',
  description: 'Programs per program type and status, after the page filters.',
  fn: (programs) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    const key = {'Completed': 'completed', 'On time': 'on_time', 'Stuck': 'stuck', 'Late to start': 'late_start', 'Not due yet': 'not_due'};
    const byType = new Map();
    for (const r of rows) {
      if (!byType.has(r.program_type)) byType.set(r.program_type, {program_type: r.program_type, total: 0, completed: 0, on_time: 0, stuck: 0, late_start: 0, not_due: 0});
      const t = byType.get(r.program_type);
      t.total += 1;
      if (key[r.status]) t[key[r.status]] += 1;
    }
    return [...byType.values()]
      .map((t) => ({...t, late_pct: Math.round((100 * (t.stuck + t.late_start)) / t.total)}))
      .sort((a, b) => b.total - a.total || a.program_type.localeCompare(b.program_type));
  },
});

dash.calc('delays', {
  inputs: ['programs'],
  title: 'Late programs by phase and days late',
  description: 'Stuck and late-to-start programs, by the phase they wait in and how many days late, after the page filters.',
  fn: (programs) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    const stages = ['Not started yet', 'Launch', 'Execution', 'Analysis', 'Leaderboard'];
    const out = stages.map((stage) => ({stage, d1_15: 0, d16_30: 0, d31_60: 0, d61_plus: 0, no_date: 0, total: 0, days: []}));
    for (const r of rows) {
      if (r.status !== 'Stuck' && r.status !== 'Late to start') continue;
      const row = out.find((o) => o.stage === (r.status === 'Stuck' ? r.phase : 'Not started yet'));
      if (!row) continue;
      row.total += 1;
      if (r.days_late == null) { row.no_date += 1; continue; }
      const d = Number(r.days_late);
      row.days.push(d);
      if (d <= 15) row.d1_15 += 1; else if (d <= 30) row.d16_30 += 1; else if (d <= 60) row.d31_60 += 1; else row.d61_plus += 1;
    }
    return out.map(({days, ...row}) => ({...row, avg_days: days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null}));
  },
});

dash.calc('by_district', {
  inputs: ['programs'],
  title: 'Programs by district',
  description: 'Programs per district and status, most late programs first, after the page filters.',
  fn: (programs) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    const key = {'Completed': 'completed', 'On time': 'on_time', 'Stuck': 'stuck', 'Late to start': 'late_start', 'Not due yet': 'not_due'};
    const byDistrict = new Map();
    for (const r of rows) {
      if (!byDistrict.has(r.district)) byDistrict.set(r.district, {district: r.district, state: r.state, total: 0, completed: 0, on_time: 0, stuck: 0, late_start: 0, not_due: 0, most_days_late: null});
      const t = byDistrict.get(r.district);
      t.total += 1;
      if (key[r.status]) t[key[r.status]] += 1;
      if ((r.status === 'Stuck' || r.status === 'Late to start') && r.days_late != null) t.most_days_late = Math.max(t.most_days_late ?? 0, Number(r.days_late));
    }
    return [...byDistrict.values()].sort((a, b) =>
      (b.stuck + b.late_start) - (a.stuck + a.late_start) || b.total - a.total || a.district.localeCompare(b.district));
  },
});

dash.calc('group_steps', {
  inputs: ['train_uploads', 'step_file'],
  title: 'Steps of each program group',
  description: 'The usual steps of each program group, from the latest upload on the Admin tab or the report Claude attached.',
  fn: (uploads, file) => {
    const listOf = (v) => (typeof v === 'string' ? JSON.parse(v) : Array.isArray(v) ? v : []);
    const batches = new Map();
    for (const part of uploads || []) {
      if (!part.batch) continue;
      if (!batches.has(part.batch)) batches.set(part.batch, []);
      batches.get(part.batch).push(part);
    }
    const complete = [...batches.values()]
      .filter((parts) => parts.length === Number(parts[0].parts))
      .sort((a, b) => String(b[0].uploaded_at).localeCompare(String(a[0].uploaded_at)));
    if (complete.length) return complete[0].flatMap((p) => listOf(p.steps));
    return file || [];
  },
});

dash.calc('steps', {
  inputs: ['programs', 'group_steps'],
  title: 'Programs by next step',
  description: 'Programs not yet completed, counted at their next step and split by when it is due, with late programs split by days late (less than 3, 3-5, 6-10, more than 10, no date), after the page filters. Every step of the program groups in view is listed, with 0 where no program is waiting.',
  fn: (programs, groupSteps) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    const phases = ['Launch', 'Execution', 'Analysis', 'Leaderboard'];
    const byStep = new Map();
    const blank = (phase, step, rank) => ({key: phase + ' · ' + step, phase, step, step_rank: rank ?? 999, total: 0, late: 0, this_week: 0, later: 0, d_lt3: 0, d3_5: 0, d6_10: 0, d_gt10: 0, d_nodate: 0});
    const inView = new Set(p.group ? [p.group] : rows.map((r) => r.group));
    for (const g of groupSteps || []) {
      if (!inView.has(g.group)) continue;
      const key = g.phase + ' · ' + g.step;
      if (!byStep.has(key)) byStep.set(key, blank(g.phase, g.step, g.step_rank));
    }
    for (const r of rows) {
      if (r.status === 'Completed') continue;
      const key = r.phase + ' · ' + r.step;
      if (!byStep.has(key)) byStep.set(key, blank(r.phase, r.step, r.step_rank));
      const t = byStep.get(key);
      t.total += 1;
      if (r.status === 'Stuck' || r.status === 'Late to start') {
        t.late += 1;
        const dl = r.days_late == null ? null : Number(r.days_late);
        t[dl == null ? 'd_nodate' : dl < 3 ? 'd_lt3' : dl <= 5 ? 'd3_5' : dl <= 10 ? 'd6_10' : 'd_gt10'] += 1;
      } else if (r.days_to_due != null && Number(r.days_to_due) <= 6) t.this_week += 1;
      else t.later += 1;
    }
    return [...byStep.values()].sort((a, b) =>
      phases.indexOf(a.phase) - phases.indexOf(b.phase) || a.step_rank - b.step_rank || a.step.localeCompare(b.step));
  },
});

dash.calc('phases', {
  inputs: ['programs'],
  title: 'Programs by phase of their next step',
  description: 'Programs not yet completed, by the phase their next step is in, split into late, due this week and future, after the page filters.',
  fn: (programs) => {
    const p = dash.params();
    const rows = programs.filter((r) => (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    return ['Launch', 'Execution', 'Analysis', 'Leaderboard'].map((phase) => {
      const here = rows.filter((r) => r.status !== 'Completed' && r.phase === phase);
      const late = here.filter((r) => r.status === 'Stuck' || r.status === 'Late to start').length;
      const this_week = here.filter((r) => r.status !== 'Stuck' && r.status !== 'Late to start' && r.days_to_due != null && Number(r.days_to_due) <= 6).length;
      return {phase, total: here.length, late, this_week, later: here.length - late - this_week};
    });
  },
});

// Exam stages tab (added for Staff Connect, 3 Dec 2026): programs whose LAST COMPLETED stage is one of these,
// now waiting for the next stage. A stage can have more than one name in the tracker.
const TRD_EXAM_STAGES = [
  {name: 'Exam Completed', short: 'the exam', steps: ['EXAM Conducted (As per Schedule)', 'Evaluation-Data Collection']},
  {name: 'Scanning Completed', short: 'Scanning', steps: ['Scanning']},
  {name: 'Data Analysis+Reports Completed', short: 'Data Analysis+Reports', steps: ['Data Analysis+Reports']},
];
dash.calc('exam_steps', {
  inputs: ['programs'],
  title: 'Programs that have just completed an exam stage',
  description: 'Programs not yet completed whose last completed step is the exam (EXAM Conducted (As per Schedule) or Evaluation-Data Collection), Scanning, or Data Analysis+Reports, after the page filters. Split by their next step: late, due in the next 3 days (0-3 days after the data date) or in future.',
  fn: (programs) => {
    const p = dash.params();
    const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const isLate = (r) => r.status === 'Stuck' || r.status === 'Late to start';
    const whenOf = (r) => (isLate(r) ? 'late' : r.days_to_due != null && Number(r.days_to_due) <= 3 ? 'soon' : 'later');
    const order = {late: 0, soon: 1, later: 2};
    const rows = programs.filter((r) => r.status !== 'Completed' && r.last_done &&
      (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group));
    return TRD_EXAM_STAGES.map(({name, short, steps}) => {
      const names = new Set(steps.map(norm));
      const here = rows.filter((r) => names.has(norm(r.last_done))).map((r) => ({...r, when: whenOf(r)}));
      // most late first, then soonest due; no date last within its group
      const key = (r) => (r.when === 'late' ? (r.days_late == null ? 0.5 : -Number(r.days_late)) : r.days_to_due == null ? 1e9 : Number(r.days_to_due));
      here.sort((a, b) => order[a.when] - order[b.when] || key(a) - key(b) ||
        a.district.localeCompare(b.district) || (a.ym - b.ym) || String(a.suffix).localeCompare(String(b.suffix)));
      const n = (w) => here.filter((r) => r.when === w).length;
      return {step: name, short, steps, total: here.length, late: n('late'), soon: n('soon'), later: n('later'), rows: here};
    });
  },
});

// Overview tab (added for Staff Connect, 11 Dec 2026): programs waiting for Scanning after the exam, and for
// Analysis after Scanning, split by how many days they have been waiting (data date minus the day the last
// stage was done). A stage can have more than one name in the tracker. A program with no Scanning step goes from
// the exam (its data collection) straight to Analysis, so it is counted under Analysis Pending.
const TRD_OV_STEPS = {
  exam: ['EXAM Conducted (As per Schedule)', 'Evaluation-Data Collection', 'Exam Date'],
  scan: ['Scanning'],
  analysis: ['Analysis', 'Data Analysis+Reports'],
};
const TRD_OV_ROWS = [
  {key: 'scan', done: 'Exams Completed', pending: 'Scanning Pending'},
  {key: 'analysis', done: 'Scanning Completed', pending: 'Analysis Pending'},
];
const TRD_OV_AGES = [['lt3', '< 3 days'], ['d3_5', '3–5 days'], ['gt5', '> 5 days']];
const TRD_OV_AGE_TEXT = {lt3: 'Waiting less than 3 days', d3_5: 'Waiting 3-5 days', gt5: 'Waiting more than 5 days', nodate: 'No completion date'};
const trdOvStageOf = (() => {
  const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const byName = new Map();
  for (const [stage, names] of Object.entries(TRD_OV_STEPS)) for (const n of names) byName.set(norm(n), stage);
  return (step) => byName.get(norm(step)) || '';
})();
const trdOvDay = (text) => {
  const m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(String(text || '').trim());
  const mo = m ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()) : -1;
  return mo < 0 ? null : Date.UTC(Number(m[3]), mo, Number(m[1]));
};
// {key: 'scan' | 'analysis', days, age: 'lt3' | 'd3_5' | 'gt5' | 'nodate'} or null when the program is in neither
const trdOverviewOf = (r) => {
  if (!r || r.status === 'Completed' || !r.last_done || !r.step) return null;
  const last = trdOvStageOf(r.last_done), next = trdOvStageOf(r.step);
  const key = last === 'exam' && next === 'scan' ? 'scan'
    : (last === 'scan' || last === 'exam') && next === 'analysis' ? 'analysis' : '';
  if (!key) return null;
  const done = trdOvDay(r.last_done_on), asOf = trdOvDay(r.as_of);
  const days = done == null || asOf == null ? null : Math.max(0, Math.round((asOf - done) / 86400000));
  return {key, days, age: days == null ? 'nodate' : days < 3 ? 'lt3' : days <= 5 ? 'd3_5' : 'gt5'};
};
dash.calc('overview', {
  inputs: ['programs'],
  title: 'Programs waiting for Scanning or Analysis',
  description: 'Programs whose exam is done and Scanning is next, and programs whose Scanning (or, with no Scanning step, exam) is done and Analysis is next, by days waiting since that stage was done: less than 3, 3-5, more than 5. After the page filters.',
  fn: (programs) => {
    const p = dash.params();
    const out = TRD_OV_ROWS.map((row) => ({...row, total: 0, lt3: 0, d3_5: 0, gt5: 0, nodate: 0}));
    for (const r of programs) {
      if ((p.state && r.state !== p.state) || (p.district && r.district !== p.district) || (p.group && r.group !== p.group)) continue;
      const o = trdOverviewOf(r);
      if (!o) continue;
      const row = out.find((x) => x.key === o.key);
      row.total += 1;
      row[o.age] += 1;
    }
    return out;
  },
});

(() => {
  const fmt = d3.format(',');
  const STATUS_ORDER = ['Stuck', 'Late to start', 'On time', 'Not due yet', 'Completed'];
  const COLS = ['completed', 'on_time', 'stuck', 'late_start', 'not_due'];
  const COL_STATUS = {completed: 'Completed', on_time: 'On time', stuck: 'Stuck', late_start: 'Late to start', not_due: 'Not due yet'};
  const STATUS_CLASS = {'Completed': 'completed', 'On time': 'on_time', 'Stuck': 'stuck', 'Late to start': 'late_start', 'Not due yet': 'not_due'};
  const GROUPS = {
    all: null,
    started: ['Completed', 'On time', 'Stuck'],
    not_started: ['Late to start', 'Not due yet'],
    open: ['Stuck', 'Late to start', 'On time', 'Not due yet'],
  };
  const GROUP_LABEL = {all: 'All programs', started: 'Started', not_started: 'Not started', open: 'Not completed'};
  const BUCKETS = {
    d1_15: [1, 15, '1–15 days late'], d16_30: [16, 30, '16–30 days late'],
    d31_60: [31, 60, '31–60 days late'], d61_plus: [61, Infinity, 'more than 60 days late'],
    no_date: [null, null, 'no date'],
  };
  // step card pop-up: split by when the next step is due, then late ones by days late
  const WHEN = [['late', 'Late', 'late', 'd-late'], ['this_week', 'This week', 'this_week', 'd-week'], ['later', 'Future', 'later', 'd-later']];
  const WHEN_LABEL = {late: 'Late', this_week: 'Due this week', later: 'Future'};
  const DELAYS = {
    lt3: [0, 2, 'Delay less than 3 days', 'd_lt3'], d3_5: [3, 5, 'Delay 3-5 days', 'd3_5'],
    d6_10: [6, 10, 'Delay 6-10 days', 'd6_10'], gt10: [11, Infinity, 'Delay more than 10 days', 'd_gt10'],
    nodate: [null, null, 'Late, no date in tracker', 'd_nodate'],
  };
  const whenOf = (r) => (r.status === 'Stuck' || r.status === 'Late to start' ? 'late'
    : r.days_to_due != null && Number(r.days_to_due) <= 6 ? 'this_week' : 'later');
  const enc = (s) => String(s).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/\+/g, '%2B');
  const pageFilter = (r) => {
    const p = dash.params();
    return (!p.state || r.state === p.state) && (!p.district || r.district === p.district) && (!p.group || r.group === p.group);
  };
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const msgRow = (text, span) => {
    const tr = el('tr', 'trd-msg');
    const td = el('td', null, text);
    td.colSpan = span;
    tr.append(td);
    return tr;
  };
  const markEl = (node, source, field, where) => { node.dataset.source = source; node.dataset.field = field; node.dataset.where = where; return node; };
  const numButton = (v, pick, mark) => {
    const b = el('button', 'trd-num', v == null ? '—' : fmt(v));
    b.type = 'button';
    b.disabled = !v;
    b.dataset.v = v ?? 0;
    for (const [k, val] of Object.entries(pick)) if (val != null && val !== '') b.dataset[k] = val;
    b.dataset.msrc = mark.source; b.dataset.mfield = mark.field; b.dataset.mwhere = mark.where;
    return b;
  };
  const numTd = (v, pick, mark, extra) => {
    const td = el('td', 'trd-r' + (extra ? ' ' + extra : ''));
    td.append(numButton(v, pick, mark));
    return td;
  };
  const waitOrFail = (tb, d, span) => {
    if (d.status === 'loading') return true;
    tb.classList.remove('dash-skeleton');
    if (d.status === 'error') { tb.replaceChildren(msgRow("This table couldn't be worked out from the data.", span)); return true; }
    if (d.status !== 'ok') { tb.replaceChildren(msgRow('—', span)); return true; }
    return false;
  };

  // ---------- tabs ----------
  const TABS = ['ov', 'overall', 'now', 'exam', 'admin'];
  let currentTab = 'ov';
  const showTab = (name) => {
    currentTab = name;
    document.querySelectorAll('.trd-tabpanel').forEach((s) => { s.hidden = s.id !== 'trd-' + name; });
    document.querySelectorAll('.trd-tab').forEach((b) => {
      const on = b.dataset.tab === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.classList.toggle('is-on', on);
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('#trd-filters').forEach((f) => { f.hidden = name === 'admin'; });
    dash.setLink(name);
  };
  const startTab = (location.hash || '').replace('#', '');
  showTab(TABS.includes(startTab) ? startTab : 'ov');
  document.querySelectorAll('.trd-tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('.trd-tabs').forEach((bar) => bar.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = TABS.indexOf(currentTab), next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
    showTab(next);
    bar.querySelectorAll('.trd-tab').forEach((b) => { if (b.dataset.tab === next) b.focus(); });
  }));
  window.addEventListener('beforeprint', () => document.querySelectorAll('#trd-overall, #trd-now').forEach((s) => { s.hidden = false; }), {signal: dash.signal});
  window.addEventListener('afterprint', () => showTab(currentTab), {signal: dash.signal});

  // ---------- header numbers and status cards ----------
  dash.draw('kv', (node) => {
    const k = dash.data('kpi');
    if (k.status === 'loading') return;
    node.classList.remove('dash-skeleton');
    const row = k.status === 'ok' && k.data ? k.data[0] : null;
    const v = row ? row[node.dataset.field] : null;
    node.textContent = v == null ? '—' : typeof v === 'number' ? fmt(v) : String(v);
    node.dataset.v = typeof v === 'number' ? v : 0;
    const card = node.closest('.trd-cardbtn');
    if (card && (node.classList.contains('trd-big') || node.classList.contains('trd-gnum'))) card.disabled = !v;
  });

  // ---------- filters ----------
  dash.draw('f_state', (sel) => {
    const d = dash.data('programs');
    const rows = d.status === 'ok' ? d.data : [];
    const states = [...new Set(rows.map((r) => r.state))].sort();
    sel.replaceChildren(new Option('All states', ''), ...states.map((s) => new Option(s, s)));
    sel.value = dash.params().state || '';
    sel.onchange = () => dash.setParams({state: sel.value || null, district: null});
  });
  dash.draw('f_district', (sel) => {
    const d = dash.data('programs');
    const rows = d.status === 'ok' ? d.data : [];
    const st = dash.params().state || '';
    const byState = d3.group(rows.filter((r) => !st || r.state === st), (r) => r.state);
    const groups = [...byState.keys()].sort().map((s) => {
      const g = document.createElement('optgroup');
      g.label = s;
      g.append(...[...new Set(byState.get(s).map((r) => r.district))].sort().map((x) => new Option(x, x)));
      return g;
    });
    sel.replaceChildren(new Option('All districts', ''), ...groups);
    sel.value = dash.params().district || '';
    sel.onchange = () => dash.setParams({district: sel.value || null});
  });
  dash.draw('f_group', (sel) => {
    const d = dash.data('programs');
    const rows = d.status === 'ok' ? d.data : [];
    const typeOf = new Map();
    for (const r of rows) if (r.group && !typeOf.has(r.group)) typeOf.set(r.group, r.type && r.type !== 'nan' ? r.type : 'Other');
    const byType = d3.group([...typeOf.keys()], (g) => typeOf.get(g));
    const groups = [...byType.keys()].sort((a, b) => a.localeCompare(b)).map((t) => {
      const og = document.createElement('optgroup');
      og.label = t;
      og.append(...byType.get(t).sort((a, b) => a.localeCompare(b)).map((g) => new Option(g, g)));
      return og;
    });
    sel.replaceChildren(new Option('All program groups', ''), ...groups);
    sel.value = dash.params().group || '';
    sel.onchange = () => dash.setParams({group: sel.value || null});
  });
  dash.onData(() => {
    const p = dash.params();
    document.querySelectorAll('#trd-reset').forEach((b) => { b.hidden = !(p.state || p.district || p.group); });
  });
  document.querySelectorAll('#trd-reset').forEach((b) => b.addEventListener('click', () => dash.resetParams()));

  // ---------- by program type ----------
  const LABEL = {completed: 'Completed', on_time: 'On time', stuck: 'Stuck', late_start: 'Late to start', not_due: 'Not due yet'};
  dash.draw('type_rows', (tb) => {
    const d = dash.data('by_type');
    if (waitOrFail(tb, d, 9)) return;
    if (!d.data.length) { tb.replaceChildren(msgRow('No programs for these filters.', 9)); return; }
    tb.replaceChildren(...d.data.map((r) => {
      const tr = el('tr');
      tr.dataset.key = encodeURIComponent(r.program_type);
      const where = 'program_type=' + enc(r.program_type);
      tr.append(el('td', 'trd-name', r.program_type));
      tr.append(numTd(r.total, {pick: 'all', ptype: r.program_type}, {source: 'by_type', field: 'total', where}, 'trd-strong'));
      for (const c of COLS) tr.append(numTd(r[c], {pick: COL_STATUS[c], ptype: r.program_type}, {source: 'by_type', field: c, where}));
      tr.append(el('td', 'trd-r', fmt(r.late_pct)));
      const cell = el('td', 'trd-barcell');
      const bar = el('div', 'trd-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', r.program_type + ': ' + COLS.map((c) => LABEL[c] + ' ' + r[c]).join(', '));
      const tip = el('div', 'trd-tip');
      tip.hidden = true;
      for (const c of COLS) {
        if (!r[c]) continue;
        const seg = el('span', 'trd-seg trd-s-' + c);
        seg.style.flexGrow = r[c];
        seg.addEventListener('mouseenter', () => {
          tip.textContent = LABEL[c] + ': ' + fmt(r[c]) + ' of ' + fmt(r.total);
          tip.style.left = (bar.offsetLeft + seg.offsetLeft + seg.offsetWidth / 2) + 'px';
          tip.hidden = false;
        });
        seg.addEventListener('mouseleave', () => { tip.hidden = true; });
        bar.append(seg);
      }
      cell.append(bar, tip);
      tr.append(cell);
      return tr;
    }));
  });

  // ---------- late programs by days late ----------
  dash.draw('delay_rows', (tb) => {
    const d = dash.data('delays');
    if (waitOrFail(tb, d, 8)) return;
    const bucketMax = Math.max(1, ...d.data.flatMap((r) => ['d1_15', 'd16_30', 'd31_60', 'd61_plus'].map((b) => r[b])));
    tb.replaceChildren(...d.data.map((r) => {
      const tr = el('tr');
      tr.dataset.key = encodeURIComponent(r.stage);
      const where = 'stage=' + enc(r.stage);
      const notStarted = r.stage === 'Not started yet';
      const pick = notStarted ? {pick: 'Late to start'} : {pick: 'Stuck', stage: r.stage};
      tr.append(el('td', 'trd-name', r.stage));
      for (const b of ['d1_15', 'd16_30', 'd31_60', 'd61_plus']) {
        const td = numTd(r[b], {...pick, bucket: b}, {source: 'delays', field: b, where}, 'trd-heat');
        if (r[b]) td.style.background = `color-mix(in srgb, var(--color-bad) ${Math.round(8 + (40 * r[b]) / bucketMax)}%, transparent)`;
        tr.append(td);
      }
      tr.append(numTd(r.no_date, {...pick, bucket: 'no_date'}, {source: 'delays', field: 'no_date', where}, 'trd-muted'));
      tr.append(numTd(r.total, pick, {source: 'delays', field: 'total', where}, 'trd-strong'));
      tr.append(el('td', 'trd-r', r.avg_days == null ? '—' : fmt(r.avg_days)));
      return tr;
    }));
  });

  // ---------- by district ----------
  dash.draw('district_rows', (tb) => {
    const d = dash.data('by_district');
    if (waitOrFail(tb, d, 9)) return;
    if (!d.data.length) { tb.replaceChildren(msgRow('No programs for these filters.', 9)); return; }
    tb.replaceChildren(...d.data.map((r) => {
      const tr = el('tr');
      tr.dataset.key = encodeURIComponent(r.district);
      const where = 'district=' + enc(r.district);
      tr.append(el('td', 'trd-name', r.district), el('td', 'trd-muted', r.state));
      tr.append(numTd(r.total, {pick: 'all', district: r.district}, {source: 'by_district', field: 'total', where}, 'trd-strong'));
      for (const c of COLS) tr.append(numTd(r[c], {pick: COL_STATUS[c], district: r.district}, {source: 'by_district', field: c, where}));
      tr.append(el('td', 'trd-r', r.most_days_late == null ? '—' : fmt(r.most_days_late)));
      return tr;
    }));
  });

  // ---------- where programs are now: step board ----------
  const stepCard = (s) => {
    const where = 'key=' + enc(s.key);
    const b = el('button', 'trd-stepcard trd-cardbtn' + (!s.total ? ' is-zero' : s.late ? ' is-late' : s.this_week ? ' is-soon' : ''));
    b.type = 'button';
    b.disabled = !s.total;
    b.dataset.pick = 'open'; b.dataset.stage = s.phase; b.dataset.step = s.step;
    const row = el('span', 'trd-srow');
    const num = markEl(el('span', 'trd-snum', fmt(s.total)), 'steps', 'total', where);
    num.dataset.v = s.total;
    row.append(num, el('span', 'trd-sunit', s.total === 1 ? 'program' : 'programs'));
    const bar = el('span', 'trd-bar trd-sbar');
    bar.setAttribute('aria-hidden', 'true');
    const chips = el('span', 'trd-schips');
    for (const [k, label, seg, chip] of [['late', 'late', 'trd-s-stuck', 'c-late'], ['this_week', 'this week', 'trd-s-on_time', 'c-soon'], ['later', 'future', 'trd-s-not_due', 'c-later']]) {
      if (!s[k]) continue;
      const sg = el('span', 'trd-seg ' + seg);
      sg.style.flexGrow = s[k];
      bar.append(sg);
      const c = el('span', 'trd-chip ' + chip);
      c.dataset.when = k;
      c.append(markEl(el('b', null, fmt(s[k])), 'steps', k, where), document.createTextNode(' ' + label));
      chips.append(c);
    }
    b.setAttribute('aria-label', s.step + ' (' + s.phase + '): ' + s.total + ' programs, ' + s.late + ' late, ' + s.this_week + ' due this week, ' + s.later + ' future');
    b.append(el('span', 'trd-sname', s.step), row, bar, chips);
    return b;
  };
  dash.draw('step_board', (board) => {
    const st = dash.data('steps'), ph = dash.data('phases');
    if (st.status === 'loading' || ph.status === 'loading') return;
    board.classList.remove('dash-skeleton');
    if (st.status !== 'ok' || ph.status !== 'ok') {
      board.replaceChildren(el('p', 'trd-note', st.status === 'error' || ph.status === 'error' ? "This board couldn't be worked out from the data." : '—'));
      return;
    }
    board.replaceChildren(...ph.data.map((p) => {
      const col = el('div', 'trd-phase');
      col.id = 'trd-phase-' + p.phase.toLowerCase();
      const head = el('div', 'trd-phead2');
      const pw = 'phase=' + enc(p.phase);
      head.append(el('span', 'trd-pname', p.phase), markEl(el('span', 'trd-ptotal', fmt(p.total)), 'phases', 'total', pw));
      const counts = el('span', 'trd-pcounts');
      for (const [k, label, cls] of [['late', 'late', 'c-late'], ['this_week', 'this week', 'c-soon'], ['later', 'future', 'c-later']]) {
        if (!p[k]) continue;
        const c = el('span', 'trd-pc ' + cls);
        c.append(markEl(el('b', null, fmt(p[k])), 'phases', k, pw), document.createTextNode(' ' + label));
        counts.append(c);
      }
      if (counts.childNodes.length) head.append(counts);
      col.append(head);
      const steps = st.data.filter((s) => s.phase === p.phase);
      if (!steps.length) col.append(el('p', 'trd-empty', 'Nothing here'));
      for (const s of steps) col.append(stepCard(s));
      return col;
    }));
  });

  // ---------- pop-up list ----------
  const pickRows = (rows, pick) => rows.filter((r) => {
    if (!pageFilter(r)) return false;
    const statuses = pick.pick in GROUPS ? GROUPS[pick.pick] : [pick.pick];
    if (statuses && !statuses.includes(r.status)) return false;
    if (pick.ov) {
      const o = trdOverviewOf(r);
      if (!o || o.key !== pick.ov || (pick.age && o.age !== pick.age)) return false;
    }
    if (pick.ptype && r.program_type !== pick.ptype) return false;
    if (pick.district && r.district !== pick.district) return false;
    if (pick.stage && r.phase !== pick.stage) return false;
    if (pick.step && r.step !== pick.step) return false;
    if (pick.when && whenOf(r) !== pick.when) return false;
    if (pick.delay) {
      const [lo, hi] = DELAYS[pick.delay];
      const dl = r.days_late == null ? null : Number(r.days_late);
      if (lo == null ? dl != null : dl == null || dl < lo || dl > hi) return false;
    }
    if (pick.bucket) {
      const [lo, hi] = BUCKETS[pick.bucket];
      if (lo == null) return r.days_late == null;
      const dl = r.days_late == null ? null : Number(r.days_late);
      return dl != null && dl >= lo && dl <= hi;
    }
    return true;
  });
  const pickTitle = (pick) => {
    if (pick.ov) {
      const row = TRD_OV_ROWS.find((x) => x.key === pick.ov) || TRD_OV_ROWS[0];
      return [row.pending + ' (' + row.done + ')', ...(pick.age ? [TRD_OV_AGE_TEXT[pick.age]] : [])];
    }
    const parts = [pick.step ? 'Next step: ' + pick.step + ' (' + pick.stage + ')' : pick.stage ? 'Stuck in ' + pick.stage : (GROUP_LABEL[pick.pick] || pick.pick)];
    if (pick.bucket) parts.push(BUCKETS[pick.bucket][2]);
    if (pick.mode !== 'choose' && pick.when) parts.push(WHEN_LABEL[pick.when]);
    if (pick.mode !== 'choose' && pick.delay) parts.push(DELAYS[pick.delay][2]);
    if (pick.ptype) parts.push(pick.ptype);
    if (pick.district) parts.push(pick.district);
    return parts;
  };
  const currentRows = () => {
    const pick = window.trdPick;
    const d = dash.data('programs');
    if (!pick || d.status !== 'ok') return null;
    const q = [...document.querySelectorAll('#trd-list-search')].map((i) => i.value).join('').trim().toLowerCase();
    let rows = pickRows(d.data, pick);
    if (q) rows = rows.filter((r) => [r.district, r.program, r.suffix, r.program_type, r.phase, r.step, r.last_done, r.month, r.status].join(' ').toLowerCase().includes(q));
    // Overview lists: waiting longest first, no completion date last
    if (pick.ov) {
      const waited = (r) => { const o = trdOverviewOf(r); return o && o.days != null ? o.days : -1; };
      return rows.sort((a, b) => waited(b) - waited(a) ||
        a.district.localeCompare(b.district) || (a.ym - b.ym) || String(a.suffix).localeCompare(String(b.suffix)));
    }
    // latest first: most days late, then late with no date, then soonest due, then the rest
    const urgency = (r) => r.days_to_due != null ? Number(r.days_to_due) : (r.status === 'Stuck' || r.status === 'Late to start') ? -0.5 : 1e9;
    return rows.sort((a, b) =>
      urgency(a) - urgency(b) ||
      STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
      a.district.localeCompare(b.district) || (a.ym - b.ym) || String(a.suffix).localeCompare(String(b.suffix)));
  };

  dash.draw('list_title', (node) => {
    const pick = window.trdPick;
    if (!pick) { node.replaceChildren(); return; }
    const h = el('h3', null, pickTitle(pick).join(' · '));
    h.id = 'trd-list-title-text';
    const count = el('span', 'trd-strong', fmt(pick.value));
    count.dataset.source = pick.mark.source;
    count.dataset.field = pick.mark.field;
    if (pick.mark.where) count.dataset.where = pick.mark.where; else count.dataset.row = '0';
    const p = dash.params();
    const scope = [p.state, p.district, p.group].filter(Boolean);
    const sub = el('p', 'trd-sub');
    sub.append(count, document.createTextNode(' programs' + (scope.length ? ' · ' + scope.join(', ') : '')));
    node.replaceChildren(h, sub);
  });

  dash.draw('list_drill', (box) => {
    const pick = window.trdPick;
    const st = dash.data('steps');
    const s = pick && pick.mode === 'choose' && st.status === 'ok' ? st.data.find((x) => x.key === pick.stage + ' · ' + pick.step) : null;
    if (!s) { box.replaceChildren(); return; }
    const where = 'key=' + enc(s.key);
    const card = (cls, label, field, data, on) => {
      const b = el('button', 'trd-drillbtn ' + cls + (on ? ' is-on' : ''));
      b.type = 'button';
      Object.assign(b.dataset, data);
      b.disabled = !s[field];
      if (data.when === 'late') b.setAttribute('aria-expanded', on ? 'true' : 'false');
      b.append(el('span', 'trd-dlabel', label), markEl(el('span', 'trd-dnum', fmt(s[field])), 'steps', field, where));
      return b;
    };
    const row = el('div', 'trd-drow');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'When it is due');
    row.append(...WHEN.map(([w, label, field, cls]) => card(cls, label, field, {when: w}, w === 'late' && pick.when === 'late')));
    const rows = [row];
    if (pick.when === 'late') {
      const row2 = el('div', 'trd-drow trd-drow2');
      row2.setAttribute('role', 'group');
      row2.setAttribute('aria-label', 'Days late');
      for (const [k, [, , label, field]] of Object.entries(DELAYS)) {
        if (k === 'nodate' && !s[field]) continue;
        row2.append(card('d-delay', label, field, {delay: k}, false));
      }
      rows.push(row2);
    }
    box.replaceChildren(...rows);
  });

  dash.draw('list_rows', (tb) => {
    const rows = currentRows();
    document.querySelectorAll('#trd-list-download').forEach((b) => { b.disabled = !rows || !rows.length; });
    if (!rows) { tb.replaceChildren(); return; }
    if (!rows.length) {
      const q = [...document.querySelectorAll('#trd-list-search')].some((i) => i.value.trim());
      tb.replaceChildren(msgRow(q ? 'No match for this search.' : 'No programs here.', 10));
      return;
    }
    tb.replaceChildren(...rows.map((r) => {
      const tr = el('tr');
      tr.dataset.key = String(r.id);
      const status = el('td');
      const s = el('span', 'trd-status');
      s.append(el('i', 'trd-dot trd-s-' + STATUS_CLASS[r.status]), document.createTextNode(r.status));
      status.append(s);
      const done = el('td', r.last_done ? null : 'trd-muted', r.last_done || '—');
      if (r.last_done_on) done.append(el('span', 'trd-subline', r.last_done_on));
      const next = el('td', null, r.status === 'Completed' ? 'All steps done' : r.step);
      if (r.status !== 'Completed') next.append(el('span', 'trd-subline', r.phase));
      if (r.note) next.append(el('span', 'trd-subline', r.note));
      tr.append(
        el('td', 'trd-name', r.district), el('td', null, r.program), el('td', null, r.suffix),
        el('td', 'trd-muted trd-nowrap', r.program_type), el('td', 'trd-muted trd-nowrap', r.month), status, done, next,
        el('td', 'trd-muted trd-nowrap', r.due || '—'),
        el('td', 'trd-r' + (r.days_late != null ? ' trd-strong' : ''), r.days_late == null ? '—' : fmt(r.days_late)));
      return tr;
    }));
  });

  // ---------- Excel download of the open list (a plain .xlsx built in the browser) ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  const crc32 = (bytes) => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const zipStore = (files) => {
    const te = new TextEncoder(), out = [], central = [];
    let offset = 0;
    const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 1;
    for (const [name, text] of files) {
      const nb = te.encode(name), data = te.encode(text), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true);
      out.push(new Uint8Array(lh.buffer), nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + data.length;
    }
    const cdSize = central.reduce((n, b) => n + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...out, ...central, new Uint8Array(end.buffer)]);
  };
  const buildXlsx = (sheetName, header, rows, widths) => {
    const esc = (v) => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const col = (i) => { let n = i + 1, out = ''; while (n) { const m = (n - 1) % 26; out = String.fromCharCode(65 + m) + out; n = Math.floor((n - 1) / 26); } return out; };
    const cell = (v, r, c, st) => {
      const ref = col(c) + r, sAttr = st ? ` s="${st}"` : '';
      if (v == null || v === '') return `<c r="${ref}"${sAttr}/>`;
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${sAttr}><v>${v}</v></c>`;
      return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    };
    const lastCol = col(header.length - 1), lastRow = rows.length + 1;
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const ns = 'http://schemas.openxmlformats.org/';
    const sheet = head + `<worksheet xmlns="${ns}spreadsheetml/2006/main">` +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>' +
      `<row r="1">${header.map((h, i) => cell(h, 1, i, 1)).join('')}</row>` +
      rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, ci) => cell(v, ri + 2, ci, 0)).join('')}</row>`).join('') +
      `</sheetData><autoFilter ref="A1:${lastCol}${lastRow}"/></worksheet>`;
    return zipStore([
      ['[Content_Types].xml', head + `<Types xmlns="${ns}package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', head + `<Relationships xmlns="${ns}package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', head + `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships">` +
        `<sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
        `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${esc(sheetName)}'!$A$1:$${lastCol}$${lastRow}</definedName></definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', head + `<Relationships xmlns="${ns}package/2006/relationships">` +
        `<Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="${ns}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', head + `<styleSheet xmlns="${ns}spreadsheetml/2006/main">` +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
        '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FF1D4E89"/><bgColor indexed="64"/></patternFill></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', sheet],
    ]);
  };

  // browser download (Staff Connect)
  const dlPromise = Promise.resolve({
    save: async ({filename, data}) => {
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  });
  let noDownload = false;
  dlPromise.then((dl) => { if (!dl) { noDownload = true; document.querySelectorAll('#trd-list-download').forEach((b) => { b.hidden = true; }); } });
  const showMsg = (id, show) => document.querySelectorAll('#' + id).forEach((m) => { m.hidden = !show; });

  const downloadList = async (btn) => {
    const pick = window.trdPick;
    const rows = currentRows();
    if (!pick || !rows) return;
    showMsg('trd-dl-error', false); showMsg('trd-dl-unavailable', false);
    const dl = await dlPromise;
    if (!dl) { showMsg('trd-dl-unavailable', true); return; }
    const header = ['State', 'District', 'Program', 'Suffix', 'Type', 'Program group', 'Program type', 'Month', 'Status', 'Last step done', 'Done on', 'Next step phase', 'Next step', 'Due on', 'Days late', 'Steps done', 'Steps total', 'Note'];
    const body = rows.map((r) => [
      r.state, r.district, r.program, r.suffix, r.type || '', r.group || '', r.program_type, r.month, r.status,
      r.last_done || '', r.last_done_on || '',
      r.status === 'Completed' ? 'Completed' : r.phase,
      r.status === 'Completed' ? 'All steps done' : r.step, r.due || '',
      r.days_late == null ? null : Number(r.days_late), Number(r.steps_done), Number(r.steps_total), r.note || '']);
    const kpi = dash.data('kpi');
    const asOf = kpi.status === 'ok' && kpi.data && kpi.data[0] ? kpi.data[0].as_of : '';
    const p = dash.params();
    const name = ['Train Report', ...pickTitle(pick), ...[p.state, p.district, p.group].filter(Boolean)].join(' - ')
      .replace(/: /g, ' - ').replace(/[\\/:*?"<>|]/g, '-') + (asOf ? ` (${asOf})` : '') + '.xlsx';
    btn.disabled = true;
    try {
      const blob = buildXlsx('Programs', header, body, [14, 16, 26, 24, 8, 26, 15, 10, 14, 30, 12, 14, 36, 12, 10, 10, 10, 32]);
      await dl.save({filename: name, data: blob});
    } catch (err) {
      const code = err && err.code;
      if (code !== 'declined' && code !== 'rate_limited') {
        showMsg(['unavailable', 'not_granted', 'capability_disabled', 'capability_removed', 'extension_not_enabled'].includes(code) ? 'trd-dl-unavailable' : 'trd-dl-error', true);
      }
    } finally {
      btn.disabled = false;
    }
  };

  // ---------- opening and closing the list ----------
  let opener = null;
  const closeList = () => {
    window.trdPick = null;
    document.querySelectorAll('#trd-list-modal').forEach((m) => { m.hidden = true; });
    if (opener && opener.isConnected) opener.focus();
    opener = null;
  };
  const setDrillValue = (pick) => {
    const st = dash.data('steps');
    const key = pick.stage + ' · ' + pick.step;
    const s = st.status === 'ok' ? st.data.find((x) => x.key === key) : null;
    const field = pick.mode === 'choose' ? 'total' : pick.delay ? DELAYS[pick.delay][3] : pick.when || 'total';
    pick.value = s ? s[field] : 0;
    pick.mark = {source: 'steps', field, where: 'key=' + enc(key)};
  };
  // a step card first opens a small chooser (Late / This week / Future); the list opens from there
  const applyMode = () => {
    const pick = window.trdPick;
    const choose = !!pick && pick.mode === 'choose';
    document.querySelectorAll('#trd-list-panel').forEach((pn) => pn.classList.toggle('is-choose', choose));
    document.querySelectorAll('#trd-list-body, #trd-list-search').forEach((n) => { n.hidden = choose; });
    document.querySelectorAll('#trd-list-download').forEach((n) => { n.hidden = choose || noDownload; });
    document.querySelectorAll('#trd-list-back').forEach((n) => { n.hidden = !(pick && pick.mode === 'list' && pick.back); });
    dash.draw('list_drill');
    dash.draw('list_title');
    if (!choose) dash.draw('list_rows');
  };
  const toList = (pick) => {
    pick.mode = 'list';
    pick.back = true;
    setDrillValue(pick);
    document.querySelectorAll('#trd-list-search').forEach((i) => { i.value = ''; });
    applyMode();
    document.querySelectorAll('#trd-list-back').forEach((n) => n.focus({preventScroll: true}));
  };
  const toChooser = () => {
    const pick = window.trdPick;
    if (!pick) return;
    const from = pick.delay ? '[data-when="late"]' : pick.when ? '[data-when="' + pick.when + '"]' : '';
    pick.mode = 'choose';
    if (pick.when !== 'late') pick.when = '';
    pick.delay = '';
    setDrillValue(pick);
    showMsg('trd-dl-error', false); showMsg('trd-dl-unavailable', false);
    applyMode();
    const f = from && document.querySelector('#trd-list-drill .trd-drillbtn' + from + ':not(:disabled)');
    (f || document.querySelector('#trd-list-close')).focus({preventScroll: true});
  };
  const pickDrill = (db) => {
    const pick = window.trdPick;
    if (!pick) return;
    if ('delay' in db.dataset) { pick.when = 'late'; pick.delay = db.dataset.delay; toList(pick); return; }
    const w = db.dataset.when;
    if (w === 'late') {
      pick.when = pick.when === 'late' ? '' : 'late';
      pick.delay = '';
      dash.draw('list_drill');
      document.querySelectorAll('#trd-list-drill .trd-drillbtn[data-when="late"]').forEach((n) => n.focus({preventScroll: true}));
      return;
    }
    pick.when = w;
    pick.delay = '';
    toList(pick);
  };
  const openList = (b, when) => {
    const ds = b.dataset;
    const num = b.classList.contains('trd-cardbtn') ? b.querySelector('.trd-big, .trd-gnum, .trd-snum') : b;
    if (!num) return;
    const nd = num.dataset;
    window.trdPick = {
      pick: ds.pick, ptype: ds.ptype || '', district: ds.district || '', stage: ds.stage || '', step: ds.step || '', bucket: ds.bucket || '',
      ov: ds.ov || '', age: ds.age || '',
      value: Number(nd.v || 0),
      mark: nd.msrc ? {source: nd.msrc, field: nd.mfield, where: nd.mwhere} : {source: nd.source, field: nd.field, where: nd.where},
      when: '', delay: '', mode: 'list', back: false,
    };
    const pick = window.trdPick;
    if (pick.step && b.classList.contains('trd-stepcard')) {
      if (when === 'this_week' || when === 'later') { pick.when = when; pick.back = true; }
      else { pick.mode = 'choose'; pick.when = when === 'late' ? 'late' : ''; }
      setDrillValue(pick);
    }
    opener = b;
    document.querySelectorAll('#trd-list-search').forEach((i) => { i.value = ''; });
    showMsg('trd-dl-error', false); showMsg('trd-dl-unavailable', false);
    document.querySelectorAll('#trd-list-modal').forEach((m) => { m.hidden = false; });
    applyMode();
    requestAnimationFrame(() => document.querySelectorAll('#trd-list-panel').forEach((panel) => {
      const r = panel.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight - 80) panel.scrollIntoView({block: 'start'});
      panel.querySelectorAll('#trd-list-close').forEach((c) => c.focus({preventScroll: true}));
    }));
  };

  document.querySelectorAll('.trd').forEach((root) => root.addEventListener('click', (e) => {
    const b = e.target.closest('.trd-cardbtn, button.trd-num');
    if (b && !b.disabled && !b.closest('#trd-list-modal')) {
      const chip = e.target.closest('.trd-chip[data-when]');
      openList(b, chip && b.contains(chip) ? chip.dataset.when : '');
      return;
    }
    const db = e.target.closest('.trd-drillbtn');
    if (db) { if (!db.disabled) pickDrill(db); return; }
    if (e.target.closest('#trd-list-back')) { toChooser(); return; }
    const dlb = e.target.closest('#trd-list-download');
    if (dlb) { if (!dlb.disabled) downloadList(dlb); return; }
    if (e.target.closest('#trd-list-close') || e.target.matches('#trd-list-modal')) closeList();
  }));
  document.querySelectorAll('#trd-list-search').forEach((i) => i.addEventListener('input', () => dash.draw('list_rows')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && window.trdPick) closeList(); }, {signal: dash.signal});

  // ---------- Exam stages tab (Staff Connect, 3 Dec 2026) ----------
  // Stage completed (dropdown, one at a time): programs whose last completed stage is that stage.
  // Show (tick any): Late / In next 3 days / In future for their next stage; one table per ticked option.
  const EX_WHEN = [
    ['late', 'Late', 'w-late', 'Next stage is late', 'Late by'],
    ['soon', 'In next 3 days', 'w-soon', 'Next stage due within 3 days', 'Due in'],
    ['later', 'In future', 'w-later', 'Next stage due after 3 days', 'Due in'],
  ];
  const EX_WHEN_LABEL = {late: 'Late', soon: 'In next 3 days', later: 'In future'};
  let exStageName = TRD_EXAM_STAGES[0].name;
  const exShow = new Set(['late', 'soon', 'later']);
  const exStage = () => {
    const d = dash.data('exam_steps');
    return d.status === 'ok' ? d.data.find((s) => s.step === exStageName) || d.data[0] : null;
  };
  const exDays = (r) => {
    if (r.when === 'late') return r.days_late == null ? 'No date' : fmt(r.days_late) + (Number(r.days_late) === 1 ? ' day' : ' days');
    if (r.days_to_due == null) return 'No date';
    const d = Number(r.days_to_due);
    return d <= 0 ? 'Today' : fmt(d) + (d === 1 ? ' day' : ' days');
  };

  dash.draw('ex_stage_select', (sel) => {
    const d = dash.data('exam_steps');
    if (d.status !== 'ok') return;
    sel.replaceChildren(...d.data.map((s) => {
      const o = el('option', null, s.step + ' (' + fmt(s.total) + ')');
      o.value = s.step;
      return o;
    }));
    sel.value = exStageName;
  });
  dash.draw('ex_when_pills', (box) => {
    const s = exStage();
    if (!s) return;
    box.replaceChildren(...EX_WHEN.map(([w, label, cls]) => {
      const b = el('button', 'trd-xpill ' + cls);
      b.type = 'button';
      b.dataset.exwhen = w;
      b.setAttribute('aria-pressed', exShow.has(w) ? 'true' : 'false');
      b.append(el('span', 'trd-xtick', '✓'), document.createTextNode(label), el('b', null, fmt(s[w])));
      return b;
    }));
  });
  dash.draw('ex_note', (node) => {
    const s = exStage();
    if (!s) { node.textContent = ''; return; }
    const kpi = dash.data('kpi');
    const asOf = kpi.status === 'ok' && kpi.data && kpi.data[0] ? kpi.data[0].as_of : '';
    node.textContent = fmt(s.total) + (s.total === 1 ? ' program has' : ' programs have') + ' completed ' + s.short +
      ' as their last stage' + (s.steps.length > 1 ? ' (' + s.steps.join(' or ') + ')' : '') + ' and ' + (s.total === 1 ? 'is' : 'are') + ' waiting for the next stage.' +
      (asOf ? ' Days are counted from the data date, ' + asOf + '.' : '');
  });

  const exTable = (s, [w, label, cls, sub, daysHead]) => {
    const rows = s.rows.filter((r) => r.when === w);
    const col = el('div', 'trd-xcol ' + cls);
    col.dataset.when = w;
    const head = el('div', 'trd-xhead');
    const count = el('span', 'trd-xcount', fmt(rows.length));
    count.dataset.v = rows.length;
    head.append(el('span', 'trd-xname', label), count, el('span', 'trd-xsub', sub));
    const table = el('table', 'trd-table trd-xtable');
    const thead = el('thead');
    const htr = el('tr');
    htr.append(el('th', null, 'District / Exam / Suffix'), el('th', null, 'Last completed'), el('th', null, 'Next stage due'), el('th', 'trd-r', daysHead));
    thead.append(htr);
    const tb = el('tbody');
    if (!rows.length) tb.append(msgRow('No programs here.', 4));
    for (const r of rows) {
      const tr = el('tr');
      tr.dataset.key = String(r.id);
      const who = el('td');
      const sub2 = el('span', 'trd-subline', r.program + (r.suffix ? ' · ' : ''));
      if (r.suffix) sub2.append(el('span', 'trd-xsuf', r.suffix)); // the suffix moves to the next line as a whole
      who.append(el('span', 'trd-xwho', r.district), sub2);
      const last = el('td', null, r.last_done || '—');
      if (r.last_done_on) last.append(el('span', 'trd-subline', r.last_done_on));
      const next = el('td', null, r.due || 'No date');
      next.append(el('span', 'trd-subline', r.step));
      tr.append(who, last, next, el('td', 'trd-xdays', exDays(r)));
      tb.append(tr);
    }
    table.append(thead, tb);
    const body = el('div', 'trd-xbody');
    body.append(table);
    col.append(head, body);
    return col;
  };
  dash.draw('ex_tables', (wrap) => {
    const d = dash.data('exam_steps');
    if (d.status === 'loading') return;
    wrap.classList.remove('dash-skeleton');
    const s = exStage();
    const shown = EX_WHEN.filter(([w]) => exShow.has(w));
    document.querySelectorAll('#trd-ex-download').forEach((b) => {
      b.disabled = !s || !s.rows.some((r) => exShow.has(r.when));
      b.hidden = noDownload;
    });
    if (d.status !== 'ok' || !s) {
      wrap.replaceChildren(el('p', 'trd-note', d.status === 'error' ? "These tables couldn't be worked out from the data." : '—'));
      return;
    }
    if (!shown.length) { wrap.replaceChildren(el('p', 'trd-note', 'Tick Late, In next 3 days or In future above.')); return; }
    wrap.replaceChildren(...shown.map((def) => exTable(s, def)));
  });

  const exRedraw = () => { dash.draw('ex_stage_select'); dash.draw('ex_when_pills'); dash.draw('ex_note'); dash.draw('ex_tables'); };
  const exDownload = async (btn) => {
    const s = exStage();
    if (!s) return;
    const rows = s.rows.filter((r) => exShow.has(r.when));
    if (!rows.length) return;
    showMsg('trd-ex-dl-error', false);
    const dl = await dlPromise;
    if (!dl) return;
    const header = ['Stage completed', 'When', 'State', 'District', 'Program', 'Suffix', 'Last completed', 'Completed on', 'Next stage', 'Next stage due',
      'Late by / due in', 'Days late', 'Days to due', 'Status', 'Program group', 'Program type', 'Month', 'Steps done', 'Steps total', 'Note'];
    const body = rows.map((r) => [
      s.step, EX_WHEN_LABEL[r.when], r.state, r.district, r.program, r.suffix, r.last_done || '', r.last_done_on || '', r.step, r.due || '',
      exDays(r), r.days_late == null ? null : Number(r.days_late), r.days_to_due == null ? null : Number(r.days_to_due),
      r.status, r.group || '', r.program_type, r.month, Number(r.steps_done), Number(r.steps_total), r.note || '']);
    const kpi = dash.data('kpi');
    const asOf = kpi.status === 'ok' && kpi.data && kpi.data[0] ? kpi.data[0].as_of : '';
    const p = dash.params();
    const shown = EX_WHEN.filter(([w]) => exShow.has(w)).map(([, label]) => label);
    const name = ['Train Report', s.step, shown.length === 3 ? 'All' : shown.join(', '), ...[p.state, p.district, p.group].filter(Boolean)].join(' - ')
      .replace(/[\\/:*?"<>|]/g, '-') + (asOf ? ` (${asOf})` : '') + '.xlsx';
    btn.disabled = true;
    try {
      const blob = buildXlsx('Programs', header, body, [30, 15, 14, 16, 26, 24, 30, 13, 30, 13, 14, 10, 11, 13, 26, 15, 10, 10, 10, 32]);
      await dl.save({filename: name, data: blob});
    } catch (err) {
      showMsg('trd-ex-dl-error', true);
    } finally {
      btn.disabled = false;
    }
  };

  document.querySelectorAll('#trd-ex-stage').forEach((sel) => sel.addEventListener('change', () => { exStageName = sel.value; exRedraw(); }));
  document.querySelectorAll('#trd-exam-stages').forEach((sec) => sec.addEventListener('click', (e) => {
    const wp = e.target.closest('[data-exwhen]');
    if (wp) {
      const w = wp.dataset.exwhen;
      if (exShow.has(w)) exShow.delete(w); else exShow.add(w);
      exRedraw();
      return;
    }
    const dlb = e.target.closest('#trd-ex-download');
    if (dlb && !dlb.disabled) exDownload(dlb);
  }));

  // ---------- Overview tab (Staff Connect, 11 Dec 2026) ----------
  // One block per row: the stage just completed on the left, the pending stage on the right split by days waiting.
  // Every number opens the usual pop-up list (with Excel download).
  dash.draw('ov_matrix', (wrap) => {
    const d = dash.data('overview');
    if (d.status === 'loading') return;
    wrap.classList.remove('dash-skeleton');
    if (d.status !== 'ok') {
      wrap.replaceChildren(el('p', 'trd-note', d.status === 'error' ? "This overview couldn't be worked out from the data." : '—'));
      return;
    }
    wrap.replaceChildren(...d.data.map((row) => {
      const where = 'key=' + enc(row.key);
      const block = el('div', 'trd-ovrow');
      block.dataset.key = row.key;
      const side = el('div', 'trd-ovside');
      const total = el('span', 'trd-ovtotal');
      total.append(numButton(row.total, {pick: 'open', ov: row.key}, {source: 'overview', field: 'total', where}),
        document.createTextNode(row.total === 1 ? ' program' : ' programs'));
      side.append(el('span', 'trd-ovdone', row.done), el('span', 'trd-ovsame', '(all equivalent stages)'), total);
      const main = el('div', 'trd-ovmain');
      main.append(el('div', 'trd-ovpending', row.pending));
      const cells = el('div', 'trd-ovcells');
      for (const [age, label] of TRD_OV_AGES) {
        const b = el('button', 'trd-ovcell trd-cardbtn a-' + age);
        b.type = 'button';
        b.dataset.pick = 'open'; b.dataset.ov = row.key; b.dataset.age = age;
        b.disabled = !row[age];
        const num = markEl(el('span', 'trd-big', fmt(row[age])), 'overview', age, where);
        num.dataset.v = row[age];
        b.setAttribute('aria-label', row.pending + ', ' + label.replace('<', 'less than').replace('>', 'more than') + ': ' + row[age] + (row[age] === 1 ? ' program' : ' programs'));
        b.append(el('span', 'trd-ovage', label), num);
        cells.append(b);
      }
      main.append(cells);
      if (row.nodate) {
        const nd = el('p', 'trd-ovnodate');
        nd.append(numButton(row.nodate, {pick: 'open', ov: row.key, age: 'nodate'}, {source: 'overview', field: 'nodate', where}),
          document.createTextNode(' more with no completion date in the tracker'));
        main.append(nd);
      }
      block.append(side, main);
      return block;
    }));
  });
  dash.draw('ov_note', (node) => {
    const kpi = dash.data('kpi');
    const asOf = kpi.status === 'ok' && kpi.data && kpi.data[0] ? kpi.data[0].as_of : '';
    node.textContent = 'Days = ' + (asOf ? 'data date (' + asOf + ')' : 'data date') + ' minus the day the stage was completed. ' +
      'Exams Completed = ' + TRD_OV_STEPS.exam.join(' / ') + '. Analysis = ' + TRD_OV_STEPS.analysis.join(' / ') + '. ' +
      'Programs with no Scanning step move from the exam straight to Analysis Pending.';
  });
})();
};
