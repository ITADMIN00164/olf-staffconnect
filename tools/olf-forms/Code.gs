/**
 * OLF Staff Connect - OLF Forms backend
 * Standalone Apps Script living inside the Drive folder "OLF-Forms".
 *
 * Data store: a spreadsheet "OLF Forms Data" created inside the same folder
 * on first run. Sheets: Protect (form defs), Admin, Responses (index only),
 * Activity Log, and the hand-filled Previous Answers. Each form also has its
 * own workbook holding its answers.
 *
 * Most writes are additive: admins are removed by an active flag, and edits
 * log the previous answers first. Two things do delete: Delete form trashes
 * that form's workbook and its index rows, and replacing a colleague's entry
 * removes their row (both are written to the Activity Log beforehand).
 *
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me
 *   Who has access: Anyone
 * Remember: editing this file alone does NOT update the /exec URL.
 * You must create a NEW deployment version every time.
 */

/* ------------------------------------------------------------------ config */

/**
 * OPTIONAL override. Leave it empty and the script finds the folder it lives
 * in by itself, which is what you want - a hand-copied ID is the one thing
 * here that can silently be wrong ("No item with the given ID could be
 * found"). Only set this if you deliberately want the data written to a
 * DIFFERENT folder from the one holding this script.
 */
var FOLDER_ID = '';
var DATA_FILE_NAME = 'OLF Forms Data';

/* Every form gets its own spreadsheet in the same folder, so responses for
   one form never pile up alongside another's. Inside each of those:
     Sheet 1  Config     - the form definition, in readable rows
     Sheet 2  Responses  - one row per entry, one COLUMN per question
   The master workbook below keeps only cross-form things: the registry of
   forms, the admin sheet, the activity log, and a metadata-only index of
   responses (no answers) so "your submissions" stays fast. */
var FORM_FILE_PREFIX = 'OLF Form - ';
var FORM_SHEETS = { CONFIG: 'Config', RESPONSES: 'Responses' };

/* Fixed columns on a per-form Responses sheet. Question columns are appended
   after these, and any question added later appends further right - nothing
   is ever moved or removed. */
var FORM_RESP_HEADERS = [
  'responseId', 'submittedAt', 'respondentName', 'respondentEmail',
  'entryLabel', 'entryKey', 'entryDept', 'score', 'maxScore',
  'editedAt', 'editedBy', 'editCount', 'clientSubmitId', 'answersJSON'
];

var SHEETS = {
  // TODO(Onkar): confirm this name. You said "protect" over voice - if you
  // meant "Pre-Test" or something else, change this one string only.
  FORMS: 'Protect',
  ADMINS: 'Admin',
  RESPONSES: 'Responses',
  LOG: 'Activity Log',
  // Filled by hand (File > Import) once a review round closes. Not created
  // or repaired by sheetFor(): its answer columns are whatever was imported.
  PREV: 'Previous Answers',
  // Filled by hand too: one row per employee, any columns. Forms fill
  // questions from it (q.autofill = 'details:<column heading>').
  DETAILS: 'Employee Details'
};

/**
 * Previous Answers: one row per employee, these columns in any order, then
 * one column per question headed with the question text.
 *   email | name | employeeId | designation | round | reviewer | reviewDate
 * A form question links to one answer column by its heading (q.prev). When
 * the person filling a one-entry-per-employee form picks an employee, the
 * page asks for that employee's row and shows the linked answers in a pop-up.
 * An employee with rows from several rounds gets the LOWEST row, so add each
 * new round below the last one.
 */
var PREV_META = ['email', 'name', 'employeeId', 'designation', 'round',
                 'reviewer', 'reviewDate'];

/**
 * Employee Details: one row per employee with any columns, e.g. a sheet
 * imported straight from the HR master. A row is matched to the employee
 * picked on a form by its email column (any heading with "mail" in it), or
 * failing that by the column whose values look like OLF-25-119. A question
 * set to fill from a column gets that employee's value, read in the same
 * getPrevious request as last quarter's answers, so it costs no extra call.
 * Only the columns a form actually uses are ever sent to the browser.
 */

/**
 * The authoritative list of Forms admins. This is the ONLY server-side truth
 * about who may create forms and read responses, so fill it in.
 *
 * Nothing in the UI can edit this list - by design. Changing who is a Forms
 * admin means editing this line and redeploying.
 */
var SUPER_ADMINS = [
  'itadmin@openlinksfoundation.org',
  'omkarsinare@openlinksfoundation.org'
];

/**
 * When true, anyone whose browser says their app role is "admin" is treated
 * as a Forms admin. The role arrives from the browser and is trivially
 * forged, so this stays false: admin access is SUPER_ADMINS above plus the
 * active rows of the Admin sheet, both decided here on the server.
 */
var TRUST_CLIENT_ADMIN_ROLE = false;

// 'actions' = log writes and form opens. 'all' = also log every list load.
var LOG_LEVEL = 'actions';

/**
 * A form's own spreadsheet is the record; the master Responses sheet is only
 * an index of it, kept so "your submissions" and the response counts need one
 * read instead of one per form. Delete a row by hand from a form's sheet and
 * the two disagree, so the index is reconciled against the sheets:
 *   - always, for a form whose responses or detail are being read anyway
 *   - for this many forms per page load, cycling through them, so no single
 *     load pays for all of them
 *   - for every form when Refresh is pressed, or diagReconcileAll() is run
 */
var RECONCILE_BUDGET = 6;

/**
 * Google Sheets refuses any cell over 50,000 characters. A 38-question form
 * with long written answers comes to well over 100,000 as a single JSON
 * blob, so answersJSON is split across answersJSON, answersJSON2, ... and
 * joined back on read. Kept under the limit with room to spare.
 */
var CELL_MAX = 45000;

var TZ = 'Asia/Kolkata';
var CACHE_TTL = 300; // seconds

var HEADERS = {};
HEADERS[SHEETS.FORMS] = [
  'formId', 'title', 'description', 'questionsJSON', 'status',
  'allowMultiple', 'scored', 'openFrom', 'openUntil',
  'createdBy', 'createdAt', 'updatedBy', 'updatedAt',
  // Appended, so an existing sheet gains these on the right without any
  // reshuffling of columns that already hold data.
  'audience', 'audienceEmails', 'multiMode',
  // Where this form's own spreadsheet lives.
  'dataFileId', 'dataFileUrl',
  // Set by the browser once per editing session, so a retried save updates
  // the form it already created instead of adding a second one.
  'clientFormId',
  // For 'one entry per employee': which departments the colleague may come
  // from. Empty means any department.
  'entryDepts',
  // A long form's questions are split across questionsJSON, questionsJSON2,
  // questionsJSON3 (see CELL_MAX), and joined back on read.
  'questionsJSON2', 'questionsJSON3'
];
HEADERS[SHEETS.ADMINS] = [
  'email', 'name', 'addedBy', 'addedAt', 'active', 'removedBy', 'removedAt'
];
HEADERS[SHEETS.RESPONSES] = [
  'responseId', 'formId', 'formTitle', 'respondentEmail', 'respondentName',
  'submittedAt', 'clientSubmitId', 'score', 'maxScore', 'answersJSON',
  // Appended. entryKey is what makes a repeat entry unique - an employee
  // email, or a date - and is blank on single-submission forms.
  'entryKey', 'entryLabel', 'editedAt', 'editedBy', 'editCount', 'entryDept'
];
HEADERS[SHEETS.LOG] = [
  'logId', 'timestamp', 'actorEmail', 'actorName', 'action',
  'entityType', 'entityId', 'details'
];

/* ------------------------------------------------------------- entry points */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'ping';
  if (action === 'ping') {
    return jsonOut({ ok: true, service: 'OLF Forms', time: nowIST() });
  }
  return jsonOut({ ok: false, error: 'Use POST for ' + action });
}

