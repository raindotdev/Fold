# <img src="extension/128.png" width="44" align="absmiddle" alt=""> Fold

**A Chrome PDF and Word downloader for Parul University classrooms.** Save the open document or choose a set from one topic. Fold uses your existing portal session and organizes files by subject.

[**Download Fold 4.2.0 for Chrome**](https://github.com/raindotdev/ZzZ/releases/download/v4.2.0/Fold-v4.2.0-Chrome.zip) · [Latest release](https://github.com/raindotdev/ZzZ/releases/latest) · [Changelog](CHANGELOG.md)

| Topic selection | Word viewer |
| --- | --- |
| ![Fold with two lecture notes selected](docs/list.png) | ![Fold showing the current Word document](docs/word-viewer.png) |

Fold follows your system appearance and reduced-motion preference. [Watch the popup](docs/preview.gif). [Preview dark mode](docs/dark.png) or [explore the visual identity](docs/brand.md).

## Install or upgrade

Fold succeeds Andromeda 4.1 and ZzZ 3 and incorporates the UniPDF prototype. This release targets desktop Chrome. The [previous cross-browser implementation](legacy/) is archived for reference.

1. Disable any older Andromeda, ZzZ or UniPDF copy in `chrome://extensions`. If your toolbar already shows Fold 4.2.0, skip installation.
2. Download the **Fold-v4.2.0-Chrome.zip** release asset. Extract it to a permanent folder.
3. In `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the extracted folder containing `manifest.json`.
4. Pin Fold and refresh existing classroom tabs. No build, remote debugging or additional sign-in is required.

For source installs, load [extension/](extension/) directly. Updates to unpacked extensions are manual. Replace the files in the same folder, click **Reload** in Chrome and refresh the portal.

## Save PDFs and Word files

Open **My classrooms**, choose a subject and open a Classwork topic.

- **PDF** — Select files from the list or choose **Download this PDF** in the viewer.
- **Word** — Open the Word item in the portal first. It may just say **Link**. Once the Office viewer loads, click Fold → **Download Word file**. Fold saves the original .docx or .doc from the university CDN.
- **Mixed batch** — Open each Word item once in the current tab, then return to the topic. Click Fold and select individual files or **Select all**. Check the count and click **Download**. Generic links remain excluded until identified. Refreshing the tab clears recognized Word titles.

Look in `Downloads/Uni/<subject>/` or press Ctrl+J. Existing downloads stay in place when upgrading. The old capture list does not transfer.

## Behavior

The popup lists rendered, enabled PDFs and recognized Word rows on the current topic. The extension opens each selected row through the classroom viewer, which may mark it viewed. For PDFs it waits for a matching PDF heading, a rendered canvas and a successful fetch from the approved CDN. It uses Chrome's download manager to request the file again, so data usage can exceed the saved file size. It returns to the topic, waits 1–2 seconds and opens the next item. Chrome keeps both copies of duplicate filenames.

Leave the classroom tab open and avoid changing topics during a batch. The popup can close. Reopen it for progress or to stop after the current operation. A stop does not cancel an active Chrome download. The toolbar badge shows the saved count or ! for failure. Detailed status is temporary and may disappear when Chrome suspends the worker. Restarting Chrome ends a batch.

## Scope and privacy

The static content script runs only on https://elearning.paruluniversity.ac.in/. The only API permission is downloads, which Chrome labels broadly. The worker checks only download IDs it started. It needs no extra host permission to start a Chrome download. The only accepted source is https://edorer-elearning-parul-c5bfac.sgp1.cdn.digitaloceanspaces.com/ with an unsigned .pdf, .doc or .docx path and no query string or fragment. No cookie, request header, token storage, analytics, or external library APIs are used. Chrome handles its own session and download history.

The extension does not try alternate URLs or reproduce login requests. It stops on detected restrictions, ambiguous matches, unexpected file types, or failed downloads. Chrome may follow a server redirect before the extension can detect it. If a redirect is detected, check Chrome Downloads and discard any unexpected file. Use only for material you are allowed to save.

## Quick debugging

- **No list** — Reload the portal after installation or extension updates. Open a topic or a PDF inside it. Click Refresh. For Word, wait for the document viewer and click Fold again. Only original university CDN files embedded by the portal in the Microsoft Office viewer are supported.
- **No verified PDF** — Try opening that file normally. If access is denied or downloads are disabled, stop. Otherwise reload the classroom, return to the list, and try one file. Cached viewers or portal changes can prevent detection.
- **Missing or duplicate title** — The extension stops instead of guessing between identically named rows.
- **Stuck saving** — Check Ctrl+J for a prompt, interruption, or blocked file. Chrome's “Ask where to save each file” preference may prompt for every file.
- **Extension errors** — Open chrome://extensions, find Fold and check Errors. After editing, click Reload on the extension and refresh the portal. Share only redacted errors, never credentials, request headers or signed links.

## Development

DM Sans is distributed under the [SIL Open Font License](extension/OFL.txt). See [Contributing](CONTRIBUTING.md) for testing and ZIP packaging. Fold is an independent project under the [MIT license](LICENSE). Original ZzZ project by [void1x](https://github.com/void1x).
