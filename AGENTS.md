# Unsheet demo

Static GitHub Pages project. index.html, style.css, mark.svg and demo.js are the original preset demo. ../unsheet is the full application. PLAN.md tracks the current phase and evidence.

- Work only on real-reader in both repositories. Check status and identity. Commit logical changes under Anoop's configured identity without AI trailers, generator credits or session links. Never push to main, merge or deploy without Anoop's explicit approval.
- Complete one phase, run its checks, update PLAN.md, present evidence and stop for approval. Phase 1 measures OCR before UI work.
- Copy Python and web/frames.js by script from an identified upstream commit with checksums. Never patch copies. Fix shared bugs upstream with tests. Adapt OCR boxes without weakening the evidence rules.
- Keep visitor data in the browser. Self-host lazy, pinned, licensed assets with checksums under 100 MB each. Use workers and single-threaded WASM. No third-party requests, framework or mandatory build. If OCR requires bundling, commit the bundle and reproducible script. Keep CSP minimal.
- Never run VBA or recorded text as code. No invented readings, preset substitutions or Qwen claims. Expose failures. Report counts and denominators. Keep synthetic and real results separate.
- Never tune on final recordings. Commit the 8/12 split and hashes first, freeze before one final run and retain failures. See PLAN.md.

Current checks from this directory:

```sh
git status -sb
node --check demo.js
git diff --check
(cd ../unsheet && make lint && python3 -m unittest discover -s tests)
```

Use the full app's optional test dependencies for all 170 baseline tests. For local preview run `python3 -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/. Check the Pages project subpath separately. The Phase 1 benchmark lives in bench.

Phase 2 adds scripts/sync-engine and scripts/vendor. See tests/README.md for local Chromium checks and vendor/README.md for runtime notices. The old preset entry is presets.html. The reader uses index.html.