function doPost(e) {
  var req = {};
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    console.error('doPost: bad JSON body - ' + err);
    return jsonOut({ ok: false, error: 'Malformed request body' });
  }

  var action = req.action || '';
  var started = new Date().getTime();
  var bodyLen = (e && e.postData && e.postData.contents)
    ? e.postData.contents.length : 0;
  var actor = {
    email: String(req.userEmail || '').trim().toLowerCase(),
    name: String(req.userName || '').trim(),
    role: String(req.userRole || '').trim().toLowerCase()
  };

  try {
    if (!actor.email) throw new Error('Missing userEmail');

    switch (action) {
      case 'bootstrap':      return jsonOut(hBootstrap(actor, req));
      case 'getForm':        return jsonOut(hGetForm(actor, req));
      case 'submitResponse': return jsonOut(hSubmitResponse(actor, req));
      case 'updateResponse': return jsonOut(hUpdateResponse(actor, req));
      case 'getMyResponses': return jsonOut(hGetMyResponses(actor, req));
      case 'getPrevious':    return jsonOut(hGetPrevious(actor, req));
      case 'saveForm': {
        var savedOut = hSaveForm(actor, req);
        console.log('saveForm timing: ' + (new Date().getTime() - started) +
                    'ms for a ' + bodyLen + ' char payload');
        return jsonOut(savedOut);
      }
      case 'setFormStatus':  return jsonOut(hSetFormStatus(actor, req));
      case 'deleteForm':     return jsonOut(hDeleteForm(actor, req));
      case 'getResponses':   return jsonOut(hGetResponses(actor, req));
      case 'getFormDetail':  return jsonOut(hGetFormDetail(actor, req));
      case 'getActivityLog': return jsonOut(hGetActivityLog(actor, req));
      case 'getAdmins':      return jsonOut(hGetAdmins(actor, req));
      case 'addAdmin':       return jsonOut(hAddAdmin(actor, req));
      case 'removeAdmin':    return jsonOut(hRemoveAdmin(actor, req));
      default:
        throw new Error('Unknown action: ' + action);
    }
  } catch (err) {
    // Errors come back as JSON so the execution still shows "Completed".
    // Distinguish success from failure via console.log / console.error only.
    console.error('doPost[' + action + '] FAILED for ' + actor.email +
                  ' after ' + (new Date().getTime() - started) + 'ms' +
                  ' (payload ' + bodyLen + ' chars) - ' +
                  (err && err.message ? err.message : err));
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/* ---------------------------------------------------------------- handlers */

function hBootstrap(actor, req) {
  var admin = isFormsAdmin(actor);

  // Keeps the index honest without ever making one page load slow. Refresh
  // asks for the lot, because that is the gesture someone makes right after
  // editing a sheet by hand.
  try {
    var dropped = reconcileSome(req && req.reconcileAll ? null : RECONCILE_BUDGET);
    if (dropped) {
      console.log('bootstrap: reconciled away ' + dropped + ' stale row(s)');
    }
  } catch (rErr) {
    console.error('bootstrap: reconcile skipped - ' + rErr);
  }
  // Admins see every form regardless of audience, so they can manage them.
  // Members only ever see forms addressed to them.
  var forms = admin ? listForms(true, null) : listForms(false, actor.email);
  // Folded in so the page needs one request, not two, on every open. On a
  // weak rural connection the second round trip was the slowest thing here.
  var mine = responsesBy(actor.email, null, false);
  if (LOG_LEVEL === 'all') logActivity(actor, 'app_open', 'app', '', { admin: admin });
  console.log('bootstrap ok: ' + actor.email + ' admin=' + admin +
              ' forms=' + forms.length + ' mine=' + mine.length);
  var out = {
    ok: true,
    isAdmin: admin,
    user: { email: actor.email, name: actor.name },
    forms: forms,
    myResponses: mine,
    serverTime: nowIST()
  };
  // The builder offers these as "show last quarter's answer" links.
  if (admin) {
    try {
      var ps = previousSummary();
      out.prevFields = ps.fields;
      out.prevRows = ps.rows;
    } catch (pErr) {
      console.error('bootstrap: Previous Answers unreadable - ' + pErr);
      out.prevFields = [];
      out.prevRows = 0;
    }
    // ...and these as "fill in automatically" sources.
    try {
      var ds = detailsSummary();
      out.detailFields = ds.fields;
      out.detailRows = ds.rows;
    } catch (dErr) {
      console.error('bootstrap: Employee Details unreadable - ' + dErr);
      out.detailFields = [];
      out.detailRows = 0;
    }
  }
  return out;
}

function hGetForm(actor, req) {
  var formId = String(req.formId || '');
  var row = findFormRow(formId);
  if (!row) throw new Error('Form not found: ' + formId);

  var form = rowToForm(row.values);
  var admin = isFormsAdmin(actor);

  if (!admin && form.status !== 'published') {
    throw new Error('This form is not open right now.');
  }
  if (!admin && !inAudience(form, actor.email)) {
    console.log('getForm denied: ' + actor.email + ' not in audience for ' + formId);
    throw new Error('This form was not sent to you.');
  }

  // Answers come from the form's own sheet; pre-split entries fall back to
  // whatever is still in the master row.
  var mine = responsesBy(actor.email, formId, false);
  var answersById = {};
  readFormResponses(form).forEach(function (r) {
    answersById[r.responseId] = r.answers;
  });
  legacyResponses(formId).forEach(function (r) {
    if (answersById[r.responseId] === undefined) {
      answersById[r.responseId] = r.answers;
    }
  });
  mine.forEach(function (r) { r.answers = answersById[r.responseId] || {}; });

  // Single-submission form, already done: nothing left to do here.
  if (!admin && !form.allowMultiple && mine.length > 0) {
    return {
      ok: true, form: publicForm(form, admin), alreadySubmitted: true,
      submittedAt: mine[0].submittedAt,
      // Sent back so the person can read what they submitted, now that the
      // dashboard no longer lists it.
      myEntries: mine
    };
  }

  var window_ = formWindow(form);
  if (!admin && !window_.open) {
    throw new Error(window_.reason);
  }

  logActivity(actor, 'form_open', 'form', formId, { title: form.title });
  console.log('getForm ok: ' + formId + ' by ' + actor.email +
              ' entries=' + mine.length);
  // A broken Employee Details tab must never stop a form from opening.
  var details = null;
  try {
    details = formDetails(form);
  } catch (dErr) {
    console.error('getForm: Employee Details unreadable - ' + dErr);
  }
  return {
    ok: true,
    form: publicForm(form, admin),
    // Employee Details values for every employee, sent once with the form so
    // picking an employee fills them at once, with no request.
    employeeDetails: details,
    alreadySubmitted: false,
    // Repeat entries the person has already recorded, so the UI can list
    // them, offer edits, and stop the same key being used twice.
    myEntries: form.allowMultiple ? mine : [],
    // Per-employee forms: who else has already been recorded, and by whom,
    // so the picker can say so before anything is submitted.
    takenKeys: admin ? [] : takenEntryKeys(form, actor.email),
    windowOpen: window_.open,
    windowReason: window_.reason
  };
}

function hSubmitResponse(actor, req) {
  var formId = String(req.formId || '');
  var clientSubmitId = String(req.clientSubmitId || '');
  if (!clientSubmitId) throw new Error('Missing clientSubmitId');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('Server busy, please try again in a moment.');
  }

  try {
    var sh = sheetFor(SHEETS.RESPONSES);
    var idx = headerIndex(sh);
    var data = sh.getDataRange().getValues();

    // Dedup on clientSubmitId - a retry must never create a second row.
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][idx.clientSubmitId]) === clientSubmitId) {
        console.log('submitResponse dedup hit: ' + clientSubmitId);
        return {
          ok: true, duplicate: true,
          responseId: String(data[i][idx.responseId]),
          submittedAt: String(data[i][idx.submittedAt])
        };
      }
    }

    var row = findFormRow(formId);
    if (!row) throw new Error('Form not found: ' + formId);
    var form = rowToForm(row.values);
    if (form.status !== 'published') throw new Error('This form is closed.');
    if (!isFormsAdmin(actor) && !inAudience(form, actor.email)) {
      console.log('submitResponse denied: ' + actor.email + ' not in audience');
      throw new Error('This form was not sent to you.');
    }

    var window_ = formWindow(form);
    if (!window_.open) throw new Error(window_.reason);

    var entry = normalizeEntryKey(form, req);
    var perEmployee = form.allowMultiple && form.multiMode === 'employee';

    for (var j = 1; j < data.length; j++) {
      if (String(data[j][idx.formId]) !== formId) continue;

      var owner = lower(data[j][idx.respondentEmail]);
      var mine_ = owner === actor.email;

      if (!form.allowMultiple) {
        if (mine_) throw new Error('You have already submitted this form.');
        continue;                       // somebody else's own submission
      }

      var existing = String(data[j][idx.entryKey] === undefined
        ? '' : data[j][idx.entryKey]);
      if (form.multiMode === 'date') existing = dstr(existing);
      else existing = lower(existing);
      if (!existing || existing !== entry.key) continue;

      if (mine_) {
        throw new Error('You already have an entry for ' + entry.label +
                        '. Open it to make changes.');
      }

      // A date belongs to the person reporting it, so two people may each
      // have one. An employee record does not: it is the same record twice.
      if (!perEmployee) continue;

      var heldBy = String(data[j][idx.respondentName] || owner);
      var heldOn = tstr(data[j][idx.submittedAt]);
      var heldId = String(data[j][idx.responseId]);

      if (!req.override) {
        // Not an error: the browser asks whether to replace it.
        console.log('submitResponse conflict: ' + entry.key + ' on ' + formId +
                    ' already held by ' + owner);
        return {
          ok: true, conflict: true,
          entryKey: entry.key, entryLabel: entry.label,
          heldBy: heldBy, heldByEmail: owner, heldOn: heldOn,
          responseId: heldId
        };
      }

      // Replacing: the whole previous row goes to the log before it goes.
      var prior = allResponses(form).filter(function (r) {
        return r.responseId === heldId;
      })[0] || {};
      logActivity(actor, 'entry_override', 'response', heldId, {
        formId: formId, entryKey: entry.key, entryLabel: entry.label,
        takenFrom: owner, takenFromName: heldBy, originallyAt: heldOn,
        previousAnswers: prior.answers || {},
        previousScore: prior.score, previousMaxScore: prior.maxScore
      });
      deleteResponseEverywhere(form, heldId);
      console.log('submitResponse override: ' + entry.key + ' moved from ' +
                  owner + ' to ' + actor.email);
      break;                            // the row is gone; carry on and write
    }

    var answers = req.answers || {};
    var missing = requiredMissing(form.questions, answers);
    if (missing.length) {
      throw new Error('Please answer: ' + missing.join(', '));
    }

    var marks = form.scored ? scoreAnswers(form.questions, answers)
                            : { score: '', maxScore: '' };
    var responseId = 'RSP-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    var ts = nowIST();

    var out = new Array(HEADERS[SHEETS.RESPONSES].length);
    out[idx.responseId] = responseId;
    out[idx.formId] = formId;
    out[idx.formTitle] = form.title;
    out[idx.respondentEmail] = actor.email;
    out[idx.respondentName] = actor.name;
    out[idx.submittedAt] = ts;
    out[idx.clientSubmitId] = clientSubmitId;
    out[idx.score] = marks.score;
    out[idx.maxScore] = marks.maxScore;
    // Answers live in the form's own spreadsheet. Kept blank here so the
    // master index stays small, and the column stays for older rows.
    out[idx.answersJSON] = '';
    out[idx.entryKey] = entry.key;
    out[idx.entryLabel] = entry.label;
    out[idx.entryDept] = entry.dept || '';
    out[idx.editedAt] = '';
    out[idx.editedBy] = '';
    out[idx.editCount] = 0;

    // The form's own sheet is the record of the answers; the master row is a
    // metadata index, so answersJSON is left blank there from now on.
    appendFormResponse(form, {
      responseId: responseId, submittedAt: ts,
      respondentName: actor.name, respondentEmail: actor.email,
      entryKey: entry.key, entryLabel: entry.label, entryDept: entry.dept,
      score: marks.score, maxScore: marks.maxScore,
      clientSubmitId: clientSubmitId, answers: answers
    });

    sh.appendRow(out);
    SpreadsheetApp.flush();

    bumpDataVersion();
    logActivity(actor, 'form_submit', 'response', responseId, {
      formId: formId, title: form.title, score: marks.score,
      entryKey: entry.key, entryLabel: entry.label
    });
    console.log('submitResponse ok: ' + responseId + ' form=' + formId +
                ' by ' + actor.email);

    return {
      ok: true, duplicate: false, responseId: responseId, submittedAt: ts,
      score: marks.score, maxScore: marks.maxScore, scored: !!form.scored,
      entryKey: entry.key, entryLabel: entry.label,
      overrode: !!req.override,
      myEntries: form.allowMultiple ? responsesBy(actor.email, formId, true) : [],
      takenKeys: takenEntryKeys(form, actor.email)
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Rewrites the answers on an existing response. The row is updated in place
 * rather than superseded, but the previous answers are written to the
 * Activity Log first, so nothing that was recorded is ever actually lost.
 */
function hUpdateResponse(actor, req) {
  var responseId = String(req.responseId || '');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('Server busy, please try again in a moment.');
  }

  try {
    var row = findResponseRow(responseId);
    if (!row) throw new Error('That entry could not be found: ' + responseId);

    var sh = sheetFor(SHEETS.RESPONSES);
    var idx = headerIndex(sh);
    var owner = lower(row.values[idx.respondentEmail]);
    var admin = isFormsAdmin(actor);
    if (owner !== actor.email && !admin) {
      console.log('updateResponse denied: ' + actor.email + ' does not own ' +
                  responseId);
      throw new Error('You can only change your own entries.');
    }

    var formId = String(row.values[idx.formId]);
    var frow = findFormRow(formId);
    if (!frow) throw new Error('Form not found: ' + formId);
    var form = rowToForm(frow.values);

    if (!admin) {
      if (form.status !== 'published') throw new Error('This form is closed.');
      var w = formWindow(form);
      if (!w.open) throw new Error(w.reason);
    }

    var answers = req.answers || {};
    var missing = requiredMissing(form.questions, answers);
    if (missing.length) throw new Error('Please answer: ' + missing.join(', '));

    var marks = form.scored ? scoreAnswers(form.questions, answers)
                            : { score: '', maxScore: '' };
    var ts = nowIST();

    // Previous state to the log BEFORE overwriting, so the edit is reversible
    // by hand from the Activity Log if it ever needs to be. The answers live
    // in the form's own workbook; the master row only has them for entries
    // made before that split, so read the form's sheet first.
    var before = allResponses(form).filter(function (r) {
      return r.responseId === responseId;
    })[0];
    logActivity(actor, 'response_edit', 'response', responseId, {
      formId: formId,
      entryLabel: String(row.values[idx.entryLabel] || ''),
      previousAnswers: before ? (before.answers || {})
                              : safeParse(row.values[idx.answersJSON], {}),
      previousScore: before ? String(before.score)
                            : String(row.values[idx.score])
    });

    if (!updateFormResponse(form, responseId, answers, marks, actor.email, ts)) {
      // Pre-split response: its answers are still in the master row, so keep
      // writing them there rather than losing the edit.
      row.values[idx.answersJSON] = JSON.stringify(answers);
    }

    var vals = row.values.slice();
    vals[idx.score] = marks.score;
    vals[idx.maxScore] = marks.maxScore;
    vals[idx.editedAt] = ts;
    vals[idx.editedBy] = actor.email;
    vals[idx.editCount] = Number(row.values[idx.editCount] || 0) + 1;
    sh.getRange(row.rowNumber, 1, 1, vals.length).setValues([vals]);
    SpreadsheetApp.flush();

    bumpDataVersion();
    console.log('updateResponse ok: ' + responseId + ' by ' + actor.email);

    return {
      ok: true, responseId: responseId, editedAt: ts,
      score: marks.score, maxScore: marks.maxScore, scored: !!form.scored,
      myEntries: responsesBy(owner, formId, true)
    };
  } finally {
    lock.releaseLock();
  }
}

function hGetMyResponses(actor, req) {
  var rows = responsesBy(actor.email, req.formId ? String(req.formId) : null);
  console.log('getMyResponses ok: ' + actor.email + ' n=' + rows.length);
  return { ok: true, responses: rows };
}

/**
 * Last round's answers for one employee, for the questions on this form that
 * link to a Previous Answers column, plus that employee's Employee Details
 * values for the questions set to fill from that tab. One request for both.
 * Same access as opening the form: an admin, or someone the published form
 * was sent to. Only the linked columns are returned, never the whole row.
 */
function hGetPrevious(actor, req) {
  var formId = String(req.formId || '');
  var key = lower(req.entryKey || '');
  var row = findFormRow(formId);
  if (!row) throw new Error('Form not found: ' + formId);
  var form = rowToForm(row.values);

  var admin = isFormsAdmin(actor);
  if (!admin) {
    if (form.status !== 'published') throw new Error('This form is not open right now.');
    if (!inAudience(form, actor.email)) {
      console.log('getPrevious denied: ' + actor.email + ' not in audience for ' + formId);
      throw new Error('This form was not sent to you.');
    }
  }
  if (!(form.allowMultiple && form.multiMode === 'employee')) {
    throw new Error('Last answers are only shown on one-entry-per-employee forms.');
  }

  var linked = form.questions.filter(function (q) { return !!q.prev; });
  var wanted = form.questions.filter(function (q) {
    return /^details:/.test(q.autofill || '');
  });
  var out = { ok: true, entryKey: key, linked: linked.length > 0, found: false,
              answers: {}, detailsFound: false, details: {} };
  if (!linked.length && !wanted.length) return out;
  if (!key || key.indexOf('@') === -1) throw new Error('Choose an employee first.');

  if (linked.length) {
    var prev = readPrevious();
    var rec = prev.byEmail[key];
    if (rec) {
      linked.forEach(function (q) {
        var field = matchPrevField(prev.fields, q.prev);
        out.answers[q.id] = field ? (rec.answers[field] || '') : '';
      });
      out.found = true;
      out.name = rec.name;
      out.round = rec.round;
      out.reviewer = rec.reviewer;
      out.reviewDate = rec.reviewDate;
    } else {
      console.log('getPrevious: no previous row for ' + key + ' on ' + formId);
    }
  }

  // Pages that already got every value with the form send withDetails:false.
  if (wanted.length && req.withDetails !== false) {
    var det = readDetails();
    var empId = String(req.employeeId || '').replace(/\s+/g, '').toUpperCase();
    var drow = det.byEmail[key] || (empId ? det.byId[empId] : null);
    if (drow) {
      wanted.forEach(function (q) {
        var field = matchPrevField(det.fields, q.autofill.slice(8));
        out.details[q.id] = field ? (drow[field] || '') : '';
      });
      out.detailsFound = true;
    } else {
      console.log('getPrevious: no Employee Details row for ' + key +
                  (empId ? ' / ' + empId : '') + ' on ' + formId);
    }
  }

  if (out.found || out.detailsFound) {
    logActivity(actor, 'previous_view', 'employee', key, {
      formId: formId, round: out.round || '', name: out.name || '',
      questions: out.found ? linked.length : 0,
      details: out.detailsFound ? wanted.length : 0
    });
  }
  console.log('getPrevious ok: ' + key + ' on ' + formId + ' by ' + actor.email +
              ' previous=' + out.found + ' details=' + out.detailsFound);
  return out;
}

