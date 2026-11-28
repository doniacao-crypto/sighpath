#!/usr/bin/env bash
# Deploy the browser version of SightPath to Vercel.
#
# The web/ directory is the whole application: no environment variables, no server, no
# database. The first run asks for a Vercel login; after that the deploy is one command.
set -euo pipefail

cd "$(dirname "$0")/../web"

if ! command -v vercel >/dev/null 2>&1; then
  echo "The Vercel CLI is not installed. Run: npm i -g vercel" >&2
  exit 1
fi

if ! vercel whoami >/dev/null 2>&1; then
  echo "No Vercel credentials found - opening the login." >&2
  vercel login
fi

vercel --prod --yes --name sightpath
