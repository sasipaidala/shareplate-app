param([ValidateSet('journey','matrix')][string]$File='journey')
$ErrorActionPreference='Stop'
if ($env:QA_URL) { throw 'Unset QA_URL to run local tests' }
New-Item -ItemType Directory -Force -Path work,evidence | Out-Null
$env:PLAYWRIGHT_BROWSERS_PATH=Join-Path (Get-Location) 'work\browsers'
$env:QA_PASSWORD=[guid]::NewGuid().ToString()
$server=Start-Process -FilePath .\.venv\Scripts\python.exe -ArgumentList 'tests/server.py' -WindowStyle Hidden -PassThru -RedirectStandardOutput work/server.log -RedirectStandardError work/server.err
try {
Start-Sleep -Seconds 3
if ($server.HasExited) {throw 'Test server did not start'}
node "tests/$File.cjs"
if ($LASTEXITCODE -ne 0) {throw 'Browser check failed'}
}finally{$env:QA_PASSWORD=$null;if(!$server.HasExited){Stop-Process -Id $server.Id}}
