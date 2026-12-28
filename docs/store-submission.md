# Submit zzz to browser stores

Run `npm test` and `npm run package` from the repository root. The archives contain the extension files, and each manifest is at the archive root.

| Distribution | Package for version 3.2.0 | Destination |
| --- | --- | --- |
| Chrome and compatible Chromium browsers | `dist/zzz-3.2.0-chromium.zip` | [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole) |
| Edge | `dist/zzz-3.2.0-chromium.zip` | [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) |
| Opera | `dist/zzz-3.2.0-chromium.zip` | [Opera publishing guidelines and upload form](https://help.opera.com/en/extensions/publishing-guidelines/) |
| Firefox desktop | `dist/zzz-3.2.0-firefox.zip` | [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/) |
| Safari 26 or later on macOS | `dist/zzz-3.2.0-safari.zip` | [App Store Connect packaging and distribution](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect) |

For Firefox review, attach `dist/zzz-3.2.0-source.zip` as the matching source code archive. The archive includes `Cargo.lock` and the build instructions in its README. [Mozilla source code submission guide](https://extensionworkshop.com/documentation/publish/source-code-submission/).

Brave and Vivaldi users install the Chrome Web Store listing. [Brave extension help](https://support.brave.app/hc/en-us/articles/360017909112-How-can-I-add-extensions-to-Brave) and [Vivaldi extension help](https://help.vivaldi.com/desktop/appearance-customization/extensions/).

For Safari, use the App Store Connect packager or run `xcrun safari-web-extension-packager dist/safari --macos-only` with Xcode on a Mac. Test the packaged extension, then sign and upload its containing app using your Apple developer account. The Safari ZIP is input to the packager. [Apple's Xcode packaging guide](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari).

## Prepare the listings

1. Set the release version in `src/manifest.json`. Keep the Firefox add-on ID stable once you publish.
2. Test the build on the browsers you list. Verify the signed PDF flow using a legitimate test account or authorized course fixture. Keep mobile store listings off until you test them.
3. Publish [the privacy policy](privacy.md) at a public HTTPS URL and use that URL in store forms.
4. For Chrome, upload the [128 px icon](../src/icons/icon128.png) and the [store images](https://github.com/raindotdev/ZzZ/tree/main/store/chrome). Add the four numbered screenshots in order. Use `promo-small.png` for the small tile and `promo-marquee.png` for the marquee.
5. Give reviewers steps to open a PDF and test the popup. If the portal requires access, arrange a test account through the store's private review instructions.
6. Upload the matching archive, complete required disclosures, and submit for review. [Chrome submission guide](https://developer.chrome.com/docs/webstore/prepare), [Edge submission guide](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension), and [Firefox submission guide](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/).

## Listing copy

**Short description.** Save PDFs you open on the Parul University e-learning portal.

**Full description.** Open a course PDF, then select zzz in your browser toolbar. The popup lists PDFs captured for that tab and shows how long each link is available. Download one PDF or all PDFs in the list. On Safari, open the PDF in a new tab and save it from the viewer. zzz is an independent extension.

**Single purpose.** Help users save course PDFs they have already opened on the Parul University e-learning portal.

## Permission explanations

| Permission | Purpose |
| --- | --- |
| `webRequest` | Identifies PDFs from response headers on the listed hosts. |
| `storage` | Keeps captured links in browser session storage through a background restart. |
| `downloads` | Starts a browser download when the user selects a captured PDF. Safari uses tabs to open PDFs instead. |
| University API and e-learning hosts | Identifies portal PDF requests and recognizes the portal as the source of storage requests. |
| `storage.googleapis.com` | Receives PDF response metadata for the portal's file delivery. The background ignores storage requests initiated by unrelated sites. |

The extension has no analytics or external code. Firefox's manifest declares no data collection or transmission by the extension. Users initiate file requests through the browser to the PDF's existing origin. [Firefox data consent documentation](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).
