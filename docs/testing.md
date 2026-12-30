# Verification record

React JavaScript has no configured TypeScript target. npm ci, ESLint, Prettier, Vite production build, Ruff and 15 pytest cases passed. The root Docker image built and ran on Render. API coverage includes validation, server authorization, approval and suspension, reset, concurrent claims, persistence after reconnection, demo isolation, private photos, headers, JPEG, PNG and WebP. Dependency results are in security-audit.md.

Run these from the root after README setup, with Chrome and Edge installed.

~~~powershell
.\.venv\Scripts\python -m pip install pytest ruff
.\.venv\Scripts\python -m pytest backend -q
.\.venv\Scripts\ruff check backend tests
npm --prefix frontend run lint
.\frontend\node_modules\.bin\prettier.cmd --check "frontend/src/**/*.{js,jsx}" "tests/*.cjs"
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) "work\browsers"
.\frontend\node_modules\.bin\playwright.cmd install ffmpeg
.\tests\run.ps1 journey
.\tests\run.ps1 matrix
~~~

Run in that order. The matrix uses the landing capture as a non-food upload fixture. The harness uses disposable local SQLite and a random coordinator password. Test results go to evidence. Browser tests use fake devices and a synthetic pattern. Chrome checked capture, retake, preview, track release, real JPEG processing, NGO review, volunteer route and delivery. Edge tested touch, account creation, sign-in and refresh, separate demo isolation, denial, absent or busy device, upload fallback, reload and authenticated image display. Local coordinator approval, suspension, reactivation and an approved NGO sign-in passed. Local iframe testing used controlled HTTPS test hosts and actual Flask responses.

Chrome shutter center hit tests passed at 320, 360, 390, 768, 1024, 1440, 1920, 844 landscape and 1366 widths. Edge checked document overflow across all seven requested widths. Axe reported zero selected WCAG tag violations on local landing, registration, donation form, camera, listing and coordinator views, plus public landing, form and listing. This is partial automated coverage.

Public verification ran independently against HTTPS with fresh contexts. Anonymous /api/users returned 401. The demo journey created an offer with HTTP 201 and retrieved its protected photo. Delivery and role switches persisted. Edge confirmed an isolated second workspace and reload. Registration testing left one synthetic example.invalid donor without real donations. No production admin account was created. The first public virtual camera disconnected. A clean run with explicit browser camera permission passed. No physical camera, Android Chrome, iOS Safari, multiple physical lenses or human screen-reader test was performed.

For a read-only public lab run, install web-vitals@6.2.3 with npm install --prefix work, set QA_URL to the approved live origin and run node tests/perf.cjs. Leave QA_URL unset for local browser tests. Running the other scripts directly against a public service writes synthetic data.
