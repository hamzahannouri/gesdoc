#!/bin/sh
# Prepares the app before php-fpm (or the queue worker) starts.
set -e
cd /var/www/html

# The encryption key protects the clinical notes stored in the database.
# Generated once, then kept in the "storage" volume. BACK IT UP: without it the notes cannot be read.
if [ -z "$APP_KEY" ]; then
    # The queue worker waits for the app container to create the key.
    if [ "$1" != "php-fpm" ]; then
        i=0
        while [ ! -f storage/app/.app_key ] && [ $i -lt 60 ]; do i=$((i+1)); sleep 2; done
    fi
    if [ ! -f storage/app/.app_key ]; then
        mkdir -p storage/app
        php -r 'echo "base64:".base64_encode(random_bytes(32));' > storage/app/.app_key
        echo "GesDoc: new APP_KEY created in storage/app/.app_key (keep a copy in a safe place)."
    fi
    APP_KEY="$(cat storage/app/.app_key)"
    export APP_KEY
fi

mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs
chown -R www-data:www-data storage bootstrap/cache

if [ "$1" = "php-fpm" ]; then
    echo "GesDoc: waiting for PostgreSQL..."
    i=0
    until php -r 'try { new PDO("pgsql:host=".getenv("DB_HOST").";port=".getenv("DB_PORT").";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); } catch (Exception $e) { exit(1); }'; do
        i=$((i+1)); [ $i -gt 60 ] && { echo "PostgreSQL unreachable"; exit 1; }
        sleep 2
    done

    php artisan migrate --force
    if [ "$GESDOC_SEED_DEMO" = "true" ] && [ "$(php artisan tinker --execute='echo \App\Models\Cabinet::count();' 2>/dev/null | tail -1)" = "0" ]; then
        php artisan db:seed --force
        echo "GesDoc: demo data loaded (accounts in README.md)."
    fi
    php artisan config:cache
    php artisan route:cache
    php artisan view:cache
fi

exec "$@"