function hSaveForm(actor, req) {
  requireAdmin(actor);

  var form = req.form || {};
  var title = String(form.title || '').trim();
  if (!title) throw new Error('Form title is required');

  var questions = normalizeQuestions(form.questions || []);
  if (!questions.length) throw new Error('Add at least one question');

  var aud = normalizeAudience(form);
  var multiMode = normalizeMulti(form);
  var entryDepts = normalizeEntryDepts(
    { allowMultiple: form.allowMultiple, multiMode: multiMode,
      entryDepts: form.entryDepts });

  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var ts = nowIST();
  var formId = String(form.formId || '').trim();
  var clientFormId = String(req.clientFormId || form.clientFormId || '').trim();

  // A save that timed out may still have landed. If the browser retries with
  // the same clientFormId, update that row rather than creating a duplicate.
  if (!formId && clientFormId) {
    var data0 = sh.getDataRange().getValues();
    for (var z = 1; z < data0.length; z++) {
      if (String(data0[z][idx.clientFormId] || '') === clientFormId) {
        formId = String(data0[z][idx.formId]);
        console.log('saveForm: matched clientFormId ' + clientFormId +
                    ' to existing ' + formId);
        break;
      }
    }
  }

  var isNew = !formId;

  /**
   * Two admins editing one form used to be last-write-wins, and the loser was
   * never told: the second save simply replaced the first person's recipients
   * and departments. The editor now sends the updatedAt it loaded, and a save
   * built on a stale version is refused so the browser can ask what to do.
   */
  if (!isNew) {
    var current = rowToForm(findFormRow(formId).values);
    var base = String(req.baseUpdatedAt === undefined
      ? '' : req.baseUpdatedAt).trim();
    if (base && current.updatedAt && base !== current.updatedAt &&
        !req.overwriteStale) {
      console.log('saveForm stale: ' + formId + ' loaded at "' + base +
                  '" but stored is "' + current.updatedAt + '" (last by ' +
                  current.updatedBy + ')');
      return {
        ok: true, stale: true, formId: formId,
        updatedBy: current.updatedBy, updatedAt: current.updatedAt,
        yourBase: base
      };
    }
    if (base && current.updatedAt && base !== current.updatedAt) {
      logActivity(actor, 'form_overwrite_stale', 'form', formId, {
        replacedVersionBy: current.updatedBy,
        replacedVersionAt: current.updatedAt,
        loadedAt: base,
        replacedAudience: current.audienceEmails,
        replacedEntryDepts: current.entryDepts,
        replacedQuestions: current.questions.length
      });
      console.log('saveForm: ' + actor.email + ' deliberately overwrote a ' +
                  'newer version of ' + formId);
    }
  }

  if (isNew) {
    formId = 'FRM-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    var out = new Array(HEADERS[SHEETS.FORMS].length);
    var put = function (k, v) { return putField(out, idx, k, v); };
    put('formId', formId);
    put('title', title);
    put('description', String(form.description || ''));
    putQuestions(put, questions);
    put('status', String(form.status || 'draft'));
    put('allowMultiple', form.allowMultiple ? 'TRUE' : 'FALSE');
    put('scored', form.scored ? 'TRUE' : 'FALSE');
    put('audience', aud.audience);
    put('audienceEmails', JSON.stringify(aud.emails));
    put('multiMode', multiMode);
    put('entryDepts', JSON.stringify(entryDepts));
    put('clientFormId', clientFormId);
    put('openFrom', String(form.openFrom || ''));
    put('openUntil', String(form.openUntil || ''));
    put('createdBy', actor.email);
    put('createdAt', ts);
    put('updatedBy', actor.email);
    put('updatedAt', ts);
    sh.appendRow(out);
  } else {
    var row = findFormRow(formId);
    if (!row) throw new Error('Form not found: ' + formId);
    var vals = row.values.slice();
    var putv = function (k, v) { return putField(vals, idx, k, v); };
    putv('title', title);
    putv('description', String(form.description || ''));
    putQuestions(putv, questions);
    putv('status', String(form.status || vals[idx.status] || 'draft'));
    putv('allowMultiple', form.allowMultiple ? 'TRUE' : 'FALSE');
    putv('scored', form.scored ? 'TRUE' : 'FALSE');
    putv('audience', aud.audience);
    putv('audienceEmails', JSON.stringify(aud.emails));
    putv('multiMode', multiMode);
    putv('entryDepts', JSON.stringify(entryDepts));
    if (clientFormId) putv('clientFormId', clientFormId);
    putv('openFrom', String(form.openFrom || ''));
    putv('openUntil', String(form.openUntil || ''));
    putv('updatedBy', actor.email);
    putv('updatedAt', ts);
    sh.getRange(row.rowNumber, 1, 1, vals.length).setValues([vals]);
  }

  SpreadsheetApp.flush();
  bumpDataVersion();

  // Give the form its own spreadsheet and refresh the readable config in it.
  var saved = rowToForm(findFormRow(formId).values);
  try {
    var book = formWorkbook(saved, true);
    writeFormConfig(book, saved);
    formResponseSheet(book, saved);
  } catch (bookErr) {
    // The definition is already saved, so report rather than fail the save.
    console.error('saveForm: workbook step failed for ' + formId + ' - ' + bookErr);
  }

  logActivity(actor, isNew ? 'form_create' : 'form_update', 'form', formId, {
    title: title, questions: questions.length, status: form.status,
    audience: aud.audience, recipients: aud.emails.length,
    multiMode: multiMode, entryDepts: entryDepts
  });
  console.log('saveForm ok: ' + formId + ' new=' + isNew + ' by ' + actor.email);

  return { ok: true, formId: formId, updatedAt: ts,
           forms: listForms(true, null) };
}

/** The version a client must send back to prove it is not editing stale data. */
function formVersion(formId) {
  var row = findFormRow(formId);
  return row ? rowToForm(row.values).updatedAt : '';
}

/**
 * Creates the per-form spreadsheet for every form that predates the split and
 * copies its existing responses across. Nothing in the master workbook is
 * removed, so this is safe to run more than once.
 */
function diagMigrateToPerFormFiles() {
  var sh = sheetFor(SHEETS.FORMS);
  var data = sh.getDataRange().getValues();
  var idx = headerIndex(sh);
  var moved = 0, made = 0;

  for (var i = 1; i < data.length; i++) {
    var formId = String(data[i][idx.formId] || '');
    if (!formId) continue;
    var form = rowToForm(data[i]);

    var book = formWorkbook(form, true);
    made++;
    writeFormConfig(book, form);
    formResponseSheet(book, form);

    var already = {};
    readFormResponses(form).forEach(function (r) { already[r.responseId] = 1; });

    var legacy = legacyResponses(formId);
    for (var k = 0; k < legacy.length; k++) {
      var r = legacy[k];
      if (already[r.responseId]) continue;
      appendFormResponse(form, {
        responseId: r.responseId, submittedAt: r.submittedAt,
        respondentName: r.respondentName, respondentEmail: r.respondentEmail,
        entryKey: r.entryKey, entryLabel: r.entryLabel,
        score: r.score, maxScore: r.maxScore,
        clientSubmitId: '', answers: r.answers
      });
      moved++;
    }
    console.log('migrated ' + formId + ' "' + form.title + '" -> ' +
                book.getUrl());
  }

  bumpDataVersion();
  console.log('diagMigrateToPerFormFiles: ' + made + ' workbook(s), ' +
              moved + ' response(s) copied. Master rows left untouched.');
}

function hSetFormStatus(actor, req) {
  requireAdmin(actor);
  var formId = String(req.formId || '');
  var status = String(req.status || '').toLowerCase();
  if (['draft', 'published', 'closed', 'archived'].indexOf(status) === -1) {
    throw new Error('Bad status: ' + status);
  }
  var row = findFormRow(formId);
  if (!row) throw new Error('Form not found: ' + formId);

  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var vals = row.values.slice();
  var prev = String(vals[idx.status]);
  vals[idx.status] = status;
  vals[idx.updatedBy] = actor.email;
  vals[idx.updatedAt] = nowIST();
  sh.getRange(row.rowNumber, 1, 1, vals.length).setValues([vals]);
  SpreadsheetApp.flush();

  bumpDataVersion();
  logActivity(actor, 'form_status', 'form', formId, { from: prev, to: status });
  console.log('setFormStatus ok: ' + formId + ' ' + prev + ' -> ' + status);
  return { ok: true, forms: listForms(true, null) };
}

/**
 * Removes a form for good: its own spreadsheet goes to the Drive bin, its
 * index rows go from the master sheet, and its registry row goes too.
 *
 * This is the one operation here that deletes rather than archives, because
 * it was asked for explicitly. Two safeguards remain: the whole definition is
 * written to the Activity Log first, and the spreadsheet is binned rather
 * than destroyed, so Drive can restore it for 30 days.
 */
function hDeleteForm(actor, req) {
  requireAdmin(actor);
  var formId = String(req.formId || '');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('Server busy, please try again in a moment.');
  }

  try {
    var row = findFormRow(formId);
    if (!row) throw new Error('Form not found: ' + formId);
    var form = rowToForm(row.values);

    var fsh = sheetFor(SHEETS.FORMS);
    var fidx = headerIndex(fsh);
    var fileId = String(row.values[fidx.dataFileId] || '').trim();

    // Everything needed to rebuild this form by hand, recorded before any of
    // it is removed.
    logActivity(actor, 'form_delete', 'form', formId, {
      title: form.title,
      description: form.description,
      status: form.status,
      audience: form.audience,
      audienceEmails: form.audienceEmails,
      allowMultiple: form.allowMultiple,
      multiMode: form.multiMode,
      scored: form.scored,
      openFrom: form.openFrom,
      openUntil: form.openUntil,
      questions: form.questions,
      dataFileId: fileId,
      dataFileUrl: String(row.values[fidx.dataFileUrl] || '')
    });

    // 1. The form's own spreadsheet, holding every answer.
    var binned = false;
    if (fileId) {
      try {
        DriveApp.getFileById(fileId).setTrashed(true);
        binned = true;
      } catch (e) {
        console.error('deleteForm: could not bin ' + fileId + ' - ' + e);
      }
    }
    delete _formBooks[formId];

    // 2. Index rows in the master sheet, removed bottom-up so the row
    //    numbers below the one being deleted stay valid.
    var rsh = sheetFor(SHEETS.RESPONSES);
    var ridx = headerIndex(rsh);
    var rdata = rsh.getDataRange().getValues();
    var removed = 0;
    for (var i = rdata.length - 1; i >= 1; i--) {
      if (String(rdata[i][ridx.formId]) === formId) {
        rsh.deleteRow(i + 1);
        removed++;
      }
    }

    // 3. The registry row itself, last, so a failure above leaves the form
    //    still listed rather than orphaning its data.
    var fresh = findFormRow(formId);
    if (fresh) fsh.deleteRow(fresh.rowNumber);
    SpreadsheetApp.flush();

    bumpDataVersion();
    console.log('deleteForm ok: ' + formId + ' "' + form.title +
                '" responses=' + removed + ' fileBinned=' + binned +
                ' by ' + actor.email);

    return {
      ok: true, formId: formId, title: form.title,
      responsesRemoved: removed, fileBinned: binned,
      forms: listForms(true, null)
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Everything one form's responses look like, grouped by the person who sent
 * them: a count each, and the entries behind that count. Answers are left
 * out - this view is about who responded and for whom or for when, and the
 * full answers already have their own screen.
 */
function hGetFormDetail(actor, req) {
  requireAdmin(actor);
  var formId = String(req.formId || '');
  var row = findFormRow(formId);
  if (!row) throw new Error('Form not found: ' + formId);
  var form = rowToForm(row.values);

  reconcileForm(form);               // the sheet is being read anyway

  // The form's own sheet holds the answers; anything predating the split is
  // merged in from the master sheet, matched on responseId.
  var all = allResponses(form);

  var by = {}, order = [];
  all.forEach(function (r) {
    var k = lower(r.respondentEmail);
    if (!k) return;
    if (!by[k]) {
      by[k] = { email: k, name: '', count: 0, entries: [] };
      order.push(k);
    }
    if (!by[k].name && r.respondentName) by[k].name = String(r.respondentName);
    by[k].count++;
    by[k].entries.push({
      responseId: r.responseId,
      entryKey: r.entryKey || '',
      entryLabel: r.entryLabel || '',
      entryDept: r.entryDept || '',
      submittedAt: r.submittedAt,
      editedAt: r.editedAt || '',
      editCount: Number(r.editCount || 0),
      score: r.score, maxScore: r.maxScore
    });
  });

  var respondents = order.map(function (k) { return by[k]; });
  respondents.forEach(function (p) {
    p.entries.sort(function (a, b) {
      return a.submittedAt < b.submittedAt ? 1 : -1;
    });
  });
  respondents.sort(function (a, b) {
    if (b.count !== a.count) return b.count - a.count;
    return (a.name || a.email) < (b.name || b.email) ? -1 : 1;
  });

  logActivity(actor, 'form_detail_view', 'form', formId, {
    respondents: respondents.length, entries: all.length
  });
  console.log('getFormDetail ok: ' + formId + ' respondents=' +
              respondents.length + ' entries=' + all.length);

  return {
    ok: true,
    formId: formId,
    title: form.title,
    description: form.description,
    status: form.status,
    audience: form.audience,
    audienceEmails: form.audienceEmails,
    allowMultiple: form.allowMultiple,
    multiMode: form.multiMode,
    entryDepts: form.entryDepts,
    scored: form.scored,
    respondents: respondents,
    totalEntries: all.length
  };
}

function hGetResponses(actor, req) {
  requireAdmin(actor);
  var formId = req.formId ? String(req.formId) : null;

  // A single form reads straight from its own spreadsheet, which holds the
  // answers. Older responses that predate the split are merged in from the
  // master sheet, matched on responseId so nothing is shown twice.
  if (formId) {
    var frow = findFormRow(formId);
    if (!frow) throw new Error('Form not found: ' + formId);
    var theForm = rowToForm(frow.values);
    reconcileForm(theForm);          // the sheet is being read anyway
    var own = allResponses(theForm);
    own.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });

    logActivity(actor, 'responses_view', 'form', formId, { count: own.length });
    console.log('getResponses ok: form=' + formId + ' n=' + own.length);
    return { ok: true, responses: own, questions: theForm.questions };
  }

  var sh = sheetFor(SHEETS.RESPONSES);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < data.length; i++) {
    if (formId && String(data[i][idx.formId]) !== formId) continue;
    rows.push({
      responseId: String(data[i][idx.responseId]),
      formId: String(data[i][idx.formId]),
      formTitle: String(data[i][idx.formTitle]),
      respondentEmail: String(data[i][idx.respondentEmail]),
      respondentName: String(data[i][idx.respondentName]),
      submittedAt: tstr(data[i][idx.submittedAt]),
      score: String(data[i][idx.score]),
      maxScore: String(data[i][idx.maxScore]),
      entryLabel: String(data[i][idx.entryLabel] === undefined
        ? '' : data[i][idx.entryLabel]),
      editedAt: tstr(data[i][idx.editedAt]),
      editCount: Number(data[i][idx.editCount] || 0),
      answers: safeParse(data[i][idx.answersJSON], {})
    });
  }
  rows.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });

  logActivity(actor, 'responses_view', 'form', 'ALL', { count: rows.length });
  console.log('getResponses ok: form=ALL n=' + rows.length);
  return { ok: true, responses: rows, questions: [] };
}

