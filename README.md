# GesDoc : gestion de cabinet médical (MVP, lot 1)

Application web SaaS pour les cabinets médicaux au Maroc, en français et en arabe.
Construite d'après le « Cahier des charges GesDoc » (v2, 14 décembre 2026).

Stack : Laravel 13, React 19 + TypeScript via Inertia, Tailwind 4, PostgreSQL 16, Redis, Docker Compose.

## Ce que contient le lot 1

- **Agenda** multi-médecins (jour, semaine, mois), types de rendez-vous, horaires et absences, détection des chevauchements, impression du planning.
- **Salle d'attente** en temps réel (rafraîchie toutes les 3 s) : arrivé, en consultation, terminé, absent.
- **Dossier patient** : identité, tuteur pour les mineurs, antécédents, allergies, traitements, courbes de constantes et de résultats biologiques, historique.
- **Consultation** : motif, examen, constantes, diagnostic, actes réalisés, avenants après clôture.
- **Ordonnances** (modèles, recherche de médicaments), **demandes d'examens**, **certificats** (modèles FR et AR), impression.
- **Vérification** : QR code sur les ordonnances et certificats, vérifiable en ligne sans compte.
- **Dépenses** du cabinet, résultat du mois et export CSV pour le comptable.
- **Facturation et caisse** : actes avec fourchettes de prix, remises plafonnées, paiements mixtes, ouverture et clôture de caisse avec écart justifié, avoirs, numérotation par cabinet et par année.
- **Utilisateurs et paramètres** : rôles (titulaire, collaborateur, assistante, admin), matrice de droits, accès clinique temporaire pour l'assistante, invitations.
- **Sécurité** : isolation stricte par cabinet (code + sécurité au niveau des lignes PostgreSQL), journal d'audit chaîné et non modifiable, notes cliniques chiffrées, 2FA disponible.
- **Rappels** (lot 2) : la veille et 2 heures avant, par SMS, WhatsApp ou e-mail, avec un lien pour confirmer ou annuler, modèles FR/AR, crédits SMS, rappels de suivi. Aucun fournisseur d'envoi n'est branché : les messages sont écrits dans le journal (`storage/logs`).
- **Documents et résultats d'analyses** (lot 2) : PDF et photos chiffrés dans le dossier, classés par type et par date, visionneuse avec zoom et liens signés de 5 minutes, antivirus ClamAV en option, saisie des résultats biologiques avec conversion d'unités, courbes avec valeurs normales et objectifs du patient, derniers résultats clés dans la fiche et la consultation.
- **Statistiques** (lot 2) : activité par période, par médecin et par acte, nouveaux patients, taux d'absence, recette par mode de paiement, diagnostics fréquents et patientèle par âge et par sexe, export Excel et PDF.
- **AMO et tiers payant** (lot 2) : organismes, conventions, part organisme et suivi des remboursements, feuille de soins, accords préalables.
- **SaaS** (lot 2) : inscription en ligne avec 14 jours d'essai Pro, assistant de démarrage (identité, horaires, tarifs, import Excel ou CSV des patients), formules Essentiel, Pro et Groupe, quotas d'utilisateurs, de stockage et de SMS, factures GesDoc avec TVA, paiement par virement confirmé dans la console (aucun prestataire de carte branché), lecture seule puis suspension en cas d'impayé, console GesDoc (comptes, revenu mensuel, annonces, formules et codes promo).
- **Interface FR/AR** avec affichage de droite à gauche en arabe.
- **Mode hors ligne** en lecture seule : copie chiffrée par code PIN des rendez-vous d'aujourd'hui et de demain et des fiches essentielles, ouverte sur /hors-ligne quand le réseau tombe.

## Lancer avec Docker (recommandé)

Il faut Docker et Docker Compose v2.

```bash
cp .env.docker.example .env.docker
# Change DB_PASSWORD dans .env.docker, puis lance avec le même mot de passe :
GESDOC_DB_PASSWORD=ton-mot-de-passe docker compose up -d --build
```

Ouvre ensuite http://localhost:8080.

Au premier démarrage :

