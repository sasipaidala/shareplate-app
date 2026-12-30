# Same-origin API

Paths below use /api. Send JSON unless specified. Supply Authorization with Bearer and the issued token for authenticated operations. Timestamps are Unix seconds. Errors use an error string. Typical responses include 400 validation, 401 invalid session, 403 forbidden, 404 inaccessible, 409 conflict, 413 too large, 429 throttled and 503 unavailable.

|Method and path|Access and input|
|---|---|
|GET /health|Public read against sp_users|
|POST /auth/register|name, email, area, password of 12–128 characters and role donor, receiver or volunteer. Returns token and user|
|POST /auth/login|email and password. Returns token and user|
|GET /auth/me, POST /logout|Current session profile or revocation|
|POST /auth/reset-password|Single-use code and password. Ends other sessions|
|POST /demo, POST /demo/switch|Create demo, then pass role with demo authorization|
|GET /users, PUT /users/{id}|Coordinator only. action approve, suspend or resume|
|GET /donations|Role and workspace scoped newest 200|
|GET /donations/{id}/photo|Authorized JPEG|
|POST /donations|Donor multipart food, area, pickup, allergens, servings 1–1000, prepared, deadline, storage, sealed=yes, client retry key, photo|
|PUT /donations/{id}|action edit with pickup or cancel while available, claim with reviewed=true, assign, collect, deliver or coordinator remove|

A claim reserves the offer for one NGO. That NGO can collect directly before assignment. Once assigned only the assigned volunteer records pickup and delivery. Completed and cancelled records cannot be reclaimed. Reuse a client key only to retry the same batch.
