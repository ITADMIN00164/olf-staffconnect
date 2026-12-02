# Train Report backend (Apps Script) and local preview

The **Train Report** page (Program Train Report dashboard) lives in:

- `pages/train-report.html` - markup + CSS (all scoped under `.trd`, ids start with `trd-`)
- `train-report-runtime.js`, `train-report-build.js`, `train-report-app.js`, `train-report-admin.js`, `train-report-backend.js` (project root)

`app.js` loads the five scripts on the first visit (in that order), calls `TrainReportPage.mount()` on every visit and `TrainReportPage.unmount()` when the person leaves.

This folder holds the backend and the preview. `tools/**` is excluded from Firebase Hosting, so nothing here is served by the website.

| File | What it is |
|---|---|
| `Code.gs` | The Apps Script web app that saves uploads to the IT Admin Drive folder and serves the latest report. |
| `local-preview.html` + `sample-latest.json` | The dashboard on its own with the 2 Dec 2026 data, for side-by-side checks. |

## First-time setup (once, signed in as itadmin@)
1. Open https://script.google.com while signed in as **itadmin@openlinksfoundation.org**. Click **New project** and name it `Train Report`.
2. Replace everything in `Code.gs` with this folder's `Code.gs`, then save.
3. Go to **Project Settings > Script properties** and add:
   - `FOLDER_ID` = `1svk04zZLt2Ai72nBTuOwSvpKLA_33rN-` (the IT Admin Drive folder)
   - `ADMIN_EMAILS` = `itadmin@openlinksfoundation.org` (comma-separated if more people may upload)
4. In the editor, choose `checkSetup` and click **Run**. Allow the permissions it asks for. The log should show the folder name and `Sign-in check: OK`.
5. Go to **Deploy > New deployment**, choose **Web app**, and set:
   - **Execute as:** Me
   - **Who has access:** Anyone (the same setting as the OLF Forms and GR backends)
6. Copy the web app URL that ends in `/exec` and paste it as `url` at the top of `train-report-backend.js`.
7. Test on localhost, then push. IT Admin uploads the latest Train Report once from the page's **Admin** tab. Until then the page shows "No report uploaded yet".

## Changing Code.gs later (keeps the same URL)
Paste the new code and save. Then go to **Deploy > Manage deployments**, click the pencil icon, choose **Version: New version**, and click **Deploy**. Do not use *New deployment*, because that makes a new URL.

## How the upload is protected
- The page sends the signed-in person's Firebase ID token (`olfIdToken()` from `app.js`).
- `uploaderEmail_()` in `Code.gs` asks Google's Firebase Auth service (`identitytoolkit accounts:lookup`) whether the token is genuine and current for the Staff Connect project. It then takes the email from Google's answer.
- The upload is saved only if that email is in `ADMIN_EMAILS`. Anyone else is refused with "Only IT Admin can upload a new report.", even when they call the URL directly.
- Reading the report (`?action=latest`) is open, like the other backends. The report holds program data only, with no personal data.
- If uploads are refused for IT Admin too, run `checkSetup()`. A "Sign-in check is NOT working" line means Google refused the API key. This happens if the key in `firebase-config.js` was restricted to certain websites in Google Cloud.

## What is saved in the Drive folder
- Each upload: `<yyyy-MM-dd HH-mm> - <file name>` (IST). Every upload is kept.
- `train_report_latest.json`: the checked report the page shows. It is replaced on each upload.

## Local preview
With VS Code Live Server running from the project folder, open `/tools/train-report/local-preview.html`. It loads the same page files as Staff Connect, with `sample-latest.json` as the data. Uploads there stay in the browser tab.

Staff Connect shows every page at its own UI scale (`html { zoom }` in `index.html`: 80% below 1440 px wide, 90% up to 1919 px, 100% from 1920 px). To compare side by side on a laptop, set the preview tab's browser zoom to the same value.