- la base est créée avec un rôle PostgreSQL **non super-utilisateur** (sinon la sécurité au niveau des lignes ne s'applique pas) ;
- les migrations tournent ;
- le cabinet de démonstration est chargé si `GESDOC_SEED_DEMO=true` et que la base est vide ;
- une clé de chiffrement est créée dans le volume `storage` (`storage/app/.app_key`).

**Sauvegarde cette clé.** Les notes cliniques sont chiffrées avec : sans elle, elles deviennent illisibles. Pour la copier :

```bash
docker compose exec app cat storage/app/.app_key
```

Variables utiles : `GESDOC_HTTP_PORT` (port, 8080 par défaut), `POSTGRES_ADMIN_PASSWORD`.

Rendu PDF optionnel avec Gotenberg : `docker compose --profile pdf up -d`, puis `GOTENBERG_URL=http://gotenberg:3000` dans `.env.docker`. Sans lui, les documents s'impriment depuis le navigateur (HTML prévu pour l'impression A4/A5).

## Comptes de démonstration

Cabinet fictif « Cabinet Dr Alami » à Casablanca. Aucun mot de passe n'est écrit dans le code : définis `GESDOC_DEMO_PASSWORD` (12 caractères au moins) avant le chargement, sinon un mot de passe aléatoire est affiché une seule fois dans la console. Sur une base déjà chargée, `php artisan gesdoc:demo-passwords` le remplace (`--disable` pour désactiver ces comptes).

