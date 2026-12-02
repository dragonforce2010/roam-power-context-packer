#!/bin/sh
# Roam Depot runs this file to build extension.js from source.
set -eu
cd "$(dirname "$0")"
npm ci
npm run build
