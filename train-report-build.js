// Reads a Train Report (.xlsx / .xlsm) in the browser and turns Sheet1 into one row per program.
// Rules: program month June 2026 or later; test districts left out; "To Start" rows with no dates are
// template rows and are ignored; an entry with any Abandoned step is left out; when the same exam
// (district + program name + suffix) is entered more than once, the entry with most steps done is used.
// Steps are read in planned order (phase, then planned date). The next step is the one after the
// furthest step marked done; it is late when the tracker marks it Delayed.
(function (root) {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const RANK = {LAUNCH: 0, EXECUTION: 1, ANALYSIS: 2, LEADERBOARD: 3};
  const PHASE = {LAUNCH: 'Launch', EXECUTION: 'Execution', ANALYSIS: 'Analysis', LEADERBOARD: 'Leaderboard'};
  const EXCLUDE = new Set(['Vinoba Testing', 'Bastar_not_used']);
  const FROM_YM = 202606;
  const STATE = {};
  const add = (state, list) => list.forEach((d) => { STATE[d] = state; });
  add('Maharashtra', ['Ahilyanagar', 'Amravati', 'Amravati - MC', 'Bhandara', 'Bid', 'Buldhana', 'Chandrapur', 'Dharashiv',
    'Gadchiroli', 'Gondiya', 'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai Suburban', 'Nagpur', 'Nagpur - ATC',
    'Nagpur - MC', 'Nanded', 'Nandurbar', 'Nashik', 'Nashik - MC', 'PCMC', 'Palghar', 'Pune', 'Raigarh MH', 'Ratnagiri',
    'Sangli - MC', 'Satara', 'Solapur', 'Thane', 'ThaneZP', 'Wardha', 'Washim', 'Yavatmal']);
  add('Chhattisgarh', ['Bastar', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Janjgir - Champa', 'Jashpur', 'Kabirdham',
    'Korba', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Sukma']);
  add('Madhya Pradesh', ['Balaghat', 'Seoni']);
  add('Bihar', ['Begusarai']);
  const STEP_ORDER = ['Program Approval', 'Program Rubrics', 'Format Approval', 'Budget Approval', 'TLM Release on Vinoba', 'Printing',
    'Club Formation & Contest Release', 'Circular Release', 'Students Registration on Avanti',
    'Training / Awareness', 'Training / Awareness (Marketing)', 'Material Sharing/ Resource Uploading', 'Notification',
    'Exam Date', 'EXAM Conducted (As per Schedule)', 'Evaluation-Data Collection', 'Scanning',
    'Analysis', 'Data Analysis+Reports',
    'Results on Vinoba', 'Results on Vinoba (Leaderboard)', 'Evangelization Officers', 'Evangelization Teachers',
    'Evangelization Teachers + Students + Polestars'];
  const NEEDED = ['district', 'program_name', 'program_suffix', 'month', 'year', 'program_type', 'type', 'stage', 'sub-stage', 'scheduled', 'expected', 'status'];
  const DAY = 86400000;

  // ---------- reading the .xlsx (a zip of XML files) ----------
  const P = '(?:[A-Za-z_][\\w.-]*:)?'; // optional namespace prefix, e.g. <x:row>
  const unesc = (s) => s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (m, e) =>
    e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'"
      : String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
  const attr = (s, name) => {
    const m = new RegExp('(?:^|\\s)' + name.replace(':', '\\:') + '="([^"]*)"').exec(s);
    return m ? unesc(m[1]) : null;
  };

  async function unzip(buffer) {
    const bytes = new Uint8Array(buffer), dv = new DataView(buffer);
    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw new Error('This is not an Excel file (.xlsx or .xlsm).');
    const count = dv.getUint16(end + 10, true);
    let p = dv.getUint32(end + 16, true);
    const entries = new Map(), td = new TextDecoder();
    for (let i = 0; i < count && dv.getUint32(p, true) === 0x02014b50; i++) {
      const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
      const name = td.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      entries.set(name.toLowerCase(), {method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true)});
      p += 46 + nameLen + extraLen + commentLen;
    }
    const text = async (name) => {
      const e = entries.get(name.replace(/^\//, '').toLowerCase());
      if (!e) return null;
      const start = e.at + 30 + dv.getUint16(e.at + 26, true) + dv.getUint16(e.at + 28, true);
      const data = bytes.subarray(start, start + e.size);
      if (e.method === 0) return td.decode(data);
      if (e.method !== 8) throw new Error('This Excel file uses a compression the page cannot read.');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    };
    return {text};
  }

  const colIndex = (ref) => {
    let n = 0;
    for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + (c - 64); }
    return n - 1;
  };
  const textRuns = (xml) => {
    let out = '';
    for (const t of xml.matchAll(new RegExp('<' + P + 't\\b[^>]*>([\\s\\S]*?)</' + P + 't>', 'g'))) out += t[1];
    return unesc(out);
  };

  async function readSheet(buffer, wanted) {
    const z = await unzip(buffer);
    const wb = await z.text('xl/workbook.xml');
    if (!wb) throw new Error('This is not an Excel workbook.');
    const sheets = [...wb.matchAll(new RegExp('<' + P + 'sheet\\b([^>]*?)/?>', 'g'))]
      .map((m) => ({name: attr(m[1], 'name'), rid: attr(m[1], 'r:id')}));
    const sheet = sheets.find((s) => s.name === wanted) || sheets[0];
    if (!sheet) throw new Error('The workbook has no sheets.');
    const rels = (await z.text('xl/_rels/workbook.xml.rels')) || '';
    const rel = [...rels.matchAll(new RegExp('<' + P + 'Relationship\\b([^>]*?)/?>', 'g'))]
      .map((m) => ({id: attr(m[1], 'Id'), target: attr(m[1], 'Target')})).find((r) => r.id === sheet.rid);
    if (!rel) throw new Error('Could not find the sheet "' + sheet.name + '" in the file.');
    const path = rel.target.startsWith('/') ? rel.target.slice(1) : 'xl/' + rel.target;
    const ssXml = await z.text('xl/sharedStrings.xml');
    const shared = ssXml ? [...ssXml.matchAll(new RegExp('<' + P + 'si\\b[^>]*>([\\s\\S]*?)</' + P + 'si>', 'g'))]
      .map((m) => textRuns(m[1].replace(new RegExp('<' + P + 'rPh\\b[\\s\\S]*?</' + P + 'rPh>', 'g'), ''))) : [];
    const xml = await z.text(path);
    const rows = [];
    const rowRe = new RegExp('<' + P + 'row\\b[^>]*?(?:/>|>([\\s\\S]*?)</' + P + 'row>)', 'g');
    const cellRe = new RegExp('<' + P + 'c\\b([^>]*?)(?:/>|>([\\s\\S]*?)</' + P + 'c>)', 'g');
    const valRe = new RegExp('<' + P + 'v>([\\s\\S]*?)</' + P + 'v>');
    for (const rm of xml.matchAll(rowRe)) {
      const cells = [];
      let next = 0;
      if (rm[1]) {
        for (const cm of rm[1].matchAll(cellRe)) {
          const a = cm[1], inner = cm[2] || '';
          const ref = attr(a, 'r');
          const ci = ref ? colIndex(ref) : next;
          next = ci + 1;
          const t = attr(a, 't');
          let v = null;
          if (t === 'inlineStr') v = textRuns(inner);
          else {
            const vm = valRe.exec(inner);
            if (vm) {
              const raw = vm[1];
              v = t === 's' ? shared[Number(raw)] : t === 'str' || t === 'e' ? unesc(raw) : t === 'b' ? raw === '1' : Number(raw);
            }
          }
          cells[ci] = v;
        }
      }
      rows.push(cells);
    }
    return {sheetName: sheet.name, header: (rows[0] || []).map((h) => (h == null ? '' : String(h).trim())), rows: rows.slice(1)};
  }

  // ---------- dates ----------
  const MON = {jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11};
  const toDate = (v) => {
    let t = null;
    if (typeof v === 'number' && Number.isFinite(v)) t = Date.UTC(1899, 11, 30) + Math.round(v) * DAY;
    else if (typeof v === 'string') {
      const s = v.trim();
      let m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/.exec(s);
      if (m && m[2].toLowerCase() in MON) {
        const yy = Number(m[3]);
        t = Date.UTC(yy < 69 ? 2000 + yy : 1900 + yy, MON[m[2].toLowerCase()], Number(m[1]));
      } else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    }
    if (t == null || Number.isNaN(t) || new Date(t).getUTCFullYear() < 2000) return null; // 01-Jan-70 = blank
    return t;
  };
  const fmtDate = (t) => {
    const d = new Date(t);
    return String(d.getUTCDate()).padStart(2, '0') + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  };

  // ---------- one row per program ----------
  function buildPrograms(sheet) {
    const H = sheet.header.map((h) => h.toLowerCase());
    const missing = NEEDED.filter((n) => !H.includes(n));
    if (missing.length) throw new Error('This file does not look like the Train Report. Missing column(s): ' + missing.join(', ') + '.');
    const ix = Object.fromEntries(NEEDED.map((n) => [n, H.indexOf(n)]));
    const str = (v) => (v == null ? '' : String(v).trim());
    const recs = sheet.rows.map((c, i) => {
      const month = c[ix.month] == null ? '' : String(c[ix.month]);
      const year = Number(c[ix.year]);
      const mo = MONTHS.indexOf(month) + 1;
      const stage = c[ix.stage] == null ? '' : String(c[ix.stage]);
      return {
        i, district: str(c[ix.district]), program: str(c[ix.program_name]), suffix: str(c[ix.program_suffix]),
        month, year, ym: mo > 0 && Number.isFinite(year) ? year * 100 + mo : NaN,
        program_type: c[ix.program_type] == null ? 'nan' : String(c[ix.program_type]),
        type: c[ix.type] == null ? 'nan' : String(c[ix.type]),
        stage, rk: stage in RANK ? RANK[stage] : NaN,
        sub: c[ix['sub-stage']] == null ? 'nan' : String(c[ix['sub-stage']]).trim(),
        sd: toDate(c[ix.scheduled]), ed: toDate(c[ix.expected]),
        status: c[ix.status] == null ? '' : String(c[ix.status]),
      };
    });
    // data date: the tracker marks a step Delayed when its planned date is before this day
    let maxLate = null, minOnTime = null;
    for (const r of recs) {
      if (r.sd == null) continue;
      if (r.status === 'Delayed' && (maxLate == null || r.sd > maxLate)) maxLate = r.sd;
      if (r.status === 'On Schedule' && (minOnTime == null || r.sd < minOnTime)) minOnTime = r.sd;
    }
    if (maxLate == null) throw new Error('Could not work out the data date: no step is marked Delayed.');
    const asOf = maxLate + DAY;
    const warnings = [];
    if (minOnTime != null && asOf > minOnTime) warnings.push('Some steps marked On Schedule are dated before ' + fmtDate(asOf) + '.');
    // a new entry of the same exam starts when the phase goes back (e.g. LEADERBOARD -> LAUNCH)
    const prev = new Map(), instNo = new Map();
    for (const r of recs) {
      r.key = r.district + '\u0001' + r.program + '\u0001' + r.suffix;
      const p = prev.has(r.key) ? prev.get(r.key) : undefined;
      if (p === undefined || Number.isNaN(p) || r.rk < p) instNo.set(r.key, (instNo.get(r.key) || 0) + 1);
      r.inst = instNo.get(r.key);
      prev.set(r.key, r.rk);
    }
    const inScope = recs.filter((r) => r.ym >= FROM_YM && !EXCLUDE.has(r.district));
    const stats = {rows_read: recs.length, rows_in_scope: inScope.length, exams_in_scope: new Set(inScope.map((r) => r.key)).size};
    const byKey = new Map();
    for (const r of inScope) {
      if (r.status === 'To Start') continue;
      if (!byKey.has(r.key)) byKey.set(r.key, new Map());
      const m = byKey.get(r.key);
      if (!m.has(r.inst)) m.set(r.inst, []);
      m.get(r.inst).push(r);
    }
    const nanLast = (a, b) => (a == null || Number.isNaN(a) ? (b == null || Number.isNaN(b) ? 0 : 1) : b == null || Number.isNaN(b) ? -1 : a - b);
    const out = [];
    let abandoned = 0, duplicates = 0;
    for (const [, insts] of byKey) {
      const list = [...insts.keys()].sort((a, b) => a - b).map((k) => {
        const rows = insts.get(k).slice().sort((a, b) => nanLast(a.rk, b.rk) || nanLast(a.sd, b.sd) || a.i - b.i);
        return {rows, abandoned: rows.some((r) => r.status === 'Abandoned'), done: rows.filter((r) => r.status === 'Completed').length};
      });
      if (list.length > 1) duplicates += 1;
      const live = list.filter((x) => !x.abandoned);
      if (!live.length) { abandoned += 1; continue; }
      let best = live[0];
      for (const x of live) if (x.done > best.done) best = x;
      const rows = best.rows, n = rows.length;
      let last = -1;
      rows.forEach((r, j) => { if (r.status === 'Completed') last = j; });
      const gaps = last >= 0 ? rows.slice(0, last + 1).filter((r) => r.status !== 'Completed').length : 0;
      const r0 = rows[0];
      const rec = {
        state: STATE[r0.district] || 'Other', district: r0.district, program: r0.program, suffix: r0.suffix,
        program_type: r0.program_type, type: r0.type, month: r0.month + ' ' + Math.trunc(r0.year), ym: r0.ym,
        steps_total: n, steps_done: best.done, skipped_steps: gaps, note: '',
      };
      if (last === n - 1) {
        Object.assign(rec, {status: 'Completed', phase: 'Completed', step: '', step_rank: null, due: '', days_to_due: null, days_late: null});
        if (gaps) rec.note = gaps + ' earlier step(s) not marked done';
      } else {
        const cur = rows[last + 1];
        const rank = STEP_ORDER.indexOf(cur.sub);
        Object.assign(rec, {
          phase: PHASE[cur.stage] || cur.stage, step: cur.sub, step_rank: rank >= 0 ? rank : STEP_ORDER.length,
          due: cur.sd != null ? fmtDate(cur.sd) : '', days_to_due: cur.sd != null ? Math.round((cur.sd - asOf) / DAY) : null,
        });
        if (cur.status === 'Delayed') {
          rec.days_late = cur.sd != null ? Math.round((asOf - cur.sd) / DAY) : null;
          rec.status = last >= 0 ? 'Stuck' : 'Late to start';
          if (cur.sd == null) rec.note = 'No dates entered in tracker';
        } else {
          rec.days_late = null;
          rec.status = last >= 0 ? 'On time' : 'Not due yet';
        }
        if (gaps) rec.note = gaps + ' earlier step(s) not marked done';
      }
      if (last >= 0) {
        rec.last_done = rows[last].sub;
        rec.last_done_on = rows[last].ed != null ? fmtDate(rows[last].ed) : '';
      } else {
        rec.last_done = ''; rec.last_done_on = '';
      }
      rec._steps = [...new Set(rows.map((r) => r.stage + ' > ' + r.sub))].sort().join('\u0002');
      out.push(rec);
    }
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    // program groups: program types whose usual list of steps is the same
    const stepCount = new Map();
    for (const r of out) {
      if (!stepCount.has(r.program_type)) stepCount.set(r.program_type, new Map());
      const m = stepCount.get(r.program_type);
      m.set(r._steps, (m.get(r._steps) || 0) + 1);
    }
    const usual = new Map();
    for (const [pt, m] of stepCount) {
      let best = null, n = -1;
      for (const [s, c] of m) if (c > n || (c === n && s < best)) { best = s; n = c; }
      usual.set(pt, best);
    }
    const bySteps = new Map();
    for (const [pt, s] of usual) {
      if (!bySteps.has(s)) bySteps.set(s, []);
      bySteps.get(s).push(pt);
    }
    const groupOf = new Map(), typeOfPt = new Map();
    for (const r of out) if (!typeOfPt.has(r.program_type)) typeOfPt.set(r.program_type, r.type);
    const groups = [];
    for (const [s, pts] of bySteps) {
      const label = pts.slice().sort((a, b) => a.localeCompare(b)).join(' + ');
      for (const pt of pts) groupOf.set(pt, label);
      // the group's usual steps, so the board can show steps with no program waiting
      for (const one of s.split('\u0002')) {
        const cut = one.indexOf(' > ');
        const stage = one.slice(0, cut), sub = one.slice(cut + 3);
        const rank = STEP_ORDER.indexOf(sub);
        groups.push({group: label, type: typeOfPt.get(pts[0]), phase: PHASE[stage] || stage, step: sub, phase_rank: stage in RANK ? RANK[stage] : 9, step_rank: rank >= 0 ? rank : STEP_ORDER.length});
      }
    }
    groups.sort((a, b) => cmp(a.group, b.group) || a.phase_rank - b.phase_rank || a.step_rank - b.step_rank || cmp(a.step, b.step));
    for (const r of out) { r.group = groupOf.get(r.program_type); delete r._steps; }
    out.sort((a, b) => cmp(a.state, b.state) || cmp(a.district, b.district) || cmp(a.program_type, b.program_type) ||
      a.ym - b.ym || cmp(a.program, b.program) || cmp(a.suffix, b.suffix));
    const asOfText = fmtDate(asOf);
    out.forEach((r, k) => { r.id = k + 1; r.as_of = asOfText; });
    Object.assign(stats, {programs: out.length, abandoned_left_out: abandoned, entered_more_than_once: duplicates, as_of: asOfText});
    return {rows: out, stats, warnings, groups};
  }

  async function readTrainReport(buffer) {
    const sheet = await readSheet(buffer, 'Sheet1');
    return buildPrograms(sheet);
  }

  root.trdTrainReport = {readTrainReport, readSheet, buildPrograms};
})(typeof window !== 'undefined' ? window : globalThis);
