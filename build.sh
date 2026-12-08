#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist/vendor/pdfjs
cp index.html manifest.webmanifest sw.js icon-192.png icon-512.png sample.pdf .nojekyll dist/
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
(cd "$tmp" && npm pack pdfjs-dist@6.5.438 --ignore-scripts --silent >/dev/null && tar -xzf pdfjs-dist-6.5.438.tgz)
for name in build cmaps standard_fonts wasm iccs image_decoders LICENSE; do
  if [ -e "$tmp/package/$name" ]; then cp -R "$tmp/package/$name" dist/vendor/pdfjs/; fi
done
test -s dist/vendor/pdfjs/build/pdf.mjs
test -s dist/vendor/pdfjs/build/pdf.worker.mjs
test -d dist/vendor/pdfjs/cmaps
test -d dist/vendor/pdfjs/standard_fonts
test -d dist/vendor/pdfjs/wasm
echo 'Build complete: dist/'
