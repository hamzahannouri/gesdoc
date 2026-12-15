#!/bin/bash
# Mise en ligne de GesDoc sur gesdoc.hannouri.com (Hostinger mutualise, MySQL).
# Recupere la branche hostinger-dist (code + front builde par GitHub Actions), puis
# migrations, donnees de demo (base vide uniquement), dossier du site et caches.
# Peut etre relance sans risque :  bash ~/gesdoc_app/scripts/deploy-hostinger.sh
set -euo pipefail

main() {
  local A="$HOME/gesdoc_app"
  local P="$HOME/domains/gesdoc.hannouri.com/public_html"
  cd "$A"

  echo "== recuperation depuis GitHub (hostinger-dist)"
  git fetch -q origin hostinger-dist
  git reset -q --hard origin/hostinger-dist
  git log -1 --format='   %h %s (%cr)'

  if grep -q '^DB_PASSWORD=A_REMPLIR' .env; then
    echo "ERREUR : le mot de passe MySQL n'est pas encore dans $A/.env (DB_PASSWORD=A_REMPLIR)."
    exit 1
  fi

  echo "== dependances PHP"
  composer install --no-dev --optimize-autoloader --no-interaction --no-progress 2>&1 | tail -2

  mkdir -p storage/app/public storage/framework/{cache,sessions,views} storage/logs bootstrap/cache

  echo "== migrations"
  php artisan migrate --force

  if [ "$(php artisan tinker --execute='echo \App\Models\User::count();' | tail -1)" = "0" ]; then
    echo "== donnees de demo (base vide)"
    php artisan db:seed --force
  else
    echo "== donnees de demo : base deja remplie, rien n'est recharge"
  fi

  echo "== dossier du site"
  mkdir -p "$P"
  if [ ! -f "$P/index.php" ] && [ -n "$(ls -A "$P")" ]; then
    echo "ERREUR : $P contient deja autre chose, rien n'est ecrase :"; ls -A "$P"; exit 1
  fi
  for f in .htaccess favicon.ico favicon.svg apple-touch-icon.png manifest.webmanifest offline.js robots.txt sw.js; do
    if [ -e "public/$f" ]; then cp "public/$f" "$P/"; fi
  done
  [ -L "$P/build" ] || ln -s "$A/public/build" "$P/build"
  [ -L "$P/storage" ] || ln -s "$A/storage/app/public" "$P/storage"
  sed "s#/\.\./#/../../../gesdoc_app/#g" public/index.php > "$P/index.php"

  echo "== caches"
  php artisan optimize:clear >/dev/null
  php artisan optimize

  echo "== deploiement termine : https://gesdoc.hannouri.com"
}

main "$@"
