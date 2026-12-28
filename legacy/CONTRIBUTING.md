# Contributing to zzz

Keep application logic in Rust and browser API adapters in `src/`. Put browser-specific manifest keys in `scripts/build.mjs`. See the [README](README.md#build-and-load) for the Rust and WebAssembly tools.

## Verify changes

1. Run `npm test`.
2. Run `npm run build -- <target>`, where the target is `chromium`, `firefox`, or `safari`.
3. Load the generated directory using the [README](README.md#build-and-load).
4. Open a PDF on the portal and check the popup. Verify capture, refresh, clear, and save. On Safari, verify that the popup opens the PDF and that the viewer can save it.

Use two portal tabs to verify that each lists its own PDFs. If your change affects permissions or capture, also check that a PDF opened on an unrelated site is ignored.

In a bug report, include the browser version, operating system, expected behavior, and steps to reproduce. Redact signed URL query strings, credentials, and private course details.

Follow the repository's contribution policy for pull requests.
