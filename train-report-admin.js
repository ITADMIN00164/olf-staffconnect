// Admin tab: show which report is in use, and let IT Admin upload a new Train Report.
// The Excel is saved in the IT Admin Drive folder; the page reads the latest report back from there.
window.trdMountAdmin = function () {
  const fmt = d3.format(',');
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  // what the upload box shows: idle | noedit | reading | error | ready | saving | saved
  const up = {state: 'idle', file: '', fileObj: null, result: null, error: '', canSave: true};
  const redraw = () => dash.draw('up_status');
  const setSave = (on) => document.querySelectorAll('#trd-up-save').forEach((b) => { b.disabled = !on; b.hidden = !(up.state === 'ready' || up.state === 'saving'); });

  // ---------- data in use ----------
  dash.draw('info', (node) => {
    const d = dash.data('data_info');
    if (d.status === 'loading') return;
    node.classList.remove('dash-skeleton');
    const row = d.status === 'ok' && d.data ? d.data[0] : null;
    const v = row ? row[node.dataset.field] : null;
    node.textContent = v == null || v === '' ? '—' : typeof v === 'number' ? fmt(v) : String(v);
  });

  // ---------- who may upload ----------
  Promise.resolve(window.TrainReportBackend && window.TrainReportBackend.canUpload ? window.TrainReportBackend.canUpload() : false).then((can) => {
    if (can) return;
    up.canSave = false;
    up.state = 'noedit';
    document.querySelectorAll('#trd-up-file').forEach((i) => { i.disabled = true; });
    redraw();
  }).catch(() => {});

  // ---------- read the chosen file ----------
  document.querySelectorAll('#trd-up-file').forEach((input) => input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    up.file = f.name;
    up.fileObj = f;
    up.result = null;
    up.error = '';
    up.state = 'reading';
    setSave(false);
    redraw();
    try {
      const buf = await f.arrayBuffer();
      up.result = await window.trdTrainReport.readTrainReport(buf);
      up.state = 'ready';
    } catch (err) {
      up.state = 'error';
      up.error = (err && err.message) || 'This file could not be read.';
    }
    setSave(up.state === 'ready' && up.canSave);
    redraw();
  }));

  // ---------- save it for everyone ----------
  document.querySelectorAll('#trd-up-save').forEach((btn) => btn.addEventListener('click', async () => {
    if (up.state !== 'ready' || !up.result) return;
    up.state = 'saving';
    setSave(false);
    redraw();
    try {
      await window.TrainReportBackend.save({file: up.fileObj, result: up.result});
      await window.TrainReportPage.reload();
      up.state = 'saved';
    } catch (err) {
      up.state = 'error';
      up.error = (err && err.message) || 'The report could not be saved. Please try again.';
    }
    setSave(false);
    redraw();
  }));

  // ---------- the upload box ----------
  dash.draw('up_status', (node) => {
    const parts = [];
    if (up.state === 'noedit') parts.push(el('p', 'trd-upmsg', 'Only IT Admin can upload a new report.'));
    if (up.state === 'reading') parts.push(el('p', 'trd-upmsg', 'Reading ' + up.file + '…'));
    if (up.state === 'saving') parts.push(el('p', 'trd-upmsg', 'Saving…'));
    if (up.state === 'error') parts.push(el('p', 'trd-upmsg trd-uperr', up.error));
    if ((up.state === 'ready' || up.state === 'saving') && up.result) {
      const s = up.result.stats, rows = up.result.rows;
      const n = (st) => rows.filter((r) => r.status === st).length;
      parts.push(el('p', 'trd-upmsg', 'Checked ' + up.file + '. This is what the dashboard will show:'));
      const t = el('table', 'trd-table trd-uptable');
      const head = el('tr');
      const body = el('tr');
      for (const [label, v] of [['Data date', s.as_of], ['Programs', s.programs], ['Completed', n('Completed')], ['On time', n('On time')],
        ['Stuck', n('Stuck')], ['Late to start', n('Late to start')], ['Not due yet', n('Not due yet')]]) {
        head.append(el('th', null, label));
        body.append(el('td', null, typeof v === 'number' ? fmt(v) : v));
      }
      const th = el('thead'); th.append(head);
      const tb = el('tbody'); tb.append(body);
      t.append(th, tb);
      const wrap = el('div', 'trd-scroll'); wrap.append(t);
      parts.push(wrap);
      for (const w of up.result.warnings) parts.push(el('p', 'trd-upmsg trd-uperr', w));
    }
    if (up.state === 'saved') parts.push(el('p', 'trd-upmsg trd-upok', 'Done. The dashboard now shows ' + up.file + '. The Excel is saved in the IT Admin Drive folder.'));
    node.replaceChildren(...parts);
  });
  setSave(false);
};
