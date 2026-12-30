# Live service and private administration

[Open SharePlate](https://shareplate-sasi.onrender.com/) · [Health](https://shareplate-sasi.onrender.com/api/health) · [Render service](https://dashboard.render.com/web/srv-dcpss7ec6qcc73cbnntg) · [Neon project](https://console.neon.tech/app/projects/still-thunder-27082453)

The Render Free web service in My Workspace uses the root Dockerfile, Singapore, branch improve/production-readiness and manual deploys. The initial runtime was 213164b. The subsequent browser integration starts at 54c1701. Use the live Render deployment record for the current revision. The frontend and API share one HTTPS host. The health route queries PostgreSQL. Render runs the build, creates missing tables and starts Gunicorn with PORT. PRODUCTION=1 rejects local SQLite. DATABASE_URL was supplied directly to the service using the dedicated Neon PostgreSQL project. Keep it secret. PORTFOLIO_ORIGIN is set to http://127.0.0.1:3000 for the owner-approved SASI Browser integration. No persistent uploads depend on the container disk.

The [Render Free service](https://render.com/docs/free) can sleep after 15 minutes without traffic. Workspace hours are shared. [Neon Free](https://neon.com/pricing) also has compute and storage limits. Watch both dashboards and keep billing disabled. Use a database snapshot or verified private backup before any future schema change. Roll back only to a compatible reviewed build with the same schema. The pre-improvement tag is for historical review only. Check the health response, then run a fresh private demo after each release.

## First coordinator

No production administrator was provisioned. Use a trusted private machine and the reviewed branch. Follow the root README through dependency installation. In Neon select the SharePlate project, its production database and Connect. Copy the TLS connection URI privately. In a private PowerShell session from the repository root run the following. The URI prompt hides input and the password prompt asks twice. Use a new coordinator address that has never registered. No password goes in shell history.

~~~powershell
Set-Location backend
$env:PRODUCTION = "1"
try {
  $env:DATABASE_URL = [System.Net.NetworkCredential]::new("", (Read-Host "Private Neon URI" -AsSecureString)).Password
  $address = Read-Host "New coordinator email"
  ..\.venv\Scripts\python -m flask --app app create-admin $address
} finally {
  Remove-Item Env:DATABASE_URL,Env:PRODUCTION -ErrorAction SilentlyContinue
  Set-Location ..
}
~~~

Clear the clipboard. Sign in privately on the live site. Verify organizations and volunteers independently before approving them. For recovery, use the same private session procedure with recovery-code instead of create-admin and the verified user's email. Deliver the single-use code privately. Do not put it in a ticket or public logs. Do not create a shared recruiter administrator.
