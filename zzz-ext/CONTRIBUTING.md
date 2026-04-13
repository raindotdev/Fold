# contributing to zzz

thanks for considering a contribution. this project is small and focused — keep that in mind before opening a pr.

---

## what's in scope

- bug fixes
- support for other university e-learning platforms that use similar pdf delivery patterns
- performance improvements to the background service worker
- ui refinements that stay within the minimal aesthetic

## what's out of scope

- adding analytics or tracking of any kind
- ui frameworks or build systems (keep it zero-dependency)
- features that require storing user credentials or pdf content

---

## setup

```bash
git clone https://github.com/void1x/zzz
cd zzz

# load in chrome: chrome://extensions → developer mode → load unpacked → zzz-ext/
```

no build step. no package.json. edit files, reload the extension in `chrome://extensions`.

---

## code style

- lowercase everywhere — filenames, comments, variable names
- no semicolons (js)
- 2-space indent
- comments explain *why*, not *what*

---

## submitting changes

1. fork the repo
2. make your changes in a branch: `git checkout -b fix/your-thing`
3. test manually on the actual platform
4. open a pr with a clear description of what changed and why

---

## reporting issues

open a github issue with:

- what you expected to happen
- what actually happened
- the url pattern of the pdf that wasn't captured (redact any personal tokens)
- chrome version and os

---

<sub>[void1x](https://github.com/void1x)</sub>
