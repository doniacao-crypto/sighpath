# Deploy the browser version of SightPath to Vercel.
#
# The web/ directory is the whole application: no environment variables, no server, no
# database. The first run asks for a Vercel login; after that the deploy is one command.

$ErrorActionPreference = "Stop"

$web = Join-Path (Split-Path -Parent $PSScriptRoot) "web"
Set-Location $web

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
    Write-Error "The Vercel CLI is not installed. Run: npm i -g vercel"
}

vercel whoami *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "No Vercel credentials found - opening the login."
    vercel login
}

vercel --prod --yes --name sightpath