function hGetAdmins(actor, req) {
  requireAdmin(actor);
  var admins = listAdmins();
  // Permanent admins are not in the sheet, so surface them alongside.
  SUPER_ADMINS.map(lower).forEach(function (e) {
    if (!e) return;
    var already = admins.filter(function (a) { return a.email === e; }).length;
    if (!already) {
      admins.unshift({ email: e, name: '', addedBy: 'Code.gs', addedAt: '',
                       permanent: true });
    }
  });
  console.log('getAdmins ok: ' + admins.length + ' for ' + actor.email);
  return { ok: true, admins: admins, you: actor.email };
}

function hAddAdmin(actor, req) {
  requireAdmin(actor);
  var email = lower(req.email);
  var name = String(req.name || '').trim();
  if (!email || email.indexOf('@') === -1) {
    throw new Error('That does not look like an email address.');
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('Server busy, please try again in a moment.');
  }

  try {
    var sh = sheetFor(SHEETS.ADMINS);
    var idx = headerIndex(sh);
    var data = sh.getDataRange().getValues();
    var ts = nowIST();

    for (var i = 1; i < data.length; i++) {
      if (lower(data[i][idx.email]) !== email) continue;

      if (String(data[i][idx.active]).toUpperCase() === 'TRUE') {
        throw new Error(email + ' is already a Forms admin.');
      }
      // Reactivate the existing row rather than adding a duplicate, so the
      // history of who granted access and when stays in one place.
      var vals = data[i].slice();
      vals[idx.active] = 'TRUE';
      vals[idx.name] = name || vals[idx.name];
      vals[idx.addedBy] = actor.email;
      vals[idx.addedAt] = ts;
      vals[idx.removedBy] = '';
      vals[idx.removedAt] = '';
      sh.getRange(i + 1, 1, 1, vals.length).setValues([vals]);
      SpreadsheetApp.flush();
      bumpDataVersion();
      logActivity(actor, 'admin_restore', 'admin', email, { name: name });
      console.log('addAdmin reactivated: ' + email + ' by ' + actor.email);
      return { ok: true, admins: hGetAdmins(actor, {}).admins, you: actor.email };
    }

    var out = new Array(HEADERS[SHEETS.ADMINS].length);
    out[idx.email] = email;
    out[idx.name] = name;
    out[idx.addedBy] = actor.email;
    out[idx.addedAt] = ts;
    out[idx.active] = 'TRUE';
    out[idx.removedBy] = '';
    out[idx.removedAt] = '';
    sh.appendRow(out);
    SpreadsheetApp.flush();

    bumpDataVersion();
    logActivity(actor, 'admin_add', 'admin', email, { name: name });
    console.log('addAdmin ok: ' + email + ' by ' + actor.email);
    return { ok: true, admins: hGetAdmins(actor, {}).admins, you: actor.email };
  } finally {
    lock.releaseLock();
  }
}

function hRemoveAdmin(actor, req) {
  requireAdmin(actor);
  var email = lower(req.email);

  if (SUPER_ADMINS.map(lower).indexOf(email) !== -1) {
    throw new Error('That account is set as a permanent admin in Code.gs and ' +
                    'cannot be removed here.');
  }
  if (email === actor.email) {
    throw new Error('You cannot remove your own admin access.');
  }

  var sh = sheetFor(SHEETS.ADMINS);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (lower(data[i][idx.email]) !== email) continue;
    // Soft removal only: the row stays as a record of who had access.
    var vals = data[i].slice();
    vals[idx.active] = 'FALSE';
    vals[idx.removedBy] = actor.email;
    vals[idx.removedAt] = nowIST();
    sh.getRange(i + 1, 1, 1, vals.length).setValues([vals]);
    SpreadsheetApp.flush();
    bumpDataVersion();
    logActivity(actor, 'admin_remove', 'admin', email, {});
    console.log('removeAdmin ok: ' + email + ' by ' + actor.email);
    return { ok: true, admins: hGetAdmins(actor, {}).admins, you: actor.email };
  }
  throw new Error('No admin record found for ' + email + '.');
}

function hGetActivityLog(actor, req) {
  requireAdmin(actor);
  var limit = Math.min(Number(req.limit || 200), 1000);
  var sh = sheetFor(SHEETS.LOG);
  var idx = headerIndex(sh);
  var last = sh.getLastRow();
  if (last < 2) return { ok: true, entries: [] };

  var start = Math.max(2, last - limit + 1);
  var data = sh.getRange(start, 1, last - start + 1, sh.getLastColumn()).getValues();
  var entries = [];
  for (var i = data.length - 1; i >= 0; i--) {
    entries.push({
      logId: String(data[i][idx.logId]),
      timestamp: String(data[i][idx.timestamp]),
      actorEmail: String(data[i][idx.actorEmail]),
      actorName: String(data[i][idx.actorName]),
      action: String(data[i][idx.action]),
      entityType: String(data[i][idx.entityType]),
      entityId: String(data[i][idx.entityId]),
      details: String(data[i][idx.details])
    });
  }
  return { ok: true, entries: entries };
}

/* ------------------------------------------------------------ forms helpers */

/**
 * @param includeUnpublished  admin view: every form, any status
 * @param viewerEmail         when set, drop forms not addressed to them
 */
function listForms(includeUnpublished, viewerEmail) {
  var ver = getDataVersion();
  var key = 'frm_forms_v' + ver + (includeUnpublished ? '_all' : '_pub') +
            (viewerEmail ? '_' + lower(viewerEmail) : '');
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) {
    var parsed = safeParse(hit, null);
    if (parsed) return parsed;
  }

  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  var counts = responseCounts();
  var out = [];

  for (var i = 1; i < data.length; i++) {
    if (!String(data[i][idx.formId])) continue;
    var f = rowToForm(data[i]);
    if (!includeUnpublished && f.status !== 'published') continue;
    if (f.status === 'archived' && !includeUnpublished) continue;
    if (viewerEmail && !inAudience(f, viewerEmail)) continue;
    out.push({
      formId: f.formId,
      title: f.title,
      status: f.status,
      allowMultiple: f.allowMultiple,
      scored: f.scored,
      audience: f.audience,
      recipientCount: f.audience === 'LIST' ? f.audienceEmails.length : 0,
      multiMode: f.multiMode,
      openFrom: f.openFrom,
      openUntil: f.openUntil,
      questionCount: f.questions.length,
      responseCount: counts[f.formId] || 0,
      updatedAt: f.updatedAt,
      createdBy: f.createdBy,
      // Admins get the FULL definition inline so the editor opens with no
      // second round trip. Anything missing here silently reaches the editor
      // as a blank, which is how audienceEmails and entryDepts came to look
      // like they had not been saved. Members never receive any of it.
      questions: includeUnpublished ? f.questions : undefined,
      audienceEmails: includeUnpublished ? f.audienceEmails : undefined,
      entryDepts: includeUnpublished ? f.entryDepts : undefined,
      description: f.description
    });
  }
  out.sort(function (a, b) { return a.updatedAt < b.updatedAt ? 1 : -1; });

  try { cache.put(key, JSON.stringify(out), CACHE_TTL); } catch (e) {}
  return out;
}

function findFormRow(formId) {
  if (!formId) return null;
  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.formId]) === String(formId)) {
      return { rowNumber: i + 1, values: data[i] };
    }
  }
  return null;
}

function rowToForm(values) {
  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  return {
    formId: String(values[idx.formId]),
    title: String(values[idx.title]),
    description: String(values[idx.description]),
    questions: normalizeQuestions(safeParse(readQuestionsJson(values, idx), [])),
    status: String(values[idx.status] || 'draft').toLowerCase(),
    allowMultiple: String(values[idx.allowMultiple]).toUpperCase() === 'TRUE',
    scored: String(values[idx.scored]).toUpperCase() === 'TRUE',
    audience: String(values[idx.audience] || 'ALL').toUpperCase() === 'LIST'
      ? 'LIST' : 'ALL',
    audienceEmails: (safeParse(values[idx.audienceEmails], []) || [])
      .map(lower).filter(function (e) { return !!e; }),
    openFrom: dstr(values[idx.openFrom]),
    openUntil: dstr(values[idx.openUntil]),
    multiMode: normMultiMode(values[idx.multiMode]),
    entryDepts: (safeParse(values[idx.entryDepts], []) || [])
      .map(function (d) { return String(d).trim(); })
      .filter(function (d) { return !!d; }),
    createdBy: String(values[idx.createdBy]),
    createdAt: tstr(values[idx.createdAt]),
    updatedBy: String(values[idx.updatedBy]),
    updatedAt: tstr(values[idx.updatedAt])
  };
}

function publicForm(form, isAdmin) {
  var qs = form.questions.map(function (q) {
    var copy = {
      id: q.id, type: q.type, label: q.label, help: q.help,
      required: q.required, options: q.options,
      // Only the column heading it links to; the answers themselves are
      // fetched per employee by getPrevious.
      prev: q.prev || '',
      autofill: q.autofill || ''
    };
    // Never ship the answer key to a non-admin.
    if (isAdmin) { copy.correct = q.correct; copy.points = q.points; }
    return copy;
  });
  var out = {
    formId: form.formId, title: form.title, description: form.description,
    questions: qs, allowMultiple: form.allowMultiple, scored: form.scored,
    status: form.status, openFrom: form.openFrom, openUntil: form.openUntil,
    audience: form.audience, multiMode: form.multiMode,
    entryDepts: form.entryDepts
  };
  // The recipient list is admin-only: it is effectively a staff list, and a
  // member filling a form has no reason to receive it.
  if (isAdmin) out.audienceEmails = form.audienceEmails;
  return out;
}

var VALID_TYPES = ['short_text', 'long_text', 'number', 'date', 'select',
                   'radio', 'checkbox', 'yes_no'];

function normalizeQuestions(list) {
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var q = list[i] || {};
    var type = String(q.type || 'short_text');
    if (VALID_TYPES.indexOf(type) === -1) type = 'short_text';
    var label = String(q.label || '').trim();
    if (!label) continue;
    var opts = [];
    if (['select', 'radio', 'checkbox'].indexOf(type) !== -1) {
      opts = (q.options || []).map(function (o) { return String(o).trim(); })
                              .filter(function (o) { return !!o; });
    }
    if (type === 'yes_no') opts = ['Yes', 'No'];
    out.push({
      id: String(q.id || ('q' + (i + 1))),
      type: type,
      label: label,
      help: String(q.help || ''),
      required: !!q.required,
      options: opts,
      correct: (q.correct || []).map(function (c) { return String(c); }),
      points: Number(q.points || 0),
      // Heading of a Previous Answers column, or '' for no link.
      prev: String(q.prev || '').replace(/\s+/g, ' ').trim(),
      // What the page fills in by itself, still editable: 'today',
      // 'employee:<Employees field or id>', 'tenure', or '' for nothing.
      autofill: normAutofill(q.autofill)
    });
  }
  return out;
}

/** Only the auto-fill kinds the page knows; anything else is dropped. */
function normAutofill(v) {
  var t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (t === 'today' || t === 'tenure') return t;
  if (/^employee:[^:]{1,60}$/.test(t)) return t;
  if (/^details:.{1,80}$/.test(t)) return t;
  return '';
}

/**
 * How repeat entries are kept apart on a multi-entry form.
 *   'employee' - one entry per member of staff
 *   'date'     - one entry per calendar date
 * Blank means the form takes a single submission per person.
 */
function normMultiMode(v) {
  var t = String(v == null ? '' : v).trim().toLowerCase();
  return (t === 'employee' || t === 'date') ? t : '';
}

/** A multi-entry form must say what makes its entries distinct. */
function normalizeMulti(form) {
  if (!form.allowMultiple) return '';
  var mode = normMultiMode(form.multiMode);
  if (!mode) {
    throw new Error('Choose whether repeat entries are one per employee or ' +
                    'one per date.');
  }
  return mode;
}

/**
 * Departments a per-employee entry may be recorded against. Empty means any.
 *
 * This can only be checked loosely on the server: staff departments live in
 * Firestore, which Apps Script never sees. The picker narrows the list
 * client-side, and the department the client reports is stored and checked
 * against this list, but the server cannot independently confirm that a
 * given colleague really sits in that department.
 */
function normalizeEntryDepts(form) {
  if (!form.allowMultiple || normMultiMode(form.multiMode) !== 'employee') {
    return [];
  }
  var seen = {}, out = [];
  (form.entryDepts || []).forEach(function (d) {
    var v = String(d).trim();
    if (!v || seen[v]) return;
    seen[v] = 1;
    out.push(v);
  });
  return out;
}

