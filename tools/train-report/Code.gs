/**
 * Train Report backend for Staff Connect (Google Apps Script web app).
 * Create it while signed in as the IT Admin account, so the files belong to IT Admin.
 *
 * - Upload (POST, action=upload): saves the Excel in the IT Admin Drive folder and replaces
 *   train_report_latest.json (the checked report the page shows) in the same folder.
 * - Read (GET, action=latest): returns train_report_latest.json.
 *
 * Script properties (Project Settings > Script properties):
 *   FOLDER_ID     1svk04zZLt2Ai72nBTuOwSvpKLA_33rN-   (IT Admin Drive folder)
 *   ADMIN_EMAILS  comma-separated emails allowed to upload (IT Admin)
 *
 * Deploy: Deploy > New deployment > Web app; Execute as: Me (IT Admin); Who has access: Anyone
 * (the same as the OLF Forms and GR backends). Paste the web app URL into train-report-backend.js.
 *
 * STAFF CONNECT (wired 2 Dec 2026): who is uploading is decided here, never by the browser.
 * The page sends the signed-in person's Firebase ID token (Staff Connect signs people in with
 * Firebase + Google). uploaderEmail_() asks Google's Firebase Auth service whether that token is
 * genuine and current, and takes the email from Google's answer. The email is then checked
 * against ADMIN_EMAILS above, like the OLF Forms backend checks its admin list on the server.
 * Someone who calls this URL directly without IT Admin's own sign-in is refused.
 *
 * After pasting: run checkSetup() once from the editor (it asks for the permissions and
 * checks the folder, ADMIN_EMAILS and the sign-in check).
 */
const FIREBASE_PROJECT_ID = 'olf-staff-connect-b1d54';
// Staff Connect's public web API key (the same one in firebase-config.js; it is not a secret).
// Script property FIREBASE_API_KEY overrides it if it ever changes.
const FIREBASE_API_KEY = 'AIzaSyBmqPjry4Jz0WbETT8ZS6VJX6m-tdhyEFI';
const LATEST_NAME = 'train_report_latest.json';
const CACHE_KEY = 'train_report_latest_v1';
const CACHE_PART = 90000; // CacheService keeps up to 100 KB per value

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'latest';
  if (action !== 'latest') return json_({ok: false, error: 'Unknown action.'});
  try {
    return json_({ok: true, report: readLatest_()});
  } catch (err) {
    return json_({ok: false, error: 'Could not read the Train Report: ' + err.message});
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ok: false, error: 'The request could not be read.'});
  }
  if (body.action !== 'upload') return json_({ok: false, error: 'Unknown action.'});

  const who = checkUploader_(body.token);
  const admins = (prop_('ADMIN_EMAILS') || '').toLowerCase().split(',').map((s) => s.trim()).filter(String);
  const email = who.email;
  if (!email || admins.indexOf(email.toLowerCase()) < 0) {
    // the reason is shown on the page and kept in Executions, so a refusal can be fixed
    const why = !email ? who.why
      : !admins.length ? 'ADMIN_EMAILS is not set in Script properties.'
      : 'Signed in as ' + email + ', which is not in ADMIN_EMAILS.';
    console.warn('Upload refused: ' + why);
    return json_({ok: false, error: 'Only IT Admin can upload a new report. (' + why + ')'});
  }
  const report = body.report || {};
  if (!body.file || !body.file.base64 || !Array.isArray(report.rows) || !report.rows.length) {
    return json_({ok: false, error: 'The file or the checked report is missing. Choose the file again.'});
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return json_({ok: false, error: 'Another upload is running. Please try again in a minute.'});
  try {
    const folder = DriveApp.getFolderById(prop_('FOLDER_ID'));
    const stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH-mm');
    const name = stamp + ' - ' + String(body.file.name || 'Train_Report.xlsx').replace(/[\\/:*?"<>|]/g, '-');
    const excel = folder.createFile(Utilities.newBlob(Utilities.base64Decode(body.file.base64), body.file.mimeType, name));

    const info = {
      file: body.file.name,
      as_of: (report.info && report.info.as_of) || '',
      programs: report.rows.length,
      rows_read: (report.info && report.info.rows_read) || null,
      uploaded_at: new Date().toISOString(),
      uploaded_by: email,
      excel_file_id: excel.getId(),
      excel_url: excel.getUrl(),
    };
    const latest = JSON.stringify({info: info, rows: report.rows, groups: report.groups || []});
    const found = folder.getFilesByName(LATEST_NAME);
    if (found.hasNext()) found.next().setContent(latest);
    else folder.createFile(LATEST_NAME, latest, MimeType.PLAIN_TEXT);
    clearCache_();
    return json_({ok: true, info: info});
  } catch (err) {
    return json_({ok: false, error: 'The report could not be saved: ' + err.message});
  } finally {
    lock.releaseLock();
  }
}

/**
 * STAFF CONNECT: the email of the person signed in to Staff Connect, confirmed by Google, or ''.
 * token = their Firebase ID token (from auth.currentUser.getIdToken() in the page).
 * Google's accounts:lookup only answers for a genuine, unexpired token of this Firebase project,
 * and returns that account's email. Staff Connect signs in with Google only, so the account must
 * have a verified email and a Google sign-in.
 */
function uploaderEmail_(token) {
  return checkUploader_(token).email;
}

/** {email} when Google confirms the sign-in, otherwise {email: '', why: a plain reason}. */
function checkUploader_(token) {
  const no = (why) => ({email: '', why: why});
  if (!token || typeof token !== 'string') return no('No sign-in was sent. Reload Staff Connect and try again.');
  if (token.split('.').length !== 3) return no('The sign-in sent is not a Staff Connect sign-in.');
  // Quick look at the token's own claims first (the real check is Google's answer below).
  let claims;
  try {
    claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(padB64_(token.split('.')[1]))).getDataAsString());
  } catch (err) {
    return no('The sign-in could not be read.');
  }
  if (claims.aud !== FIREBASE_PROJECT_ID || claims.iss !== 'https://securetoken.google.com/' + FIREBASE_PROJECT_ID) {
    return no('The sign-in is for another app (' + claims.aud + '), not Staff Connect.');
  }
  if (!(Number(claims.exp) * 1000 > Date.now())) return no('The sign-in has expired. Reload Staff Connect and try again.');

  const res = lookup_(token);
  if (res.code !== 200) {
    console.warn('Sign-in check refused (' + res.code + '): ' + res.text.slice(0, 300));
    let msg = '';
    try { msg = JSON.parse(res.text).error.message; } catch (err) { msg = res.text.slice(0, 120); }
    return no('Google did not confirm the sign-in: ' + res.code + ' ' + msg);
  }
  const user = (JSON.parse(res.text).users || [])[0];
  if (!user || !user.email) return no('Google found no account for this sign-in.');
  if (user.disabled === true) return no('This account is disabled in Staff Connect sign-in.');
  if (user.localId !== claims.user_id && user.localId !== claims.sub) return no('The sign-in does not match its account.');
  // Staff Connect signs in with Google only: Google itself has confirmed this address.
  const google = (user.providerUserInfo || []).filter((p) => p.providerId === 'google.com');
  if (!google.length) return no('This account did not sign in with Google.');
  const email = String(user.email).trim().toLowerCase();
  const confirmed = user.emailVerified === true || google.some((p) => String(p.email || '').trim().toLowerCase() === email);
  if (!confirmed) return no('Google has not confirmed the email ' + email + '.');
  return {email: email, why: ''};
}