| Compte                 | Rôle                                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| dr.alami@gesdoc.test   | Médecin titulaire (tous les droits)                                                                                          |
| dr.bennani@gesdoc.test | Médecin collaborateur                                                                                                        |
| accueil@gesdoc.test    | Assistante (agenda, salle d'attente, caisse, pas de dossier médical)                                                         |
| admin@gesdoc.test      | Administrateur (paramètres, pas de dossier médical)                                                                          |
| plateforme@gesdoc.test | Administrateur de la plateforme : cabinets, abonnements, volume des données, **aucune donnée patient** (ouvre `/plateforme`) |

Les 8 patients et leurs données sont fictifs. Change ces mots de passe avant toute utilisation réelle, et mets `GESDOC_SEED_DEMO=false` en production.

## Plateforme SaaS (administrateur GesDoc)

L'administrateur de la plateforme gère les cabinets depuis `/plateforme` :

- **Cabinets** : création avec le **métier** (généraliste, dentiste, pédiatre…), le plan, l'essai et le compte du médecin titulaire. Le titulaire reçoit un e-mail pour choisir son mot de passe.
- **Abonnements** : plan, facturation mensuelle ou annuelle, statut (essai, actif, suspendu, résilié), date de fin de période, paiements reçus (chaque paiement prolonge d'une période).
- **Plans** (`/plateforme/plans`) : prix, nombre maximum de comptes actifs, stockage, modules inclus.
- **Volume des données** par cabinet (octets et nombres seulement), mesuré chaque nuit par `gesdoc:measure-usage` (service `scheduler` du docker-compose).
- **Mot de passe oublié** : bouton pour envoyer le lien de réinitialisation à l'adresse d'un compte. L'administrateur ne voit ni ne choisit jamais le mot de passe.

Ce qu'il **ne peut pas** faire : ouvrir un écran de cabinet, lire un patient, une consultation ou une facture de patient. Ses requêtes sont bloquées par le code et par la sécurité au niveau des lignes de PostgreSQL. Un compte de plateforme ne peut pas être membre d'un cabinet.

Créer le premier administrateur en production (il reçoit le lien pour choisir son mot de passe ; la double authentification lui est imposée) :

```bash
docker compose exec app php artisan gesdoc:platform-admin vous@exemple.ma
```

Accès selon l'abonnement : période payée ou essai = accès complet ; période échue = encore `GESDOC_GRACE_DAYS` jours (7 par défaut) d'accès complet avec un bandeau ; ensuite consultation seule ; « suspendu » = seul l'export des données reste ouvert. Le cabinet peut toujours exporter ses données.

**Connexion avec Google** (optionnelle) : renseigner `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` (URI de redirection : `https://votre-domaine/auth/google/callback`). Elle ne crée jamais de compte : l'adresse Google doit déjà être invitée. La double authentification s'applique ensuite.

Les e-mails (invitations, mots de passe) partent seulement si un serveur SMTP est configuré (`MAIL_MAILER=smtp`, `MAIL_HOST`…). Avec `MAIL_MAILER=log` ils sont écrits dans `storage/logs`.

## Lancer sans Docker (développement)

Il faut PHP 8.3+ (extensions pdo_pgsql, intl, zip, bcmath, redis), Composer, Node 22, PostgreSQL 16 et Redis.

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
# Crée un rôle PostgreSQL gesdoc NON super-utilisateur, propriétaire de la base gesdoc.
php artisan migrate --seed
npm run build
php artisan serve
```

Pour le développement avec rechargement : `npm run dev` dans un second terminal.

## Importer la liste des médicaments

```bash
php artisan gesdoc:import-medications /chemin/liste.csv --dry-run   # compte sans écrire
php artisan gesdoc:import-medications /chemin/liste.csv
```

Avec Docker : `docker compose exec app php artisan gesdoc:import-medications /chemin/dans/le/conteneur.csv`. Les colonnes reconnues sont listées dans DECISIONS.md.

## Crédits SMS

Les rappels SMS consomment les crédits du cabinet. Pour en ajouter :

```bash
docker compose exec app php artisan gesdoc:sms-credits 1 500
```

## Abonnements (SaaS)

L'inscription en ligne est fermée par défaut. Pour l'ouvrir, et pour les coordonnées affichées sur les factures GesDoc :

```bash
GESDOC_SIGNUP_ENABLED=true
GESDOC_TRANSFER_HOLDER=...   GESDOC_TRANSFER_BANK=...   GESDOC_TRANSFER_RIB=...
GESDOC_SELLER_NAME=...       GESDOC_SELLER_ADDRESS=...  GESDOC_SELLER_ICE=...
```

La commande `gesdoc:subscriptions` (planifiée chaque nuit à 3 h 30) fait passer les cabinets en lecture seule, suspendus ou fermés selon leurs échéances, émet les factures de renouvellement et crédite les SMS du mois. Un compte devient super-administrateur avec `is_super_admin = true` ; la console est sur `/console`.

## Portail patient (lot 3, branche feature/lot3)

Chaque cabinet peut publier une page publique à l'adresse `/c/<adresse>` (Paramètres > Portail patient). Le patient y voit les horaires, prend rendez-vous en ligne et retrouve ses rendez-vous après un code SMS. Le portail est désactivé par défaut. Pour tester en local, active-le, renseigne les horaires d'un médecin et coche « Réservable en ligne » sur un type de rendez-vous. Avec le pilote SMS `log`, le code apparaît dans `storage/logs/laravel.log`.

## Stock (lot 3)

Le menu Stock suit les consommables et vaccins : entrées par lot avec date de péremption, sorties qui prennent d'abord les lots qui périment le plus tôt, inventaire et mise au rebut. Les alertes de seuil et de péremption apparaissent aussi sur le tableau de bord.

## Dictée vocale (lot 3)

Le bouton « Dicter » des notes de consultation est désactivé par défaut. Mets `GESDOC_DICTATION_DRIVER=server` avec `GESDOC_STT_URL` (serveur de transcription compatible OpenAI, par exemple Whisper auto-hébergé), ou `browser` pour la reconnaissance vocale du navigateur, puis coche l'option dans Paramètres > Cabinet. L'audio n'est jamais stocké.

## Antivirus des documents

Lancez ClamAV avec `docker compose --profile antivirus up -d`, puis mettez `GESDOC_CLAMAV_HOST=clamav` dans `.env`. Sans antivirus, les documents sont acceptés et marqués « non analysé ».

## Tests

Les tests tournent sur une base PostgreSQL `gesdoc_test` (même rôle non super-utilisateur) :

```bash
createdb -O gesdoc gesdoc_test
php artisan test
```

114 tests couvrent : dictée vocale (modes, droits, aucun audio gardé), portail patient (code SMS, créneaux, déplacement), stock (lots, péremption, inventaire), isolation entre cabinets (y compris en SQL brut), matrice de droits, accès clinique temporaire, agenda et chevauchements, parcours complet de caisse, avoirs, numérotation, chaîne d'audit, authentification et profil.

## Structure

- `app/Http/Controllers` : un contrôleur par module (Agenda, WaitingRoom, Patient, Consultation, Billing, Cash, Settings…)
- `app/Support` : cabinet courant, audit, numérotation
- `app/Models/Concerns/BelongsToCabinet.php` : isolation par cabinet
- `resources/js/pages` : écrans React
- `resources/views/print` : documents imprimables
- `lang/ar.json` : traductions arabes
- `public/offline.js`, `public/sw.js` : mode hors ligne
- `DECISIONS.md` : choix faits par défaut et points à valider