/** Validates the key that makes one repeat entry different from the next. */
function normalizeEntryKey(form, req) {
  if (!form.allowMultiple) return { key: '', label: '' };

  var key = String(req.entryKey || '').trim();
  if (!key) {
    throw new Error(form.multiMode === 'date'
      ? 'Pick the date this entry is for.'
      : 'Pick which employee this entry is for.');
  }

  if (form.multiMode === 'date') {
    var d = dstr(key);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      throw new Error('That date could not be read. Use the date picker.');
    }
    return { key: d, label: d };
  }

  key = key.toLowerCase();
  if (key.indexOf('@') === -1) {
    throw new Error('That employee could not be identified.');
  }

  var dept = String(req.entryDept || '').trim();
  // Defensive: a form object built anywhere other than rowToForm may not
  // carry this field at all, and an unscoped form must never be rejected.
  var allowed = form.entryDepts || [];
  if (allowed.length && dept && allowed.indexOf(dept) === -1) {
    throw new Error('This form only takes entries for: ' +
                    allowed.join(', ') + '.');
  }

  return { key: key, label: String(req.entryLabel || key).trim(), dept: dept };
}

/** ALL, or an explicit recipient list. An empty LIST is rejected outright. */
function normalizeAudience(form) {
  var mode = String(form.audience || 'ALL').toUpperCase() === 'LIST' ? 'LIST' : 'ALL';
  if (mode === 'ALL') return { audience: 'ALL', emails: [] };

  var seen = {}, emails = [];
  (form.audienceEmails || []).forEach(function (e) {
    var v = lower(e);
    if (!v || v.indexOf('@') === -1 || seen[v]) return;
    seen[v] = 1;
    emails.push(v);
  });
  if (!emails.length) {
    throw new Error('Select at least one team member, or choose all team members.');
  }
  return { audience: 'LIST', emails: emails };
}

/** Server-side audience check. The UI hides untargeted forms; this enforces it. */
function inAudience(form, email) {
  if (form.audience !== 'LIST') return true;
  return form.audienceEmails.indexOf(lower(email)) !== -1;
}

function requiredMissing(questions, answers) {
  var missing = [];
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    if (!q.required) continue;
    var v = answers[q.id];
    var empty = (v === undefined || v === null || v === '' ||
                 (Array.isArray(v) && v.length === 0));
    if (empty) missing.push(q.label);
  }
  return missing;
}

function scoreAnswers(questions, answers) {
  var score = 0, max = 0;
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    if (!q.correct || !q.correct.length) continue;
    var pts = q.points > 0 ? q.points : 1;
    max += pts;
    var given = answers[q.id];
    var arr = Array.isArray(given) ? given.map(String) : [String(given == null ? '' : given)];
    var want = q.correct.map(String);
    if (arr.length === want.length &&
        arr.slice().sort().join('\u0001') === want.slice().sort().join('\u0001')) {
      score += pts;
    }
  }
  return { score: max > 0 ? score : '', maxScore: max > 0 ? max : '' };
}

/** Both bounds are inclusive, so from == until == today is open all day. */
function formWindow(form) {
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  if (form.openFrom && today < form.openFrom) {
    return { open: false, reason: 'This form opens on ' + form.openFrom + '.' };
  }
  if (form.openUntil && today > form.openUntil) {
    return { open: false, reason: 'This form closed on ' + form.openUntil + '.' };
  }
  return { open: true, reason: '' };
}

function responseCounts() {
  var sh = sheetFor(SHEETS.RESPONSES);
  var idx = headerIndex(sh);
  var last = sh.getLastRow();
  if (last < 2) return {};
  var col = sh.getRange(2, idx.formId + 1, last - 1, 1).getValues();
  var counts = {};
  for (var i = 0; i < col.length; i++) {
    var id = String(col[i][0]);
    if (!id) continue;
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

/**
 * @param withAnswers  include answersJSON, needed when the person is about to
 *                     edit the entry rather than just look at a list of them
 */
function responsesBy(email, formId, withAnswers) {
  var sh = sheetFor(SHEETS.RESPONSES);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  var me = lower(email);
  var out = [];
  for (var i = 1; i < data.length; i++) {
    if (lower(data[i][idx.respondentEmail]) !== me) continue;
    if (formId && String(data[i][idx.formId]) !== String(formId)) continue;
    var row = {
      responseId: String(data[i][idx.responseId]),
      formId: String(data[i][idx.formId]),
      formTitle: String(data[i][idx.formTitle]),
      submittedAt: tstr(data[i][idx.submittedAt]),
      score: String(data[i][idx.score]),
      maxScore: String(data[i][idx.maxScore]),
      entryKey: String(data[i][idx.entryKey] === undefined ? '' : data[i][idx.entryKey]),
      entryLabel: String(data[i][idx.entryLabel] === undefined ? '' : data[i][idx.entryLabel]),
      entryDept: String(data[i][idx.entryDept] === undefined ? '' : data[i][idx.entryDept]),
      editedAt: tstr(data[i][idx.editedAt]),
      editCount: Number(data[i][idx.editCount] || 0)
    };
    // entryKey holds a date on date-mode forms, which Sheets may have coerced.
    if (row.entryKey && /^\d{4}-\d{2}-\d{2}/.test(tstr(row.entryKey))) {
      row.entryKey = dstr(row.entryKey);
      if (!row.entryLabel) row.entryLabel = row.entryKey;
    }
    if (withAnswers) row.answers = safeParse(data[i][idx.answersJSON], {});
    out.push(row);
  }
  out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return out;
}

/**
 * Every response for a form, from its own sheet plus any pre-split rows in
 * the master sheet, de-duplicated on responseId.
 */
function allResponses(form) {
  var out = readFormResponses(form);
  var seen = {};
  out.forEach(function (r) { seen[r.responseId] = 1; });
  legacyResponses(form.formId).forEach(function (r) {
    if (!seen[r.responseId]) out.push(r);
  });
  return out;
}

/**
 * On a per-employee form an employee may only be recorded once IN TOTAL, not
 * once per person filling it in - two colleagues appraising the same employee
 * is a duplicate record, not two valid entries. Returns who holds each key.
 */
function takenEntryKeys(form, exceptEmail) {
  if (!form.allowMultiple || form.multiMode !== 'employee') return [];
  var me = lower(exceptEmail);
  var out = [];
  allResponses(form).forEach(function (r) {
    if (!r.entryKey) return;
    if (lower(r.respondentEmail) === me) return;   // their own, and editable
    out.push({
      key: lower(r.entryKey),
      label: r.entryLabel || r.entryKey,
      byEmail: lower(r.respondentEmail),
      byName: r.respondentName || r.respondentEmail,
      submittedAt: r.submittedAt,
      responseId: r.responseId
    });
  });
  return out;
}

/**
 * Removes one response from the form's own sheet and from the master index.
 * Used only when an entry is deliberately replaced; the full previous row,
 * answers included, goes to the Activity Log first.
 */
function deleteResponseEverywhere(form, responseId) {
  var removed = 0;

  var ss = formWorkbook(form, false);
  if (ss) {
    var sh = ss.getSheetByName(FORM_SHEETS.RESPONSES);
    if (sh && sh.getLastRow() > 1) {
      var idx = formRespIndex(sh);
      var data = sh.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][idx.responseId]) === String(responseId)) {
          sh.deleteRow(i + 1);
          removed++;
        }
      }
    }
  }

  var msh = sheetFor(SHEETS.RESPONSES);
  var midx = headerIndex(msh);
  var mdata = msh.getDataRange().getValues();
  for (var k = mdata.length - 1; k >= 1; k--) {
    if (String(mdata[k][midx.responseId]) === String(responseId)) {
      msh.deleteRow(k + 1);
      removed++;
    }
  }

  SpreadsheetApp.flush();
  console.log('deleteResponseEverywhere: ' + responseId + ' removed from ' +
              removed + ' sheet row(s)');
  return removed;
}

/**
 * Drops index rows for responses that no longer exist in the form's own
 * sheet. Only ever removes an index entry whose record is already gone, so
 * nothing recoverable is lost.
 *
 * @return the number of index rows removed
 */
function reconcileForm(form) {
  var ss = formWorkbook(form, false);
  if (!ss) return 0;                     // no sheet yet: nothing to check
  var sh = ss.getSheetByName(FORM_SHEETS.RESPONSES);
  if (!sh) return 0;

  var live = {};
  if (sh.getLastRow() > 1) {
    var fidx = formRespIndex(sh);
    if (fidx.responseId === undefined) return 0;   // unrecognisable sheet
    var col = sh.getRange(2, fidx.responseId + 1, sh.getLastRow() - 1, 1)
                .getValues();
    for (var i = 0; i < col.length; i++) {
      var id = String(col[i][0] || '').trim();
      if (id) live[id] = 1;
    }
  }

  var msh = sheetFor(SHEETS.RESPONSES);
  var midx = headerIndex(msh);
  var mdata = msh.getDataRange().getValues();
  var dropped = [];
  for (var k = mdata.length - 1; k >= 1; k--) {
    if (String(mdata[k][midx.formId]) !== form.formId) continue;
    var rid = String(mdata[k][midx.responseId] || '');
    if (live[rid]) continue;
    // Pre-split rows keep their answers in the master sheet and have no
    // counterpart in the form's sheet, so they are not orphans.
    if (mdata[k][midx.answersJSON]) continue;
    msh.deleteRow(k + 1);
    dropped.push(rid);
  }

  if (dropped.length) {
    SpreadsheetApp.flush();
    bumpDataVersion();
    console.log('reconcileForm ' + form.formId + ': dropped ' +
                dropped.length + ' stale index row(s) - ' + dropped.join(', '));
  }
  return dropped.length;
}

/**
 * Reconciles a slice of the forms, remembering where it stopped so repeated
 * page loads cover everything without any one load doing all the work.
 */
function reconcileSome(limit) {
  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();

  var forms = [];
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.formId] || '')) forms.push(rowToForm(data[i]));
  }
  if (!forms.length) return 0;

  var props = PropertiesService.getScriptProperties();
  var at = Number(props.getProperty('RECONCILE_AT') || 0);
  if (at >= forms.length) at = 0;

  var take = (limit === null || limit === undefined)
    ? forms.length : Math.min(limit, forms.length);
  var dropped = 0;
  for (var n = 0; n < take; n++) {
    var f = forms[(at + n) % forms.length];
    try {
      dropped += reconcileForm(f);
    } catch (e) {
      console.error('reconcileSome: ' + f.formId + ' failed - ' + e);
    }
  }
  props.setProperty('RECONCILE_AT', String((at + take) % forms.length));
  return dropped;
}

/** Responses still carrying answers in the master sheet (pre-split rows). */
function legacyResponses(formId) {
  var sh = sheetFor(SHEETS.RESPONSES);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.formId]) !== String(formId)) continue;
    var raw = data[i][idx.answersJSON];
    if (!raw) continue;             // post-split row: answers live elsewhere
    out.push({
      responseId: String(data[i][idx.responseId]),
      formId: String(data[i][idx.formId]),
      formTitle: String(data[i][idx.formTitle]),
      respondentEmail: lower(data[i][idx.respondentEmail]),
      respondentName: String(data[i][idx.respondentName]),
      submittedAt: tstr(data[i][idx.submittedAt]),
      entryKey: String(data[i][idx.entryKey] === undefined
        ? '' : data[i][idx.entryKey]),
      entryLabel: String(data[i][idx.entryLabel] === undefined
        ? '' : data[i][idx.entryLabel]),
      entryDept: String(data[i][idx.entryDept] === undefined
        ? '' : data[i][idx.entryDept]),
      score: String(data[i][idx.score]),
      maxScore: String(data[i][idx.maxScore]),
      editedAt: tstr(data[i][idx.editedAt]),
      editCount: Number(data[i][idx.editCount] || 0),
      answers: safeParse(raw, {})
    });
  }
  return out;
}

/** Row lookup for editing. Returns null when the id is unknown. */
function findResponseRow(responseId) {
  if (!responseId) return null;
  var sh = sheetFor(SHEETS.RESPONSES);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.responseId]) === String(responseId)) {
      return { rowNumber: i + 1, values: data[i] };
    }
  }
  return null;
}

/* ------------------------------------------------------------ admin helpers */

/** Active rows from the Admin sheet: admins added through the UI. */
function listAdmins() {
  var sh = sheetFor(SHEETS.ADMINS);
  var idx = headerIndex(sh);
  var data = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    var email = String(data[i][idx.email]).trim().toLowerCase();
    if (!email) continue;
    if (String(data[i][idx.active]).toUpperCase() !== 'TRUE') continue;
    out.push({
      email: email,
      name: String(data[i][idx.name]),
      addedBy: String(data[i][idx.addedBy]),
      addedAt: String(data[i][idx.addedAt]),
      permanent: SUPER_ADMINS.map(lower).indexOf(email) !== -1
    });
  }
  return out;
}

/**
 * Three ways in, checked in order of trustworthiness:
 *   1. SUPER_ADMINS in this file - fully server-side, cannot be revoked in UI
 *   2. the Admin sheet - added by an existing admin through the UI
 *   3. the app role sent by the browser - convenience only, forgeable
 */
function isFormsAdmin(actor) {
  if (!actor || !actor.email) return false;
  if (SUPER_ADMINS.map(lower).indexOf(actor.email) !== -1) return true;

  var admins = listAdmins();
  for (var i = 0; i < admins.length; i++) {
    if (admins[i].email === actor.email) return true;
  }

  if (TRUST_CLIENT_ADMIN_ROLE && actor.role === 'admin') {
    if (!SUPER_ADMINS.length) {
      console.log('isFormsAdmin: granting ' + actor.email +
                  ' on browser-supplied role because SUPER_ADMINS is empty');
    }
    return true;
  }
  return false;
}

function requireAdmin(actor) {
  if (!isFormsAdmin(actor)) {
    throw new Error('You do not have Forms admin access.');
  }
}

/* ------------------------------------------------------ previous answers */

var _prevMemo = null;   // per-execution memo

/** Header text compared loosely: case and runs of spaces do not matter. */
function prevNorm(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
}

/** The Previous Answers column a question's link points at, or null. */
function matchPrevField(fields, link) {
  var want = prevNorm(link);
  if (!want) return null;
  for (var i = 0; i < fields.length; i++) {
    if (prevNorm(fields[i]) === want) return fields[i];
  }
  return null;
}

