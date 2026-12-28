# Contributing to Fold

Keep the Chrome extension in `extension/` self-contained. Use plain JavaScript, HTML and CSS with local assets. No build is needed to load the folder.

- Run `npm test` with Node.js 22 or later. The tests use simulated Chrome APIs for queue order, timing, access denial and path checks.
- Load `extension/` in Chrome and refresh the classroom. Check one authorized PDF from the viewer, then two distinct topic files. Check selection, refresh, stop, filenames and folder placement. Verify that unrelated tabs show no list.
- Avoid collecting credentials, signed links or private classroom content in fixtures or bug reports. Respect access restrictions.
- For a release, update both version fields and the changelog. Run `npm run package` with the zip utility installed. Verify the ZIP and checksum in `dist/`. Publish both as assets on the matching GitHub release.
- The archived `legacy/` project has its own toolchain and does not ship in Fold.

The current release targets desktop browsers supporting Manifest V3, extension service workers, the downloads API and unpacked installation. Chrome and Chromium were tested. Edge, Brave, Opera and Vivaldi have not been individually verified. Publish the Chromium ZIP, brand kit and both checksums. The [Chrome Web Store assets](store/chromium/) are drafts until submitted and approved.

Read [LICENSE](LICENSE) for credit requirements. Keep the upstream [MIT notice](MIT-LICENSE.txt) and [DM Sans license](extension/OFL.txt) in distributed packages.
