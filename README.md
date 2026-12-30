# <img src="extension/48.png" width="36" align="absmiddle" alt=""> Fold

Save PDFs, Word documents and PowerPoint presentations from your Parul University classroom for offline study. Choose one file or select several. Fold organizes them by subject in `Downloads/Uni/`.

**Canary release:** [Download Fold v4.5.0 for Chromium browsers](https://github.com/raindotdev/Fold/releases/download/v4.5.0/Fold-v4.5.0-Chromium.zip)

Coming soon to the Chrome Web Store

## Install Fold

Use a current desktop version of Chrome, Edge or Brave that allows unpacked extensions. Fold does not support mobile browsers, Safari or Firefox.

1. [Download the Chromium ZIP](https://github.com/raindotdev/Fold/releases/download/v4.5.0/Fold-v4.5.0-Chromium.zip) and extract it to a folder you’ll keep. Check that the folder contains `manifest.json`.
2. Open your browser’s **Extensions** page: `chrome://extensions`, `edge://extensions` or `brave://extensions`.
3. Turn on **Developer mode**, click **Load unpacked**, and select the extracted folder, not the ZIP. The **Fold • Parul University** card appears once the extension is loaded.
4. Disable any older copy of Fold, pin the new copy to the toolbar, and reload any open Parul eLearning tabs.

![Chromium Extensions page with Developer mode on, the Load unpacked button visible, and Fold 4.5.0 installed](docs/install-chromium.png)

## Use Fold

To save the file you’re viewing, click **Download PDF**, **Download DOCX**, or the matching file-type button above the viewer. Fold saves the original in `Downloads/Uni/` without leaving the viewer. The button stays disabled if Fold can’t verify the file.

To download several files:

1. Sign in to [Parul eLearning](https://elearning.paruluniversity.ac.in/) in the same browser. Under **My classrooms**, choose a subject and open a **Classwork** topic.
2. Click Fold in the toolbar. On first launch, choose **Done** to close the guide. You can reopen it with **How to use**.
3. Select the files you want or click **Select all**, then click the download button. Keep the topic open until Fold finishes. Look under `Uni` in your browser’s download folder for a folder named after the subject.

Open items labeled **Link** once in the portal so Fold can recognize them. For items labeled **Download**, use the portal’s own button. If the portal has no file URL, Fold reports the missing item and continues the batch.

## ui overview
![Fold wordmark and folded F logo in cobalt blue](store/chromium/marquee.png)

| Light mode · File selection | Dark mode | Word viewer |
| :---: | :---: | :---: |
| ![Fold selection animation](docs/preview.gif) | ![Fold in dark mode](docs/dark.png) | ![Fold with a Word file open](docs/word-viewer.png) |

**Colors** &nbsp; Cobalt `#164BFF` · Ink `#171717` · Paper `#FFFFFF`<br>
**Typography** &nbsp; SF Pro Medium where available, with DM Sans bundled

---

**Fold — Made by Shashi.** [@raindotdev](https://github.com/raindotdev)

Keep this credit visible when sharing a fork under the [Fold Attribution License](LICENSE).