/** A review date as people write it: "11 Sep 2026". */
function prevDate(v) {
  if (isDateCell(v)) return Utilities.formatDate(v, TZ, 'd MMM yyyy');
  return String(v == null ? '' : v).trim();
}

/** Splits the Previous Answers header into known meta columns and answer columns. */
function prevColumns(head) {
  var metaLower = PREV_META.map(prevNorm);
  var meta = {}, fields = [];
  for (var i = 0; i < head.length; i++) {
    var h = String(head[i] == null ? '' : head[i]).replace(/\s+/g, ' ').trim();
    if (!h) continue;
    var m = metaLower.indexOf(prevNorm(h));
    if (m !== -1) {
      if (meta[PREV_META[m]] === undefined) meta[PREV_META[m]] = i;
    } else {
      fields.push({ name: h, i: i });
    }
  }
  return { meta: meta, fields: fields };
}

/** Header only: what the builder needs, without reading every row. */
function previousSummary() {
  var sh = getDataFile().getSheetByName(SHEETS.PREV);
  if (!sh || sh.getLastRow() < 1) return { fields: [], rows: 0 };
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var cols = prevColumns(head);
  if (cols.meta.email === undefined) {
    console.error('Previous Answers has no "email" column, so nothing can be matched.');
    return { fields: [], rows: 0 };
  }
  return {
    fields: cols.fields.map(function (f) { return f.name; }),
    rows: Math.max(0, sh.getLastRow() - 1)
  };
}

/**
 * Reads the whole Previous Answers tab into { fields, byEmail }. Read per
 * request rather than cached, because the tab is edited by hand and a fix
 * there should show on the next click.
 */
function readPrevious() {
  if (_prevMemo) return _prevMemo;
  var out = { fields: [], byEmail: {}, rows: 0 };
  var sh = getDataFile().getSheetByName(SHEETS.PREV);
  if (!sh || sh.getLastRow() < 2) { _prevMemo = out; return out; }

  var data = sh.getDataRange().getValues();
  var cols = prevColumns(data[0]);
  if (cols.meta.email === undefined) {
    console.error('Previous Answers has no "email" column, so nothing can be matched.');
    _prevMemo = out;
    return out;
  }
  out.fields = cols.fields.map(function (f) { return f.name; });

  var cell = function (r, name) {
    var at = cols.meta[name];
    return at === undefined ? '' : String(r[at] == null ? '' : r[at]).trim();
  };
  for (var i = 1; i < data.length; i++) {
    var r = data[i];
    var email = lower(r[cols.meta.email] == null ? '' : r[cols.meta.email]);
    if (!email || email.indexOf('@') === -1) continue;
    var rec = {
      name: cell(r, 'name'),
      employeeId: cell(r, 'employeeId'),
      designation: cell(r, 'designation'),
      round: cell(r, 'round'),
      reviewer: cell(r, 'reviewer'),
      reviewDate: cols.meta.reviewDate === undefined
        ? '' : prevDate(r[cols.meta.reviewDate]),
      answers: {}
    };
    cols.fields.forEach(function (f) {
      rec.answers[f.name] = String(r[f.i] == null ? '' : r[f.i]).trim();
    });
    out.byEmail[email] = rec;          // a lower row (later round) wins
    out.rows++;
  }
  _prevMemo = out;
  return out;
}

/* ------------------------------------------------------ employee details */

var _detMemo = null;   // per-execution memo

/** A cell as the form wants it: dates as yyyy-mm-dd, the rest as trimmed text. */
function detailCell(v) {
  if (isDateCell(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}

/**
 * Which columns identify the employee. Email: the first heading with "mail"
 * in it, else the column with the most addresses. ID: the column with the
 * most values shaped like OLF-25-119, whatever it is headed ("Sr No" in the
 * HR master).
 */
function detailKeys(data) {
  var head = data[0] || [];
  var email = -1, id = -1, i, r;
  for (i = 0; i < head.length; i++) {
    if (/e-?\s?mail|mail\s*id/i.test(String(head[i] || ''))) { email = i; break; }
  }
  var at = [], ids = [];
  for (i = 0; i < head.length; i++) { at.push(0); ids.push(0); }
  for (r = 1; r < data.length; r++) {
    for (i = 0; i < head.length; i++) {
      var t = String(data[r][i] == null ? '' : data[r][i]).trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) at[i]++;
      if (/^[A-Za-z]{2,6}-\d{2}-\d{2,4}$/.test(t)) ids[i]++;
    }
  }
  var best = function (counts) {
    var b = -1;
    for (var k = 0; k < counts.length; k++) {
      if (counts[k] > 0 && (b === -1 || counts[k] > counts[b])) b = k;
    }
    return b;
  };
  if (email === -1) email = best(at);
  id = best(ids);
  return { email: email, id: id };
}

/**
 * The Employee Details values this form fills, for every row in the tab:
 * { rows: [[email, employeeId, { questionId: value }]] }. Only the columns
 * the form's questions use, and only rows with at least one of them filled,
 * so the payload stays small. null when the form fills nothing from the tab.
 */
function formDetails(form) {
  if (!(form.allowMultiple && form.multiMode === 'employee')) return null;
  var wanted = form.questions.filter(function (q) {
    return /^details:/.test(q.autofill || '');
  });
  if (!wanted.length) return null;
  var det = readDetails();
  var cols = wanted.map(function (q) {
    return { id: q.id, field: matchPrevField(det.fields, q.autofill.slice(8)) };
  });
  var rows = [];
  det.list.forEach(function (r) {
    var vals = {}, any = false;
    cols.forEach(function (c) {
      var v = c.field ? (r.rec[c.field] || '') : '';
      if (v) { vals[c.id] = v; any = true; }
    });
    if (any) rows.push([r.email, r.id, vals]);
  });
  return { rows: rows };
}

/** Header only, for the builder. */
function detailsSummary() {
  var sh = getDataFile().getSheetByName(SHEETS.DETAILS);
  if (!sh || sh.getLastRow() < 1) return { fields: [], rows: 0 };
  var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var fields = [];
  head.forEach(function (h) {
    var t = String(h == null ? '' : h).replace(/\s+/g, ' ').trim();
    if (t && fields.indexOf(t) === -1) fields.push(t);
  });
  return { fields: fields, rows: Math.max(0, sh.getLastRow() - 1) };
}

/**
 * Reads the whole Employee Details tab into { fields, byEmail, byId }. Read
 * per request, like Previous Answers, so a fix there shows on the next pick.
 */
function readDetails() {
  if (_detMemo) return _detMemo;
  var out = { fields: [], byEmail: {}, byId: {}, list: [], rows: 0 };
  var sh = getDataFile().getSheetByName(SHEETS.DETAILS);
  if (!sh || sh.getLastRow() < 2) { _detMemo = out; return out; }

  var data = sh.getDataRange().getValues();
  var keys = detailKeys(data);
  if (keys.email === -1 && keys.id === -1) {
    console.error('Employee Details has no email or Employee ID column, so nothing can be matched.');
    _detMemo = out;
    return out;
  }
  var cols = [];
  data[0].forEach(function (h, i) {
    var t = String(h == null ? '' : h).replace(/\s+/g, ' ').trim();
    if (t && out.fields.indexOf(t) === -1) { out.fields.push(t); cols.push({ name: t, i: i }); }
  });
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var email = keys.email === -1 ? '' : lower(row[keys.email] == null ? '' : row[keys.email]);
    var id = keys.id === -1 ? '' :
      String(row[keys.id] == null ? '' : row[keys.id]).replace(/\s+/g, '').toUpperCase();
    if (email.indexOf('@') === -1) email = '';
    if (!email && !id) continue;
    var rec = {};
    cols.forEach(function (c) { rec[c.name] = detailCell(row[c.i]); });
    if (email) out.byEmail[email] = rec;   // a lower row wins
    if (id) out.byId[id] = rec;
    out.list.push({ email: email, id: id, rec: rec });
    out.rows++;
  }
  _detMemo = out;
  return out;
}

/**
 * Checks the Employee Details tab after importing it. Change the email (or
 * ID) to anyone in the tab and run; the log shows what a form would fill.
 */
function diagDetails() {
  var email = 'aapparao.olf@gmail.com';
  var id = 'OLF-25-139';
  var det = readDetails();
  console.log('rows: ' + det.rows + ', by email: ' + Object.keys(det.byEmail).length +
              ', by ID: ' + Object.keys(det.byId).length);
  console.log('columns: ' + JSON.stringify(det.fields));
  var rec = det.byEmail[email] || det.byId[id];
  if (!rec) { console.log('no row for ' + email + ' / ' + id); return; }
  det.fields.forEach(function (f) { console.log('  ' + f + ': ' + (rec[f] || '(blank)')); });
}

/* -------------------------------------------------------------- log helpers */

function logActivity(actor, action, entityType, entityId, details) {
  try {
    var sh = sheetFor(SHEETS.LOG);
    var idx = headerIndex(sh);
    var out = new Array(HEADERS[SHEETS.LOG].length);
    out[idx.logId] = 'LOG-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    out[idx.timestamp] = nowIST();
    out[idx.actorEmail] = (actor && actor.email) || '';
    out[idx.actorName] = (actor && actor.name) || '';
    out[idx.action] = action;
    out[idx.entityType] = entityType || '';
    out[idx.entityId] = entityId || '';
    // The log records previous answers on an edit or override, which on a
    // long form is past the cell limit. Truncate rather than lose the whole
    // entry to a rejected write.
    out[idx.details] = clampCell(JSON.stringify(details || {}));
    sh.appendRow(out);
  } catch (err) {
    // A logging failure must never break the user's action.
    console.error('logActivity failed for ' + action + ' - ' + err);
  }
}

/* ------------------------------------------------------- storage plumbing */

var _ssHandle = null;   // per-execution memo, not cross-execution state

var _folderHandle = null;

/**
 * Finds the folder to store data in, preferring self-location over a
 * hand-entered ID so a transcription slip cannot break the whole module.
 */
function resolveFolder() {
  if (_folderHandle) return _folderHandle;

  // Path 1: the folder this script file sits in. Cannot be mistyped.
  try {
    var self = DriveApp.getFileById(ScriptApp.getScriptId());
    var parents = self.getParents();
    while (parents.hasNext()) {
      var p = parents.next();
      if (!p.isTrashed()) {
        _folderHandle = p;
        console.log('resolveFolder: using script parent "' + p.getName() +
                    '" (' + p.getId() + ')');
        return _folderHandle;
      }
    }
    console.log('resolveFolder: script has no untrashed parent folder');
  } catch (e) {
    console.log('resolveFolder: self-location failed - ' + e);
  }

  // Path 2: the explicit override, if one was set.
  if (FOLDER_ID) {
    try {
      var f = DriveApp.getFolderById(FOLDER_ID);
      f.getName();   // forces the permission/existence check to fire here
      _folderHandle = f;
      console.log('resolveFolder: using FOLDER_ID override "' + f.getName() + '"');
      return _folderHandle;
    } catch (e2) {
      throw new Error('FOLDER_ID is set to "' + FOLDER_ID + '" but Drive will ' +
        'not open it. Either clear FOLDER_ID so the script uses its own ' +
        'folder, or correct the ID. Drive said: ' + e2);
    }
  }

  throw new Error('Could not locate a Drive folder for OLF Forms. Run ' +
    'diagFolder() from the Apps Script editor to see what it found.');
}

function getDataFile() {
  if (_ssHandle) return _ssHandle;
  var props = PropertiesService.getScriptProperties();
  var cached = props.getProperty('FORMS_SS_ID');
  if (cached) {
    try {
      var f = DriveApp.getFileById(cached);
      if (!f.isTrashed()) {
        _ssHandle = SpreadsheetApp.openById(cached);
        return _ssHandle;
      }
      console.log('getDataFile: cached workbook is trashed, recreating');
    } catch (e) {
      console.log('getDataFile: cached id unusable - ' + e);
    }
  }

  var folder = resolveFolder();
  var it = folder.getFilesByName(DATA_FILE_NAME);
  while (it.hasNext()) {
    var file = it.next();
    // getFilesByName / getFoldersByName return trashed items too.
    if (file.isTrashed()) continue;
    props.setProperty('FORMS_SS_ID', file.getId());
    _ssHandle = SpreadsheetApp.openById(file.getId());
    return _ssHandle;
  }

  var ss = SpreadsheetApp.create(DATA_FILE_NAME);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  props.setProperty('FORMS_SS_ID', ss.getId());
  console.log('getDataFile: created workbook ' + ss.getId());
  _ssHandle = ss;
  return ss;
}

var _shHandles = {};    // per-execution memo

function sheetFor(name) {
  if (_shHandles[name]) return _shHandles[name];
  var ss = getDataFile();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS[name].length).setFontWeight('bold');
    console.log('sheetFor: created sheet ' + name);
    _shHandles[name] = sh;
    // Drop the default empty Sheet1 only if it is untouched and not ours.
    var first = ss.getSheetByName('Sheet1');
    if (first && ss.getSheets().length > 1 && first.getLastRow() === 0 &&
        HEADERS['Sheet1'] === undefined) {
      ss.deleteSheet(first);
    }
    return sh;
  }

  // Additive header repair: append any missing column, never remove or reorder.
  var want = HEADERS[name];
  var lastCol = Math.max(1, sh.getLastColumn());
  var have = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var added = 0;
  for (var i = 0; i < want.length; i++) {
    if (have.indexOf(want[i]) === -1) {
      sh.getRange(1, have.length + 1 + added).setValue(want[i]);
      added++;
    }
  }
  if (added) {
    console.log('sheetFor: appended ' + added + ' header(s) to ' + name);
    SpreadsheetApp.flush();
    headerIndex._c = {};
  }
  _shHandles[name] = sh;
  assertHeaders(sh, name);
  return sh;
}

