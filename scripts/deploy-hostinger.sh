#!/bin/bash
# Mise en ligne de GesDoc sur gesdoc.hannouri.com (Hostinger mutualise, MySQL).
# Recupere la branche hostinger-dist (code + front builde par GitHub Actions), puis
# migrations, donnees de demo (base vide uniquement), dossier du site et caches.
# Peut etre relance sans risque :  bash ~/gesdoc_app/scripts/deploy-hostinger.sh
# Tache cron hPanel (toutes les 5 min) :
#   bash ~/gesdoc_app/scripts/deploy-hostinger.sh --auto >> ~/gesdoc_app/storage/logs/deploy.log 2>&1
set -euo pipefail

main() {
  local A="$HOME/gesdoc_app"
  local P="$HOME/domains/gesdoc.hannouri.com/public_html"
  cd "$A"

  git fetch -q origin hostinger-dist
  # --auto (tache cron) : ne rien faire tant qu'aucun nouveau build n'est arrive.
  # Le marqueur .deployed-sha n'est ecrit qu'en fin de deploiement reussi : un echec est retente.
  if [ "${1:-}" = "--auto" ] && [ "$(cat .deployed-sha 2>/dev/null || true)" = "$(git rev-parse origin/hostinger-dist)" ]; then
    exit 0
  fi
  echo "== $(date '+%F %T') recuperation depuis GitHub (hostinger-dist)"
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
  for f in .htaccess favicon.ico favicon.svg apple-touch-icon.png icon-192.png icon-512.png icon-512-maskable.png manifest.webmanifest offline.js robots.txt sw.js; do
    if [ -e "public/$f" ]; then cp "public/$f" "$P/"; fi
  done
  [ -L "$P/build" ] || ln -s "$A/public/build" "$P/build"
  [ -L "$P/storage" ] || ln -s "$A/storage/app/public" "$P/storage"
  sed "s#/\.\./#/../../../gesdoc_app/#g" public/index.php > "$P/index.php"

  echo "== caches"
  php artisan optimize:clear >/dev/null
  php artisan optimize

  git rev-parse HEAD > .deployed-sha
  echo "== deploiement termine : https://gesdoc.hannouri.com"
}

main "$@"
