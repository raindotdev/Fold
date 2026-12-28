# <img src="extension/128.png" width="44" align="absmiddle" alt=""> Andromeda

**A Chrome PDF downloader for Parul University classrooms.** Save the open PDF or choose a set from one topic. Andromeda uses your existing portal session and organizes files by subject.

[**Download Andromeda 4.1.0 for Chrome**](https://github.com/raindotdev/ZzZ/releases/download/v4.1.0/Andromeda-v4.1.0-Chrome.zip) · [Latest release](https://github.com/raindotdev/ZzZ/releases/latest) · [Changelog](CHANGELOG.md)

| Topic selection | Open PDF |
| --- | --- |
| ![Andromeda with two lecture notes selected](docs/list.png) | ![Andromeda showing the current PDF](docs/viewer.png) |

Andromeda follows your system appearance. [Preview dark mode](docs/dark.png) or [explore the visual identity](docs/brand.md).

## Install or upgrade

Andromeda 4 succeeds ZzZ 3 and incorporates the UniPDF prototype. This release targets desktop Chrome. The [previous cross-browser implementation](legacy/) is archived for reference.

1. Disable any older ZzZ or UniPDF copy in `chrome://extensions`. If your toolbar already shows Andromeda 4.1.0, skip installation.
2. Download the **Andromeda-v4.1.0-Chrome.zip** release asset. Extract it to a permanent folder.
3. In `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the extracted folder containing `manifest.json`.
4. Pin Andromeda and refresh existing classroom tabs. No build, remote debugging or additional sign-in is required.

For source installs, load [extension/](extension/) directly. Updates to unpacked extensions are manual. Replace the files in the same folder, click **Reload** in Chrome and refresh the portal.

## Save your first PDF

Open **My classrooms**, choose a subject, and open a Classwork topic. In the toolbar popup, tick individual PDFs or **Select all**, then the blue **Download** button showing the number of PDFs. If a PDF is already open, use **Download this PDF** or **Show all PDFs in topic**.

Look in `Downloads/Uni/<subject>/` or press Ctrl+J. Existing downloads stay in place when upgrading. The old capture list does not transfer.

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
- **Extension errors** — Open chrome://extensions, find Andromeda and check Errors. After editing, click Reload on the extension and refresh the portal. Share only redacted errors, never credentials, request headers or signed links.

## Development

See [Contributing](CONTRIBUTING.md) for testing and ZIP packaging. Andromeda is an independent project under the [MIT license](LICENSE). Original ZzZ project by [void1x](https://github.com/void1x).