/**
 * Writes one field into a row array by header name.
 *
 * `row[idx.field] = value` looks harmless but is not: if the header is
 * missing from the sheet, idx.field is undefined, so it assigns to the
 * property "undefined" and appendRow/setValues drop the value without a
 * word. That is how createdAt and updatedAt came to be blank. This refuses
 * quietly-losing data and says which column is missing.
 */
function putField(row, idx, name, value) {
  var at = idx[name];
  if (at === undefined) {
    console.error('putField: no "' + name + '" column - value not written: ' +
                  String(value).slice(0, 80));
    return false;
  }
  row[at] = value;
  return true;
}

/**
 * Confirms every column a sheet is supposed to have actually resolves, so a
 * renamed or deleted header surfaces here rather than as missing data weeks
 * later.
 */
function assertHeaders(sh, name) {
  var idx = headerIndex(sh);
  var missing = (HEADERS[name] || []).filter(function (h) {
    return idx[h] === undefined;
  });
  if (missing.length) {
    console.error('assertHeaders: "' + name + '" is missing column(s): ' +
                  missing.join(', ') + '. Writes to them will be refused.');
  }
  return missing;
}

/** Maps header name -> zero-based column index for the live sheet. */
function headerIndex(sh) {
  var key = 'hdr_' + sh.getSheetId();
  if (!headerIndex._c) headerIndex._c = {};
  if (headerIndex._c[key]) return headerIndex._c[key];
  var row = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var map = {};
  for (var i = 0; i < row.length; i++) {
    var h = String(row[i]).trim();
    if (h) map[h] = i;
  }
  headerIndex._c[key] = map;
  return map;
}

function getDataVersion() {
  var props = PropertiesService.getScriptProperties();
  var v = props.getProperty('FORMS_DATA_VERSION');
  if (!v) { v = '1'; props.setProperty('FORMS_DATA_VERSION', v); }
  return v;
}

/**
 * Bump FIRST, then let the version-keyed cache entries expire naturally.
 * Because every cache key embeds the version, a concurrent reader can never
 * write a stale snapshot under the new version's key.
 */
function bumpDataVersion() {
  var props = PropertiesService.getScriptProperties();
  var next = String(Number(getDataVersion()) + 1);
  props.setProperty('FORMS_DATA_VERSION', next);
  headerIndex._c = {};
  return next;
}

/* ------------------------------------------------- per-form spreadsheets */

var _formBooks = {};   // per-execution memo, keyed by formId

/** Strips anything Drive dislikes and keeps the name a sensible length. */
function formFileName(form) {
  var t = String(form.title || 'Untitled').replace(/[\\/:*?"<>|\[\]]/g, ' ')
            .replace(/\s+/g, ' ').trim().slice(0, 60);
  return FORM_FILE_PREFIX + t + ' (' + form.formId + ')';
}

/**
 * The spreadsheet holding one form's config and responses. Created on first
 * use, so forms made before this change pick one up the moment they are
 * saved or receive a response.
 */
function formWorkbook(form, create) {
  if (_formBooks[form.formId]) return _formBooks[form.formId];

  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var row = findFormRow(form.formId);
  var id = row ? String(row.values[idx.dataFileId] || '').trim() : '';

  if (id) {
    try {
      var f = DriveApp.getFileById(id);
      if (!f.isTrashed()) {
        _formBooks[form.formId] = SpreadsheetApp.openById(id);
        return _formBooks[form.formId];
      }
      console.log('formWorkbook: file for ' + form.formId + ' is trashed');
    } catch (e) {
      console.log('formWorkbook: stored id unusable for ' + form.formId + ' - ' + e);
    }
  }

  if (!create) return null;

  var folder = resolveFolder();
  var name = formFileName(form);

  // Reuse a matching file if one is already sitting in the folder, so a lost
  // id does not produce duplicates.
  var it = folder.getFilesByName(name);
  while (it.hasNext()) {
    var cand = it.next();
    if (cand.isTrashed()) continue;      // getFilesByName returns trashed files
    _formBooks[form.formId] = SpreadsheetApp.openById(cand.getId());
    rememberFormFile(form.formId, cand.getId(), _formBooks[form.formId].getUrl());
    console.log('formWorkbook: adopted existing file for ' + form.formId);
    return _formBooks[form.formId];
  }

  var ss = SpreadsheetApp.create(name);
  DriveApp.getFileById(ss.getId()).moveTo(folder);

  // Sheet 1 is the config, sheet 2 the responses.
  var first = ss.getSheets()[0];
  first.setName(FORM_SHEETS.CONFIG);
  ss.insertSheet(FORM_SHEETS.RESPONSES, 1);

  _formBooks[form.formId] = ss;
  rememberFormFile(form.formId, ss.getId(), ss.getUrl());
  console.log('formWorkbook: created "' + name + '" ' + ss.getId());
  return ss;
}

function rememberFormFile(formId, fileId, url) {
  var sh = sheetFor(SHEETS.FORMS);
  var idx = headerIndex(sh);
  var row = findFormRow(formId);
  if (!row) return;
  sh.getRange(row.rowNumber, idx.dataFileId + 1).setValue(fileId);
  sh.getRange(row.rowNumber, idx.dataFileUrl + 1).setValue(url);
  SpreadsheetApp.flush();
  bumpDataVersion();
}

/**
 * Rewrites the Config sheet from the stored definition. This one sheet IS
 * overwritten on every save, on purpose - it is a readable mirror of the
 * definition, not a record of anything. The Responses sheet beside it is
 * never touched here.
 */
function writeFormConfig(ss, form) {
  var sh = ss.getSheetByName(FORM_SHEETS.CONFIG);
  if (!sh) sh = ss.insertSheet(FORM_SHEETS.CONFIG, 0);
  sh.clear();

  var repeat = form.allowMultiple
    ? (form.multiMode === 'date' ? 'One entry per date'
                                 : 'One entry per employee')
    : 'One submission per person';

  var rows = [
    ['Setting', 'Value'],
    ['Form ID', form.formId],
    ['Title', form.title],
    ['Description', form.description || ''],
    ['Status', form.status],
    ['Repeat entries', repeat],
    ['Entry departments', (form.entryDepts && form.entryDepts.length)
      ? form.entryDepts.join(', ')
      : (form.multiMode === 'employee' ? 'Any department' : '')],
    ['Scored as a test', form.scored ? 'Yes' : 'No'],
    ['Open from', form.openFrom || 'no limit'],
    ['Open until', form.openUntil || 'no limit'],
    ['Sent to', form.audience === 'LIST'
      ? form.audienceEmails.length + ' selected staff' : 'All staff'],
    ['Recipients', form.audience === 'LIST' ? form.audienceEmails.join(', ') : ''],
    ['Created by', form.createdBy],
    ['Created at', form.createdAt],
    ['Last changed by', form.updatedBy],
    ['Last changed at', form.updatedAt],
    ['', ''],
    ['Questions', ''],
    ['#', 'Question', 'Type', 'Must be answered', 'Choices',
     'Correct answer', 'Marks', 'Question ID', 'Response column',
     'Shows last answer from', 'Fills in by itself']
  ];

  var cols = questionColumns(form);
  form.questions.forEach(function (q, i) {
    rows.push([
      i + 1, q.label, q.type, q.required ? 'Yes' : 'No',
      (q.options || []).join(' | '),
      (q.correct || []).join(' | '),
      (q.correct && q.correct.length) ? (q.points || 1) : '',
      q.id, cols[q.id] || '', q.prev || '', q.autofill || ''
    ]);
  });

  var width = rows.reduce(function (w, r) { return Math.max(w, r.length); }, 2);
  rows = rows.map(function (r) {
    while (r.length < width) r.push('');
    return r;
  });

  sh.getRange(1, 1, rows.length, width).setValues(rows);
  sh.getRange(1, 1, 1, width).setFontWeight('bold');
  var qHeaderRow = 0;
  for (var r = 0; r < rows.length; r++) {
    if (String(rows[r][0]) === '#') { qHeaderRow = r + 1; break; }
  }
  if (qHeaderRow) sh.getRange(qHeaderRow, 1, 1, width).setFontWeight('bold');
  sh.setFrozenRows(1);
  // Column widths are set once, on creation. autoResizeColumn is slow and
  // re-running it on every save was time spent inside the request for no
  // benefit - a form with long choice text can push the save over its limit.
  if (sh.getRange(1, 1).getColumnWidth
      && !PropertiesService.getScriptProperties()
           .getProperty('cfgw_' + form.formId)) {
    try {
      sh.setColumnWidth(1, 190);
      sh.setColumnWidth(2, 520);
      PropertiesService.getScriptProperties()
        .setProperty('cfgw_' + form.formId, '1');
    } catch (wErr) {
      console.log('writeFormConfig: column widths skipped - ' + wErr);
    }
  }
  console.log('writeFormConfig: ' + form.formId + ' (' +
              form.questions.length + ' questions)');
}

/**
 * Maps question id -> the column heading used for it, so each answer gets a
 * readable column. Headings are the question text, de-duplicated; the map is
 * written into Config so it stays traceable.
 */
function questionColumns(form) {
  var used = {}, map = {};
  FORM_RESP_HEADERS.forEach(function (h) { used[h.toLowerCase()] = 1; });
  form.questions.forEach(function (q) {
    var base = String(q.label || q.id).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!base) base = q.id;
    var name = base, n = 2;
    while (used[name.toLowerCase()]) { name = base + ' (' + n + ')'; n++; }
    used[name.toLowerCase()] = 1;
    map[q.id] = name;
  });
  return map;
}

/** Ensures the Responses sheet exists and has a column per question. */
function formResponseSheet(ss, form) {
  var sh = ss.getSheetByName(FORM_SHEETS.RESPONSES);
  if (!sh) sh = ss.insertSheet(FORM_SHEETS.RESPONSES, 1);

  var want = FORM_RESP_HEADERS.concat(
    form.questions.map(function (q) { return questionColumns(form)[q.id]; }));

  if (sh.getLastRow() === 0) {
    sh.appendRow(want);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, want.length).setFontWeight('bold');
    return sh;
  }

  // Additive header repair: append anything missing, never remove or reorder.
  var have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn()))
               .getValues()[0].map(function (h) { return String(h).trim(); });
  var added = 0;
  want.forEach(function (h) {
    if (have.indexOf(h) === -1) {
      sh.getRange(1, have.length + 1 + added).setValue(h);
      added++;
    }
  });
  if (added) {
    console.log('formResponseSheet: appended ' + added + ' column(s) to ' +
                form.formId);
    SpreadsheetApp.flush();
  }
  return sh;
}

function formRespIndex(sh) {
  var row = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var map = {};
  for (var i = 0; i < row.length; i++) {
    var h = String(row[i]).trim();
    if (h) map[h] = i;
  }
  return map;
}

/** Adds a column to a form's Responses sheet if it is not there yet. */
function ensureRespColumn(sh, name) {
  var idx = formRespIndex(sh);
  if (idx[name] !== undefined) return idx[name];
  var at = Math.max(1, sh.getLastColumn()) + 1;
  sh.getRange(1, at).setValue(name);
  sh.getRange(1, at).setFontWeight('bold');
  SpreadsheetApp.flush();
  console.log('ensureRespColumn: added "' + name + '" at column ' + at);
  return at - 1;
}

/** answersJSON, answersJSON2, ... in order. */
function answerChunkNames(count) {
  var names = ['answersJSON'];
  for (var i = 2; i <= count; i++) names.push('answersJSON' + i);
  return names;
}

/** Reassembles a chunked answersJSON from a row. */
function readAnswers(row, idx) {
  var text = '';
  var n = 1;
  while (true) {
    var name = (n === 1) ? 'answersJSON' : 'answersJSON' + n;
    if (idx[name] === undefined) break;
    var part = row[idx[name]];
    if (part === undefined || part === null || part === '') break;
    text += String(part);
    n++;
  }
  return safeParse(text, {});
}

/** Writes one response into the form's own sheet, answers in their columns. */
function appendFormResponse(form, rec) {
  var ss = formWorkbook(form, true);
  var sh = formResponseSheet(ss, form);

  // Make room for however many answer chunks this response needs BEFORE
  // sizing the row, so a long form does not lose its tail.
  var chunks = splitCell(JSON.stringify(rec.answers || {}));
  answerChunkNames(chunks.length).forEach(function (nm) {
    ensureRespColumn(sh, nm);
  });

  var idx = formRespIndex(sh);
  var cols = questionColumns(form);

  var out = new Array(Math.max(1, sh.getLastColumn()));
  for (var i = 0; i < out.length; i++) out[i] = '';

  var put = function (h, v) { if (idx[h] !== undefined) out[idx[h]] = v; };
  put('responseId', rec.responseId);
  put('submittedAt', rec.submittedAt);
  put('respondentName', rec.respondentName);
  put('respondentEmail', rec.respondentEmail);
  put('entryLabel', rec.entryLabel);
  put('entryKey', rec.entryKey);
  put('entryDept', rec.entryDept || '');
  put('score', rec.score);
  put('maxScore', rec.maxScore);
  put('editedAt', '');
  put('editedBy', '');
  put('editCount', 0);
  put('clientSubmitId', rec.clientSubmitId);
  answerChunkNames(chunks.length).forEach(function (nm, k) {
    put(nm, chunks[k]);
  });
  if (chunks.length > 1) {
    console.log('appendFormResponse: answers split across ' + chunks.length +
                ' cells (' + JSON.stringify(rec.answers || {}).length +
                ' chars)');
  }

  form.questions.forEach(function (q) {
    var v = rec.answers ? rec.answers[q.id] : '';
    put(cols[q.id],
        clampCell(Array.isArray(v) ? v.join(', ') : (v == null ? '' : v)));
  });

  sh.appendRow(out);
  SpreadsheetApp.flush();
  return sh;
}

