$ErrorActionPreference = 'Stop'

node --version
if ($LASTEXITCODE -ne 0) { throw "node --version failed ($LASTEXITCODE)" }

npm --version
if ($LASTEXITCODE -ne 0) { throw "npm --version failed ($LASTEXITCODE)" }

npm run gate -- --phase install
if ($LASTEXITCODE -ne 0) { throw "canonical install gate failed ($LASTEXITCODE)" }

git diff --exit-code -- package-lock.json
if ($LASTEXITCODE -ne 0) { throw "portable lock changed ($LASTEXITCODE)" }
