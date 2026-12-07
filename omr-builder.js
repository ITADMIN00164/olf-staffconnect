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
  const FONT = "'Nirmala UI','Noto Sans Devanagari','Mangal',Arial,sans-serif";   // Nirmala UI first: the font the CorelDraw SVG uses

  // ── limits: what the scanner template can take ──
  const LIM = { digits: [1, 12], choiceOpts: [1, 10], ansOpts: [2, 6], flnRows: [1, 45], flnOpts: [1, 9], flnCols: 10, idFields: 10, text: 70, label: 30 };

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

  // Scholarship presets, measured from real sheets: "boxed" = Jalgaon ZP 75 Q, "table" = Thane ZP NMMS 90 Q
  const SCH_PRESETS = {
    boxed: {
      header: { title1: "", title2: "", title3: "OMR ANSWER SHEET", badge: "", boxed: false },
      lines: ["विद्यार्थ्याचे नाव", "शाळेचे नाव"],
      idFields: [
        { label: "School UDISE Code", kind: "digits", digits: 11, prefill: "" },
        { label: "Medium", kind: "choice", options: ["मराठी", "उर्दू"], box: true, prefill: "" },
        { label: "Paper", kind: "choice", options: ["Paper 1", "Paper 2"], prefill: "" },
        { label: "Class", kind: "choice", options: ["04", "07"], prefill: "" },
        { label: "Roll Number", kind: "digits", digits: 2, prefill: "" },
        { label: "Division", kind: "choice", options: ["A", "B", "C", "D", "E"], box: true, prefill: "" }
      ],
      instructions: { title: "अत्यावश्यक सूचना", text: [
        "1. UDISE ची माहिती शिक्षकांनी भरावी.",
        "2. प्रत्येक प्रश्नाचे योग्य उत्तर काळ्या किंवा निळ्या बॉलपेनने वर्तुळ पूर्णपणे रंगवून नोंदवावे. पेन्सिलचा वापर करू नये. एका प्रश्नासाठी एकापेक्षा अधिक वर्तुळे रंगवू नयेत.",
        "3. खाडाखोड केलेले किंवा अर्धवट रंगवलेले वर्तुळ ग्राह्य धरले जाणार नाही व त्यासाठी शून्य गुण दिले जातील.",
        "4. उत्तरपत्रिका व्यवस्थित हाताळावी. उत्तरपत्रिकेस घडी घालू नये, स्टेपल करू नये किंवा फाडू नये. उत्तरपत्रिका खराब झाल्यामुळे उत्तरे स्पष्ट दिसत नसल्यास संबंधित प्रश्नांचे गुण दिले जाणार नाहीत."
      ].join("\n") },
      answers: { questions: 75, options: 4, style: "numbers", grid: "boxed", cols: "auto",
        guide: true, guideRight: "उत्तर नोंदवण्याची योग्य पद्धती", guideWrong: "चुकीच्या पद्धती", band: "Responses", presence: false },
      signatures: ["पर्यवेक्षकाची सही"], counts: false
    },
    table: {
      header: { title1: "", title2: "", title3: "", badge: "", boxed: true },
      lines: ["विद्यार्थी / विद्यार्थिनीचे नाव", "शाळेचे नाव | केंद्राचे नाव"],
      idFields: [
        { label: "Unique ID", kind: "digits", digits: 5, prefill: "" },
        { label: "Exam", kind: "choice", options: ["SAT", "MAT"], box: true, prefill: "" }
      ],
      instructions: { title: "सर्वसाधारण सूचना :", text: [
        "१. उत्तरपत्रिकेवर फक्त काळ्या किंवा निळ्या बॉलपेनचा वापर करावा.",
        "२. प्रत्येक प्रश्नासाठी योग्य पर्यायाचे वर्तुळ पूर्णपणे रंगवावे.",
        "३. एकदा रंगविलेला पर्याय बदलता येणार नाही.",
        "४. एकापेक्षा अधिक पर्याय रंगविल्यास, खाडाखोड केल्यास किंवा अर्धवट वर्तुळ रंगविल्यास तो प्रश्न ग्राह्य धरला जाणार नाही.",
        "५. उत्तरपत्रिका घडी घालू नये किंवा खराब करू नये."
      ].join("\n") },
      answers: { questions: 90, options: 4, style: "numbers", grid: "table", cols: "auto",
        guide: false, guideRight: "उत्तर नोंदवण्याची योग्य पद्धती", guideWrong: "चुकीच्या पद्धती", band: "Responses", presence: true },
      signatures: ["SIGNATURE OF CANDIDATE", "SIGNATURE OF SUPERVISOR WITH DATE"], counts: true
    }
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // FLN default: the Janjgir midline sheet, class 1 page. Columns have a heading,
  // an optional group heading (shared by neighbouring columns), their own option
  // labels ("-" = a blank bubble) and can be marked not used (printed in grey).
  const FLN_DEFAULT = {
    family: "fln",
    header: { title1: "", title2: "" },
    idFields: [
      { label: "School UDISE Code", kind: "digits", digits: 11, prefill: "" },
      { label: "कक्षा", kind: "choice", options: ["1", "2", "3", "4", "5"], prefill: "" },
      { label: "Sheet no", kind: "choice", options: ["1", "2", "3"], prefill: "" }
    ],
    lo: {
      head: "समूह १ (1) | समूह २ (2) | समूह ३ (3) | निपुण (N)",
      rows: "भाषा | प्रारंभिक | वर्ण और अक्षर की पहचान | दो अक्षर वाले सरल शब्द | आयु उपयुक्त अज्ञात पाठ से 4-5 वाक्य\n" +
            "गणित | प्रारंभिक | 1 से 20 तक की गणना और अंक पहचान | - | 1 से 99 तक की गणना और अंक पहचान"
    },
    guide: true, guideRight: "उत्तर दर्ज करने का सही तरीका", guideWrong: "गलत तरीका",
    band: "कक्षा 1 - आंकलन कर के बच्चों का Level लिखें",
    answers: {
      rows: 40, name: true, nameLabel: "नाम",
      columns: [
        { label: "उपस्थित", group: "", options: ["-"], off: false },
        { label: "अनुपस्थित", group: "", options: ["-"], off: false },
        { label: "भाषा", group: "", options: ["1", "2", "3", "N"], off: false },
        { label: "गणना", group: "गणित", options: ["1", "2", "N", "-"], off: false },
        { label: "जोड़", group: "गणित", options: ["1", "2", "3", "N"], off: true },
        { label: "घटाव", group: "गणित", options: ["1", "2", "3", "N"], off: true },
        { label: "Calendar", group: "गणित", options: ["1", "2", "3", "N"], off: true }
      ]
    },
    signatures: ["दिनांक", "नाम- HM / Teacher"]
  };

  function defaultSpec(family, preset) {
    if (family === "fln") return clone(FLN_DEFAULT);
    return Object.assign({ family: "scholarship" }, clone(SCH_PRESETS[preset] || SCH_PRESETS.boxed));
  }

  // Older or partial scholarship specs get any missing parts from the boxed preset.
  function normalize(spec) {
    if (!spec) return spec;
    if (spec.family === "fln") {
      const d = FLN_DEFAULT;
      spec.header = Object.assign({ title1: "", title2: "" }, spec.header || {});
      if (spec.header.subtitle && !spec.header.title2) spec.header.title2 = spec.header.subtitle;
      if (!spec.lo) spec.lo = clone(d.lo);
      ["guide", "guideRight", "guideWrong", "band"].forEach((k) => { if (spec[k] == null) spec[k] = d[k]; });
      if (!Array.isArray(spec.signatures)) spec.signatures = spec.footer ? [spec.footer] : clone(d.signatures);
      const an = spec.answers || (spec.answers = {});
      if (an.name == null) { an.name = true; an.nameLabel = "नाम"; }
      if (an.rows == null) an.rows = d.answers.rows;
      // older drafts: options as a count; one option meant a single bubble
      an.columns = (an.columns || []).map((c) => Array.isArray(c.options) ? c
        : Object.assign({}, c, { options: Number(c.options) > 1 ? Array.from({ length: Number(c.options) }, (_, k) => String(k + 1)) : ["-"] }));
      return spec;
    }
    const d = SCH_PRESETS.boxed;
    spec.header = Object.assign(clone(d.header), spec.header || {});
    if (spec.header.subtitle && !spec.header.title3) spec.header.title3 = spec.header.subtitle;
    if (!Array.isArray(spec.lines)) spec.lines = clone(d.lines);
    if (!spec.instructions) spec.instructions = clone(d.instructions);
    spec.answers = Object.assign(clone(d.answers), spec.answers || {});
    if (spec.answers.cols == null) spec.answers.cols = "auto";
    if (spec.answers.band == null) spec.answers.band = "Responses";
    delete spec.answers.perColumn;
    if (!Array.isArray(spec.signatures)) spec.signatures = clone(d.signatures);
    if (spec.counts == null) spec.counts = false;
    return spec;
  }

  // ── small helpers ──
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(n) || lo)));
  const r2 = (n) => Math.round(n * 100) / 100;
  // Text width in mm, measured with the real font when a canvas is available
  let measureCtx = null;
  const textW = (s, size, bold) => {
    s = String(s || "");
    try {
      if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
      measureCtx.font = (bold ? "700 " : "400 ") + "100px " + FONT;
      return measureCtx.measureText(s).width / 100 * size;
    } catch (e) { return s.length * size * 0.55; }
  };
  const slug = (s) => String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // Logos are saved under the official district name; older spellings point to them.
  // ("Aurangabad" is left out on purpose: Bihar has an Aurangabad district too.)
  const LOGO_ALIASES = {
    "ahmednagar": "ahilyanagar", "ahmadnagar": "ahilyanagar",
    "osmanabad": "dharashiv", "sambhajinagar": "chhatrapati-sambhajinagar",
    "mumbai-city": "mumbai", "mumbai-suburban": "mumbai",
    "raigarh-mh": "raigad", "gondiya": "gondia"
  };
  const logoPath = (district) => { const k = slug(district); return "omr-logos/" + (LOGO_ALIASES[k] || k) + ".png"; };
  const optLabel = (i, style) => style === "numbers" ? String(i + 1) : String.fromCharCode(65 + i);
  const me = () => (window.__olfUser && window.__olfUser.email) || "";
  const isAdmin = () => !!(window.__olfUser && window.__olfUser.role === "Admin");
  const say = (msg, type) => (typeof window.notify === "function" ? window.notify(msg, type || "info") : alert(msg));
  function fitText(s, size, maxW, bold) {             // bold text is wider: measure it as bold
    s = String(s || "");
    while (s.length > 1 && textW(s, size, bold) > maxW) s = s.slice(0, -1);
    return s;
  }

  /* ====================================
     LAYOUT: spec -> drawing elements + geometry (mm)
  ==================================== */
  function layout(spec) {
    return spec.family === "fln" ? layoutFln(normalize(spec)) : layoutSch(normalize(spec));
  }

  // ── Scholarship: one student per sheet. Measured from the Jalgaon (boxed)
  //    and Thane (table) sheets: digit pitch 4.07 x 4.2 mm, bubble r 1.55 mm,
  //    boxed rows up to 8.44 mm apart with 5.2 mm options, table rows 4.2 mm
  //    with up to 7.5 mm options, timing marks 4 x 1.4 mm every 4.2 mm at
  //    x 8.7 / 201.3 mm with a registration dot at each corner.
  function layoutSch(spec) {
    const els = [], problems = [];
    const SX0 = 15, SX1 = 195, SW = SX1 - SX0, BR = 1.55, DX = 4.07, DY = 4.2, GREY = "#d9d9d9";
    const geo = { page: { w: PAGE.w, h: PAGE.h, unit: "mm" }, bubble: { r: BR }, timing: null, corners: [], fields: [], answers: [] };
    const rect = (x, y, w, h, o) => els.push(Object.assign({ t: "rect", x, y, w, h }, o || {}));
    const text = (x, y, s, size, o) => els.push(Object.assign({ t: "text", x, y, s, size }, o || {}));
    const line = (x1, y1, x2, y2, o) => els.push(Object.assign({ t: "line", x1, y1, x2, y2 }, o || {}));
    const dot = (cx, cy, r, o) => els.push(Object.assign({ t: "circle", cx, cy, r }, o || {}));
    const bubble = (cx, cy, inner, filled) => { els.push({ t: "bubble", cx, cy, r: BR, inner, filled: !!filled }); return { value: inner, cx: r2(cx), cy: r2(cy) }; };
    const h = spec.header, a = spec.answers;

    // header: logo left, titles centred, optional set badge right, optional frame
    els.push({ t: "group", name: "Header" });
    els.push({ t: "logo", x: SX0 + 2, y: 17.5, w: 24, h: 24 });     // Jalgaon's logo starts ~20 mm from the top
    geo.logo = { x: SX0 + 2, y: 17.5, w: 24, h: 24 };
    // Titles sit where Jalgaon's do (baselines 24.1 / 32.8 / 40.8 mm). A title
    // too wide for one line first gets smaller; line 2 may also wrap onto a
    // second line, and everything below moves down only by what it needs.
    const tw = SW - 60;
    let ty = 24.1;
    if (h.title1) { const z = shrinkToFit(h.title1, 5.6, 4.4, tw); text(105, ty, fitText(h.title1, z, tw, true), z, { anchor: "middle", weight: 700 }); }
    if (h.title2) {
      ty += 8.7;
      let z = 4, rows = wrap(h.title2, z, tw, true);
      if (rows.length > 1) { for (z = 3.8; z > 2.8 && wrap(h.title2, z, tw, true).length > 2; z -= 0.1); rows = wrap(h.title2, z, tw, true); }
      if (rows.length > 2) rows = [rows[0], fitText(rows.slice(1).join(" "), z, tw, true)];
      if (rows.length === 2) rows = balance(h.title2, z, tw) || rows;   // two lines of similar length look better centred
      rows.forEach((r, k) => text(105, ty + k * z * 1.3, r, r2(z), { anchor: "middle", weight: 600 }));
      ty += (rows.length - 1) * z * 1.3;
    }
    if (h.title3) { ty += 8; const z = shrinkToFit(h.title3, 4.2, 3.4, tw); text(105, ty, fitText(h.title3, z, tw, true), z, { anchor: "middle", weight: 700 }); }
    const headerBottom = Math.max(ty + 3.8, 44.6);
    if (h.badge) {
      rect(SX1 - 18, 19.4, 15, 15, { fill: "#000", sw: 0, rx: 2 });    // Jalgaon's badge starts at 19.4 mm
      text(SX1 - 10.5, 30, String(h.badge).slice(0, 3), 9, { anchor: "middle", weight: 800, color: "#fff" });
      geo.badge = { x: SX1 - 18, y: 19.4, w: 15, h: 15, text: h.badge };
    }
    if (h.boxed) rect(SX0, 8, SW, headerBottom - 8.5, { sw: 0.35 });
    let y = headerBottom - 2.4;                         // first write-in line lands at 51.6 mm, as Jalgaon

    // write-in lines ("Name : ......"), 9.4 mm apart as on Jalgaon; "a | b" puts two on one line
    const lines = (spec.lines || []).slice(0, 4);
    if (lines.length) {
      els.push({ t: "group", name: "Write-in lines" });
      if (h.boxed) rect(SX0, y + 2.4, SW, lines.length * 9.4 + 1.5, { sw: 0.35 });
      lines.forEach((ln) => {
        y += 9.4;
        const parts = String(ln).split("|").map((t) => t.trim()).filter(Boolean).slice(0, 2);
        const spans = parts.length === 2 ? [[SX0 + 3, SX0 + 3 + SW * 0.6], [SX0 + 3 + SW * 0.6, SX1 - 3]] : [[SX0 + 3, SX1 - 3]];
        parts.forEach((t, i) => {
          const [x0, x1] = spans[i], label = fitText(t, 4.6, (x1 - x0) * 0.6) + " :";
          text(x0, y, label, 4.6);
          line(x0 + textW(label, 4.6) + 0.8, y, x1 - 2, y, { sw: 0.45, dash: "0.3 1" });
        });
      });
    }

    // Everything below sits on the timing-mark grid, as on the real sheets
    // (Jalgaon and Thane PDFs): marks are 4 x 1.25 mm, 4.218 mm apart, and every
    // bubble row lines up with a mark. Slot k = the k-th mark (slot 0 = the first).
    //   ID fields: heading on slot -1, write box on slot 0, digits 0-9 on slots 1-10;
    //   a field stacked below another leaves one empty slot, then heading and rows.
    //   Answers start 4 slots after the ID block (slot 14 on both samples), one row
    //   on every 2nd mark when they fit (Boxed), otherwise on every mark (Table).
    //   Marks run from slot 0 to one past the last answer row, so they grow and
    //   shrink with the questions; a 5 mm corner dot sits 10 mm beyond each end.
    // The first mark sits at 74.54 mm, as on Jalgaon; the ID boxes start 11.29 mm
    // above it (63.25 mm). Only a header that needs more room pushes it lower.
    const MP = 4.218, LB = MP, MAX_SLOT = 10, WB = 3.8;
    const TOP_TO_G0 = 11.29, HEAD_H = 4.67, BOX_TOP = 6.33, BOX_H = 5.34;   // Jalgaon: frame 63.25, heading to 67.92, write box 69.58-74.92
    const G0 = Math.max(74.54, y + 2.25 + TOP_TO_G0 + (h.boxed && lines.length ? 2.65 : 0));   // a boxed line frame ends 3.9 mm below the last line
    const yI = G0 - TOP_TO_G0;                          // top of the ID block (headings)
    const sy = (k) => G0 + k * MP;
    const sized = (spec.idFields || []).map((f) => {
      if (f.kind === "digits") {
        const d = clamp(f.digits, LIM.digits[0], LIM.digits[1]);
        return { f, d, w: Math.max(d * DX + 3, textW(f.label, 2.3, true) + 3), slots: 11 };
      }
      const opts = (f.options || []).slice(0, LIM.choiceOpts[1]);
      const optW = Math.min(26, Math.max(0, ...opts.map((o) => textW(o, 2.3))));
      return { f, opts, w: Math.max(optW + 9, Math.min(34, textW(f.label, 2.3, true) + 3), 14), slots: (f.box ? 1 : 0) + Math.max(1, opts.length) };
    });
    const cols = [];
    sized.forEach((z) => {
      const last = cols[cols.length - 1];
      if (z.f.kind !== "digits" && last && last.kind === "choice" && last.end + 2 + z.slots <= MAX_SLOT) {
        z.head = last.end + 2; z.start = z.head + 1;
        last.items.push(z); last.end = z.start + z.slots - 1; last.w = Math.max(last.w, z.w);
      } else {
        z.head = -1; z.start = 0;
        cols.push({ kind: z.f.kind === "digits" ? "digits" : "choice", items: [z], end: z.slots - 1, w: z.w });
      }
    });
    const ins = spec.instructions || {}, insLines = String(ins.text || "").split("\n").map((t) => t.trim()).filter(Boolean);
    const hasIns = !!(ins.title || insLines.length);
    let idEnd = cols.length ? Math.max(...cols.map((c) => c.end)) : -1;
    if (hasIns) idEnd = Math.max(idEnd, 9);
    const idBottom = sy(Math.max(idEnd, 0)) + MP / 2 + 0.6;
    let x = SX0;
    cols.forEach((c) => {
      c.items.forEach((z) => {
        const f = z.f, w = c.w, fx = x, atTop = z.head === -1;
        const top = atTop ? yI : sy(z.head) - MP / 2, headH = atTop ? HEAD_H : LB;
        const hgt = sy(z.start + z.slots - 1) + MP / 2 + 0.6 - top;
        // a write box on the first row of a column sits between heading and mark 1, as on Jalgaon
        const box = (bx, bw) => atTop ? rect(bx, yI + BOX_TOP, bw, BOX_H, { sw: 0.25 }) : rect(bx, sy(z.start) - WB / 2, bw, WB, { sw: 0.25 });
        const boxText = atTop ? yI + BOX_TOP + BOX_H / 2 + 1.05 : sy(z.start) + 1.05;
        els.push({ t: "group", name: "ID " + f.label });
        rect(fx, top, w, hgt, { sw: 0.3 });
        rect(fx, top, w, headH, { fill: GREY, sw: 0.3 });
        text(fx + w / 2, top + headH / 2 + 0.85, fitText(f.label, 2.3, w - 1.5, true), 2.3, { anchor: "middle", weight: 700 });
        const g = { label: f.label, kind: f.kind, box: { x: r2(fx), y: r2(top), w: r2(w), h: r2(hgt) }, bubbles: [] };
        if (f.kind === "digits") {
          const pre = String(f.prefill || "").replace(/\D/g, "").slice(0, z.d), bx = fx + (w - z.d * DX) / 2;
          for (let i = 0; i < z.d; i++) {
            box(bx + i * DX, DX);
            if (pre[i]) text(bx + i * DX + DX / 2, boxText, pre[i], 3, { anchor: "middle", weight: 600 });
            for (let v = 0; v < 10; v++) {
              const b = bubble(bx + i * DX + DX / 2, sy(v + 1), String(v), pre[i] === String(v));
              b.col = i; g.bubbles.push(b);
            }
          }
          g.digits = z.d; if (pre) g.prefill = pre;
        } else {
          let k0 = z.start;
          if (f.box) { box(fx + w / 2 - 5, 10); k0++; }
          z.opts.forEach((o, k) => {
            const cy = sy(k0 + k);
            text(fx + 1.5, cy + 0.8, fitText(o, 2.3, w - 7), 2.3);
            const b = bubble(fx + w - 3.5, cy, "", f.prefill && f.prefill === o);
            b.value = o; g.bubbles.push(b);
          });
          g.options = z.opts.slice(); if (f.prefill) g.prefill = f.prefill;
        }
        geo.fields.push(g);
      });
      x += c.w + 2.5;
    });
    const idRight = cols.length ? x - 2.5 : SX0;
    if (idRight > SX1) problems.push("The ID fields are too wide for the page. Remove a field or use fewer digits.");

    // instructions box to the right of the ID fields, as tall as the ID block
    if (hasIns) {
      const ix = cols.length ? idRight + 3 : SX0, iw = SX1 - ix, ih = idBottom - yI;
      if (iw < 45) problems.push("No room left for the instructions box. Remove an ID field or clear the instructions.");
      else {
        els.push({ t: "group", name: "Instructions" });
        rect(ix, yI, iw, ih, { sw: 0.35 });
        rect(ix, yI, iw, 6, { fill: GREY, sw: 0.3 });
        text(ix + iw / 2, yI + 4.4, fitText(ins.title || "", 3.4, iw - 2, true), 3.4, { anchor: "middle", weight: 700 });
        // each point wraps inside the box; its 2nd and later lines are indented,
        // so they are measured against the narrower width they really get
        const textArea = iw - 5;
        let size = 3.6, wrapped = [];
        for (; size >= 1.9; size -= 0.1) {
          wrapped = [];
          const ind = textW("1. ", size);
          insLines.forEach((ln) => {
            const first = wrap(ln, size, textArea)[0] || "";
            wrapped.push({ s: first, indent: 0 });
            const rest = ln.slice(first.length).trim();
            if (rest) wrap(rest, size, textArea - ind).forEach((w2) => wrapped.push({ s: w2, indent: ind }));
          });
          if (wrapped.length * size * 1.45 <= ih - 9.5) break;
        }
        if (size < 1.9) problems.push("The instructions are too long for their box. Shorten them.");
        wrapped.forEach((w2, k) => text(ix + 2.5 + w2.indent, yI + 10 + k * size * 1.45, w2.s, r2(size)));
      }
    }

    // "right way / wrong way to fill" strip, on the 2nd slot after the ID block
    if (a.guide) {
      els.push({ t: "group", name: "Fill guide" });
      const gx = SX0, gy = sy(idEnd + 2) - 2.75;
      const t1 = fitText(a.guideRight || "", 2.6, 60, true), t2 = fitText(a.guideWrong || "", 2.6, 50, true);
      const w1 = textW(t1, 2.6, true) + 5 + 4 * 3.6, w2 = textW(t2, 2.6, true) + 5 + 4 * 3.6;
      rect(gx, gy, w1, 5.5, { sw: 0.3 }); rect(gx + w1 + 1, gy, w2, 5.5, { sw: 0.3 });
      text(gx + 1.5, gy + 3.9, t1, 2.6, { weight: 600 });
      text(gx + w1 + 2.5, gy + 3.9, t2, 2.6, { weight: 600 });
      for (let k = 0; k < 4; k++) els.push({ t: "bubble", cx: gx + w1 - 4 * 3.6 + k * 3.6 + 1.2, cy: gy + 2.75, r: 1.3, inner: "", filled: k === 1 });
      ["cross", "dot", "slash", "half"].forEach((m, k) => els.push({ t: "mark", m, cx: gx + w1 + 1 + w2 - 4 * 3.6 + k * 3.6 + 1.2, cy: gy + 2.75, r: 1.3 }));
    }

    // what must fit below the answers: signatures, the count row, and the bottom corner dot
    const sigs = (spec.signatures || []).filter(Boolean).slice(0, 3);
    const bottomH = (sigs.length === 1 ? 19 : sigs.length ? 15 : 0) + (spec.counts ? 10 : 0);
    const yLim = Math.min(287 - 3 - bottomH, 279);      // the last timing mark may not go below this
    const band = String(a.band || "").trim();          // black "Responses" band above the answers
    const A0 = idEnd + (band ? 5 : 4);                  // first answer row (one mark lower with the band)
    const S = Math.floor((yLim - G0) / MP);            // last slot a timing mark may use

    if (band) {
      els.push({ t: "group", name: "Responses band" });
      rect(SX0, sy(idEnd + 3) - 1.9, SW, 3.8, { fill: "#000", sw: 0 });
      text(105, sy(idEnd + 3) + 1.0, fitText(band, 2.9, SW - 6, true), 2.9, { anchor: "middle", weight: 700, color: "#fff" });
    }

    // answers: the person gives the total; columns are chosen (or set) and rows follow
    els.push({ t: "group", name: "Answers" });
    const Q = Math.max(1, Math.round(Number(a.questions) || 1));
    const opts = clamp(a.options, LIM.ansOpts[0], LIM.ansOpts[1]);
    const table = a.grid === "table";
    const qnW = table ? 10 : 7, minColW = table ? qnW + 3 + opts * 4.6 : qnW + opts * 5.2 + 2.5;
    const colsMax = Math.max(1, Math.min(8, Math.floor((SW + (table ? 0 : 2)) / (minColW + (table ? 0 : 2)))));
    const maxRows = Math.max(1, Math.min(40, S - A0));             // rows on every mark
    const maxRows2 = Math.max(0, Math.floor((S - A0 - 1) / 2) + 1); // rows on every 2nd mark
    const plan = planColumns(Q, a.cols, colsMax, maxRows, table ? 25 : 15, !!a.presence);
    const nCols = plan.cols, per = plan.rows;
    const st = !table && per <= maxRows2 ? 2 : 1;      // marks per answer row
    geo.answerGrid = { style: table ? "table" : "boxed", columns: nCols, rowsPerColumn: per, firstRowSlot: A0, marksPerRow: st };
    let gridBottom = idBottom, lastRow = Math.max(idEnd, 0);
    const capacity = colsMax * maxRows;
    const colBoxes = [];
    if (per > maxRows) problems.push(`${Q} questions need ${per} rows in ${nCols} column${nCols > 1 ? "s" : ""}, but only ${maxRows} fit. Use more columns or fewer questions.`);
    else if (table) {
      const colW = SW / nCols, optP = Math.min(7.5, (colW - qnW - 3) / opts);
      const top = sy(A0 - 1) - MP / 2, bottom = sy(A0 + per - 1) + MP / 2 + 0.8;
      rect(SX0, top, SW, bottom - top, { sw: 0.45 });
      line(SX0, top + MP, SX1, top + MP, { sw: 0.35 });
      for (let c = 0; c < nCols; c++) {
        const cx0 = SX0 + c * colW;
        if (c) line(cx0, top, cx0, bottom, { sw: 0.6 });
        line(cx0 + qnW, top, cx0 + qnW, bottom, { sw: 0.25 });
        text(cx0 + qnW / 2, sy(A0 - 1) + 0.8, "Q.NO.", 2.2, { anchor: "middle", weight: 700 });
        text(cx0 + qnW + (colW - qnW) / 2, sy(A0 - 1) + 0.8, "ANSWERS", 2.2, { anchor: "middle", weight: 700 });
        const first = cx0 + qnW + (colW - qnW - opts * optP) / 2 + optP / 2;
        const inCol = Math.max(0, Math.min(per, Q - c * per));
        for (let r = 0; r < inCol; r++) {
          const q = c * per + r + 1, cy = sy(A0 + r);
          text(cx0 + qnW / 2, cy + 0.8, String(q), 2.3, { anchor: "middle" });
          const bubbles = [];
          for (let o = 0; o < opts; o++) bubbles.push(bubble(first + o * optP, cy, optLabel(o, a.style)));
          geo.answers.push({ label: "Q" + q, question: q, bubbles });
        }
        colBoxes.push({ x: cx0, w: colW, yFree: sy(A0 + inCol) - MP / 2, yEnd: bottom });
      }
      gridBottom = bottom; lastRow = A0 + per - 1;
    } else {
      const optP = 5.2, colW = qnW + opts * optP + 2.5;
      const gap = nCols > 1 ? (SW - nCols * colW) / (nCols - 1) : 0;
      const top = sy(A0) - st * MP / 2, bottom = sy(A0 + (per - 1) * st) + st * MP / 2;
      for (let c = 0; c < nCols; c++) {
        const cx0 = SX0 + c * (colW + gap);
        const inCol = Math.max(0, Math.min(per, Q - c * per));
        rect(cx0, top, colW, bottom - top, { sw: 0.35 });
        line(cx0 + qnW, top, cx0 + qnW, bottom, { sw: 0.25 });
        // the number is centred in its narrow column, the bubbles as a group in the answer area
        const first = cx0 + qnW + (colW - qnW - opts * optP) / 2 + optP / 2;
        for (let r = 0; r < inCol; r++) {
          const q = c * per + r + 1, cy = sy(A0 + r * st);
          text(cx0 + qnW / 2, cy + 0.8, String(q), 2.3, { anchor: "middle", weight: 700 });
          const bubbles = [];
          for (let o = 0; o < opts; o++) bubbles.push(bubble(first + o * optP, cy, optLabel(o, a.style)));
          geo.answers.push({ label: "Q" + q, question: q, bubbles });
        }
        colBoxes.push({ x: cx0, w: colW, yFree: sy(A0 + inCol * st) - st * MP / 2, yEnd: bottom });
      }
      gridBottom = bottom; lastRow = A0 + (per - 1) * st;
    }
    if (Q > capacity) problems.push(`At most ${capacity} questions fit on this sheet with ${opts} options.`);

    // supervisor's Present / Absent box in the empty end of the last column
    if (a.presence && colBoxes.length) {
      els.push({ t: "group", name: "Present Absent" });
      const lc = colBoxes[colBoxes.length - 1], room = lc.yEnd - lc.yFree;
      if (room < 24) problems.push("No room for the Present / Absent box: leave the last column at least 6 questions short.");
      else {
        const bx = lc.x, bw = lc.w, by = lc.yFree + (room - 24) / 2;
        line(bx, lc.yFree, bx + bw, lc.yFree, { sw: 0.35 });
        text(bx + bw / 2, by + 4, "To be filled by", 3, { anchor: "middle", weight: 700 });
        text(bx + bw / 2, by + 7.6, "Supervisor only", 3, { anchor: "middle", weight: 700 });
        text(bx + bw / 2, by + 12.5, "PRESENT", 3, { anchor: "middle", weight: 700 });
        const p1 = bubble(bx + bw / 2, by + 15, ""); p1.value = "PRESENT";
        text(bx + bw / 2, by + 20, "ABSENT", 3, { anchor: "middle", weight: 700 });
        const p2 = bubble(bx + bw / 2, by + 22.5, ""); p2.value = "ABSENT";
        geo.fields.push({ label: "Attendance", kind: "choice", options: ["PRESENT", "ABSENT"], bubbles: [p1, p2] });
      }
    }

    // signatures, then the solved / unsolved / total row
    els.push({ t: "group", name: "Signatures" });
    y = gridBottom + 3;
    if (sigs.length === 1) {
      rect(105 - 45, y, 90, 16, { sw: 0.35 });
      text(105, y + 4.2, fitText(sigs[0], 3, 86), 3, { anchor: "middle" });
      y += 19;
    } else if (sigs.length) {
      const cw = SW / sigs.length;
      rect(SX0, y, SW, 12, { sw: 0.35 });
      sigs.forEach((t, i) => {
        if (i) line(SX0 + i * cw, y, SX0 + i * cw, y + 12, { sw: 0.35 });
        wrap(t, 3, cw - 4).slice(0, 2).forEach((w2, k) => text(SX0 + i * cw + 2, y + 4.5 + k * 3.6, w2, 3, { weight: 700 }));
      });
      y += 15;
    }
    if (spec.counts) {
      const labels = ["NO. OF SOLVED QUESTIONS", "NO. OF UNSOLVED QUESTIONS", "NO. OF TOTAL QUESTIONS"], cw = SW / 3;
      rect(SX0, y, SW, 7.5, { sw: 0.35 });
      labels.forEach((t, i) => {
        const cx0 = SX0 + i * cw;
        if (i) line(cx0, y, cx0, y + 7.5, { sw: 0.35 });
        text(cx0 + 2, y + 4.7, fitText(t, 2.1, cw - 16, true), 2.1, { weight: 700 });
        const bx = cx0 + cw - 13;
        if (i < 2) { rect(bx, y + 1.5, 4.5, 4.5, { sw: 0.3 }); rect(bx + 4.5, y + 1.5, 4.5, 4.5, { sw: 0.3 }); }
        else rect(bx - 1, y + 1.5, 10, 4.5, { sw: 0.3 });
      });
      y += 10;
    }
    if (y > 290) problems.push("The sheet runs off the page. Use fewer questions, or drop the count row or a signature box.");

    // registration: timing marks on both edges from slot 0 to one past the last
    // answer row (they follow the question count), a corner dot 10 mm beyond each end
    els.push({ t: "group", name: "Timing marks" });
    const ML = 9.27, MR = 200.44, MW = 4, MH = 1.25, DOT_R = 2.5, DOT_GAP = 10;
    const lastMark = lastRow + 1;
    for (let k = 0; k <= lastMark; k++) {
      rect(ML - MW / 2, sy(k) - MH / 2, MW, MH, { fill: "#000", sw: 0 });
      rect(MR - MW / 2, sy(k) - MH / 2, MW, MH, { fill: "#000", sw: 0 });
    }
    const dTop = G0 - DOT_GAP, dBot = sy(lastMark) + DOT_GAP;
    [[ML, dTop], [MR, dTop], [ML, dBot], [MR, dBot]].forEach(([cx, cy]) => { dot(cx, cy, DOT_R, { fill: "#000" }); geo.corners.push({ cx, cy: r2(cy), r: DOT_R }); });
    geo.timing = { left_cx: ML, right_cx: MR, first_cy: r2(G0), pitch: MP, count: lastMark + 1, w: MW, h: MH };

    return { els, geo, problems, capacity: { questions: capacity, cols: nCols, rows: per, last: Q - (nCols - 1) * per, colsMax, auto: plan.auto, marksPerRow: st, marks: lastMark + 1 } };
  }

  // How many columns, and how many questions in each. The person gives the total
  // (and may fix the columns); rows follow. Columns are filled evenly (50 in 4 ->
  // 13, 13, 13, 11). Rows are rounded up to a multiple of 5 only when the last
  // column still comes out at least three-quarters full (75 in 5 -> 15 each), so
  // no column looks half empty. The Present / Absent box asks for room on purpose.
  function planColumns(Q, want, colsMax, maxRows, comfortRows, presence) {
    const nice = (cols) => {
      const r = Math.ceil(Q / cols), r5 = Math.ceil(r / 5) * 5;
      const fits5 = r5 <= maxRows && Math.ceil(Q / r5) === cols && Q - (cols - 1) * r5 >= 0.75 * r5;
      return fits5 ? r5 : r;
    };
    // the Present / Absent box needs 6 empty rows at the end of the last column:
    // add rows (in steps of 5) before adding a column
    const roomy = (c) => {
      for (let r = nice(c); r <= maxRows; r = Math.floor(r / 5) * 5 + 5) if (c * r - Q >= 6) return r;
      return 0;
    };
    const fixed = want && want !== "auto" ? clamp(want, 1, colsMax) : 0;
    if (fixed) return { cols: fixed, rows: (presence && roomy(fixed)) || nice(fixed), auto: false };
    let cols = 1;
    while (cols < colsMax && Math.ceil(Q / cols) > comfortRows) cols++;
    while (cols < colsMax && Math.ceil(Q / cols) > maxRows) cols++;
    let rows = nice(cols);
    if (presence && cols * rows - Q < 6) {
      for (let c = cols; c <= colsMax; c++) { const r = roomy(c); if (r) { cols = c; rows = r; break; } }
    }
    return { cols, rows, auto: true };
  }

  // The largest size (from `size` down to `min`) at which bold text fits on one line.
  function shrinkToFit(s, size, min, maxW) {
    let z = size;
    while (z > min && textW(s, z, true) > maxW) z = Math.round((z - 0.1) * 10) / 10;
    return z;
  }

  // Split bold text into two lines as evenly as possible (both must fit in maxW).
  function balance(s, size, maxW) {
    const words = String(s || "").split(/\s+/).filter(Boolean);
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
      const wa = textW(a, size, true), wb = textW(b, size, true);
      if (wa <= maxW && wb <= maxW && (!best || Math.max(wa, wb) < best.w)) best = { w: Math.max(wa, wb), rows: [a, b] };
    }
    return best && best.rows;
  }

  // Greedy word wrap by estimated width; long words are cut.
  function wrap(s, size, maxW, bold) {
    const out = [];
    let cur = "";
    String(s || "").split(/\s+/).forEach((w) => {
      const t = cur ? cur + " " + w : w;
      if (textW(t, size, bold) <= maxW) cur = t;
      else { if (cur) out.push(cur); cur = fitText(w, size, maxW, bold); }
    });
    if (cur) out.push(cur);
    return out;
  }

  // ── FLN: one class per sheet, measured from the Janjgir midline sheet. Same
  //    timing grid as Scholarship (marks 4 x 1.25 mm, 4.218 mm apart; first mark
  //    at 28.21 mm, x 7.58 / 202.42). UDISE digits sit on marks 1-10 with a
  //    learning-outcomes table filling the space to their right; class / sheet
  //    no / fill guide on mark 12; a black heading band on 14; column headings on
  //    15-16; one student row on every mark from 17 (40 rows end on mark 56).
  //    Marks run to one past the last row; corner dots 10 mm beyond the ends.
  function layoutFln(spec) {
    const els = [], problems = [];
    const SX0 = 15, SX1 = 195, SW = SX1 - SX0, BR = 1.55, DX = 4.07, GREY = "#d9d9d9", MUTE = "#b0b0b0";
    const MP = 4.218, TOP_TO_G0 = 11.29, HEAD_H = 4.67, BOX_TOP = 6.33, BOX_H = 5.34, OPT_P = 4.77;
    const geo = { page: { w: PAGE.w, h: PAGE.h, unit: "mm" }, bubble: { r: BR }, timing: null, corners: [], fields: [], answers: [] };
    const rect = (x, y, w, hh, o) => els.push(Object.assign({ t: "rect", x, y, w, h: hh }, o || {}));
    const text = (x, y, s, size, o) => els.push(Object.assign({ t: "text", x, y, s, size }, o || {}));
    const line = (x1, y1, x2, y2, o) => els.push(Object.assign({ t: "line", x1, y1, x2, y2 }, o || {}));
    const dot = (cx, cy, r, o) => els.push(Object.assign({ t: "circle", cx, cy, r }, o || {}));
    const bubble = (cx, cy, inner, filled, muted) => { els.push({ t: "bubble", cx, cy, r: BR, inner, filled: !!filled, muted: !!muted }); return { value: inner, cx: r2(cx), cy: r2(cy) }; };
    const h = spec.header || {}, a = spec.answers || {};

    // header: title near the top (Janjgir baseline 10.3 mm), district logo left, optional logo right
    els.push({ t: "group", name: "Header" });
    els.push({ t: "logo", x: SX0, y: 1.5, w: 15, h: 14.5 });
    geo.logo = { x: SX0, y: 1.5, w: 15, h: 14.5 };
    if (spec.rightLogo && spec.rightLogo.data) {
      els.push({ t: "image", x: SX1 - 15, y: 1.5, w: 15, h: 14.5, href: spec.rightLogo.data });
      geo.rightLogo = { x: SX1 - 15, y: 1.5, w: 15, h: 14.5 };
    }
    const tw = SW - 38;
    if (h.title1) { const z = shrinkToFit(h.title1, 6, 4.2, tw); text(105, 10.3, fitText(h.title1, z, tw, true), z, { anchor: "middle", weight: 700 }); }
    if (h.title2) { const z = shrinkToFit(h.title2, 4, 3.2, tw); text(105, 15.8, fitText(h.title2, z, tw, true), z, { anchor: "middle", weight: 600 }); }
    const G0 = Math.max(28.21, (h.title2 ? 17.6 : 12.5) + TOP_TO_G0);   // only a 2nd title line pushes the grid down
    const yI = G0 - TOP_TO_G0, sy = (k) => G0 + k * MP;

    // UDISE (and any other digit field) along the top left, Jalgaon/Janjgir style
    const digitFields = (spec.idFields || []).filter((f) => f.kind === "digits");
    const choiceFields = (spec.idFields || []).filter((f) => f.kind !== "digits");
    const idBottom = sy(10) + MP / 2 + 0.6;
    let x = SX0;
    digitFields.forEach((f) => {
      const d = clamp(f.digits, LIM.digits[0], LIM.digits[1]), w = Math.max(d * DX + 3, textW(f.label, 2.3, true) + 3);
      els.push({ t: "group", name: "ID " + f.label });
      rect(x, yI, w, idBottom - yI, { sw: 0.3 });
      rect(x, yI, w, HEAD_H, { fill: GREY, sw: 0.3 });
      text(x + w / 2, yI + HEAD_H / 2 + 0.85, fitText(f.label, 2.3, w - 1.5, true), 2.3, { anchor: "middle", weight: 700 });
      const pre = String(f.prefill || "").replace(/\D/g, "").slice(0, d), bx = x + (w - d * DX) / 2;
      const g = { label: f.label, kind: "digits", digits: d, box: { x: r2(x), y: r2(yI), w: r2(w), h: r2(idBottom - yI) }, bubbles: [] };
      for (let i = 0; i < d; i++) {
        rect(bx + i * DX, yI + BOX_TOP, DX, BOX_H, { sw: 0.25 });
        if (pre[i]) text(bx + i * DX + DX / 2, yI + BOX_TOP + BOX_H / 2 + 1.05, pre[i], 3, { anchor: "middle", weight: 600 });
        for (let v = 0; v < 10; v++) { const bb = bubble(bx + i * DX + DX / 2, sy(v + 1), String(v), pre[i] === String(v)); bb.col = i; g.bubbles.push(bb); }
      }
      if (pre) g.prefill = pre;
      geo.fields.push(g);
      x += w + 3;
    });
    const idRight = digitFields.length ? x - 3 : SX0;

    // learning outcomes table in the space to the right; it grows with its rows
    // and its text shrinks to fit the height of the UDISE block
    const lo = spec.lo || {};
    const loHead = String(lo.head || "").split("|").map((t) => t.trim());
    const loRows = String(lo.rows || "").split("\n").map((r) => r.split("|").map((t) => t.trim())).filter((r) => r.some(Boolean));
    if (loRows.length) {
      const lx = digitFields.length ? idRight + 4 : SX0, lw = SX1 - lx, avail = idBottom - yI;
      if (lw < 60) problems.push("No room for the learning outcomes table: remove a digit field.");
      else {
        els.push({ t: "group", name: "Learning outcomes" });
        const nLv = Math.max(loHead.length, ...loRows.map((r) => r.length - 1), 1);
        const head = Array.from({ length: nLv }, (_, k) => loHead[k] || "");
        const subjW = Math.min(26, Math.max(14, ...loRows.map((r) => textW(r[0], 2.8, true) + 4)));
        const cw = (lw - subjW) / nLv;
        let z = 3.2, plan;                                  // Janjgir prints these at about 3.2 mm
        for (; z >= 1.8; z = Math.round((z - 0.1) * 10) / 10) {
          const lines = (s, w, bold) => (s && s !== "-" ? wrap(s, z, w - 2.2, bold) : []);
          const headH = Math.max(1, ...head.map((t) => lines(t, cw, true).length)) * z * 1.3 + 2.6;
          const rowsH = loRows.map((r) => Math.max(1, lines(r[0], subjW, true).length, ...Array.from({ length: nLv }, (_, k) => lines(r[k + 1] || "", cw).length)) * z * 1.3 + 2.6);
          plan = { headH, rowsH, lines };
          if (headH + rowsH.reduce((s2, v) => s2 + v, 0) <= avail) break;
        }
        if (z < 1.8) problems.push("The learning outcomes table has too much text for its space. Shorten some cells.");
        let ty = yI;
        const colX = (k) => lx + subjW + k * cw;
        rect(lx, ty, lw, plan.headH, { fill: GREY, sw: 0.3 });
        head.forEach((t, k) => plan.lines(t, cw, true).forEach((ln, j) => text(colX(k) + cw / 2, ty + 1.6 + z * (0.95 + j * 1.3), ln, z, { anchor: "middle", weight: 700 })));
        ty += plan.headH;
        loRows.forEach((r, i) => {
          const rh = plan.rowsH[i];
          for (let k = 0; k < nLv; k++) if ((r[k + 1] || "") === "-") rect(colX(k), ty, cw, rh, { fill: "#c8c8c8", sw: 0 });
          plan.lines(r[0], subjW, true).forEach((ln, j) => text(lx + 1.2, ty + 1.6 + z * (0.95 + j * 1.3), ln, z, { weight: 700 }));
          for (let k = 0; k < nLv; k++) plan.lines(r[k + 1] || "", cw).forEach((ln, j) => text(colX(k) + 1.1, ty + 1.6 + z * (0.95 + j * 1.3), ln, z));
          line(lx, ty, lx + lw, ty, { sw: i ? 0.25 : 0.4 });
          ty += rh;
        });
        rect(lx, yI, lw, ty - yI, { sw: 0.4 });
        line(lx + subjW, yI, lx + subjW, ty, { sw: 0.3 });
        for (let k = 1; k < nLv; k++) line(colX(k), yI, colX(k), ty, { sw: 0.25 });
        geo.learningOutcomes = { x: r2(lx), y: r2(yI), w: r2(lw), h: r2(ty - yI), levels: head, rows: loRows.map((r) => r[0]) };
      }
    }

    // strip on mark 12: choice fields as a row of bubbles (class, sheet no), then the fill guide
    const sY = sy(12), sH = 5.6, sTop = sY - sH / 2;
    x = SX0;
    choiceFields.forEach((f) => {
      const opts = (f.options || []).slice(0, LIM.choiceOpts[1]);
      const lab = String(f.label || "") + (f.prefill && !/^\d/.test(f.label || "") ? " " + f.prefill : "");
      const lwid = textW(lab, 3, true) + 3, w = lwid + opts.length * 4.6 + 2;
      els.push({ t: "group", name: "ID " + f.label });
      rect(x, sTop, w, sH, { sw: 0.3 });
      text(x + 1.5, sY + 1.05, lab, 3, { weight: 700 });
      const g = { label: f.label, kind: "choice", options: opts.slice(), bubbles: [] };
      opts.forEach((o, k) => { const bb = bubble(x + lwid + 2.3 + k * 4.6, sY, o, f.prefill && f.prefill === o); bb.value = o; g.bubbles.push(bb); });
      if (f.prefill) g.prefill = f.prefill;
      geo.fields.push(g);
      x += w + 2.5;
    });
    if (spec.guide) {
      els.push({ t: "group", name: "Fill guide" });
      const t1 = fitText(spec.guideRight || "", 2.6, 60, true), t2 = fitText(spec.guideWrong || "", 2.6, 40, true);
      const w1 = textW(t1, 2.6, true) + 5 + 4 * 3.6, w2 = textW(t2, 2.6, true) + 5 + 4 * 3.6;
      const gx = Math.max(x, SX1 - w1 - w2 - 1);
      if (gx < x - 0.01 || gx + w1 + w2 + 1 > SX1 + 0.01) problems.push("The fill guide does not fit beside the class and sheet fields. Shorten its labels.");
      rect(gx, sTop, w1, sH, { sw: 0.3 }); rect(gx + w1 + 1, sTop, w2, sH, { sw: 0.3 });
      text(gx + 1.5, sY + 0.95, t1, 2.6, { weight: 600 });
      text(gx + w1 + 2.5, sY + 0.95, t2, 2.6, { weight: 600 });
      for (let k = 0; k < 4; k++) els.push({ t: "bubble", cx: gx + w1 - 4 * 3.6 + k * 3.6 + 1.2, cy: sY, r: 1.3, inner: "", filled: k === 1 });
      ["cross", "dot", "slash", "half"].forEach((m, k) => els.push({ t: "mark", m, cx: gx + w1 + 1 + w2 - 4 * 3.6 + k * 3.6 + 1.2, cy: sY, r: 1.3 }));
    } else if (x - 2.5 > SX1) problems.push("The class and sheet fields are too wide for one row.");

    // the student table
    const cols = (a.columns || []).slice(0, LIM.flnCols).map((c) => {
      const opts = (Array.isArray(c.options) ? c.options : []).slice(0, LIM.flnOpts[1]);
      const n = Math.max(1, opts.length);
      return { label: c.label || "", group: String(c.group || "").trim(), opts: opts.length ? opts : ["-"], off: !!c.off, w: n === 1 ? 6.2 : n * OPT_P + 3 };
    });
    const rollW = 9.5, bubblesW = rollW + cols.reduce((s2, c) => s2 + c.w, 0);
    const nameW = a.name ? SW - bubblesW : 0, totalW = a.name ? SW : bubblesW;
    const sigs = (spec.signatures || []).filter(Boolean).slice(0, 3);
    const H0 = 15, R0 = 17;                                   // heading slots 15-16, first row on 17
    const rowsMax = Math.max(1, Math.min(LIM.flnRows[1], Math.floor((290 - (sigs.length ? 13 : 4) - G0) / MP) - R0 - 1 + 1));
    const R = clamp(a.rows, LIM.flnRows[0], LIM.flnRows[1]);
    if (bubblesW > SW) problems.push("The answer columns are too wide for the page. Remove a column or reduce its options.");
    else if (a.name && nameW < 25) problems.push(`The name column would be only ${Math.max(0, Math.round(nameW))} mm wide. Remove a column, reduce options, or turn the name column off.`);
    if (R > rowsMax) problems.push(`At most ${rowsMax} student rows fit on this sheet.`);
    let lastRow = Math.max(R0 - 1, 12);
    if (bubblesW <= SW && !(a.name && nameW < 25) && R <= rowsMax && cols.length) {
      const tx = SX0 + (SW - totalW) / 2, top = sy(H0) - MP / 2, hBot = sy(H0 + 1) + MP / 2, bottom = sy(R0 + R - 1) + MP / 2;
      let cx = tx + rollW + (a.name ? nameW : 0);
      cols.forEach((c) => { c.x = cx; cx += c.w; });
      // black heading band on mark 14, white text; like Janjgir it stops where the used columns end
      if (spec.band) {
        const used = cols.filter((c) => !c.off), bandW = (used.length ? used[used.length - 1].x + used[used.length - 1].w : tx + totalW) - tx;
        els.push({ t: "group", name: "Heading band" });
        rect(tx, sy(14) - 1.9, bandW, 3.8, { fill: "#000", sw: 0 });
        text(tx + bandW / 2, sy(14) + 1.0, fitText(spec.band, 2.8, bandW - 4, true), 2.8, { anchor: "middle", weight: 700, color: "#fff" });
      }
      els.push({ t: "group", name: "Answers" });
      rect(tx, top, totalW, bottom - top, { sw: 0.4 });
      line(tx, hBot, tx + totalW, hBot, { sw: 0.35 });
      text(tx + rollW / 2, sy(H0) + 0.8, "Roll", 2.3, { anchor: "middle", weight: 700 });
      text(tx + rollW / 2, sy(H0 + 1) + 0.8, "No.", 2.3, { anchor: "middle", weight: 700 });
      if (a.name) {
        const nx = tx + rollW;
        line(nx, top, nx, bottom, { sw: 0.3 });
        text(nx + nameW / 2, (sy(H0) + sy(H0 + 1)) / 2 + 0.9, fitText(a.nameLabel || "नाम", 2.6, nameW - 2, true), 2.6, { anchor: "middle", weight: 700 });
        geo.nameColumn = { x: r2(nx), w: r2(nameW), top: r2(hBot), rowPitch: MP, rows: R };
      }
      // column headings: a group heading spans its neighbouring used columns on mark 15,
      // their own headings go on mark 16; a single-bubble column's heading runs sideways
      const sameRun = (p, c) => p && p.group && p.group === c.group && p.off === c.off;
      cols.forEach((c, i) => {
        const col = c.off ? MUTE : "#000";
        line(c.x, top, c.x, bottom, { sw: sameRun(cols[i - 1], c) ? 0.2 : 0.3 });
        if (c.opts.length === 1) {
          const len = 2 * MP - 0.8;
          text(c.x + c.w / 2 + 0.7, (top + hBot) / 2, fitText(c.label, 1.9, len, true), 1.9, { anchor: "middle", weight: 700, rot: -90, color: col });
        } else if (c.group) {
          text(c.x + c.w / 2, sy(H0 + 1) + 0.8, fitText(c.label, 2.3, c.w - 1, true), 2.3, { anchor: "middle", weight: 700, color: col });
        } else {
          text(c.x + c.w / 2, (sy(H0) + sy(H0 + 1)) / 2 + 0.9, fitText(c.label, 2.6, c.w - 1, true), 2.6, { anchor: "middle", weight: 700, color: col });
        }
      });
      for (let i = 0; i < cols.length;) {             // group headings: over the used columns only, as on Janjgir
        const g = cols[i].group; let j = i;
        while (j + 1 < cols.length && sameRun(cols[j], cols[j + 1])) j++;
        if (g && !cols[i].off) {
          const gx0 = cols[i].x, gx1 = cols[j].x + cols[j].w;
          line(gx0, sy(H0) + MP / 2, gx1, sy(H0) + MP / 2, { sw: 0.25 });
          text((gx0 + gx1) / 2, sy(H0) + 0.8, fitText(g, 2.6, gx1 - gx0 - 1, true), 2.6, { anchor: "middle", weight: 700 });
        }
        i = j + 1;
      }
      for (let r = 0; r < R; r++) {
        const cy = sy(R0 + r);
        text(tx + rollW / 2, cy + 0.8, String(r + 1), 2.3, { anchor: "middle" });
        if (a.name) line(tx + rollW + 2.5, cy + MP / 2 - 0.5, tx + rollW + nameW - 2.5, cy + MP / 2 - 0.5, { sw: 0.2, stroke: "#333" });
        cols.forEach((c, ci) => {
          const n = c.opts.length, first = c.x + (c.w - n * OPT_P) / 2 + OPT_P / 2, bubbles = [];
          c.opts.forEach((o, k) => { const bb = bubble(n === 1 ? c.x + c.w / 2 : first + k * OPT_P, cy, o === "-" ? "" : o, false, c.off); bb.value = o === "-" ? "" : o; bubbles.push(bb); });
          geo.answers.push({ label: "R" + (r + 1) + ":" + (c.group ? c.group + " " : "") + c.label, row: r + 1, column: ci + 1, notUsed: c.off || undefined, bubbles });
        });
      }
      lastRow = R0 + R - 1;
      // date / HM-Teacher lines under the table (Janjgir: labels ~6 mm below the last mark)
      if (sigs.length) {
        els.push({ t: "group", name: "Signatures" });
        const yL = sy(lastRow + 1) + 6, cwid = SW / sigs.length;
        sigs.forEach((t, i) => {
          // two lines sit near the outer edges as on Janjgir (centred ~44 and ~163 mm); otherwise evenly spread
          const mid = sigs.length === 2 ? (i ? SX1 - 32 : SX0 + 29) : SX0 + cwid * (i + 0.5);
          text(mid, yL, fitText(t, 3, cwid - 4), 3, { anchor: "middle" });
          line(mid - Math.min(22, cwid / 2 - 4), yL + 6, mid + Math.min(22, cwid / 2 - 4), yL + 6, { sw: 0.3 });
        });
      }
    }
    geo.answerGrid = { rows: R, firstRowSlot: R0, marksPerRow: 1 };

    // timing marks from mark 0 to one past the last row, a corner dot 10 mm beyond each end
    els.push({ t: "group", name: "Timing marks" });
    const ML = 7.58, MR = 202.42, MW = 4, MH = 1.25, DOT_R = 2.5, DOT_GAP = 10, lastMark = lastRow + 1;
    for (let k = 0; k <= lastMark; k++) {
      rect(ML - MW / 2, sy(k) - MH / 2, MW, MH, { fill: "#000", sw: 0 });
      rect(MR - MW / 2, sy(k) - MH / 2, MW, MH, { fill: "#000", sw: 0 });
    }
    const dTop = G0 - DOT_GAP, dBot = sy(lastMark) + DOT_GAP;
    [[ML, dTop], [MR, dTop], [ML, dBot], [MR, dBot]].forEach(([cx2, cy]) => { dot(cx2, cy, DOT_R, { fill: "#000" }); geo.corners.push({ cx: cx2, cy: r2(cy), r: DOT_R }); });
    geo.timing = { left_cx: ML, right_cx: MR, first_cy: r2(G0), pitch: MP, count: lastMark + 1, w: MW, h: MH };
    return { els, geo, problems, capacity: { rows: rowsMax, marks: lastMark + 1 } };
  }

  /* ====================================
     DRAW: elements -> SVG text
  ==================================== */
  function toSvg(lay, o) {
    o = o || {};
    const out = [];
    // corel: true -> the creator's file. Real mm page size, one named group per
    // part of the sheet (CorelDraw shows them in Objects), editable text in a font
    // every Windows PC has (Nirmala UI covers Devanagari), plain bold, no
    // background box and no watermark. Kept as plain as possible, because CorelDraw
    // sometimes locks objects in imported SVGs: no XML declaration or version, and
    // the logo linked once, the way CorelDraw reads best (xlink:href).
    // flat: true -> no groups at all, every object on its own (the fallback download).
    const corel = !!o.corel, flat = corel && !!o.flat, font = corel ? "Nirmala UI" : FONT;
    const weight = (w) => (corel ? (w >= 600 ? "bold" : "") : w);
    let open = false;
    const ids = {};
    const gid = (name) => {
      let id = String(name || "part").trim().replace(/[\s/|:.,()]+/g, "_").replace(/[^\w\u0900-\u097F-]/g, "") || "part";
      if (!/^[A-Za-z_]/.test(id)) id = "_" + id;
      ids[id] = (ids[id] || 0) + 1;
      return ids[id] > 1 ? id + "_" + ids[id] : id;
    };
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${PAGE.w} ${PAGE.h}" width="${o.px ? PAGE.w * o.px : PAGE.w + "mm"}" height="${o.px ? PAGE.h * o.px : PAGE.h + "mm"}">`);
    if (!corel) out.push(`<rect x="0" y="0" width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>`);
    lay.els.forEach((e) => {
      if (e.t === "group") { if (flat) return; if (open) out.push("</g>"); out.push(`<g id="${esc(gid(e.name))}">`); open = true; }
      else if (e.t === "rect") out.push(`<rect x="${r2(e.x)}" y="${r2(e.y)}" width="${r2(e.w)}" height="${r2(e.h)}"${e.rx ? ` rx="${e.rx}"` : ""} fill="${e.fill || "none"}" stroke="${e.sw === 0 ? "none" : "#000"}" stroke-width="${e.sw == null ? 0.25 : e.sw}"/>`);
      else if (e.t === "line") out.push(`<line x1="${r2(e.x1)}" y1="${r2(e.y1)}" x2="${r2(e.x2)}" y2="${r2(e.y2)}" stroke="${e.stroke || "#000"}" stroke-width="${e.sw || 0.25}"${e.dash ? ` stroke-dasharray="${e.dash}" stroke-linecap="round"` : ""}/>`);
      else if (e.t === "text") out.push(`<text x="${r2(e.x)}" y="${r2(e.y)}" font-family="${font}" font-size="${r2(e.size)}"${e.anchor ? ` text-anchor="${e.anchor}"` : ""}${e.weight && weight(e.weight) ? ` font-weight="${weight(e.weight)}"` : ""} fill="${e.color || "#000"}"${e.rot ? ` transform="rotate(${e.rot} ${r2(e.x)} ${r2(e.y)})"` : ""}>${esc(e.s)}</text>`);
      else if (e.t === "circle") out.push(`<circle cx="${r2(e.cx)}" cy="${r2(e.cy)}" r="${e.r}" fill="${e.fill || "none"}"/>`);
      else if (e.t === "bubble" && e.r) {          // scholarship: round bubble, value printed inside
        const ink = e.muted ? "#b0b0b0" : "#000";          // a column marked "not used" is printed in grey
        out.push(`<circle cx="${r2(e.cx)}" cy="${r2(e.cy)}" r="${e.r}" fill="${e.filled ? ink : "none"}" stroke="${ink}" stroke-width="0.2"/>`);
        if (e.inner && !e.filled) out.push(`<text x="${r2(e.cx)}" y="${r2(e.cy + 0.62)}" font-family="${font}" font-size="1.75" text-anchor="middle" fill="${e.muted ? "#b0b0b0" : "#444"}">${esc(e.inner)}</text>`);
      } else if (e.t === "mark") {                  // wrong ways to fill, for the guide strip
        const { cx, cy, r } = e, k = r * 0.7, c = `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r}" fill="none" stroke="#000" stroke-width="0.2"/>`;
        if (e.m === "cross") out.push(c + `<path d="M${r2(cx - k)} ${r2(cy - k)}L${r2(cx + k)} ${r2(cy + k)}M${r2(cx + k)} ${r2(cy - k)}L${r2(cx - k)} ${r2(cy + k)}" stroke="#000" stroke-width="0.35"/>`);
        else if (e.m === "dot") out.push(c + `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r * 0.4)}" fill="#000"/>`);
        else if (e.m === "slash") out.push(c + `<path d="M${r2(cx + k)} ${r2(cy - k)}L${r2(cx - k)} ${r2(cy + k)}" stroke="#000" stroke-width="0.35"/>`);
        else out.push(c + `<path d="M${r2(cx)} ${r2(cy - r)}A${r} ${r} 0 0 1 ${r2(cx)} ${r2(cy + r)}Z" fill="#000"/>`);
      } else if (e.t === "bubble") {
        out.push(`<ellipse cx="${r2(e.cx)}" cy="${r2(e.cy)}" rx="${RX}" ry="${RY}" fill="none" stroke="#000" stroke-width="0.22"/>`);
        if (e.inner) out.push(`<text x="${r2(e.cx)}" y="${r2(e.cy + 0.55)}" font-family="${font}" font-size="1.5" text-anchor="middle" fill="#666">${esc(e.inner)}</text>`);
      } else if (e.t === "image") {
        out.push(`<image x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" preserveAspectRatio="xMidYMid meet" ${corel ? "xlink:href" : "href"}="${esc(e.href)}"/>`);
      } else if (e.t === "logo") {
        if (o.logo) out.push(`<image x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" preserveAspectRatio="xMidYMid meet" ${corel ? "xlink:href" : "href"}="${esc(o.logo)}"/>`);
        else out.push(`<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="#f3f4f6" stroke="#9ca3af" stroke-width="0.3" stroke-dasharray="1 1"/><text x="${e.x + e.w / 2}" y="${e.y + e.h / 2 + 1}" font-family="${font}" font-size="2.4" text-anchor="middle" fill="#6b7280">District logo</text>`);
      }
    });
    if (open) out.push("</g>");
    if (o.watermark) out.push(`<text x="105" y="160" font-family="${font}" font-size="13" font-weight="800" text-anchor="middle" fill="#dc2626" fill-opacity="0.09" transform="rotate(-35 105 160)">PREVIEW · NOT FOR PRINT</text>`);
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
      S.cur = rows[0]; normalize(S.cur.spec); S.view = "edit"; render();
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

  // Small previews for the type and sample cards (drawn once, then reused)
  const THUMBS = {};
  function thumb(kind) {
    if (!THUMBS[kind]) {
      const spec = kind === "fln" ? defaultSpec("fln") : defaultSpec("scholarship", kind);
      spec.header.title1 = kind === "fln" ? "FLN" : "Scholarship";
      THUMBS[kind] = toSvg(layout(spec), {}).replace("<svg ", '<svg class="omr-thumb" aria-hidden="true" ');
    }
    return THUMBS[kind];
  }
  const card = (act, v, on, title, desc, pic) => `
    <button type="button" class="omr-card${on ? " on" : ""}" data-act="${act}" data-v="${v}" aria-pressed="${on}">
      <span class="omr-card-pic">${pic}</span>
      <span class="omr-card-text"><b>${esc(title)}</b><small>${esc(desc)}</small></span>
    </button>`;

  function editHtml() {
    const c = S.cur, sp = c.spec, locked = c.status === "approved";
    const fam = sp.family;
    const sch = fam !== "fln";
    const idRows = sp.idFields.map((f, i) => `
      <div class="omr-field">
        <div class="omr-field-top">
          <span class="omr-tag omr-tag--${f.kind}">${f.kind === "digits" ? "123" : "○"}</span>
          <input class="omr-in" data-k="idFields.${i}.label" maxlength="${LIM.label}" value="${esc(f.label)}" aria-label="Field name">
          <span class="omr-item-btns">
            <button type="button" class="omr-icon" data-act="up" data-i="${i}" title="Move earlier" ${i ? "" : "disabled"}>↑</button>
            <button type="button" class="omr-icon" data-act="del-field" data-i="${i}" title="Remove">×</button>
          </span>
        </div>
        <div class="omr-field-sub">
          ${f.kind === "digits"
            ? `<label class="omr-mini">Digits <input class="omr-in omr-num" type="number" data-k="idFields.${i}.digits" data-num min="${LIM.digits[0]}" max="${LIM.digits[1]}" value="${f.digits}"></label>`
            : `<input class="omr-in omr-grow" data-k="idFields.${i}.options" data-list value="${esc(f.options.join(", "))}" aria-label="Options, separated by commas" placeholder="Options, separated by commas">`}
          <label class="omr-mini">Pre-filled <input class="omr-in omr-pre" data-k="idFields.${i}.prefill" value="${esc(f.prefill || "")}" placeholder="${f.kind === "digits" ? "e.g. 2703" : "option"}" title="${f.kind === "digits" ? "Leading digits printed and shaded already, e.g. the district code" : "Option shaded already, e.g. the class on this version"}"></label>
          ${sch && f.kind !== "digits" ? `<label class="omr-mini"><input type="checkbox" data-k="idFields.${i}.box" data-bool ${f.box ? "checked" : ""}> Write box</label>` : ""}
        </div>
      </div>`).join("");
    const seg = (k, cur, items) => `<div class="omr-seg omr-seg--wrap">${items.map(([v, label]) =>
      `<button type="button" class="${String(cur) === String(v) ? "on" : ""}" data-act="set" data-k="${k}" data-v="${esc(v)}">${esc(label)}</button>`).join("")}</div>`;
    const lay0 = layout(sp);
    const answers = fam === "fln" ? `
      <label class="omr-lbl">Black heading band above the table <input class="omr-in" data-k="band" maxlength="90" value="${esc(sp.band || "")}" placeholder="e.g. कक्षा 1 - आंकलन कर के बच्चों का Level लिखें (empty = no band)"></label>
      <label class="omr-lbl">Student rows <input class="omr-in omr-num" type="number" data-k="answers.rows" data-num min="1" max="${LIM.flnRows[1]}" value="${sp.answers.rows}"></label>
      <p class="omr-note">The first column is always <b>Roll No.</b> (1, 2, 3 …).</p>
      <label class="omr-check"><input type="checkbox" data-k="answers.name" data-bool data-rerender ${sp.answers.name ? "checked" : ""}> Student name column (takes the space that is left)</label>
      ${sp.answers.name ? `<label class="omr-lbl">Name column heading <input class="omr-in" data-k="answers.nameLabel" maxlength="${LIM.label}" value="${esc(sp.answers.nameLabel || "")}"></label>` : ""}
      <div class="omr-sub">Bubble columns: heading, an optional group heading shared by neighbouring columns (e.g. गणित), and the option labels (use - for a blank bubble). A column with one bubble gets a sideways heading.</div>
      ${sp.answers.columns.map((col, i) => `
        <div class="omr-field${col.off ? " omr-field--off" : ""}">
          <div class="omr-field-top">
            <input class="omr-in" data-k="answers.columns.${i}.label" maxlength="${LIM.label}" value="${esc(col.label)}" aria-label="Column heading" placeholder="Heading">
            <span class="omr-item-btns">
              <button type="button" class="omr-icon" data-act="col-up" data-i="${i}" title="Move left" ${i ? "" : "disabled"}>↑</button>
              <button type="button" class="omr-icon" data-act="del-col" data-i="${i}" title="Remove">×</button>
            </span>
          </div>
          <div class="omr-field-sub omr-field-sub--flat">
            <label class="omr-mini">Group <input class="omr-in omr-pre" data-k="answers.columns.${i}.group" maxlength="${LIM.label}" value="${esc(col.group || "")}" placeholder="none"></label>
            <label class="omr-mini">Options <input class="omr-in omr-opts" data-k="answers.columns.${i}.options" data-list value="${esc((col.options || []).join(", "))}" placeholder="1, 2, 3, N"></label>
            <label class="omr-mini"><input type="checkbox" data-k="answers.columns.${i}.off" data-bool data-rerender ${col.off ? "checked" : ""}> Not used (grey)</label>
          </div>
        </div>`).join("")}
      ${sp.answers.columns.length < LIM.flnCols ? `<button type="button" class="omr-btn" data-act="add-col">+ Add column</button>` : ""}
      <label class="omr-check"><input type="checkbox" data-k="guide" data-bool data-rerender ${sp.guide ? "checked" : ""}> Show the right / wrong way to fill (beside class and sheet no)</label>
      ${sp.guide ? `<div class="omr-grid2">
        <label class="omr-lbl">Right way label <input class="omr-in" data-k="guideRight" maxlength="40" value="${esc(sp.guideRight || "")}"></label>
        <label class="omr-lbl">Wrong ways label <input class="omr-in" data-k="guideWrong" maxlength="40" value="${esc(sp.guideWrong || "")}"></label>
      </div>` : ""}`
      : `
      <div class="omr-grid2">
        <label class="omr-lbl">Total questions <input class="omr-in omr-num" type="number" data-k="answers.questions" data-num min="1" max="200" value="${sp.answers.questions}"></label>
        <label class="omr-lbl">Options per question <input class="omr-in omr-num" type="number" data-k="answers.options" data-num data-rerender min="${LIM.ansOpts[0]}" max="${LIM.ansOpts[1]}" value="${sp.answers.options}"></label>
      </div>
      <div class="omr-lbl">Answer area ${seg("answers.grid", sp.answers.grid === "table" ? "table" : "boxed", [["boxed", "Boxed columns"], ["table", "Table (Q.NO. / ANSWERS)"]])}</div>
      <div class="omr-lbl">Columns across ${seg("answers.cols", sp.answers.cols || "auto",
        [["auto", "Auto"]].concat(Array.from({ length: lay0.capacity.colsMax || 1 }, (_, k) => [k + 1, String(k + 1)])))}</div>
      <p class="omr-plan" id="omrPlan"></p>
      <div class="omr-lbl">Option labels ${seg("answers.style", sp.answers.style === "letters" ? "letters" : "numbers", [["numbers", "1 2 3 4"], ["letters", "A B C D"]])}</div>
      <label class="omr-check"><input type="checkbox" data-k="answers.guide" data-bool data-rerender ${sp.answers.guide ? "checked" : ""}> Show the right / wrong way to fill</label>
      ${sp.answers.guide ? `<div class="omr-grid2">
        <label class="omr-lbl">Right way label <input class="omr-in" data-k="answers.guideRight" maxlength="40" value="${esc(sp.answers.guideRight)}"></label>
        <label class="omr-lbl">Wrong ways label <input class="omr-in" data-k="answers.guideWrong" maxlength="40" value="${esc(sp.answers.guideWrong)}"></label>
      </div>` : ""}
      <label class="omr-check"><input type="checkbox" data-k="answers.presence" data-bool ${sp.answers.presence ? "checked" : ""}> Present / Absent box for the supervisor</label>
      <label class="omr-lbl">Black band above the answers <input class="omr-in" data-k="answers.band" maxlength="60" value="${esc(sp.answers.band || "")}" placeholder="e.g. Responses (empty = no band)"></label>`;

    // field chips: tap to add; the ones already on the sheet are hidden
    const used = new Set(sp.idFields.map((f) => f.label));
    const chips = Object.keys(LIBRARY).filter((k) => k === "choice" || k === "number" || !used.has(LIBRARY[k].label))
      .map((k) => `<button type="button" class="omr-chip${k === "choice" || k === "number" ? " omr-chip--custom" : ""}" data-act="add-field" data-v="${k}">+ ${esc(LIB_NAMES[k])}</button>`).join("");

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
              <div class="omr-lbl">Type of sheet
                <div class="omr-cards">
                  ${card("family", "fln", fam === "fln", "FLN", "One sheet per class: a row for each student", thumb("fln"))}
                  ${card("family", "scholarship", sch, "Scholarship", "One sheet per student: questions and answers", thumb("boxed"))}
                </div></div>
              ${sch ? `<div class="omr-lbl">Start from a sample layout
                <div class="omr-cards">
                  ${card("preset", "boxed", sp.answers.grid !== "table", "Boxed columns", "Like the Jalgaon scholarship sheet", thumb("boxed"))}
                  ${card("preset", "table", sp.answers.grid === "table", "Table", "Like the Thane NMMS sheet", thumb("table"))}
                </div>
                <span class="omr-note">Picking one replaces everything except the titles.</span></div>` : ""}
            </section>
            <section class="omr-sec"><h3>Header</h3>
              <div class="omr-logo-row">
                <span class="omr-logo-thumb" id="omrLogoThumb" aria-hidden="true"></span>
                <p class="omr-note" id="omrLogoNote">Logo: checking…</p>
                <span class="omr-logo-btns" id="omrLogoBtns"></span>
                <input type="file" id="omrLogoFile" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
              </div>
              <label class="omr-lbl">Title line 1 <input class="omr-in" data-k="header.title1" maxlength="${LIM.text}" value="${esc(sp.header.title1)}"></label>
              <label class="omr-lbl">Title line 2 <input class="omr-in" data-k="header.title2" maxlength="${LIM.text}" value="${esc(sp.header.title2)}"></label>
              ${sch ? `
              <label class="omr-lbl">Title line 3 <input class="omr-in" data-k="header.title3" maxlength="${LIM.text}" value="${esc(sp.header.title3)}"></label>
              <div class="omr-grid2">
                <label class="omr-lbl">Set badge (top right) <input class="omr-in" data-k="header.badge" maxlength="3" value="${esc(sp.header.badge)}" placeholder="e.g. अ"></label>
                <label class="omr-check omr-check--low"><input type="checkbox" data-k="header.boxed" data-bool ${sp.header.boxed ? "checked" : ""}> Box around the header</label>
              </div>
              <label class="omr-lbl">Lines to write on, one per line (use | for two on one line)
                <textarea class="omr-in" rows="3" data-k="lines" data-lines>${esc((sp.lines || []).join("\n"))}</textarea></label>`
              : `<div class="omr-logo-row">
                  <span class="omr-logo-thumb" ${sp.rightLogo ? "" : "hidden"} aria-hidden="true">${sp.rightLogo ? `<img src="${esc(sp.rightLogo.data)}" alt="">` : ""}</span>
                  <p class="omr-note">Right logo (optional, e.g. a programme logo)${sp.rightLogo ? ": " + esc(sp.rightLogo.name) : ""}.</p>
                  <span class="omr-logo-btns">
                    <button type="button" class="omr-chip${sp.rightLogo ? "" : " omr-chip--accent"}" data-act="rlogo-upload">${sp.rightLogo ? "Replace" : "Upload right logo"}</button>
                    ${sp.rightLogo ? `<button type="button" class="omr-chip" data-act="rlogo-remove">Remove</button>` : ""}
                  </span>
                  <input type="file" id="omrRLogoFile" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
                </div>`}
            </section>
            <section class="omr-sec"><h3>ID fields</h3>
              ${idRows || `<p class="omr-note">No ID fields.</p>`}
              ${sp.idFields.length < LIM.idFields ? `<div class="omr-sub">Add a field</div><div class="omr-chips">${chips}</div>` : ""}
            </section>
            <section class="omr-sec"><h3>Answers</h3>${answers}<p class="omr-note" id="omrCap"></p></section>
            ${sch ? `
            <section class="omr-sec"><h3>Instructions box</h3>
              <label class="omr-lbl">Heading <input class="omr-in" data-k="instructions.title" maxlength="40" value="${esc(sp.instructions.title)}"></label>
              <label class="omr-lbl">Points, one per line (leave empty for no box)
                <textarea class="omr-in" rows="5" data-k="instructions.text">${esc(sp.instructions.text)}</textarea></label>
            </section>
            <section class="omr-sec"><h3>Bottom of the sheet</h3>
              <label class="omr-lbl">Signature boxes, one per line (up to 3)
                <textarea class="omr-in" rows="2" data-k="signatures" data-lines>${esc((sp.signatures || []).join("\n"))}</textarea></label>
              <label class="omr-check"><input type="checkbox" data-k="counts" data-bool ${sp.counts ? "checked" : ""}> Solved / unsolved / total questions row</label>
            </section>`
            : `
            <section class="omr-sec"><h3>Learning outcomes table</h3>
              <p class="omr-note">Top right, beside UDISE. It grows with its rows and its text shrinks to fit.</p>
              <label class="omr-lbl">Level headings, separated by | <input class="omr-in" data-k="lo.head" maxlength="200" value="${esc((sp.lo || {}).head || "")}" placeholder="समूह १ (1) | समूह २ (2) | समूह ३ (3) | निपुण (N)"></label>
              <label class="omr-lbl">One row per line: subject | level 1 | level 2 | … (use - for a cell that does not apply; empty = no table)
                <textarea class="omr-in" rows="5" data-k="lo.rows">${esc((sp.lo || {}).rows || "")}</textarea></label>
            </section>
            <section class="omr-sec"><h3>Bottom of the sheet</h3>
              <label class="omr-lbl">Lines to sign or fill, one per line (up to 3)
                <textarea class="omr-in" rows="2" data-k="signatures" data-lines>${esc((sp.signatures || []).join("\n"))}</textarea></label>
            </section>`}
          </fieldset>
          <div class="omr-problems" id="omrProblems" role="status"></div>
          <div class="omr-actions">
            ${locked
              ? `<button type="button" class="omr-btn omr-btn--primary" data-act="revise">Make changes (new version)</button>`
              : `<button type="button" class="omr-btn" data-act="save">Save draft</button>
                 <button type="button" class="omr-btn omr-btn--ok" data-act="approve" id="omrApprove">Client approved…</button>`}
            <span class="omr-dl">
              <button type="button" class="omr-btn" data-act="download" title="Opens in CorelDraw with File > Import; each part of the sheet is a named group">Download SVG for CorelDraw</button>
              <button type="button" class="omr-link" data-act="download-flat" title="Every object on its own. Use this if CorelDraw shows objects as locked">Download without groups</button>
            </span>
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
    if (paper) paper.innerHTML = toSvg(lay, { watermark: true, logo: logoSrc() });
    const probs = lay.problems.slice();
    if (!c.district.trim()) probs.push("Choose the district.");
    if (!c.sheet_name.trim()) probs.push("Give the sheet a name.");
    if (!c.spec.header.title1.trim()) probs.push("Type at least title line 1.");
    const pEl = S.host.querySelector("#omrProblems");
    if (pEl) pEl.innerHTML = c.status === "approved" || !probs.length ? "" : `<ul>${probs.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`;
    const cap = S.host.querySelector("#omrCap");
    if (cap) cap.textContent = c.spec.family === "fln" ? `Up to ${lay.capacity.rows} student rows fit.` : `Up to ${lay.capacity.questions} questions fit with ${c.spec.answers.options} options.`;
    const plan = S.host.querySelector("#omrPlan"), k = lay.capacity;
    if (plan && k.cols) plan.innerHTML = `${c.spec.answers.questions} questions → <b>${k.cols} column${k.cols > 1 ? "s" : ""} of ${k.rows}</b>${k.last > 0 && k.last !== k.rows && k.cols > 1 ? ` (last column ${k.last})` : ""}${k.auto ? " · chosen automatically" : ""}${k.marks ? `<br><small>A row on ${k.marksPerRow === 2 ? "every 2nd" : "every"} timing mark · ${k.marks} marks each side</small>` : ""}`;
    const ap = S.host.querySelector("#omrApprove");
    if (ap) ap.disabled = probs.length > 0;
    return { lay, probs };
  }

  // The logo comes from the shared library: omr-logos/<district>.png
  // A logo uploaded for this sheet wins over the library one; it travels in the spec.
  const uploaded = () => (S.cur && S.cur.spec && S.cur.spec.logoUpload) || null;
  const logoSrc = () => (uploaded() ? uploaded().data : S.logoUrl);
  async function logoData() { return uploaded() ? uploaded().data : S.logoUrl ? await dataUrl(S.logoUrl) : null; }

  function checkLogo() {
    const d = S.cur.district.trim();
    if (!d) { S.logoUrl = null; S.logoFor = null; return paintLogo(); }
    if (S.logoFor === d) return paintLogo();
    S.logoFor = d; S.logoUrl = null; S.logoChecking = true; paintLogo();
    const url = logoPath(d), img = new Image();
    img.onload = () => { if (S.logoFor === d) { S.logoUrl = url; S.logoChecking = false; paintLogo(); drawPreview(); } };
    img.onerror = () => { if (S.logoFor === d) { S.logoUrl = null; S.logoChecking = false; paintLogo(); } };
    img.src = url;
  }

  // The logo line in the Header section: what is used, and the buttons to change it.
  function paintLogo() {
    const note = S.host.querySelector("#omrLogoNote"), btns = S.host.querySelector("#omrLogoBtns"), thumb = S.host.querySelector("#omrLogoThumb");
    if (!note) return;
    const d = S.cur.district.trim(), up = uploaded();
    let text, buttons;
    if (up) {
      text = `Logo: uploaded for this sheet (${up.name}).`;
      buttons = `<button type="button" class="omr-chip" data-act="logo-upload">Replace</button>` +
        `<button type="button" class="omr-chip" data-act="logo-remove">${S.logoUrl ? "Use the library logo" : "Remove"}</button>`;
    } else if (S.logoChecking) {
      text = "Logo: checking…"; buttons = "";
    } else if (S.logoUrl) {
      text = `Logo: ${d} (from the logo library).`;
      buttons = `<button type="button" class="omr-chip" data-act="logo-upload">Use a different logo</button>`;
    } else {
      text = d ? `Logo: none on file for ${d}. Upload one, or the OMR creator will be told.` : "Logo: chosen automatically once the district is set, or upload one.";
      buttons = `<button type="button" class="omr-chip omr-chip--accent" data-act="logo-upload">Upload logo</button>`;
    }
    note.textContent = text;
    btns.innerHTML = buttons;
    const src = logoSrc();
    thumb.innerHTML = src ? `<img src="${esc(src)}" alt="">` : "";
    thumb.hidden = !src;
  }

  // Uploaded logos become a PNG of at most 600 px, so the request (and the SVG) stay small.
  async function readLogo(file) {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error("Use a PNG, JPG, WEBP or SVG image.");
    if (file.size > 5 * 1024 * 1024) throw new Error("That image is over 5 MB. Use a smaller one.");
    const src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Could not read the file.")); r.readAsDataURL(file); });
    const img = new Image(); img.src = src; await img.decode().catch(() => { throw new Error("That file is not an image the browser can read."); });
    const w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 600, k = Math.min(1, 600 / Math.max(w0, h0));
    const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k));
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    return { name: file.name.slice(0, 80), data: cv.toDataURL("image/png"), w: cv.width, h: cv.height };
  }

  // ── form edits ──
  function setPath(k, raw, el) {
    if (k === "$district") { S.cur.district = raw; return; }
    if (k === "$sheet_name") { S.cur.sheet_name = raw; return; }
    const parts = k.split("."), last = parts.pop();
    let o = S.cur.spec;
    parts.forEach((p) => { o = o[p]; });
    if (el.hasAttribute("data-bool")) o[last] = !!el.checked;
    else if (el.hasAttribute("data-lines")) o[last] = raw.split("\n").map((s) => s.trim()).filter(Boolean);
    else if (el.hasAttribute("data-list")) o[last] = raw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, LIM.choiceOpts[1]);
    else if (el.hasAttribute("data-num")) o[last] = raw === "" ? o[last] : Number(raw);
    else o[last] = raw;
  }

  function onInput(e) {
    const el = e.target.closest("[data-k]");
    if (!el || S.view !== "edit") return;
    setPath(el.dataset.k, el.value, el);
    if (el.hasAttribute("data-rerender") && el.type === "checkbox") return render();
    if (el.dataset.k === "$district") checkLogo();
    drawPreview();
  }

  async function onChange(e) {
    if (e.target.id === "omrRLogoFile") {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file || S.view !== "edit") return;
      try { S.cur.spec.rightLogo = await readLogo(file); render(); say("Right logo added to this sheet.", "success"); }
      catch (err) { say(err.message, "error"); }
      return;
    }
    if (e.target.id === "omrLogoFile") {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";                               // picking the same file again still fires
      if (!file || S.view !== "edit") return;
      try { S.cur.spec.logoUpload = await readLogo(file); paintLogo(); drawPreview(); say("Logo added to this sheet.", "success"); }
      catch (err) { say(err.message, "error"); }
      return;
    }
    const el = e.target.closest("[data-k][data-num]");
    if (!el || S.view !== "edit") return;
    const min = Number(el.min || 1), max = el.max ? Number(el.max) : 999;
    el.value = clamp(el.value, min, max);
    setPath(el.dataset.k, el.value, el);
    if (el.hasAttribute("data-rerender")) return render();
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
      if (sp.family === b.dataset.v || S.cur.status === "approved") return;
      if (!confirm("Switch type? The ID fields and answers go back to that type's defaults.")) return;
      const t1 = sp.header.title1, t2 = sp.header.title2;
      S.cur.spec = defaultSpec(b.dataset.v); S.cur.spec.header.title1 = t1; S.cur.spec.header.title2 = t2; S.cur.family = b.dataset.v;
      return render();
    }
    if (act === "preset") {
      if (S.cur.status === "approved") return;
      if (!confirm("Use this sample layout? Everything except the titles is replaced.")) return;
      const keep = { title1: sp.header.title1, title2: sp.header.title2 };
      S.cur.spec = defaultSpec("scholarship", b.dataset.v); Object.assign(S.cur.spec.header, keep);
      return render();
    }
    if (act === "add-field") { sp.idFields.push(lib(b.dataset.v)); return render(); }
    if (act === "set") {
      const parts = b.dataset.k.split("."), last = parts.pop();
      let o = sp; parts.forEach((q) => { o = o[q]; });
      o[last] = /^\d+$/.test(b.dataset.v) ? Number(b.dataset.v) : b.dataset.v;
      return render();
    }
    if (act === "download") return download(false);
    if (act === "download-flat") return download(true);
    if (act === "logo-upload") return S.host.querySelector("#omrLogoFile").click();
    if (act === "logo-remove") { delete sp.logoUpload; paintLogo(); return drawPreview(); }
    if (act === "del-field") { sp.idFields.splice(i, 1); return render(); }
    if (act === "up" && i > 0) { const f = sp.idFields.splice(i, 1)[0]; sp.idFields.splice(i - 1, 0, f); return render(); }
    if (act === "add-col") { sp.answers.columns.push({ label: "New column", group: "", options: ["1", "2", "3", "N"], off: false }); return render(); }
    if (act === "col-up" && i > 0) { const c = sp.answers.columns.splice(i, 1)[0]; sp.answers.columns.splice(i - 1, 0, c); return render(); }
    if (act === "rlogo-upload") return S.host.querySelector("#omrRLogoFile").click();
    if (act === "rlogo-remove") { delete sp.rightLogo; return render(); }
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
        const logo = await logoData();
        body.status = "approved";
        body.approved_by = me();
        body.layout = lay.geo;
        body.logo_file = !uploaded() && S.logoUrl ? logoPath(c.district) : null;   // an uploaded logo travels in spec.logoUpload
        body.svg = toSvg(lay, { logo, corel: true });         // clean, for CorelDraw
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

  // The CorelDraw SVG of what is on screen, built right here: no saving and no
  // database needed. The tool is IT Ops only for now, so the file is theirs to use.
  // flat: the fallback with no groups, for when CorelDraw imports objects locked.
  async function download(flat) {
    try {
      const c = S.cur, logo = await logoData();
      const svg = toSvg(layout(c.spec), { logo, corel: true, flat: !!flat });
      const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const a = document.createElement("a");
      const name = [c.district.trim(), c.sheet_name.trim()].filter(Boolean).join(" - ") || "OMR sheet";
      a.href = url;
      a.download = `${name}${c.version ? " v" + c.version : ""}${flat ? " (no groups)" : ""}.svg`.replace(/[\\/:*?"<>|]+/g, "-");
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { say("Could not download: " + e.message, "error"); }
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
