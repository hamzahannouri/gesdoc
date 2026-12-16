# Choix faits pour le lot 1

Ces choix ont été pris par défaut pendant le développement, là où le cahier des charges laissait la question ouverte. Chacun peut être changé.

## Technique

- **Tests** : PHPUnit plutôt que Pest, déjà fourni par le kit de départ Laravel.
- **Temps réel** : la salle d'attente et l'agenda se rafraîchissent toutes les 3 secondes (polling). Laravel Reverb (WebSocket) pourra le remplacer au lot 2 sans changer les écrans.
- **Agenda** : FullCalendar v6 (licence MIT, vues jour, semaine et mois). Les heures saisies sont lues dans le fuseau du cabinet puis stockées en UTC.
- **Isolation par cabinet** : double barrière. Côté code, un scope global refuse toute lecture ou écriture hors du cabinet courant. Côté base, la sécurité au niveau des lignes (RLS) de PostgreSQL filtre aussi les requêtes SQL brutes. Le rôle de l'application ne doit pas être super-utilisateur.
- **Rendu côté serveur (SSR)** : désactivé par défaut (`INERTIA_SSR_ENABLED=false`). Il fonctionne, mais n'apporte rien à une application derrière une connexion.
- **Impressions** : HTML conçu pour l'impression (A4, A5 pour les ordonnances). Le PDF via Gotenberg est optionnel.
- **Courbes** : petit composant maison (sparkline SVG) plutôt qu'une bibliothèque de graphiques.

## Comptes et sécurité

