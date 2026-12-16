# GesDoc — branche `hostinger` (version compilée)

Cette branche n'est **pas** du code source : c'est une version prête à déployer de `main`,
générée automatiquement (assets compilés dans `public/build`, `vendor/` sans paquets de dev).
Ne pas la modifier à la main : elle est régénérée depuis `main` par `.github/workflows/build-hostinger.yml` après chaque passage réussi des tests. Voir `BUILD_INFO.txt` pour le commit source.

## Ce qui est nécessaire

| Besoin                                                   | Hébergement mutualisé Hostinger                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| PHP 8.3+ avec `pdo_pgsql`, `intl`, `gd`, `zip`, `bcmath` | À vérifier dans hPanel > Avancé > Configuration PHP                      |
| **PostgreSQL 16**                                        | **Non fourni** (MySQL seulement) : il faut un serveur PostgreSQL externe |
| Accès SSH (pour `php artisan`)                           | Plans Premium / Business                                                 |
| Tâche planifiée (mesure du volume par cabinet)           | hPanel > Avancé > Tâches Cron                                            |

GesDoc ne fonctionne pas avec MySQL : l'isolation entre cabinets repose sur la sécurité
par ligne (RLS) de PostgreSQL, et la recherche patients utilise ses extensions.

## Mise en place (une seule fois)

1. Hostinger > Git : branche `hostinger`, dossier `public_html`.
2. Gestionnaire de fichiers : copier `.env.hostinger.example` en `.env` et le remplir
   (base PostgreSQL, e-mail, `APP_URL`).
3. En SSH, dans `public_html` :
    ```
    php artisan key:generate        # une seule fois ; garder une copie de APP_KEY
    php artisan migrate --force
    php artisan config:cache && php artisan route:cache && php artisan view:cache
    php artisan gesdoc:platform-admin votre@email.ma   # compte super-admin, lien par e-mail
    ```
    Ne jamais lancer `php artisan db:seed` en production (comptes de démonstration).
4. Tâche cron, chaque minute : `cd ~/domains/VOTRE-DOMAINE/public_html && php artisan schedule:run`
5. Sauvegarder `.env` (APP_KEY) et la base PostgreSQL.

Après chaque redéploiement : `php artisan migrate --force && php artisan optimize`.

## Sécurité

Le `.htaccess` à la racine envoie toutes les requêtes vers `public/` et bloque les fichiers
cachés (`.env`, `.git`). Seul `public/` est accessible depuis le web.

## Régénérer cette branche (développeurs)

Automatique à chaque push sur `main` (après les tests). À la main :

```
npm ci && composer install && npm run build && composer install --no-dev --optimize-autoloader
scripts/build-hostinger.sh /chemin/vers/checkout-de-hostinger-build
```
