# UniPDF for Chrome

## Load unpacked

1. Clone this repository and locate `examples/unipdf/manifest.json`.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `examples/unipdf`.
3. Pin UniPDF using Chrome's Extensions menu. Reload any Parul eLearning tab that was already open.
4. Sign in normally. Open **My classrooms**, choose a subject, and open a Classwork topic such as Assignments. If a PDF is already open, click UniPDF and choose **Download this PDF** or **Show all PDFs in topic**.
5. Click UniPDF, select one PDF for the first test, and click **Download selected**. Chrome saves it under **Downloads/Uni/subject/**. Check Chrome Downloads with Ctrl+J. Use **Select all** for the rest of a topic.

No build step, account setup, remote debugging, or developer tools connection is required.

## Behavior

The popup lists rendered, enabled PDF rows on the current topic. The extension opens each selected row through the classroom viewer, which may mark it viewed. It waits for a matching PDF heading, a rendered canvas and a successful fetch from the approved CDN. It uses Chrome's download manager to request the file again, so data usage can exceed the saved file size. It returns to the topic, waits 1–2 seconds and opens the next item. Chrome keeps both copies of duplicate filenames.

Leave the classroom tab open and avoid changing topics during a batch. The popup can close. Reopen it for progress or to stop after the current operation. A stop does not cancel an active Chrome download. The toolbar badge shows the saved count or ! for failure. Detailed status is temporary and may disappear when Chrome suspends the worker. Restarting Chrome ends a batch.

## Scope and privacy

The static content script runs only on https://elearning.paruluniversity.ac.in/. The only API permission is downloads, which Chrome labels broadly. The worker checks only download IDs it started. It needs no extra host permission to start a Chrome download. The only accepted source is https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com/ with an unsigned .pdf path and no query string or fragment. No cookie, request header, token storage, analytics, or external library APIs are used. Chrome handles its own session and download history.

The extension does not try alternate URLs or reproduce login requests. It stops on detected restrictions, ambiguous matches, unexpected file types, or failed downloads. Chrome may follow a server redirect before the extension can detect it. If a redirect is detected, check Chrome Downloads and discard any unexpected file. Use only for material you are allowed to save.

## Quick debugging

- **No list** — Reload the portal after installation or extension updates. Open a topic or a PDF inside it. Click Refresh. Only PDF rows in the current page are included.
- **No verified PDF** — Try opening that file normally. If access is denied or downloads are disabled, stop. Otherwise reload the classroom, return to the list, and try one file. Cached viewers or portal changes can prevent detection.
- **Missing or duplicate title** — The extension stops instead of guessing between identically named rows.
- **Stuck saving** — Check Ctrl+J for a prompt, interruption, or blocked file. Chrome's “Ask where to save each file” preference may prompt for every file.
- **Extension errors** — Open chrome://extensions, find UniPDF and check Errors. After editing, click Reload on the extension and refresh the portal. Share only redacted errors, never credentials, request headers or signed links.

## Adapt the example

- `manifest.json` scopes the content script to the portal.
- `content.js` reads the subject and topic, opens the selected row and matches the rendered PDF to a successful resource timing entry.
- `rules.js` validates the CDN address and creates safe relative paths.
- `background.js` runs a single download queue. The popup files handle selection and progress.

Run `node --test tests/unipdf.test.js` from the repository root. For a manual check, save one authorized file from the viewer, confirm the file opens, then select two distinct files in the topic and verify their names and contents. Keep private course details and signed URLs out of issues and test fixtures.
