// Train Report page for Staff Connect: a small stand-in for the dashboard runtime the page was built on.
// It gives the page the same dash.* functions (calc, draw, data, params, setParams, resetParams, onData),
// so train-report-app.js and train-report-admin.js run unchanged.
// Use: put train-report.html in the page, load the scripts, then call TrainReportPage.mount().
//      Call TrainReportPage.unmount() when the user leaves the page.
(function () {
  // d3.format(',') and d3.group are the only d3 parts the page uses
  const d3 = window.d3 || (window.d3 = {});
  if (!d3.format) d3.format = () => (n) => (n == null || Number.isNaN(Number(n)) ? '' : Number(n).toLocaleString('en-US', {maximumFractionDigits: 3}));
  if (!d3.group) {
    d3.group = (list, key) => {
      const m = new Map();
      for (const x of list) {
        const k = key(x);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(x);
      }
      return m;
    };
  }

  const DEFAULT_PARAMS = {state: '', district: '', group: ''};
  let root = null;
  let calcs = new Map();
  let draws = new Map();
  let datasets = new Map();
  let memo = new Map();
  let listeners = [];
  let params = {...DEFAULT_PARAMS};
  let observer = null;
  let abort = new AbortController();

  const visible = (node) => !node.closest('[hidden]');

  function get(name) {
    if (datasets.has(name)) return datasets.get(name);
    if (memo.has(name)) return memo.get(name);
    const def = calcs.get(name);
    if (!def) return {status: 'error', error: new Error('No data called ' + name)};
    memo.set(name, {status: 'loading'}); // guards against loops
    const inputs = (def.inputs || []).map(get);
    let out;
    if (inputs.some((i) => i.status === 'error')) out = {status: 'error', error: (inputs.find((i) => i.status === 'error') || {}).error};
    else if (inputs.some((i) => i.status !== 'ok')) out = {status: 'loading'};
    else {
      try {
        out = {status: 'ok', data: def.fn(...inputs.map((i) => i.data))};
      } catch (error) {
        console.error('[Train Report] ' + name + ':', error);
        out = {status: 'error', error};
      }
    }
    memo.set(name, out);
    return out;
  }

  function runDraw(name, within) {
    const fn = draws.get(name);
    if (!fn || !root) return;
    const scope = within || root;
    const nodes = [...scope.querySelectorAll('[data-draw="' + name + '"]')];
    if (scope.matches && scope.matches('[data-draw="' + name + '"]')) nodes.unshift(scope);
    for (const node of nodes) {
      if (!visible(node)) continue;
      try { fn(node); } catch (error) { console.error('[Train Report] drawing ' + name + ':', error); }
    }
  }

  function renderAll() {
    for (const name of draws.keys()) runDraw(name);
    for (const fn of listeners) {
      try { fn(); } catch (error) { console.error('[Train Report]', error); }
    }
  }

  function changed() {
    memo = new Map();
    renderAll();
  }

  const dash = {
    get signal() { return abort.signal; },
    calc(name, def) { calcs.set(name, def); },
    draw(name, fn) {
      if (typeof fn === 'function') { draws.set(name, fn); return; }
      runDraw(name);
    },
    data(name) { return get(name); },
    params() { return {...params}; },
    setParams(next) {
      for (const [k, v] of Object.entries(next || {})) params[k] = v == null ? '' : String(v);
      changed();
    },
    resetParams() { params = {...DEFAULT_PARAMS}; changed(); },
    setLink() {},
    onData(fn) { listeners.push(fn); },
  };
  window.dash = dash;

  function setData(name, state) {
    datasets.set(name, state);
    changed();
  }

  // the latest report from the backend, in the shape the page's calcs read (one saved upload)
  function asUpload(latest) {
    if (!latest || !latest.info || !Array.isArray(latest.rows)) return [];
    const i = latest.info;
    return [{batch: 'drive', part: 0, parts: 1, uploaded_at: i.uploaded_at, file: i.file, as_of: i.as_of,
      programs: Number(i.programs) || latest.rows.length, rows_read: i.rows_read, rows: latest.rows, steps: latest.groups || []}];
  }

  async function reload() {
    try {
      const latest = await window.TrainReportBackend.load();
      setData('train_uploads', {status: 'ok', data: asUpload(latest)});
    } catch (error) {
      console.error('[Train Report] could not load the report:', error);
      setData('train_uploads', {status: 'error', error});
    }
  }

  function mount() {
    unmount();
    root = document.getElementById('trd');
    if (!root) throw new Error('Train Report: put train-report.html in the page before calling TrainReportPage.mount().');
    abort = new AbortController();
    calcs = new Map();
    draws = new Map();
    memo = new Map();
    listeners = [];
    params = {...DEFAULT_PARAMS};
    window.trdPick = null;
    datasets = new Map([
      ['train_uploads', {status: 'loading'}],
      ['program_file', {status: 'ok', data: []}],
      ['step_file', {status: 'ok', data: []}],
    ]);
    window.trdMountApp();
    window.trdMountAdmin();
    // a part of the page that becomes visible (a tab, the pop-up) is drawn at that moment
    observer = new MutationObserver((records) => {
      const shown = new Set();
      for (const r of records) if (r.oldValue !== null && !r.target.hidden) shown.add(r.target);
      for (const node of shown) {
        if (!node.isConnected || !visible(node)) continue;
        for (const name of draws.keys()) runDraw(name, node);
      }
    });
    observer.observe(root, {subtree: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true});
    renderAll();
    return reload();
  }

  function unmount() {
    if (observer) observer.disconnect();
    observer = null;
    abort.abort();
    window.trdPick = null;
    root = null;
  }

  window.TrainReportPage = {mount, unmount, reload};
})();
