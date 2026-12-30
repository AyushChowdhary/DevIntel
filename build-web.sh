#!/bin/sh
set -eu
cd "$(dirname "$0")/frontend"
node --test workspace.test.js studio.test.js
VITE_DEVINTEL_API=true npm run build -- --outDir ../backend/web --emptyOutDir