/** Rewrites an existing response row in the form's own sheet. */
function updateFormResponse(form, responseId, answers, marks, actorEmail, ts) {
  var ss = formWorkbook(form, true);
  var sh = formResponseSheet(ss, form);

  var chunks = splitCell(JSON.stringify(answers || {}));
  answerChunkNames(chunks.length).forEach(function (nm) {
    ensureRespColumn(sh, nm);
  });

  var idx = formRespIndex(sh);
  var cols = questionColumns(form);
  var data = sh.getDataRange().getValues();

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.responseId]) !== String(responseId)) continue;

    var vals = data[i].slice();
    while (vals.length < sh.getLastColumn()) vals.push('');
    var put = function (h, v) { if (idx[h] !== undefined) vals[idx[h]] = v; };
    answerChunkNames(chunks.length).forEach(function (nm, k) {
      put(nm, chunks[k]);
    });
    // Any chunk the old answers needed but the new ones do not must be
    // cleared, or a shorter edit leaves a tail of stale JSON behind.
    var extra = chunks.length + 1;
    while (idx['answersJSON' + extra] !== undefined) {
      put('answersJSON' + extra, '');
      extra++;
    }
    put('score', marks.score);
    put('maxScore', marks.maxScore);
    put('editedAt', ts);
    put('editedBy', actorEmail);
    put('editCount', Number(data[i][idx.editCount] || 0) + 1);
    form.questions.forEach(function (q) {
      var v = answers ? answers[q.id] : '';
      put(cols[q.id],
          clampCell(Array.isArray(v) ? v.join(', ') : (v == null ? '' : v)));
    });
    sh.getRange(i + 1, 1, 1, vals.length).setValues([vals]);
    SpreadsheetApp.flush();
    return true;
  }
  console.log('updateFormResponse: ' + responseId + ' not in the form sheet');
  return false;
}

/** Reads every response for a form out of its own sheet. */
function readFormResponses(form) {
  var ss = formWorkbook(form, false);
  if (!ss) return [];
  var sh = ss.getSheetByName(FORM_SHEETS.RESPONSES);
  if (!sh || sh.getLastRow() < 2) return [];

  var idx = formRespIndex(sh);
  var data = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < data.length; i++) {
    var id = String(data[i][idx.responseId] || '');
    if (!id) continue;
    out.push({
      responseId: id,
      formId: form.formId,
      formTitle: form.title,
      respondentEmail: String(data[i][idx.respondentEmail] || '').toLowerCase(),
      respondentName: String(data[i][idx.respondentName] || ''),
      submittedAt: tstr(data[i][idx.submittedAt]),
      entryKey: normEntryKey(form, data[i][idx.entryKey]),
      entryLabel: String(data[i][idx.entryLabel] || ''),
      entryDept: String(data[i][idx.entryDept] || ''),
      score: String(data[i][idx.score] === undefined ? '' : data[i][idx.score]),
      maxScore: String(data[i][idx.maxScore] === undefined ? '' : data[i][idx.maxScore]),
      editedAt: tstr(data[i][idx.editedAt]),
      editCount: Number(data[i][idx.editCount] || 0),
      answers: readAnswers(data[i], idx)
    });
  }
  out.sort(function (a, b) { return a.submittedAt < b.submittedAt ? 1 : -1; });
  return out;
}

/** Date keys may have been coerced by Sheets; employee keys are plain text. */
function normEntryKey(form, v) {
  var k = String(v === undefined || v === null ? '' : v);
  if (!k) return '';
  if (form.multiMode === 'date') return dstr(v);
  return k.trim().toLowerCase();
}

/* -------------------------------------------------------------- small utils */

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function nowIST() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
}

/**
 * Sheets silently turns "2026-09-10" into a real date cell, so getValues()
 * hands back a Date and String() on it yields "Thu Sep 10 2026 00:00:00
 * GMT+0530". Comparing that to "2026-09-10" as text is nonsense - it made a
 * form published for today look like it had not opened yet. Everything that
 * reads a date or timestamp column goes through these two.
 */
/**
 * `instanceof Date` is not enough: it is false for any Date that arrived from
 * a different JavaScript realm, and Sheets is not the only thing handing us
 * values. Duck-typing on getTime() is the reliable check.
 */
function isDateCell(v) {
  if (!v || typeof v !== 'object') return false;
  if (typeof v.getTime !== 'function') return false;
  var t = v.getTime();
  return typeof t === 'number' && !isNaN(t);
}

function dstr(v) {
  if (isDateCell(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  var d = new Date(t);
  if (!isNaN(d.getTime())) return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
  return t;   // unparseable: hand back verbatim rather than inventing a date
}

function tstr(v) {
  if (isDateCell(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm:ss');
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(t)) return t;
  // e.g. "Thu Sep 10 2026 12:01:00 GMT+0530" from a coerced cell.
  var d2 = new Date(t);
  if (!isNaN(d2.getTime())) {
    return Utilities.formatDate(d2, TZ, 'yyyy-MM-dd HH:mm:ss');
  }
  return t;
}

var QUESTION_CELLS = ['questionsJSON', 'questionsJSON2', 'questionsJSON3'];

/**
 * Writes a form's questions across questionsJSON, questionsJSON2 and
 * questionsJSON3, so a long form is not refused by the 50,000-character cell
 * limit. Unused pieces are blanked, so a form that shrinks leaves nothing
 * stale behind.
 */
function putQuestions(put, questions) {
  var chunks = splitCell(JSON.stringify(questions));
  if (chunks.length > QUESTION_CELLS.length) {
    throw new Error('This form is too long to save (' +
      Math.round(chunks.join('').length / 1000) + 'k characters). Shorten ' +
      'some question text or hints.');
  }
  for (var i = 0; i < QUESTION_CELLS.length; i++) {
    var ok = put(QUESTION_CELLS[i], chunks[i] || '');
    if (!ok && chunks[i]) {
      throw new Error('The form sheet is missing the ' + QUESTION_CELLS[i] +
                      ' column, so this long form cannot be saved.');
    }
  }
}

/** A form row's questions JSON, joined back from its pieces. */
function readQuestionsJson(values, idx) {
  var t = '';
  for (var i = 0; i < QUESTION_CELLS.length; i++) {
    var at = idx[QUESTION_CELLS[i]];
    if (at === undefined) continue;
    var v = values[at];
    t += (v == null) ? '' : String(v);
  }
  return t;
}

/** Splits text into cell-sized pieces. Always returns at least one piece. */
function splitCell(text) {
  var t = String(text == null ? '' : text);
  if (t.length <= CELL_MAX) return [t];
  var out = [];
  for (var i = 0; i < t.length; i += CELL_MAX) {
    out.push(t.substr(i, CELL_MAX));
  }
  return out;
}

/** Keeps a single display value inside the cell limit. */
function clampCell(v) {
  var t = (v == null) ? '' : String(v);
  if (t.length <= CELL_MAX) return t;
  return t.substr(0, CELL_MAX - 40) +
         '\u2026 [truncated, full text in answersJSON]';
}

function safeParse(s, fallback) {
  try {
    var v = JSON.parse(String(s || ''));
    return v === null ? fallback : v;
  } catch (e) { return fallback; }
}

function lower(s) { return String(s).trim().toLowerCase(); }

/* -------------------------------------------------------------- diagnostics */

/**
 * Run this FIRST if you see "No item with the given ID could be found".
 * It reports exactly which folder the script resolves to and why.
 */
function diagFolder() {
  console.log('scriptId: ' + ScriptApp.getScriptId());
  console.log('FOLDER_ID override: ' + (FOLDER_ID ? FOLDER_ID : '(empty - good)'));
  try {
    var self = DriveApp.getFileById(ScriptApp.getScriptId());
    console.log('script file: "' + self.getName() + '"');
    var parents = self.getParents();
    var n = 0;
    while (parents.hasNext()) {
      var p = parents.next();
      n++;
      console.log('  parent ' + n + ': "' + p.getName() + '" id=' + p.getId() +
                  ' trashed=' + p.isTrashed());
    }
    if (!n) console.log('  NO PARENTS - the script is loose in My Drive');
  } catch (e) {
    console.error('cannot read own script file: ' + e);
  }
  try {
    var f = resolveFolder();
    console.log('RESOLVED folder: "' + f.getName() + '" id=' + f.getId());
    console.log('folder url: ' + f.getUrl());
  } catch (e2) {
    console.error('resolveFolder failed: ' + e2.message);
  }
  console.log('diagFolder done');
}

/**
 * Reconciles every form's index against its own spreadsheet. Run this after
 * deleting response rows by hand if you do not want to wait for the page to
 * catch up on its own.
 */
function diagReconcileAll() {
  var dropped = reconcileSome(null);
  console.log('diagReconcileAll: removed ' + dropped +
              ' stale index row(s). Nothing else was touched.');
}

/** Run this once from the editor after pasting, then read the execution log. */
function diagSetup() {
  var folder = resolveFolder();
  console.log('folder: "' + folder.getName() + '" / ' + folder.getId());
  var ss = getDataFile();
  console.log('workbook: ' + ss.getName() + ' / ' + ss.getId());
  console.log('url: ' + ss.getUrl());
  var names = [SHEETS.FORMS, SHEETS.ADMINS, SHEETS.RESPONSES, SHEETS.LOG];
  for (var i = 0; i < names.length; i++) {
    var sh = sheetFor(names[i]);
    console.log('sheet "' + names[i] + '" rows=' + sh.getLastRow() +
                ' cols=' + sh.getLastColumn() +
                ' headers=' + JSON.stringify(Object.keys(headerIndex(sh))));
  }
  console.log('dataVersion: ' + getDataVersion());
  console.log('superAdmins: ' + JSON.stringify(SUPER_ADMINS));
  console.log('trustClientAdminRole: ' + TRUST_CLIENT_ADMIN_ROLE);
  if (!SUPER_ADMINS.length) {
    console.log('WARNING: SUPER_ADMINS is empty, so admin access rests ' +
                'entirely on the browser-supplied role. Fill it in.');
  }
  console.log('admins added via the UI: ' + JSON.stringify(listAdmins()));
  var ps = previousSummary();
  console.log('Previous Answers: ' + ps.rows + ' row(s), answer columns ' +
              JSON.stringify(ps.fields));
  var ds = detailsSummary();
  console.log('Employee Details: ' + ds.rows + ' row(s), columns ' +
              JSON.stringify(ds.fields));
  console.log('diagSetup OK');
}

/**
 * Checks the Previous Answers tab after importing it. Change the email to
 * anyone in the tab and run; the execution log shows what the pop-up would.
 */
function diagPrevious() {
  var email = 'aapparao.olf@gmail.com';
  var prev = readPrevious();
  console.log('rows: ' + prev.rows + ', employees: ' +
              Object.keys(prev.byEmail).length);
  console.log('answer columns: ' + JSON.stringify(prev.fields));
  var rec = prev.byEmail[email];
  if (!rec) { console.log('no row for ' + email); return; }
  console.log(email + ' -> ' + rec.name + ', ' + rec.round + ', reviewed by ' +
              rec.reviewer + ' on ' + rec.reviewDate);
  prev.fields.forEach(function (f) {
    console.log('  ' + f + ': ' + String(rec.answers[f] || '(blank)').slice(0, 120));
  });
}

/** Sanity check the whole round trip without touching the UI. */
function diagSelfTest() {
  var me = { email: (SUPER_ADMINS[0] || Session.getEffectiveUser().getEmail() || '').toLowerCase(),
             name: 'diag', role: 'admin' };
  console.log('acting as: ' + me.email);
  var boot = hBootstrap(me, {});
  console.log('bootstrap: isAdmin=' + boot.isAdmin + ' forms=' + boot.forms.length);

  var saved = hSaveForm(me, { form: {
    title: 'Diag test form ' + nowIST(),
    description: 'Created by diagSelfTest - safe to close.',
    status: 'draft', scored: true, allowMultiple: false, audience: 'ALL',
    multiMode: '', entryDepts: [],
    questions: [
      { id: 'q1', type: 'short_text', label: 'Your name', required: true },
      { id: 'q2', type: 'radio', label: '2 + 2 = ?', options: ['3', '4', '5'],
        correct: ['4'], points: 1, required: true }
    ]
  }});
  console.log('saveForm: ' + saved.formId);
  hSetFormStatus(me, { formId: saved.formId, status: 'published' });

  var sub = hSubmitResponse(me, {
    formId: saved.formId,
    clientSubmitId: 'diag-' + Utilities.getUuid(),
    answers: { q1: 'Diag', q2: '4' }
  });
  console.log('submit: ' + sub.responseId + ' score=' + sub.score + '/' + sub.maxScore);

  // Prove the date window no longer mis-reads a same-day publish.
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var dated = hSaveForm(me, { form: {
    title: 'Diag same-day window ' + today,
    status: 'published', openFrom: today, openUntil: today,
    allowMultiple: true, multiMode: 'date', audience: 'ALL',
    questions: [{ id: 'q1', type: 'short_text', label: 'Note', required: true }]
  }});
  var opened = hGetForm(me, { formId: dated.formId });
  console.log('same-day window open: ' + (opened.windowOpen !== false));
  var e1 = hSubmitResponse(me, {
    formId: dated.formId, clientSubmitId: 'diag-' + Utilities.getUuid(),
    entryKey: today, answers: { q1: 'first' }
  });
  console.log('date entry: ' + e1.responseId + ' key=' + e1.entryKey);
  try {
    hSubmitResponse(me, {
      formId: dated.formId, clientSubmitId: 'diag-' + Utilities.getUuid(),
      entryKey: today, answers: { q1: 'duplicate' }
    });
    console.error('BUG: duplicate date entry was accepted');
  } catch (dupErr) {
    console.log('duplicate date correctly refused: ' + dupErr.message);
  }
  hUpdateResponse(me, { responseId: e1.responseId, answers: { q1: 'edited' } });
  console.log('edit applied to ' + e1.responseId);
  hSetFormStatus(me, { formId: dated.formId, status: 'archived' });

  hSetFormStatus(me, { formId: saved.formId, status: 'archived' });
  console.log('diagSelfTest OK - forms archived, rows left in place for review');
}