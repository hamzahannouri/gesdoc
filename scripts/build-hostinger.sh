#!/usr/bin/env bash
# Assemble the ready-to-deploy Hostinger version (branch hostinger-build) into $1.
# Run from the repository root after: npm ci && npm run build && composer install --no-dev --optimize-autoloader
# Only runtime files are copied: no tests, no front-end sources, no .env, no secrets.
set -euo pipefail

OUT="${1:?usage: scripts/build-hostinger.sh <output-dir>}"
SRC="$(pwd)"
[ -f "$SRC/public/build/manifest.json" ] || { echo "public/build missing: run npm run build first" >&2; exit 1; }
[ -d "$SRC/vendor" ] || { echo "vendor missing: run composer install --no-dev first" >&2; exit 1; }
if [ -d "$SRC/vendor/phpunit" ]; then echo "vendor contains dev packages: run composer install --no-dev" >&2; exit 1; fi

mkdir -p "$OUT"
# Empty the output but keep its .git (it is a checkout of hostinger-build).
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +

cp -a app bootstrap config database lang public routes vendor artisan composer.json composer.lock "$OUT/"
mkdir -p "$OUT/resources" && cp -a resources/views "$OUT/resources/"
rm -f "$OUT/public/hot" "$OUT/public/storage" "$OUT"/bootstrap/cache/config.php "$OUT"/bootstrap/cache/routes-*.php "$OUT"/bootstrap/cache/events.php
find "$OUT/vendor" -name .git -type d -prune -exec rm -rf {} +

for d in storage/app/private storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs; do
    mkdir -p "$OUT/$d"
    printf '*\n!.gitignore\n' > "$OUT/$d/.gitignore"
done

cp deploy/hostinger/htaccess "$OUT/.htaccess"
cp deploy/hostinger/gitignore "$OUT/.gitignore"
cp deploy/hostinger/env.example "$OUT/.env.hostinger.example"
cp deploy/hostinger/README.md "$OUT/README-HOSTINGER.md"
{
    echo "source: $(git -C "$SRC" rev-parse HEAD)"
    echo "built: $(date -u +%Y-%m-%dT%H:%MZ)"
} > "$OUT/BUILD_INFO.txt"

echo "Hostinger build ready in $OUT"
