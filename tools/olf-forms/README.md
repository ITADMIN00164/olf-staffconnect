# OLF Forms backend (Apps Script)

`Code.gs` here is a copy of the **OLF Forms** Apps Script project. That project is a standalone script in the Drive folder **OLF-Forms**, owned by itadmin@. The live code is whatever is saved in the Apps Script editor, so after changing this file, paste it there and deploy a new version.

- Script: https://script.google.com/d/18KdaVq5Dqlx6siLidy-t0gULM9U7qFXJps0z7fb24p7PzTK3i8fVXg5S/edit
- Data: the **OLF Forms Data** sheet in the same folder, plus one workbook per form.
- Page: `forms.js` + `pages/forms.html`. The web app URL is `FRM_ENDPOINT` in `forms.js`.

`tools/**` is excluded from Firebase Hosting (`firebase.json`), so this file is never served by the website.

## Deploying a change (keeps the same URL)
1. Sign in as itadmin@ and open the script.
2. Replace everything in `Code.gs` with this file, then save.
3. Go to **Deploy > Manage deployments**, click the pencil icon, choose **Version: New version**, then **Deploy**.
   Do not use *New deployment*: that creates a new URL, and `FRM_ENDPOINT` would then need changing.

## Admin access
- Forms admins are the people in `SUPER_ADMINS` plus the active rows of the **Admin** tab.
- `TRUST_CLIENT_ADMIN_ROLE` is `false`, so the app role a browser sends does not make anyone an admin.

## Last quarter's answers (Previous Answers tab)
On a one-entry-per-employee form, a question can show what was recorded for that employee in the last review. The previous answer opens in a pop-up from a "Last quarter's answer" button.

**Data.** The data lives in a tab named exactly **Previous Answers** in OLF Forms Data:

| email | name | employeeId | designation | round | reviewer | reviewDate | *one column per question, headed with the question text* |
|---|---|---|---|---|---|---|---|

- **email** must be the employee's address as it appears in Staff Connect's employee list. It is the key used to match people.
- **round** is shown on the pop-up, e.g. `QDD Sep 2026`.
- An employee with rows from several rounds gets the **lowest** row. Add each new round below the last one.

**Loading the September 2026 data (once).**
1. Open OLF Forms Data, then **File > Import > Upload** `Previous_Answers_QDD_Sep_2026.xlsx`, and choose **Insert new sheet(s)**.
2. Check that the new tab is named `Previous Answers`.
3. In the script editor, run `diagPrevious()`. The log should show 83 rows and Aapparao's four answers.

**Linking questions.** In the form builder, open a question and set **Show last quarter's answer** to the matching column. If a question's wording matches a column, the builder suggests it, and you can accept with **Link it**.

**Who can see it.**
- The same people who can open the form: admins, plus the people the published form was sent to.
- Only the linked columns are returned, one employee at a time.
- Each lookup is written to the Activity Log as `previous_view`.

## Filling questions from a sheet (Employee Details tab)
A question can fill itself from a tab named exactly **Employee Details** in OLF Forms Data. Joining date and Tenure band on the QDD forms are filled this way. The form's values for every employee come with the form when it opens (`getForm` → `employeeDetails`), so picking an employee fills them at once, with no request. An employee matched only by ID shows a short loading bar while the Employees list loads; one not in the tab gets a note to type the value in.

**Data.** One row per employee, with any columns. A sheet imported straight from the HR master works as it is.
- Rows are matched by the **email** column (any heading with "mail" in it), or failing that by the column whose values look like `OLF-25-119`.
- Dates come back as `yyyy-mm-dd`.
- Only the columns a form actually uses are sent to the browser, so columns like mobile numbers never leave the sheet unless a question uses them.

**Loading it.**
1. Open OLF Forms Data, then **File > Import > Upload** the Excel file, and choose **Insert new sheet(s)**.
2. Check that the new tab is named `Employee Details`.
3. In the script editor, run `diagDetails()`. The log shows the row count and Aapparao's row.

To replace the data later, import again into that tab with **Replace current sheet**.

**Using it.** In the form builder, open a question and set **Fill in automatically** to a column marked *(Employee Details sheet)*. A Tenure band question set to *Tenure band* works from the date question whose text or source mentions "joining".

## Long forms
A form's questions are saved as JSON in the **Protect** tab. Google Sheets allows at most 50,000 characters in a cell, so long forms are split across `questionsJSON`, `questionsJSON2` and `questionsJSON3` (45,000 characters each) and joined back on read. The two extra columns are added to Protect automatically the first time the new code runs. A form over about 135,000 characters is refused with a message asking to shorten it.
