/**
 * OLF Staff Connect - OMR Sheet Builder: approved sheet -> OMR creator.
 *
 * Lives in the OMR creator's Google account (see README.md). When field staff
 * mark a sheet "Client approved", the database calls this script's web link.
 * The script:
 *   1. checks the secret code,
 *   2. re-reads the approved version from Supabase (it never trusts the call),
 *   3. files it in Drive:  <OMR root>/<District>/<Sheet> v<N>/
 *        spec.txt, preview.png, layout.svg, spec.json, and the logo if any,
 *   4. emails the creator a summary with a link to that folder,
 *   5. reports back to Supabase (omr_mail_done): sent, test copy, or why not.
 *
 * Script properties (Project Settings > Script properties):
 *   SECRET          from:  select secret from public.omr_mail_config;
 *   SUPABASE_URL    https://rpnxpkwcpsbxswnowuhx.supabase.co
 *   SUPABASE_KEY    the project's public key, as in omr-builder.js
 *   CREATOR_EMAIL   who receives approved sheets
 *   ROOT_FOLDER_ID  the private Drive folder the files go in (the creator's)
 *   APP_URL         https://olf-staff-connect-b1d54.web.app   (optional, for the logo)
 */

function doGet() {
  return json_({ ok: true, service: "OLF OMR mail" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!body.secret || body.secret !== prop_("SECRET")) return json_({ ok: false, error: "forbidden" });
    if (!body.id) return json_({ ok: false, error: "no id" });
    if (!lock.tryLock(20000)) return json_({ ok: false, error: "busy" });
    return json_(handle_(String(body.id), body.test_to || ""));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function handle_(id, testTo) {
  var row = getRow_(id);
  if (!row) return report_(id, "Not sent: request not found.");
  if (row.status !== "approved") return report_(id, "Not sent: this version is not approved.");
  if (/^Sent to/.test(row.mail_note || "") && !testTo) return { ok: true, result: "already sent" };   // a retry after a failure goes through

  var to = testTo || prop_("CREATOR_EMAIL");
  if (!to) return report_(id, "Not sent: CREATOR_EMAIL is not set in the script.");
  if (MailApp.getRemainingDailyQuota() < 1) return report_(id, "Not sent: today's email limit is reached.");

  var name = row.district + " - " + row.sheet_name + " v" + row.version;
  var folder = folderFor_(row);
  var summary = summary_(row);
  var png = blobFromDataUrl_(row.png, name + " - preview.png");
  folder.createFile(name + " - spec.txt", summary, MimeType.PLAIN_TEXT);
  folder.createFile(png);
  folder.createFile(name + " - layout.svg", row.svg, "image/svg+xml");
  folder.createFile(name + " - spec.json", JSON.stringify(specJson_(row), null, 2), "application/json");
  var logoNote = "No logo on file for " + row.district + ": please get one and add it to omr-logos/.";
  if (row.logo_file) {
    try {
      var logo = UrlFetchApp.fetch((prop_("APP_URL") || "https://olf-staff-connect-b1d54.web.app") + "/" + row.logo_file).getBlob();
      folder.createFile(logo.setName(row.logo_file.split("/").pop()));
      logoNote = "Logo: " + row.logo_file;
    } catch (err) { logoNote = "Logo " + row.logo_file + " could not be copied: " + err; }
  }
  var up = row.spec && row.spec.logoUpload;       // a logo uploaded in the builder for this sheet
  if (up && up.data) {
    try {
      var slug = String(row.district || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      folder.createFile(blobFromDataUrl_(up.data, slug + ".png"));
      logoNote = "Logo: uploaded with this request (" + up.name + "), saved here as " + slug + ".png. " +
        "Add it to omr-logos/" + slug + ".png in Staff Connect so it is used automatically next time.";
    } catch (err) { logoNote = "The uploaded logo could not be saved: " + err; }
  }

  var subject = (testTo ? "[TEST] " : "") + "OMR sheet approved: " + name;
  var text = "An OMR sheet was approved by the client and is ready to make in CorelDraw.\n\n" +
    summary + "\n" + logoNote + "\n\nFiles (spec, preview, SVG, spec.json): " + folder.getUrl() + "\n";
  MailApp.sendEmail({
    to: to, subject: subject, body: text,
    htmlBody: "<p>An OMR sheet was approved by the client and is ready to make in CorelDraw.</p>" +
      "<pre style='font:13px/1.5 Consolas,monospace'>" + esc_(summary) + "</pre>" +
      "<p>" + esc_(logoNote) + "</p><p><a href='" + folder.getUrl() + "'>Open the files in Drive</a></p>",
    attachments: [png],
    name: "OLF Staff Connect"
  });
  return report_(id, testTo ? "Test copy sent to " + testTo + "." : "Sent to the OMR creator (" + to + ").");
}

/* ------------------------------------------------------------ files */

function folderFor_(row) {
  var root = DriveApp.getFolderById(prop_("ROOT_FOLDER_ID"));
  var d = sub_(root, row.district);
  return sub_(d, row.sheet_name + " v" + row.version);
}
function sub_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function blobFromDataUrl_(dataUrl, name) {
  var m = String(dataUrl || "").match(/^data:([^;]+);base64,(.*)$/);
  if (!m) throw new Error("preview image missing");
  return Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name);
}

// What the creator reads first: every choice in plain words.
function summary_(row) {
  var s = row.spec || {}, h = s.header || {}, a = s.answers || {}, sch = s.family !== "fln";
  var out = [
    "District:   " + row.district,
    "Sheet:      " + row.sheet_name + "  (version " + row.version + ")",
    "Type:       " + (sch ? "Scholarship - one student per sheet" : "FLN - one class per sheet"),
    "Approved:   " + row.approved_at + " by " + (row.approved_by || "?"),
    "",
    "Title 1:    " + (h.title1 || ""),
    "Title 2:    " + (h.title2 || "")
  ];
  if (sch) out.push("Title 3:    " + (h.title3 || ""));
  if (sch) {
    out.push("Set badge:  " + (h.badge || "(none)") + (h.boxed ? "   (header boxed)" : ""));
    out.push("Write-in lines: " + ((s.lines || []).join("  /  ") || "(none)"));
  } else {
    out.push("Right logo: " + (s.rightLogo ? "uploaded (" + s.rightLogo.name + ")" : "(none)"));
    out.push("Band:       " + (s.band || "(none)"));
    var lo = s.lo || {};
    if (String(lo.rows || "").trim()) {
      out.push("", "Learning outcomes table (top right):", "  levels: " + (lo.head || ""));
      String(lo.rows).split("\n").forEach(function (r) { if (r.trim()) out.push("  " + r.trim()); });
    }
  }
  out.push("", "ID fields:");
  (s.idFields || []).forEach(function (f, i) {
    out.push("  " + (i + 1) + ". " + f.label + " - " + (f.kind === "digits" ? f.digits + " digits" : "choose one: " + (f.options || []).join(", ")) +
      (f.box ? " (write box)" : "") + (f.prefill ? "   pre-filled: " + f.prefill : ""));
  });
  out.push("");
  if (!sch) {
    out.push("Answers:    " + a.rows + " student rows; columns: Roll No." + (a.name ? ", " + (a.nameLabel || "Student name") + " (write-in, takes the spare width)" : ""));
    (a.columns || []).forEach(function (c) {
      var o = Array.isArray(c.options) ? c.options : [];
      out.push("  - " + (c.group ? c.group + " / " : "") + c.label + ": " + (o.length > 1 ? o.join(" ") : "one bubble") + (c.off ? "   (not used: printed grey)" : ""));
    });
    if (s.guide) out.push("            right / wrong way strip: \"" + s.guideRight + "\" / \"" + s.guideWrong + "\"");
    out.push("", "Bottom lines: " + ((s.signatures || []).join("  /  ") || "(none)"));
  } else {
    var g = (row.layout && row.layout.answerGrid) || {};
    out.push("Answers:    " + a.questions + " questions x " + a.options + " options (" + (a.style === "letters" ? "A B C D" : "1 2 3 4") + "), " +
      (a.grid === "table" ? "table (Q.NO. / ANSWERS)" : "boxed columns") +
      (g.columns ? ", " + g.columns + " columns of " + g.rowsPerColumn : ""));
    if (a.guide) out.push("            right / wrong way strip: \"" + a.guideRight + "\" / \"" + a.guideWrong + "\"");
    if (a.presence) out.push("            Present / Absent box for the supervisor");
    var ins = s.instructions || {};
    if (ins.title || ins.text) out.push("", "Instructions: " + (ins.title || ""), String(ins.text || "").split("\n").map(function (l) { return "  " + l; }).join("\n"));
    out.push("", "Signature boxes: " + ((s.signatures || []).join("  /  ") || "(none)") + (s.counts ? "   + solved / unsolved / total row" : ""));
  }
  return out.join("\n");
}

// For OMRAutomationForm (CorelDraw): the choices plus every bubble's position in mm.
function specJson_(row) {
  return {
    format: "olf-omr-spec/1",
    district: row.district, sheet_name: row.sheet_name, version: row.version, family: row.family,
    approved_at: row.approved_at, approved_by: row.approved_by,
    logo_file: row.logo_file || null,
    inputs: row.spec,
    layout: row.layout
  };
}

/* ------------------------------------------------------------ supabase */

function getRow_(id) {
  var res = UrlFetchApp.fetch(
    prop_("SUPABASE_URL") + "/rest/v1/omr_requests?id=eq." + encodeURIComponent(id) + "&select=*",
    { headers: { apikey: prop_("SUPABASE_KEY"), Authorization: "Bearer " + prop_("SUPABASE_KEY") }, muteHttpExceptions: true }
  );
  if (res.getResponseCode() !== 200) return null;
  var rows = JSON.parse(res.getContentText());
  return rows && rows.length ? rows[0] : null;
}

function report_(id, note) {
  try {
    UrlFetchApp.fetch(prop_("SUPABASE_URL") + "/rest/v1/rpc/omr_mail_done", {
      method: "post", contentType: "application/json",
      headers: { apikey: prop_("SUPABASE_KEY"), Authorization: "Bearer " + prop_("SUPABASE_KEY") },
      payload: JSON.stringify({ p_id: id, p_secret: prop_("SECRET"), p_note: note }),
      muteHttpExceptions: true
    });
  } catch (err) { /* nothing more to do */ }
  return { ok: /^Sent|^Test/.test(note), note: note };
}

/* ------------------------------------------------------------ helpers */

function prop_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ""; }
function esc_(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

/* Run once from the editor: checks the properties, Drive folder and Supabase. */
function checkSetup() {
  ["SECRET", "SUPABASE_URL", "SUPABASE_KEY", "CREATOR_EMAIL", "ROOT_FOLDER_ID"].forEach(function (k) {
    Logger.log((prop_(k) ? "✓ " : "✗ missing ") + k);
  });
  try { Logger.log("✓ Drive folder: " + DriveApp.getFolderById(prop_("ROOT_FOLDER_ID")).getName()); }
  catch (err) { Logger.log("✗ Drive folder: " + err); }
  var res = UrlFetchApp.fetch(prop_("SUPABASE_URL") + "/rest/v1/omr_requests?select=id&limit=1",
    { headers: { apikey: prop_("SUPABASE_KEY"), Authorization: "Bearer " + prop_("SUPABASE_KEY") }, muteHttpExceptions: true });
  Logger.log((res.getResponseCode() === 200 ? "✓ " : "✗ ") + "Supabase omr_requests: HTTP " + res.getResponseCode());
}