- **2FA** : disponible pour tous. Obligatoire pour les médecins et l'admin seulement si `GESDOC_ENFORCE_2FA=true`. Désactivée pour la démo.
- **Pas d'inscription publique** : les comptes sont créés par le titulaire (invitation par lien de réinitialisation du mot de passe).
- **Pas de vérification d'email** ni de suppression de compte par l'utilisateur lui-même (un membre est désactivé par le titulaire, ses traces restent dans l'audit).
- **Emails** : envoyés dans le journal (`MAIL_MAILER=log`) tant qu'aucun serveur SMTP n'est configuré.
- **Journal d'audit** : chaque entrée contient l'empreinte SHA-256 de la précédente, et la base refuse toute modification ou suppression.

## Droits

- **Assistante** : agenda, salle d'attente, fiche administrative, caisse. Pas d'accès au dossier médical, sauf accès clinique temporaire donné par le titulaire avec une date de fin.
- **Collaborateur** : dossier médical et consultations, ne voit que sa propre facturation, pas de caisse ni de modification des paramètres.
- **Admin** : paramètres du cabinet, pas d'accès au dossier médical.
- **Titulaire** : tout, y compris l'équipe et l'export des données.

## Données médicales

- **Médicaments** : liste de démonstration de 25 molécules sans prix. La liste officielle s'importe avec `php artisan gesdoc:import-medications fichier.csv` (CSV séparé par `;` ou `,`, UTF-8 ou Windows-1252, colonnes reconnues : CODE, NOM, DCI1, DOSAGE1, UNITE_DOSAGE1, FORME, PRESENTATION, PPV, TAUX_REMBOURSEMENT, PRINCEPS_GENERIQUE). Aucune liste n'est téléchargée ni livrée avec le code : le fichier vient de la source officielle choisie par l'exploitant. Relancer l'import met à jour les médicaments déjà présents (par code, sinon par nom, dosage, forme et présentation). Option `--dry-run` pour compter sans écrire.
- **Antécédents** : supprimer un antécédent le désactive (il reste dans l'historique).
- **Ordonnance imprimée** : elle est verrouillée. Une correction passe par une nouvelle ordonnance.
- **Consultation clôturée** : elle ne se modifie plus, on ajoute un avenant daté.

## Facturation

- **Montants** en centimes de dirham, pour éviter les erreurs d'arrondi.
- **Numérotation** par cabinet et par année : NH (factures), AV (avoirs), ORD (ordonnances), DOC (certificats). Exemple : NH-2026-000001.
- **Annuler une facture** crée un avoir et libère les actes, qui peuvent être refacturés.
- **Remise** plafonnée par un paramètre du cabinet.
- **Caisse** : un paiement en espèces exige une caisse ouverte. Un écart à la clôture doit être justifié.

## Mode hors ligne

- Activé membre par membre par le titulaire (`offline_allowed`).
- La copie (rendez-vous d'aujourd'hui et de demain, fiches des patients concernés, et selon les droits : allergies, traitements, dernière consultation) est chiffrée dans le navigateur avec une clé tirée d'un code PIN (PBKDF2, 210 000 itérations, AES-GCM).
- Après 5 codes faux, la copie est effacée.
- Aucune donnée médicale n'est mise en cache par le service worker.

## Repoussé à plus tard

- Contrôle des interactions médicamenteuses.
- Translittération des noms de patients en arabe.

## Ajouts après le lot 1

- **QR code de vérification** sur les ordonnances et certificats. Il mène à une page publique `/verifier/{jeton}` (jeton aléatoire de 32 caractères, 30 requêtes par minute) qui montre le type, le numéro, la date, le médecin, le cabinet, les initiales et l'année de naissance du patient, et si le document est valide ou annulé. Elle ne montre aucun contenu médical et n'est pas indexée.
- **Dépenses** : réservées au titulaire et à l'administrateur. Résultat du mois = paiements encaissés dans le mois moins dépenses saisies, avant impôts. Export CSV (séparateur `;`, compatible Excel) des recettes et dépenses pour le comptable.
- **Écrans en arabe** : les écrans de sécurité (2FA, mot de passe, apparence) sont traduits.
- **Dépôt Git** : la version Laravel + React est sur `main`. L'ancienne version Next.js est gardée telle quelle sur la branche `archive/nextjs`.

## À valider avec l'assistante

Les points de la section 11.1 du cahier des charges : spécialité, accès de l'assistante au dossier médical, paiements et AMO, modèles de documents, signature scannée, actes et analyses, prix.

## Plateforme SaaS (16 décembre 2026)

- **Administrateur de la plateforme** : compte à part (`is_super_admin`), sans aucun cabinet. Ses requêtes verrouillent la base sur un cabinet inexistant (RLS `app.cabinet_id = 0`, et le scope Eloquent ne renvoie aucune ligne). Il voit les cabinets, les abonnements, les comptes du personnel et des totaux de volume, jamais de patient. Pas de « se connecter en tant que ».
- **Volume des données** : `pg_column_size` des lignes de chaque cabinet + taille des fichiers sous `storage/app/*/cabinets/{id}`. Seuls des totaux sont enregistrés (table `cabinet_usages`).
- **Plans par défaut** (prix à confirmer) : Essentiel 300 MAD/mois, 2 comptes ; Cabinet 500 MAD/mois, 5 comptes, dépenses et hors ligne ; Clinique 1 200 MAD/mois, comptes illimités. Annuel = 10 mois.
- **Limite de comptes** : compte les membres actifs. Passer à un plus petit plan ne désactive personne, le cabinet ne peut juste plus en ajouter.
- **Impayé** : 7 jours de grâce, puis consultation seule. Rien n'est supprimé, l'export reste ouvert.
- **Paiements** : saisis à la main (virement, espèces, chèque, carte). Paiement en ligne plus tard.
- **Modules** : toujours inclus (agenda, patients, consultations, ordonnances, facturation) + modules du plan + modules du métier + modules ajoutés au cabinet. Les modules de spécialité (schéma dentaire, croissance, grossesse, séances, photos) sont annoncés « bientôt ». Un cabinet sans abonnement (créé à la main) garde tous les modules.
- **Cabinets existants** à la migration : plan Clinique, annuel, payé un an, pour ne rien changer pour eux.
- **Google** : connexion seulement pour une adresse déjà invitée et vérifiée par Google ; la 2FA s'applique ensuite.

## Phase 2 : identité visuelle et page de connexion par cabinet

- Chaque cabinet a une adresse de connexion `/c/{slug}` (slug créé depuis le nom, modifiable par le titulaire dans Paramètres > Cabinet). Se connecter depuis cette page ouvre ce cabinet si l'utilisateur en est membre ; la déconnexion ramène à cette page.
- Logo (1 Mo max.) et fond d'écran (4 Mo max.) en PNG, JPG ou WebP. Le SVG est refusé (il peut contenir du script).
- Les images sont stockées dans `storage/app/private/cabinets/{id}/branding/` (comptées dans le volume du cabinet) et servies par `/c/{slug}/logo` et `/c/{slug}/fond`. Elles sont publiques : elles s'affichent avant la connexion. Ce ne sont pas des données personnelles.
- La couleur principale colore la page de connexion et le filet des documents imprimés ; le logo apparaît dans le menu et en tête des documents.
