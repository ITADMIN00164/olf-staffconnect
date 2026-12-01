/* ====================================
   OMR SHEET BUILDER (ER & Tools)
   ------------------------------------
   Field staff build a district's OMR sheet with the client: pick the family
   (FLN / Scholarship), type the titles, choose the ID fields and the answer
   grid, and see the sheet drawn live. "Client approved" locks that version and
   the database hands it to tools/omr-mail (Apps Script), which emails the
   CorelDraw creator and files spec + PNG + SVG + spec.json in Drive.

   Field staff never get a file: there is no download or export here. The
   preview is watermarked and only the creator receives the clean SVG.

   Geometry is in mm on A4 and follows the real scanner template
   (omr-ocr-engine, Balaghat_V2 preferences.xml: 1416 units = 210 mm):
   bubbles 2.7 x 2.2 mm, digit pitch 3.94 x 4.11 mm, row pitch 4.09 mm,
   timing marks 4.0 x 1.4 mm at x 11.3 / 199.8 mm from y 38.3 mm. The
   preview is representative; the creator still makes the print file.

   Data: table omr_requests in the award Supabase project
   (sql/2026-12-01-omr-requests.sql). Logos: omr-logos/<district>.png.
==================================== */
(function () {
  "use strict";

  const SB_URL = "https://rpnxpkwcpsbxswnowuhx.supabase.co";
  const SB_KEY = "sb_publishable_60Ynb6EZ6Qc2GHrdqERwpw_dUdH3dKD";

  // ── page and scanner geometry (mm) ──
  const PAGE = { w: 210, h: 297 };
  const X0 = 18, X1 = 192, CW = X1 - X0;          // content between the timing strips
  const Y_ID = 37, Y_BOTTOM = 282;                 // where ID fields start / answers must end
  const RX = 1.35, RY = 1.12;                      // bubble radii
  const DPX = 3.94, DPY = 4.11, ROW = 4.09;        // digit column pitch, digit row pitch, answer row pitch
  const MARK = { w: 4.0, h: 1.4, left: 11.3, right: 199.8, first: 38.3, pitch: ROW, last: 284 };
  const FONT = "'Noto Sans Devanagari','Nirmala UI','Mangal',Arial,sans-serif";

  // ── limits: what the scanner template can take ──
  const LIM = { digits: [1, 12], choiceOpts: [1, 10], ansOpts: [2, 6], flnRows: [1, 30], flnOpts: [1, 9], flnCols: 6, idFields: 10, text: 70, label: 30 };

  // ── field library ──
  const LIBRARY = {
    udise:    { label: "UDISE Code", kind: "digits", digits: 11 },
    total:    { label: "Total enrolled", kind: "digits", digits: 2 },
    sheetno:  { label: "Sheet No", kind: "digits", digits: 1 },
    roll:     { label: "Roll Number", kind: "digits", digits: 2 },
    class5:   { label: "Class", kind: "choice", options: ["1", "2", "3", "4", "5"] },
    paper:    { label: "Paper", kind: "choice", options: ["1", "2"] },
    medium:   { label: "Medium", kind: "choice", options: ["Marathi", "Hindi", "English", "Urdu"] },
    gender:   { label: "Gender", kind: "choice", options: ["Boy", "Girl"] },
    set:      { label: "Set", kind: "choice", options: ["A", "B", "C", "D"] },
    category: { label: "Category", kind: "choice", options: ["1", "2", "3", "4", "5", "6"] },
    choice:   { label: "New choice field", kind: "choice", options: ["Option 1", "Option 2"] },
    number:   { label: "New number field", kind: "digits", digits: 3 }
  };
  const LIB_NAMES = {
    udise: "UDISE Code (11 digits)", total: "Total enrolled (2 digits)", sheetno: "Sheet No", roll: "Roll Number",
    class5: "Class", paper: "Paper", medium: "Medium", gender: "Gender", set: "Set / paper code", category: "Category",
    choice: "Custom: pick one of several", number: "Custom: number (digits)"
  };
  const lib = (k) => JSON.parse(JSON.stringify(LIBRARY[k]));

  function defaultSpec(family) {
    const header = { title1: "", title2: "", subtitle: "" };
    if (family === "fln") {
      return {
        family, header, footer: "",
        idFields: [lib("udise"), lib("total"), lib("class5")],
        answers: { rows: 30, columns: [{ label: "Roll", options: 1 }, { label: "Absent", options: 1 }, { label: "Language level", options: 7 }, { label: "Maths level", options: 9 }] }
      };
    }
    const cls = lib("class5"); cls.options = ["4", "7"];
    return {
      family: "scholarship", header, footer: "",
      idFields: [lib("udise"), cls, lib("paper"), lib("roll")],
      answers: { questions: 75, options: 4, style: "letters" }
    };
  }

  // ── small helpers ──
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(n) || lo)));
  const r2 = (n) => Math.round(n * 100) / 100;
  const textW = (s, size) => String(s || "").length * size * 0.55;
  const slug = (s) => String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const logoPath = (district) => "omr-logos/" + slug(district) + ".png";
  const optLabel = (i, style) => style === "numbers" ? String(i + 1) : String.fromCharCode(65 + i);
  const me = () => (window.__olfUser && window.__olfUser.email) || "";
  const isAdmin = () => !!(window.__olfUser && window.__olfUser.role === "Admin");
  const say = (msg, type) => (typeof window.notify === "function" ? window.notify(msg, type || "info") : alert(msg));
  function fitText(s, size, maxW) {
    s = String(s || "");
    while (s.length > 1 && textW(s, size) > maxW) s = s.slice(0, -1);
    return s;
  }

  /* ====================================
     LAYOUT: spec -> drawing elements + geometry (mm)
  ==================================== */
  function layout(spec) {
    const els = [], problems = [];
    const geo = { page: { w: PAGE.w, h: PAGE.h, unit: "mm" }, bubble: { rx: RX, ry: RY }, timing: null, fields: [], answers: [] };
    const rect = (x, y, w, h, o) => els.push(Object.assign({ t: "rect", x, y, w, h }, o || {}));
    const text = (x, y, s, size, o) => els.push(Object.assign({ t: "text", x, y, s, size }, o || {}));
    const line = (x1, y1, x2, y2, o) => els.push(Object.assign({ t: "line", x1, y1, x2, y2 }, o || {}));
    const bubble = (cx, cy, inner) => { els.push({ t: "bubble", cx, cy, inner }); return { value: inner, cx: r2(cx), cy: r2(cy) }; };

    // timing marks, both edges
    let n = 0;
    for (let cy = MARK.first; cy <= MARK.last; cy += MARK.pitch, n++) {
      rect(MARK.left - MARK.w / 2, cy - MARK.h / 2, MARK.w, MARK.h, { fill: "#000", sw: 0 });
      rect(MARK.right - MARK.w / 2, cy - MARK.h / 2, MARK.w, MARK.h, { fill: "#000", sw: 0 });
    }
    geo.timing = { left_cx: MARK.left, right_cx: MARK.right, first_cy: MARK.first, pitch: MARK.pitch, count: n, w: MARK.w, h: MARK.h };

    // header: logo + three lines
    els.push({ t: "logo", x: X0, y: 7, w: 24, h: 24 });
    geo.logo = { x: X0, y: 7, w: 24, h: 24 };
    const hx = (X0 + 28 + X1) / 2, hw = X1 - X0 - 30;
    const h = spec.header || {};
    if (h.title1) text(hx, 14.5, fitText(h.title1, 5, hw), 5, { anchor: "middle", weight: 700 });
    if (h.title2) text(hx, 21.5, fitText(h.title2, 3.8, hw), 3.8, { anchor: "middle", weight: 600 });
    if (h.subtitle) text(hx, 27.5, fitText(h.subtitle, 3, hw), 3, { anchor: "middle" });
    line(X0, 33.5, X1, 33.5, { sw: 0.35 });

    // ID fields, flowing left to right
    const LH = 4.4;                                 // label band
    let x = X0, y = Y_ID, rowH = 0;
    (spec.idFields || []).forEach((f) => {
      let w, hgt;
      if (f.kind === "digits") {
        const d = clamp(f.digits, LIM.digits[0], LIM.digits[1]);
        w = Math.max(d * DPX + 3, textW(f.label, 2.4) + 4);
        hgt = LH + 5 + 1 + 10 * DPY + 1.5;
      } else {
        const opts = (f.options || []).slice(0, LIM.choiceOpts[1]);
        const optW = Math.min(30, Math.max(0, ...opts.map((o) => textW(o, 2.3))));
        w = Math.max(7 + optW + 2, Math.min(40, textW(f.label, 2.4) + 4));
        hgt = LH + 1 + Math.max(1, opts.length) * DPY + 1.5;
      }
      if (x + w > X1 + 0.01 && x > X0) { x = X0; y += rowH + 3.5; rowH = 0; }
      rect(x, y, w, hgt, { sw: 0.3 });
      text(x + w / 2, y + 3.1, fitText(f.label, 2.4, w - 2), 2.4, { anchor: "middle", weight: 700 });
      const g = { label: f.label, kind: f.kind, box: { x: r2(x), y: r2(y), w: r2(w), h: r2(hgt) }, bubbles: [] };
      if (f.kind === "digits") {
        const d = clamp(f.digits, LIM.digits[0], LIM.digits[1]);
        const bx = x + (w - d * DPX) / 2;
        for (let i = 0; i < d; i++) {
          rect(bx + i * DPX, y + LH, DPX, 5, { sw: 0.25 });
          for (let v = 0; v < 10; v++) {
            const b = bubble(bx + i * DPX + DPX / 2, y + LH + 6 + v * DPY + DPY / 2, String(v));
            b.col = i; g.bubbles.push(b);
          }
        }
        g.digits = d;
      } else {
        (f.options || []).slice(0, LIM.choiceOpts[1]).forEach((o, k) => {
          const cy = y + LH + 1 + k * DPY + DPY / 2;
          const b = bubble(x + 3.5, cy, "");
          b.value = o; g.bubbles.push(b);
          text(x + 6, cy + 0.8, fitText(o, 2.3, w - 7), 2.3);
        });
        g.options = (f.options || []).slice();
      }
      geo.fields.push(g);
      x += w + 3.5; rowH = Math.max(rowH, hgt);
    });
    const yA = (spec.idFields || []).length ? y + rowH + 4 : Y_ID;
    if (yA > 150) problems.push("The ID fields take too much space. Remove a field or shorten the options.");

    const capacity = spec.family === "fln" ? flnGrid(spec.answers || {}, yA) : scholarshipGrid(spec.answers || {}, yA);

    if (spec.footer) text(PAGE.w / 2, 290, fitText(spec.footer, 2.6, CW), 2.6, { anchor: "middle" });
    return { els, geo, problems, capacity };

    // ── Scholarship: one student, Q questions in columns ──
    function scholarshipGrid(a, top) {
      const Q = Math.max(1, Math.round(Number(a.questions) || 1));
      const opts = clamp(a.options, LIM.ansOpts[0], LIM.ansOpts[1]);
      const optP = 4.6, qnW = 6.5, gap = 5, HH = 4;
      const colW = qnW + opts * optP + 1;
      const rowsMax = Math.floor((Y_BOTTOM - top - HH) / ROW);
      const colsMax = Math.floor((CW + gap) / (colW + gap));
      const cap = Math.max(0, rowsMax * colsMax);
      if (Q > cap) { problems.push(`At most ${cap} questions fit with these ID fields and ${opts} options.`); return { questions: cap }; }
      let rpc = Math.min(rowsMax, 25, Q), cols = Math.ceil(Q / rpc);
      if (cols > colsMax) { rpc = Math.ceil(Q / colsMax); cols = Math.ceil(Q / rpc); }
      const totalW = cols * colW + (cols - 1) * gap, sx = X0 + (CW - totalW) / 2;
      for (let c = 0; c < cols; c++) {
        const cx0 = sx + c * (colW + gap);
        const inCol = Math.min(rpc, Q - c * rpc);
        rect(cx0 - 0.5, top, colW + 1, HH + inCol * ROW + 1, { sw: 0.3 });
        for (let o = 0; o < opts; o++) text(cx0 + qnW + o * optP + optP / 2, top + 3, optLabel(o, a.style), 2.2, { anchor: "middle", weight: 700 });
        for (let r = 0; r < inCol; r++) {
          const q = c * rpc + r + 1, cy = top + HH + r * ROW + ROW / 2;
          if (r && r % 5 === 0) line(cx0, top + HH + r * ROW, cx0 + colW, top + HH + r * ROW, { sw: 0.15, stroke: "#999" });
          text(cx0 + qnW - 1, cy + 0.8, String(q), 2.3, { anchor: "end", weight: 600 });
          const bubbles = [];
          for (let o = 0; o < opts; o++) bubbles.push(bubble(cx0 + qnW + o * optP + optP / 2, cy, optLabel(o, a.style)));
          geo.answers.push({ label: "Q" + q, question: q, bubbles });
        }
      }
      return { questions: cap };
    }

    // ── FLN: one class, a table of R student rows x answer columns ──
    function flnGrid(a, top) {
      const R = clamp(a.rows, LIM.flnRows[0], LIM.flnRows[1]);
      const cols = (a.columns || []).slice(0, LIM.flnCols);
      const optP = 5.2, numW = 7, HH = 9;
      const widths = cols.map((c) => Math.max(clamp(c.options, 1, 9) * optP, 9) + 2);
      const totalW = numW + widths.reduce((s, v) => s + v, 0);
      const rowsMax = Math.floor((Y_BOTTOM - top - HH) / ROW);
      if (totalW > CW) problems.push("The answer columns are too wide for the page. Remove a column or reduce its options.");
      if (R > rowsMax) problems.push(`At most ${rowsMax} student rows fit with these ID fields.`);
      if (totalW > CW || R > rowsMax || !cols.length) return { rows: Math.min(rowsMax, LIM.flnRows[1]) };
      const sx = X0 + (CW - totalW) / 2, bottom = top + HH + R * ROW;
      rect(sx, top, totalW, HH + R * ROW, { sw: 0.35 });
      text(sx + numW / 2, top + 5, "No.", 2.2, { anchor: "middle", weight: 700 });
      let cx0 = sx + numW;
      const meta = cols.map((c, ci) => {           // where each column's first bubble centre sits
        const w = widths[ci], o = clamp(c.options, 1, 9);
        const first = cx0 + 1 + (w - 2 - o * optP) / 2 + optP / 2;
        line(cx0, top, cx0, bottom, { sw: 0.3 });
        text(cx0 + w / 2, top + 3.2, fitText(c.label, 2.1, w - 1), 2.1, { anchor: "middle", weight: 700 });
        if (o > 1) for (let k = 0; k < o; k++) text(first + k * optP, top + 7.6, String(k + 1), 1.9, { anchor: "middle" });
        cx0 += w;
        return { o, first };
      });
      line(sx, top + HH, sx + totalW, top + HH, { sw: 0.3 });
      for (let r = 0; r < R; r++) {
        const cy = top + HH + r * ROW + ROW / 2;
        if (r) line(sx, top + HH + r * ROW, sx + totalW, top + HH + r * ROW, { sw: r % 5 === 0 ? 0.25 : 0.1, stroke: r % 5 === 0 ? "#555" : "#bbb" });
        text(sx + numW / 2, cy + 0.8, String(r + 1), 2.2, { anchor: "middle", weight: 600 });
        cols.forEach((c, ci) => {
          const { o, first } = meta[ci], bubbles = [];
          for (let k = 0; k < o; k++) bubbles.push(bubble(first + k * optP, cy, o > 1 ? String(k + 1) : ""));
          geo.answers.push({ label: "R" + (r + 1) + ":" + c.label, row: r + 1, column: ci + 1, bubbles });
        });
      }
      return { rows: Math.min(rowsMax, LIM.flnRows[1]) };
    }
  }

  /* ====================================
     DRAW: elements -> SVG text
  ==================================== */
  function toSvg(lay, o) {
    o = o || {};
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PAGE.w} ${PAGE.h}" width="${o.px ? PAGE.w * o.px : PAGE.w + "mm"}" height="${o.px ? PAGE.h * o.px : PAGE.h + "mm"}" font-family="${FONT}">`);
    out.push(`<rect x="0" y="0" width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>`);
    lay.els.forEach((e) => {
      if (e.t === "rect") out.push(`<rect x="${r2(e.x)}" y="${r2(e.y)}" width="${r2(e.w)}" height="${r2(e.h)}" fill="${e.fill || "none"}" stroke="${e.sw === 0 ? "none" : "#000"}" stroke-width="${e.sw == null ? 0.25 : e.sw}"/>`);
      else if (e.t === "line") out.push(`<line x1="${r2(e.x1)}" y1="${r2(e.y1)}" x2="${r2(e.x2)}" y2="${r2(e.y2)}" stroke="${e.stroke || "#000"}" stroke-width="${e.sw || 0.25}"/>`);
      else if (e.t === "text") out.push(`<text x="${r2(e.x)}" y="${r2(e.y)}" font-size="${e.size}"${e.anchor ? ` text-anchor="${e.anchor}"` : ""}${e.weight ? ` font-weight="${e.weight}"` : ""} fill="#000">${esc(e.s)}</text>`);
      else if (e.t === "bubble") {
        out.push(`<ellipse cx="${r2(e.cx)}" cy="${r2(e.cy)}" rx="${RX}" ry="${RY}" fill="none" stroke="#000" stroke-width="0.22"/>`);
        if (e.inner) out.push(`<text x="${r2(e.cx)}" y="${r2(e.cy + 0.55)}" font-size="1.5" text-anchor="middle" fill="#666">${esc(e.inner)}</text>`);
      } else if (e.t === "logo") {
        if (o.logo) out.push(`<image x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" preserveAspectRatio="xMidYMid meet" href="${esc(o.logo)}" xlink:href="${esc(o.logo)}"/>`);
        else out.push(`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#f3f4f6" stroke="#9ca3af" stroke-width="0.3" stroke-dasharray="1 1"/><text x="${e.x + e.w / 2}" y="${e.y + e.h / 2 + 1}" font-size="2.4" text-anchor="middle" fill="#6b7280">District logo</text>`);
      }
    });
    if (o.watermark) out.push(`<text x="105" y="160" font-size="13" font-weight="800" text-anchor="middle" fill="#dc2626" fill-opacity="0.09" transform="rotate(-35 105 160)">PREVIEW · NOT FOR PRINT</text>`);
    out.push("</svg>");
    return out.join("");
  }

  /* ====================================
     DATABASE (award Supabase project)
  ==================================== */
  const hdr = (extra) => Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json" }, extra || {});
  async function sb(path, opt) {
    const res = await fetch(SB_URL + "/rest/v1/" + path, Object.assign({ headers: hdr(opt && opt.prefer ? { Prefer: opt.prefer } : null) }, opt || {}));
    if (!res.ok) throw new Error((await res.text()) || res.statusText);
    return res.status === 204 ? null : res.json();
  }
  const LIST_COLS = "id,district,sheet_name,family,version,status,created_by,updated_at,approved_at,mail_note";
  async function listRows() {
    const mine = isAdmin() ? "" : "&created_by=eq." + encodeURIComponent(me());
    return sb("omr_requests?select=" + LIST_COLS + mine + "&order=updated_at.desc&limit=200");
  }
  async function nextVersion(district, sheet) {
    const rows = await sb("omr_requests?select=version&district=eq." + encodeURIComponent(district) + "&sheet_name=eq." + encodeURIComponent(sheet) + "&order=version.desc&limit=1");
    return (rows && rows[0] ? rows[0].version : 0) + 1;
  }
  async function insertRow(body) {
    const rows = await sb("omr_requests", { method: "POST", prefer: "return=representation", body: JSON.stringify(body) });
    return rows[0];
  }
  async function patchRow(id, body) {
    const rows = await sb("omr_requests?id=eq." + encodeURIComponent(id), { method: "PATCH", prefer: "return=representation", body: JSON.stringify(body) });
    return rows[0];
  }

  /* ====================================
     STATE + RENDER
  ==================================== */
  const S = { host: null, view: "list", rows: [], loading: false, error: "", districts: [], cur: null, logoUrl: null, logoFor: null };

  async function loadDistricts() {
    try {
      if (!window.posSupabase) return;
      const { data } = await window.posSupabase.from("districts").select("name").order("name");
      S.districts = Array.from(new Set((data || []).map((d) => String(d.name || "").trim()).filter(Boolean)));
      const dl = S.host && S.host.querySelector("#omrDistricts");
      if (dl) dl.innerHTML = S.districts.map((d) => `<option value="${esc(d)}">`).join("");
    } catch (e) { console.warn("OMR: district list failed", e); }
  }

  async function showList() {
    S.view = "list"; S.cur = null; S.loading = true; S.error = ""; render();
    try { S.rows = await listRows(); } catch (e) { S.error = "Could not load requests: " + e.message; S.rows = []; }
    S.loading = false; render();
  }

  function newRequest() {
    S.cur = { id: null, district: "", sheet_name: "", version: null, status: "draft", spec: defaultSpec("fln") };
    S.view = "edit"; render();
  }

  async function openRow(id) {
    try {
      const rows = await sb("omr_requests?id=eq." + encodeURIComponent(id) + "&select=id,district,sheet_name,family,version,status,spec,mail_note");
      if (!rows.length) return say("That request is gone.", "error");
      S.cur = rows[0]; S.view = "edit"; render();
    } catch (e) { say("Could not open it: " + e.message, "error"); }
  }

  function render() {
    if (!S.host) return;
    S.host.innerHTML = S.view === "list" ? listHtml() : editHtml();
    if (S.view === "edit") { checkLogo(); drawPreview(); }
  }

  function listHtml() {
    const rows = S.rows.map((r) => `
      <button type="button" class="omr-row" data-open="${esc(r.id)}">
        <span class="omr-row-main"><b>${esc(r.district)}</b> · ${esc(r.sheet_name)}</span>
        <span class="omr-row-meta">${r.family === "fln" ? "FLN" : "Scholarship"} · v${r.version}${isAdmin() ? " · " + esc(r.created_by) : ""}</span>
        <span class="omr-pill omr-pill--${r.status === "approved" ? "ok" : "draft"}">${r.status === "approved" ? "Approved" : "Draft"}</span>
        ${r.status === "approved" && r.mail_note ? `<span class="omr-row-note">${esc(r.mail_note)}</span>` : ""}
      </button>`).join("");
    return `<div class="omr omr-list">
      <div class="omr-list-head">
        <div><h2>OMR sheet requests</h2><p>Build the sheet with the client, then mark it <b>Client approved</b>. It goes straight to the OMR creator.</p></div>
        <button type="button" class="omr-btn omr-btn--primary" data-act="new">+ New OMR sheet</button>
      </div>
      ${S.loading ? `<p class="omr-empty">Loading…</p>` : S.error ? `<p class="omr-empty omr-err">${esc(S.error)}</p>`
        : rows || `<p class="omr-empty">No requests yet. Start one with <b>New OMR sheet</b>.</p>`}
    </div>`;
  }

  function editHtml() {
    const c = S.cur, sp = c.spec, locked = c.status === "approved";
    const fam = sp.family;
    const idRows = sp.idFields.map((f, i) => `
      <div class="omr-item">
        <input class="omr-in" data-k="idFields.${i}.label" maxlength="${LIM.label}" value="${esc(f.label)}" aria-label="Field name">
        ${f.kind === "digits"
          ? `<label class="omr-mini">Digits <input class="omr-in omr-num" type="number" data-k="idFields.${i}.digits" data-num min="${LIM.digits[0]}" max="${LIM.digits[1]}" value="${f.digits}"></label>`
          : `<input class="omr-in" data-k="idFields.${i}.options" data-list value="${esc(f.options.join(", "))}" aria-label="Options, separated by commas" placeholder="Options, separated by commas">`}
        <span class="omr-item-btns">
          <button type="button" class="omr-icon" data-act="up" data-i="${i}" title="Move earlier" ${i ? "" : "disabled"}>↑</button>
          <button type="button" class="omr-icon" data-act="del-field" data-i="${i}" title="Remove">×</button>
        </span>
      </div>`).join("");
    const answers = fam === "fln" ? `
      <label class="omr-lbl">Student rows <input class="omr-in omr-num" type="number" data-k="answers.rows" data-num min="1" max="${LIM.flnRows[1]}" value="${sp.answers.rows}"></label>
      <div class="omr-sub">Columns (each is one bubble set per student; options 1–9)</div>
      ${sp.answers.columns.map((col, i) => `
        <div class="omr-item">
          <input class="omr-in" data-k="answers.columns.${i}.label" maxlength="${LIM.label}" value="${esc(col.label)}" aria-label="Column name">
          <label class="omr-mini">Options <input class="omr-in omr-num" type="number" data-k="answers.columns.${i}.options" data-num min="1" max="9" value="${col.options}"></label>
          <span class="omr-item-btns"><button type="button" class="omr-icon" data-act="del-col" data-i="${i}" title="Remove">×</button></span>
        </div>`).join("")}
      ${sp.answers.columns.length < LIM.flnCols ? `<button type="button" class="omr-btn" data-act="add-col">+ Add column</button>` : ""}`
      : `
      <div class="omr-grid2">
        <label class="omr-lbl">Questions <input class="omr-in omr-num" type="number" data-k="answers.questions" data-num min="1" value="${sp.answers.questions}"></label>
        <label class="omr-lbl">Options per question <input class="omr-in omr-num" type="number" data-k="answers.options" data-num min="${LIM.ansOpts[0]}" max="${LIM.ansOpts[1]}" value="${sp.answers.options}"></label>
      </div>
      <label class="omr-lbl">Option labels
        <select class="omr-in" data-k="answers.style">
          <option value="letters" ${sp.answers.style !== "numbers" ? "selected" : ""}>A B C D</option>
          <option value="numbers" ${sp.answers.style === "numbers" ? "selected" : ""}>1 2 3 4</option>
        </select></label>`;

    return `<div class="omr omr-edit">
      <div class="omr-bar">
        <button type="button" class="omr-btn" data-act="back">← All requests</button>
        <span class="omr-bar-title">${c.district ? esc(c.district) + " · " : ""}${esc(c.sheet_name || "New OMR sheet")}${c.version ? " · v" + c.version : ""}</span>
        <span class="omr-pill omr-pill--${locked ? "ok" : "draft"}">${locked ? "Approved · locked" : "Draft"}</span>
      </div>
      <div class="omr-layout">
        <form class="omr-form" autocomplete="off" onsubmit="return false">
          <fieldset ${locked ? "disabled" : ""}>
            <section class="omr-sec"><h3>Request</h3>
              <label class="omr-lbl">District <input class="omr-in" data-k="$district" list="omrDistricts" value="${esc(c.district)}" placeholder="Choose or type" ${c.id ? "disabled" : ""}></label>
              <datalist id="omrDistricts">${S.districts.map((d) => `<option value="${esc(d)}">`).join("")}</datalist>
              <label class="omr-lbl">Sheet name <input class="omr-in" data-k="$sheet_name" maxlength="${LIM.text}" value="${esc(c.sheet_name)}" placeholder="e.g. FLN Baseline Class 3" ${c.id ? "disabled" : ""}></label>
              <div class="omr-lbl">Type
                <div class="omr-seg">
                  <button type="button" class="${fam === "fln" ? "on" : ""}" data-act="family" data-v="fln">FLN · one class</button>
                  <button type="button" class="${fam !== "fln" ? "on" : ""}" data-act="family" data-v="scholarship">Scholarship · one student</button>
                </div></div>
            </section>
            <section class="omr-sec"><h3>Header</h3>
              <p class="omr-note" id="omrLogoNote">Logo: checking…</p>
              <label class="omr-lbl">Title line 1 <input class="omr-in" data-k="header.title1" maxlength="${LIM.text}" value="${esc(sp.header.title1)}"></label>
              <label class="omr-lbl">Title line 2 <input class="omr-in" data-k="header.title2" maxlength="${LIM.text}" value="${esc(sp.header.title2)}"></label>
              <label class="omr-lbl">Subtitle <input class="omr-in" data-k="header.subtitle" maxlength="${LIM.text}" value="${esc(sp.header.subtitle)}"></label>
            </section>
            <section class="omr-sec"><h3>ID fields</h3>
              ${idRows || `<p class="omr-note">No ID fields.</p>`}
              ${sp.idFields.length < LIM.idFields ? `<div class="omr-add">
                <select class="omr-in" id="omrAddField">${Object.keys(LIBRARY).map((k) => `<option value="${k}">${esc(LIB_NAMES[k])}</option>`).join("")}</select>
                <button type="button" class="omr-btn" data-act="add-field">+ Add</button></div>` : ""}
            </section>
            <section class="omr-sec"><h3>Answers</h3>${answers}<p class="omr-note" id="omrCap"></p></section>
            <section class="omr-sec"><h3>Footer</h3>
              <label class="omr-lbl">One line at the bottom (instructions, signature…) <input class="omr-in" data-k="footer" maxlength="120" value="${esc(sp.footer)}"></label>
            </section>
          </fieldset>
          <div class="omr-problems" id="omrProblems" role="status"></div>
          <div class="omr-actions">
            ${locked
              ? `<button type="button" class="omr-btn omr-btn--primary" data-act="revise">Make changes (new version)</button>`
              : `<button type="button" class="omr-btn" data-act="save">Save draft</button>
                 <button type="button" class="omr-btn omr-btn--ok" data-act="approve" id="omrApprove">Client approved…</button>`}
          </div>
          ${locked && c.mail_note ? `<p class="omr-note">${esc(c.mail_note)}</p>` : ""}
        </form>
        <div class="omr-preview-wrap"><div class="omr-paper" id="omrPaper" aria-label="Preview of the OMR sheet"></div>
          <p class="omr-note">Preview only. The OMR creator prepares the print file.</p></div>
      </div>
    </div>`;
  }

  function drawPreview() {
    const c = S.cur, lay = layout(c.spec);
    const paper = S.host.querySelector("#omrPaper");
    if (paper) paper.innerHTML = toSvg(lay, { watermark: true, logo: S.logoUrl });
    const probs = lay.problems.slice();
    if (!c.district.trim()) probs.push("Choose the district.");
    if (!c.sheet_name.trim()) probs.push("Give the sheet a name.");
    if (!c.spec.header.title1.trim()) probs.push("Type at least title line 1.");
    const pEl = S.host.querySelector("#omrProblems");
    if (pEl) pEl.innerHTML = c.status === "approved" || !probs.length ? "" : `<ul>${probs.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`;
    const cap = S.host.querySelector("#omrCap");
    if (cap) cap.textContent = c.spec.family === "fln" ? `Up to ${lay.capacity.rows} student rows fit.` : `Up to ${lay.capacity.questions} questions fit.`;
    const ap = S.host.querySelector("#omrApprove");
    if (ap) ap.disabled = probs.length > 0;
    return { lay, probs };
  }

  // The logo comes from the shared library: omr-logos/<district>.png
  function checkLogo() {
    const d = S.cur.district.trim(), note = S.host.querySelector("#omrLogoNote");
    if (!d) { S.logoUrl = null; S.logoFor = null; if (note) note.textContent = "Logo: chosen automatically once the district is set."; return; }
    if (S.logoFor === d) { if (note) note.textContent = S.logoUrl ? `Logo: ${d} (from the logo library).` : `Logo: none on file for ${d}. The OMR creator will be told.`; return; }
    S.logoFor = d; S.logoUrl = null;
    const url = logoPath(d), img = new Image();
    img.onload = () => { if (S.logoFor === d) { S.logoUrl = url; checkLogo(); drawPreview(); } };
    img.onerror = () => { if (S.logoFor === d) { S.logoUrl = null; checkLogo(); } };
    img.src = url;
    if (note) note.textContent = "Logo: checking…";
  }

  // ── form edits ──
  function setPath(k, raw, el) {
    if (k === "$district") { S.cur.district = raw; return; }
    if (k === "$sheet_name") { S.cur.sheet_name = raw; return; }
    const parts = k.split("."), last = parts.pop();
    let o = S.cur.spec;
    parts.forEach((p) => { o = o[p]; });
    if (el.hasAttribute("data-list")) o[last] = raw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, LIM.choiceOpts[1]);
    else if (el.hasAttribute("data-num")) o[last] = raw === "" ? o[last] : Number(raw);
    else o[last] = raw;
  }

  function onInput(e) {
    const el = e.target.closest("[data-k]");
    if (!el || S.view !== "edit") return;
    setPath(el.dataset.k, el.value, el);
    if (el.dataset.k === "$district") checkLogo();
    drawPreview();
  }

  function onChange(e) {
    const el = e.target.closest("[data-k][data-num]");
    if (!el || S.view !== "edit") return;
    const min = Number(el.min || 1), max = el.max ? Number(el.max) : 999;
    el.value = clamp(el.value, min, max);
    setPath(el.dataset.k, el.value, el);
    drawPreview();
  }

  async function onClick(e) {
    const b = e.target.closest("[data-act],[data-open]");
    if (!b || !S.host.contains(b)) return;
    if (b.dataset.open) return openRow(b.dataset.open);
    const act = b.dataset.act, sp = S.cur && S.cur.spec, i = Number(b.dataset.i);
    if (act === "new") return newRequest();
    if (act === "back") return showList();
    if (act === "family") {
      if (sp.family === b.dataset.v) return;
      if (!confirm("Switch type? The ID fields and answers go back to that type's defaults.")) return;
      const keep = sp.header, foot = sp.footer;
      S.cur.spec = defaultSpec(b.dataset.v); S.cur.spec.header = keep; S.cur.spec.footer = foot; S.cur.family = b.dataset.v;
      return render();
    }
    if (act === "add-field") { sp.idFields.push(lib(S.host.querySelector("#omrAddField").value)); return render(); }
    if (act === "del-field") { sp.idFields.splice(i, 1); return render(); }
    if (act === "up" && i > 0) { const f = sp.idFields.splice(i, 1)[0]; sp.idFields.splice(i - 1, 0, f); return render(); }
    if (act === "add-col") { sp.answers.columns.push({ label: "New column", options: 4 }); return render(); }
    if (act === "del-col") { sp.answers.columns.splice(i, 1); return render(); }
    if (act === "save") return save(false);
    if (act === "approve") return save(true);
    if (act === "revise") return revise();
  }

  // ── saving ──
  async function save(approve) {
    const c = S.cur;
    const { lay, probs } = drawPreview();
    if (approve && probs.length) return;
    if (!c.district.trim() || !c.sheet_name.trim()) return say("Set the district and the sheet name first.", "error");
    if (approve && !confirm(`Mark "${c.district} · ${c.sheet_name}" as client approved?\n\nThis version is locked and sent to the OMR creator. Later changes become a new version.`)) return;
    const busy = S.host.querySelectorAll(".omr-actions button");
    busy.forEach((x) => { x.disabled = true; });
    try {
      const body = { spec: c.spec, family: c.spec.family };
      if (approve) {
        const logo = S.logoUrl ? await dataUrl(S.logoUrl) : null;
        body.status = "approved";
        body.approved_by = me();
        body.layout = lay.geo;
        body.logo_file = S.logoUrl ? logoPath(c.district) : null;
        body.svg = toSvg(lay, { logo });                      // clean, for CorelDraw
        body.png = await toPng(toSvg(lay, { logo, px: 6, watermark: true }));
      }
      if (!c.id) {
        body.district = c.district.trim(); body.sheet_name = c.sheet_name.trim();
        body.version = await nextVersion(body.district, body.sheet_name);
        body.created_by = me();
        Object.assign(c, await insertRow(body));
      } else {
        Object.assign(c, await patchRow(c.id, body));
      }
      say(approve ? "Approved. It is on its way to the OMR creator." : "Draft saved.", "success");
      render();
    } catch (e) {
      say("Could not save: " + e.message, "error");
      busy.forEach((x) => { x.disabled = false; });
      drawPreview();
    }
  }

  async function revise() {
    const c = S.cur;
    try {
      const v = await nextVersion(c.district, c.sheet_name);
      const row = await insertRow({ district: c.district, sheet_name: c.sheet_name, family: c.spec.family, version: v, status: "draft", spec: c.spec, created_by: me() });
      S.cur = row; say("Version " + v + " started from the approved one.", "success"); render();
    } catch (e) { say("Could not start a new version: " + e.message, "error"); }
  }

  // ── files for the creator (built only when approving; never offered here) ──
  async function dataUrl(url) {
    try {
      const blob = await (await fetch(url)).blob();
      return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(blob); });
    } catch (e) { return null; }
  }
  function toPng(svg) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas");
        cv.width = img.width; cv.height = img.height;
        cv.getContext("2d").drawImage(img, 0, 0);
        resolve(cv.toDataURL("image/png"));
      };
      img.onerror = () => reject(new Error("preview image could not be made"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }

  /* ====================================
     MOUNT (called by app.js on the ER & Tools page)
  ==================================== */
  window.OMRBuilder = {
    mount(host) {
      S.host = host;
      host.addEventListener("input", onInput);
      host.addEventListener("change", onChange);
      host.addEventListener("click", onClick);
      loadDistricts();
      showList();
    },
    _layout: layout, _toSvg: toSvg, _defaultSpec: defaultSpec      // for checks from the console
  };
})();
