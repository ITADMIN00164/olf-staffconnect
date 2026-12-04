# OMR Sheet Builder: approved sheet → OMR creator

Field staff build a district's OMR sheet in **Staff Connect → ER & Tools → OMR Sheet Builder**, with the client watching the live preview. When they press **Client approved**, that version is locked and handed to the person who makes OMR sheets in CorelDraw:

```
Client approved (omr-builder.js)
   -> omr_requests row: status = approved, locked   (sql/2026-12-01-omr-requests.sql)
   -> database trigger calls this Apps Script        (tools/omr-mail/Code.gs)
   -> files in Drive: <OMR root>/<District>/<Sheet> v<N>/
        spec.txt · preview.png · layout.svg · spec.json · logo
   -> email to the creator with the summary and the folder link
   -> reports back: "Sent to …" / "Test copy sent …" / why not   (shown on the request)
```

Field staff never get a file: the page has no download, and the clean SVG goes only to the creator. Changes after approval become a new version (v2, v3…), so history stays.

## Logos
Logos are not uploaded. Each district's logo is a file in **`omr-logos/`**, named after the district in lower case with dashes, as PNG:

| District | File |
|---|---|
| Pune | `omr-logos/pune.png` |
| Chhatrapati Sambhajinagar | `omr-logos/chhatrapati-sambhajinagar.png` |

When a district has no logo, the preview shows a "District logo" placeholder and the creator's email says so.

## Set-up (once)

1. **Database.** Run `sql/2026-12-01-omr-requests.sql` in the Supabase SQL editor (project `rpnxpkwcpsbxswnowuhx`). Copy the `secret` it shows.
2. **Drive folder.** As the creator's Google account, make a private folder (e.g. `OMR Requests`) and copy its ID from the address bar.
3. **Script.** Still as that account: <https://script.google.com> → **New project** (`OLF OMR mail`). Paste all of `Code.gs` and save.
   **Project Settings → Script properties:**

   | Property | Value |
   |---|---|
   | `SECRET` | the secret from step 1 |
   | `SUPABASE_URL` | `https://rpnxpkwcpsbxswnowuhx.supabase.co` |
   | `SUPABASE_KEY` | the public key in `omr-builder.js` |
   | `CREATOR_EMAIL` | who receives approved sheets |
   | `ROOT_FOLDER_ID` | the folder ID from step 2 |
   | `APP_URL` | `https://olf-staff-connect-b1d54.web.app` (optional) |

   Run **`checkSetup`** and allow the permissions it asks for. Every line should show ✓.
4. **Deploy → New deployment → Web app.** Execute as: *Me*. Who has access: *Anyone*. Copy the `/exec` link, then in Supabase:
   ```sql
   update public.omr_mail_config set script_url = 'https://script.google.com/macros/s/…/exec';
   ```
5. **Test mode:** `update public.omr_mail_config set enabled = true, test_to = 'you@openlinksfoundation.org';` and approve a test sheet. The files are filed and the email goes only to you, marked [TEST].
6. **Live:** `update public.omr_mail_config set test_to = null;`. To stop: `set enabled = false`.

Retry one request: `select public.omr_mail_send('<request id>');`

## Opening the SVG in CorelDraw
Use **File → Import**. The builder offers two downloads of the same sheet:
- **Download SVG for CorelDraw:** each part of the sheet is a named group (Header, ID fields, Answers, Timing marks…).
- **Download without groups:** every object on its own.

CorelDraw sometimes imports objects from SVGs as **locked**, which makes a whole part move when you adjust one item. If that happens:
1. Select all (Ctrl+A), then **Object → Lock → Unlock All Objects**.
2. Or use the "without groups" file instead.
3. Or run this macro once after importing (Tools → Scripts / Macro Editor):

```vb
Sub UnlockAll()
    ActivePage.Shapes.FindShapes(Query:="@com.locked = true").Unlock
End Sub
```

## spec.json (for OMRAutomationForm)
`format: "olf-omr-spec/1"`. All positions are in **mm on A4**, origin top-left, so the CorelDraw tool can draw from it directly:

- `inputs`: the choices made in the builder (header text, ID fields, answers).
- `layout.page`: `{ w: 210, h: 297, unit: "mm" }`. `layout.bubble`: ellipse radii `rx`, `ry` (FLN) or circle radius `r` (Scholarship).
- `layout.timing`: timing-mark strip (`left_cx`, `right_cx`, `first_cy`, `pitch`, `count`, `w`, `h`). Scholarship also has `layout.corners[]`, the four registration dots, and `layout.badge` when a set badge is printed.
- Pre-filled values (e.g. a district's leading UDISE digits, or a class already shaded) appear as `prefill` on the field.
- `layout.logo`: the logo box.
- `layout.fields[]`: `label`, `kind` (`digits` / `choice`), `box {x,y,w,h}`, `bubbles[] {value, cx, cy, col?}`.
- `layout.answers[]`: one per question (Scholarship: `question`) or per student row and column (FLN: `row`, `column`), each with `bubbles[] {value, cx, cy}`.

FLN geometry is measured from the Janjgir midline sheet and uses the same timing grid as Scholarship. The first mark is at 28.21 mm and the marks sit at x 7.58 and 202.42 mm.
- **Top:** the title near the top (baseline 10.3 mm), the district logo on the left and an optional right logo.
- **UDISE:** digits on marks 1–10, with the learning-outcomes table filling the space to their right (`layout.learningOutcomes`).
- **Mark 12:** class and sheet no. as rows of bubbles, plus the fill guide.
- **Mark 14:** the black heading band, ending where the used columns end.
- **Marks 15–16:** column headings. A group heading (e.g. गणित) sits above its used columns, and a single-bubble column's heading runs sideways.
- **Mark 17 onwards:** one student row on every mark (40 rows end on mark 56, the last mark on 57). Columns marked "not used" are printed in grey and flagged `notUsed` in `layout.answers`.
- **Bottom:** the date and HM / Teacher lines.

Scholarship geometry is measured from the Jalgaon and Thane sheets and sits on the timing-mark grid:
- Marks are 4 × 1.25 mm, **4.218 mm apart**, at x 9.27 and 200.44 mm. A 5 mm corner dot sits 10 mm beyond the first and last mark.
- The first mark is at **74.54 mm**, exactly as on Jalgaon, with the ID boxes starting at 63.25 mm. It moves lower only when the header needs more room, for example when title line 2 wraps onto a second line.
- Every bubble row is on a mark. ID digits 0–9 use marks 1–10, and their write boxes are on mark 0. Answers start 4 marks after the ID block, one row on every 2nd mark when the column fits (Boxed), otherwise on every mark.
- Marks run from mark 0 to one past the last answer row, so their count follows the questions (Jalgaon-style 75 questions: 44 marks; Thane-style 90 questions: 40 marks).
- `layout.answerGrid` gives `firstRowSlot` and `marksPerRow`, and `layout.timing` gives the strip.

The preview is representative: the creator still makes the print file and the scanner template.
