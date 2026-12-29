# SharePlate audit before implementation

The historical owner reference and sasipaidala resolve to the same public repository ID 1231163833 with administrative access. The recovery tag shareplate-before-production identifies f7c6dca on main, with nine commits. The separate D drive archive has no Git metadata. It has a split React interface, SQLite, a signed-token Flask service and a separate Pillow/NumPy and optional Gemini module. The Flask routes do not import that module. Neither its database nor its environment was used. The other local exports lack a corresponding full repository. Work starts from canonical Git history in a separate workspace.

The tracked React 19, Vite 8 and Tailwind 3 application has a single large App.jsx with donor, receiver, driver, admin and OTP screens. Flask and Flask-CORS serve mutable lists and an OTP dictionary. There is no durable schema, migration or production auth service. The old nginx and Flask images are separate and the frontend addresses a fixed HTTP IP. No original API was contacted and no exposed credential was used. Baseline screenshots use the original build with local test identity and empty API responses. Remote imagery and outbound requests were blocked. Original listings and claims about impact are sample content.

|Priority|Area and file|Cause and consequence|Correction and check|
|---|---|---|---|
|Critical|backend/app.py|Public mail credential and unbounded OTP dictionary|Revoke externally, remove literals, expire single-use challenges and rate limit. Inspect tracked files|
|Critical|backend/app.py, frontend/src/App.jsx|Public account list, password checks in browser, preset accounts, arbitrary role and status updates|Server hashing, revocable sessions and per-role operations. Negative API and suspension tests|
|Critical|backend/app.py|Lists disappear across restarts, duplicate claims overwrite one another|Relational constraints, conditional updates and idempotency. Test reopen, races and ownership|
|High|App.jsx FoodUpload|Random visual penalty, client-supplied scores and unsupported safety claims|Server decode and quality measurements, contextual review and explicit limits. Check invalid and actual frames|
|High|App.jsx camera|Persistent transform creates containing block, hidden overflow clips video and actions. No preview review or reliable cleanup|Top-layer dialog and bounded preview. Hit-test shutter, retry and stop tracks|
|High|App.jsx, docker-compose.yml|Fixed insecure API host, unrestricted CORS, optimistic changes without rollback|One TLS origin and error-aware requests. Test failure, refresh and health|
|High|App.jsx|Unbounded base64 media, no validation, no independent permission errors|Image-only bounded re-encoding, protected photos and error states. Test bad inputs|
|High|frontend/package-lock.json|Original npm ci reported 15 advisories including two critical|Refresh compatible packages and rerun audit|
|Medium|Landing, About, dashboards in App.jsx|Unverified partner and impact claims, unrelated external mapping calls and clickable divs, no clear recovery|Use actual records, area search, semantic controls and real empty states. Axe and viewport checks|
|Medium|Dockerfiles, README|Development Flask launch, no durable storage plan or end-to-end checks|Serve one image with Gunicorn and PostgreSQL. Validate local build and require public acceptance before claiming deployment|

Chrome fake-camera measurements in before.json show the shutter center was unreachable at 1366×730, 390×844, 844×390 and 1024×480. At 1366 the bottom edge reached 803.5. The old build emitted 84.47 kB gzip JS and 7.33 kB gzip CSS. One isolated landing LCP sample was 780 ms. No live database existed to inspect or migrate. This is a source and functional review, not a penetration test.