/**
 * Asks Google (Firebase Auth) about an ID token. If the web API key only allows calls from the
 * Staff Connect website, Google refuses a call with no website, so that case is asked again
 * naming the Staff Connect website.
 */
function lookup_(token) {
  const url = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(prop_('FIREBASE_API_KEY') || FIREBASE_API_KEY);
  const ask = (headers) => {
    const opts = {method: 'post', contentType: 'application/json', payload: JSON.stringify({idToken: token}), muteHttpExceptions: true};
    if (headers) opts.headers = headers;
    const r = UrlFetchApp.fetch(url, opts);
    return {code: r.getResponseCode(), text: r.getContentText()};
  };
  let res = ask(null);
  if (res.code === 403 && /referr?er/i.test(res.text)) {
    try {
      res = ask({Referer: prop_('SITE_URL') || 'https://olf-staff-connect-b1d54.web.app/'});
    } catch (err) {
      console.warn('Could not ask again with the website named: ' + err.message);
    }
  }
  return res;
}

function padB64_(s) {
  return s + '==='.slice((s.length + 3) % 4);
}

/**
 * Run once from the editor after pasting (and whenever uploads are refused unexpectedly).
 * Asks for the script's permissions, then checks FOLDER_ID, ADMIN_EMAILS and the sign-in check.
 */
function checkSetup() {
  const folder = DriveApp.getFolderById(prop_('FOLDER_ID'));
  console.log('Folder: ' + folder.getName() + ' (' + folder.getId() + ')');
  console.log('ADMIN_EMAILS: ' + (prop_('ADMIN_EMAILS') || '(not set - nobody can upload)'));
  console.log(folder.getFilesByName(LATEST_NAME).hasNext() ? LATEST_NAME + ' is there.' : 'No report uploaded yet.');
  // A made-up token: Google should answer INVALID_ID_TOKEN. Any other answer means the check cannot work.
  const res = lookup_('not-a-real-token');
  if (/INVALID_ID_TOKEN/.test(res.text)) console.log('Sign-in check: OK (Google answers for the Staff Connect project).');
  else console.warn('Sign-in check is NOT working - uploads will be refused. Google said (' + res.code + '): ' + res.text.slice(0, 300));
}

function readLatest_() {
  const cache = CacheService.getScriptCache();
  const meta = cache.get(CACHE_KEY);
  if (meta) {
    const n = Number(meta);
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(CACHE_KEY + '_' + i);
    const parts = cache.getAll(keys);
    if (keys.every((k) => parts[k] != null)) return JSON.parse(keys.map((k) => parts[k]).join(''));
  }
  const found = DriveApp.getFolderById(prop_('FOLDER_ID')).getFilesByName(LATEST_NAME);
  if (!found.hasNext()) return null;
  const text = found.next().getBlob().getDataAsString('UTF-8');
  const store = {};
  const n = Math.ceil(text.length / CACHE_PART);
  for (let i = 0; i < n; i++) store[CACHE_KEY + '_' + i] = text.slice(i * CACHE_PART, (i + 1) * CACHE_PART);
  try {
    cache.putAll(store, 21600);
    cache.put(CACHE_KEY, String(n), 21600);
  } catch (err) { /* cache is only a speed-up */ }
  return JSON.parse(text);
}

function clearCache_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(CACHE_KEY) || 0);
  const keys = [CACHE_KEY];
  for (let i = 0; i < n; i++) keys.push(CACHE_KEY + '_' + i);
  cache.removeAll(keys);
}

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
