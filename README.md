# zzz

zzz lists PDFs you open on the Parul University e-learning portal. Open the toolbar popup to save one PDF or all captures for the current tab. Reopen a PDF on the portal when its link expires.

## Screenshots

| Course PDFs | Downloads |
| --- | --- |
| ![Three course PDFs captured in the current tab](store/chrome/01-course-pdfs.png) | ![One download started, with Download all available for the remaining PDFs](store/chrome/02-download.png) |
| **Link expiry** | **Getting started** |
| ![Time remaining for two PDFs and a reminder to reopen an expired link](store/chrome/03-expiry.png) | ![Empty popup explaining how to capture the first PDF](store/chrome/04-get-started.png) |

## Browser support

| Browser | Build | How to save |
| --- | --- | --- |
| Chrome, Edge, Brave, Opera, Vivaldi | `dist/chromium` | Download from the popup |
| Firefox 140 or later on desktop | `dist/firefox` | Download from the popup |
| Safari 26 or later on macOS | `dist/safari` | Open the PDF in Safari and save it from the viewer |

The extension watches HTTPS responses from the university portal and its Google Cloud Storage delivery host. Capture is limited to the university workflow. Use zzz for course materials you have permission to save. If your browser asks for website access, grant access to the listed university and storage sites.

## Build and load

Use Node.js 22 or later, Rust with the `wasm32-unknown-unknown` target, and `wasm-bindgen-cli` 0.2.131. The release was built with Rust 1.101.0. Install the `zip` command to generate store archives.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.131 --locked
npm test
npm run build
npm run package
```

- In Chromium, open the extensions manager, turn on developer mode, and load `dist/chromium` as an unpacked extension.
- In Firefox, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, then choose `dist/firefox/manifest.json`.
- In macOS Safari 26 or later, use [Apple's temporary extension instructions](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension) to load `dist/safari`. Test with website access granted. Apple documents the WebAssembly policy fix in the [Safari 26 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes).

Run `npm run build -- firefox` to build a single target. Run `npm run package -- chromium` to package a single target.

## Chrome extension boilerplate

[UniPDF](examples/unipdf) is a standalone Manifest V3 example for the classroom topic list and PDF viewer. Load the folder directly in Chrome. It uses plain JavaScript and is excluded from the zzz release packages.

## Project layout

- `src/manifest.json` defines shared metadata and host permissions.
- `rust/` implements PDF detection, filename and expiry rules, capture state, and popup behavior.
- `src/background.js` connects the Rust code to browser events, session storage, and downloads.
- `src/popup/` contains the popup markup, styles, and browser adapter.
- `scripts/build.mjs` compiles Rust to WebAssembly and creates browser-specific packages.

See [store submission](docs/store-submission.md) for release steps and [privacy](docs/privacy.md) for data handling.

## License

MIT. See [LICENSE](LICENSE). Original project by [void1x](https://github.com/void1x).
