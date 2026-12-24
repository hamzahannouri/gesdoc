# GesDoc — branche `hostinger` (version compilée)

Cette branche n'est **pas** du code source : c'est une version prête à déployer de `main`,
générée automatiquement (assets compilés dans `public/build`, `vendor/` sans paquets de dev).
Ne pas la modifier à la main : elle est régénérée depuis `main` par `.github/workflows/build-hostinger.yml` après chaque passage réussi des tests. Voir `BUILD_INFO.txt` pour le commit source.

## Ce qui est nécessaire

| Besoin                                                   | Hébergement mutualisé Hostinger     |
| -------------------------------------------------------- | ----------------------------------- |
| PHP 8.3+ avec `pdo_mysql`, `intl`, `gd`, `zip`, `bcmath` | hPanel > Avancé > Configuration PHP |
| Base **MySQL / MariaDB**                                 | hPanel > Bases de données           |
| Accès SSH (pour `php artisan`)                           | Plans Premium / Business            |
| Tâche planifiée (rappels, mesure du volume)              | hPanel > Avancé > Tâches Cron       |

> **Données de démonstration uniquement.** Sur MySQL, l'isolation entre cabinets repose
> seulement sur l'application : la sécurité par ligne (RLS) de PostgreSQL n'existe pas,
> ni la protection « ajout seul » du journal d'audit en base. Pour de vrais patients
> (loi 09-08), il faut PostgreSQL sur un serveur hébergé au Maroc.

## Mise en place (une seule fois)

1. Hostinger > Git : branche `hostinger`, dossier `public_html`.
2. Gestionnaire de fichiers : copier `.env.hostinger.example` en `.env` et le remplir
   (base MySQL, e-mail, `APP_URL`).
3. En SSH, dans `public_html` :
    ```
    php artisan key:generate        # une seule fois ; garder une copie de APP_KEY
    php artisan migrate --force
    php artisan config:cache && php artisan route:cache && php artisan view:cache
    php artisan gesdoc:platform-admin votre@email.ma   # compte super-admin, lien par e-mail
    ```
    Pour une démo : `php artisan db:seed --force` crée le cabinet et les comptes de démonstration
    (mot de passe : `GESDOC_DEMO_PASSWORD`, sinon affiché une seule fois). Sur une base
    déjà chargée : `php artisan gesdoc:demo-passwords`. Ne jamais lancer le seed sur une base qui contient de vrais patients.
4. Tâche cron, chaque minute : `cd ~/domains/VOTRE-DOMAINE/public_html && php artisan schedule:run`
5. Sauvegarder `.env` (APP_KEY) et la base de données.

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
