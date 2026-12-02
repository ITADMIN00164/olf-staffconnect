// Train Report page: where the report is read from and saved to.
// Backend: the Apps Script web app in tools/train-report/Code.gs (owned by the IT Admin account). It saves
// each uploaded Excel in the IT Admin Drive folder and keeps the latest checked report as
// train_report_latest.json there.
//
// Wired for Staff Connect (search for "STAFF CONNECT:"):
//   1. url: the Apps Script web app URL after deploying Code.gs.
//   2. canUpload(): app.js's IT Admin check (olfIsItAdmin), the one behind the page on/off toggles.
//   3. authToken(): the signed-in person's Firebase ID token (olfIdToken from app.js). Code.gs checks it
//      with Google before saving, so the browser alone cannot upload.
window.TrainReportBackend = {
  // STAFF CONNECT: paste the /exec URL of the Train Report web app here after deploying Code.gs.
  url: 'https://script.google.com/macros/s/AKfycbxLqeuIce4xlW9JeCRAPdyHuLC3FEXGT4yQyNAwkkaBcYGoRPPwkOLNH99mnc6n4Grh3g/exec',

  // STAFF CONNECT: true only for IT Admin (same check as the IT Admin page toggles in app.js).
  async canUpload() {
    return typeof window.olfIsItAdmin === 'function' && window.olfIsItAdmin() === true;
  },

  // STAFF CONNECT: the Firebase ID token of whoever is signed in; Code.gs confirms it with Google.
  async authToken() {
    return typeof window.olfIdToken === 'function' ? (await window.olfIdToken()) || '' : '';
  },

  checkUrl() {
    if (!/^https:\/\//.test(this.url)) throw new Error('The Train Report backend is not set up yet. Paste the Apps Script web app URL into train-report-backend.js.');
  },

  // Apps Script answers some failures with an HTML page instead of JSON; say so plainly.
  async readJson(res, what) {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error(what + ' The server sent an unexpected reply. Please try again.');
    }
  },

  async load() {
    this.checkUrl();
    const res = await fetch(this.url + '?action=latest&t=' + Date.now(), {method: 'GET'});
    if (!res.ok) throw new Error('Could not load the Train Report (' + res.status + ').');
    const body = await this.readJson(res, 'Could not load the Train Report.');
    if (!body.ok) throw new Error(body.error || 'Could not load the Train Report.');
    return body.report; // {info, rows, groups} or null when nothing is uploaded yet
  },

  // file: the Excel the user picked; result: what train-report-build.js read from it (rows, groups, stats)
  async save({file, result}) {
    this.checkUrl();
    const base64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(new Error('Could not read the file.'));
      r.readAsDataURL(file);
    });
    const payload = {
      action: 'upload',
      token: await this.authToken(),
      file: {name: file.name, mimeType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64},
      report: {
        info: {file: file.name, as_of: result.stats.as_of, programs: result.rows.length, rows_read: result.stats.rows_read},
        rows: result.rows,
        groups: result.groups || [],
      },
    };
    // text/plain keeps the request simple for Apps Script (no CORS pre-check), as forms.js and gr.js do
    const res = await fetch(this.url, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(payload)});
    if (!res.ok) throw new Error('The report could not be saved (' + res.status + '). Please try again.');
    const body = await this.readJson(res, 'The report could not be saved.');
    if (!body.ok) throw new Error(body.error || 'The report could not be saved. Please try again.');
    return body.info;
  },
};
