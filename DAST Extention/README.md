# DAST Page Inspector

A dependency-free Chromium Manifest V3 extension that runs passive DAST checks against the active webpage.

## Load locally

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose this project folder.
5. Open an HTTP(S) webpage, refresh it, then open the extension and select **Scan current page**.

## Checks

The extension reports missing response security headers, HTTP pages and forms, mixed content, unprotected new-window links, third-party scripts without SRI, script-readable cookies, likely secrets in inline scripts, and heuristic CSRF-token gaps.

This is a passive browser-side assessment. It does not crawl, fuzz, authenticate, submit forms, exploit issues, or prove exploitability. Browser restrictions also prevent scanning Chrome internal pages and some cross-origin details. Review every finding manually and only scan systems you are authorized to assess.

## Local validation

Run `node --check background.js`, `node --check content.js`, and `node --check popup.js` from this folder.
