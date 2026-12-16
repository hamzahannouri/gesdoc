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

## Lot 2 : AMO et tiers payant (section 4.8)

- **Organismes** : une liste commune à tous les cabinets (CNSS, CNOPS, mutuelles, assurances), tenue par l'administrateur de la plateforme dans la console `/console/organismes`. La console exige la double authentification. La CNOPS reste dans la liste avec une note sur son passage à la CNSS (loi 54-23, confirmée seulement par la presse).
- **Patient** : le type de couverture choisit l'organisme par défaut ; choisir un organisme met le type à jour. « Aucune » efface l'organisme et le numéro.
- **Conventions** : chaque cabinet déclare dans Paramètres > Tiers payant les organismes avec qui il a une convention et la part payée par l'organisme. Sans convention active, le tiers payant n'est pas proposé à la caisse.
- **Tiers payant** : la part de l'organisme est calculée sur le total (arrondi au centime) et le patient ne peut payer que le reste. Le suivi se fait note par note : à envoyer, envoyée (référence du bordereau), payée (montant reçu), rejetée. Un rejet remet tout le montant à la charge du patient. Si l'organisme paie moins que prévu, l'écart est noté mais pas refacturé automatiquement.
- **Transmission** : sur papier pour l'instant. Aucun échange électronique avec la CNSS ou la CNOPS, faute d'interface publique.
- **Feuille de soins** : pré-remplie depuis la consultation (patient, organisme, actes avec cotation lettre clé + coefficient, ordonnances émises). Elle ne montre jamais le diagnostic ; le médecin le remplit à la main s'il le faut.
- **Accords préalables** : demandes suivies par statut (en attente, accordé, refusé, annulé). Une demande en attente sans nouvelles depuis 15 jours (réglable) est signalée « à relancer ».

## Lot 2 : rappels (section 4.9)

- **Quand** : la veille à partir de 10 h, et 2 heures avant (désactivable). Rien ne part avant 8 h ni après 20 h, heure du cabinet. Le rappel de 2 heures ne part pas si le RDV a été pris moins de 2 heures avant. La tâche `gesdoc:send-reminders` tourne toutes les 5 minutes et n'envoie jamais deux fois le même rappel.
- **À qui** : seulement aux patients qui ont donné leur accord (case dans la fiche patient), par SMS, WhatsApp ou e-mail selon leur choix, en français ou en arabe.
- **Contenu** : date, heure, nom du cabinet et lien. Jamais le motif, ni le nom du médecin. Les modèles FR/AR se modifient dans Paramètres > Rappels ; les rappels de RDV doivent contenir `{lien}`.
- **Lien** : `/r/{jeton}`, jeton aléatoire de 16 caractères propre au RDV (plus court qu'une URL signée, donc un seul SMS). La page montre la date, l'heure et le cabinet, et permet de confirmer ou d'annuler jusqu'à l'heure du RDV. L'annulation libère le créneau et reste dans l'historique du RDV.
- **Envoi réel** : aucun fournisseur n'est branché. Le pilote `log` écrit chaque message dans le journal de l'application. Brancher un fournisseur SMS marocain ou l'API WhatsApp Business officielle se fait en ajoutant une classe `Channel` (aucun compte n'a été ouvert). Le statut « délivré » attend les accusés de réception du futur fournisseur.
- **Crédits SMS** : chaque cabinet a un solde ; un SMS consomme 1 crédit par tranche de 160 caractères (70 en arabe). Sans crédit, le rappel est noté en échec avec la raison. Recharge pour l'instant par la commande `gesdoc:sms-credits {cabinet} {nombre}`, en attendant la console SaaS. WhatsApp et e-mail ne consomment pas de crédits.
- **Rappels de suivi** : le médecin ou l'assistante programme une date ; le patient reçoit une invitation à prendre RDV, sans le motif (le motif reste interne).

## Lot 2 : documents et résultats d'analyses (section 4.10)

- Les fichiers sont chiffrés par l'application (clé `APP_KEY`) avant d'être écrits sur le disque privé, avec leur empreinte SHA-256 vérifiée à chaque lecture. Ils ne sont jamais servis en direct : la visionneuse demande un lien signé valable 5 minutes, réservé à un membre connecté du cabinet qui a l'accès clinique.
- L'antivirus est ClamAV (`docker compose --profile antivirus`). Sans `GESDOC_CLAMAV_HOST`, le fichier est accepté et marqué « non analysé ». Si ClamAV est configuré mais injoignable, l'envoi est refusé plutôt qu'accepté sans contrôle.
- L'assistante peut ajouter des documents et saisir des résultats (DO-01, DO-05), mais elle ne les ouvre pas et ne voit pas les courbes, sauf si le médecin lui donne l'accès clinique temporaire. Seul un médecin retire un document ; le retrait est réversible (suppression douce).
- Quota de stockage : 2 Go par cabinet en attendant les formules du SaaS (section 4.13).
- Référentiel commun de 10 analyses (DO-05) avec unités de conversion (glycémie et cholestérol en g/L ou mmol/L, hémoglobine en g/dL ou g/L). Les valeurs normales sont des valeurs adultes indicatives, à vérifier par le médecin. Chaque cabinet peut ajouter ses propres analyses ; un code déjà présent dans le référentiel commun est refusé.
- La courbe utilise la valeur convertie dans l'unité de référence ; la valeur et l'unité saisies restent affichées (RG-DO-03). Une correction garde l'ancienne valeur, son auteur, la date et le motif (RG-DO-04).
- La visionneuse affiche les PDF, JPEG et PNG. Le HEIC (photos d'iPhone) est accepté mais proposé en téléchargement, car beaucoup de navigateurs ne l'affichent pas.
- DO-04 (visionneuse DICOM, priorité « Could ») est repoussé.

## Lot 2 : statistiques (section 4.11)

- Un « nouveau patient » est un patient dont la première consultation au cabinet tombe dans la période (et, avec le filtre, chez ce médecin). C'est plus utile que la date de création de la fiche, qui peut précéder la première venue.
- Le taux d'absence compte seulement les rendez-vous déjà passés et non annulés.
- La recette est ce qui a été encaissé dans la période (régularisations comprises), rattaché au médecin de la note d'honoraires. Le facturé et la part attendue des organismes sont donnés à côté.
- RG-ST-01 : l'assistante n'a pas de statistiques. Le collaborateur voit uniquement ses propres chiffres. L'administrateur voit l'activité et l'argent, sans les diagnostics. Les diagnostics et la répartition par âge et par sexe sont réservés aux médecins.
- Les diagnostics sont comptés par code CIM-10, car le diagnostic en texte libre est chiffré en base. Les consultations sans code sont signalées, pas devinées.
- Export Excel : un vrai fichier .xlsx écrit sans bibliothèque externe (5 onglets). Export PDF : une page imprimable, enregistrée en PDF depuis le navigateur, comme les autres impressions. Période limitée à deux ans.

## Lot 2 : SaaS, inscription et abonnements (section 4.13)

- **Inscription libre** : `/inscription` crée le cabinet, le compte du médecin titulaire et les catalogues de départ (types de RDV, actes, modèles). Elle est fermée par défaut (`GESDOC_SIGNUP_ENABLED=false`) tant que les conditions d'utilisation ne sont pas rédigées.
- **Essai** : 14 jours de la formule Pro, sans carte, avec 20 SMS offerts. Ensuite le cabinet passe en lecture seule, puis il est suspendu 30 jours plus tard.
- **Formules** : Essentiel 349 MAD et Pro 649 MAD par mois, Groupe sur devis, comme au cahier. Ces prix sont pris **hors taxes, avec 20 % de TVA en plus** : à confirmer. L'annuel vaut 10 mois. Prix, quotas et modules se changent dans la console (Offre et codes promo), sans toucher au code.
- **Changements** : une montée en gamme est immédiate et facturée au prorata des jours restants. Une descente, ou le passage de l'annuel au mensuel, attend la prochaine échéance. Le passage du mensuel à l'annuel démarre une nouvelle année et déduit les jours non utilisés.
- **Paiement** : aucun prestataire de paiement n'est branché. Le virement est déclaré par le cabinet puis confirmé dans la console. Le paiement par carte passe par une interface `PaymentGateway` ; un pilote factice existe pour le développement seulement (`GESDOC_CARD_DRIVER=fake`, refusé en production).
- **Coordonnées bancaires et vendeur** : le RIB, la raison sociale et l'ICE de l'éditeur sont des valeurs à remplir dans `.env` (`GESDOC_TRANSFER_*`, `GESDOC_SELLER_*`). Les factures GesDoc sont numérotées `GD-AAAA-000001`.
- **Retard et résiliation** : 15 jours de grâce après l'échéance, puis lecture seule. Une résiliation garde l'abonnement jusqu'à la fin de la période payée ; les données restent ensuite exportables 90 jours, puis le compte est fermé. **Rien n'est supprimé automatiquement** : la suppression définitive reste une décision manuelle, à cadrer avec la loi 09-08.
- **Lecture seule** : on peut tout consulter, imprimer et exporter, mais pas modifier. La page Abonnement, le profil et la déconnexion restent ouverts.
- **Modules** : sans la formule Pro, les rappels partent par e-mail seulement, et l'AMO (feuilles de soins, tiers payant) et les statistiques sont masqués. Les cabinets pilotes (sans formule) gardent tout, sans quota.
- **Console GesDoc** : réservée aux super-administrateurs. Elle montre les comptes, l'usage, le revenu mensuel récurrent, les virements à confirmer et les annonces, mais jamais les dossiers des patients.
- **Reprise des patients** : import Excel (.xlsx) ou CSV pendant le démarrage, avec choix des colonnes. Seules l'identité et les coordonnées sont reprises ; les doublons (même nom et date de naissance, ou même nom et téléphone) sont ignorés.

## Lot 3 : portail patient (section 4.14)

Le travail du lot 3 est sur la branche `feature/lot3`, partie de `feature/lot2`.

- **Désactivé par défaut** : le cabinet le publie dans Paramètres > Portail patient, choisit l'adresse de sa page (`/c/dr-alami`) et décide s'il ouvre la prise de rendez-vous en ligne. Les adresses techniques (admin, api, console...) sont réservées.
- **Page publique** : nom, spécialité, adresse, téléphone, message du cabinet, lien de plan d'accès et horaires. En français ou en arabe. Elle disparaît si le portail est coupé ou si le compte est suspendu ou fermé.
- **Prise de rendez-vous** : seulement pour les types de rendez-vous cochés « réservable en ligne », dans les créneaux libres des horaires des médecins, à partir d'un délai minimum (2 heures) et sur 30 jours (réglables). Le motif n'est jamais demandé, et la page ne montre aucune donnée médicale (RG-PP-01).
- **Code SMS** : le patient confirme son numéro avec un code à 6 chiffres, valable 10 minutes, 5 essais, 3 codes par numéro et par heure. Chaque code consomme un crédit SMS du cabinet. Le code est gardé haché, jamais en clair.
- **Fiche patient** : si un patient a le même téléphone, le même nom et le même prénom, le rendez-vous lui est rattaché. Sinon une fiche est créée avec l'identité minimale (nom, prénom, sexe, téléphone) et l'accord pour les données, et l'accord pour les rappels s'il l'a coché. L'assistante complète le reste à l'arrivée.
- **Mes rendez-vous** : après un code, le patient voit ses prochains rendez-vous (date, heure, médecin) et peut les annuler, ou les déplacer jusqu'à 24 heures avant (réglable).
- **Rappels après un déplacement** : un rappel appartient désormais à une date de rendez-vous. Quand un rendez-vous change d'heure, par le patient ou par le secrétariat, les rappels repartent pour la nouvelle date.
- **Formules** : le portail est ouvert à toutes les formules, à confirmer.

## Lot 3 : stock simple (section 4.15)

- **Articles** : nom, catégorie (consommable, vaccin, médicament, autre), unité et seuil d'alerte. Un article qu'on ne suit plus s'archive ; rien n'est supprimé.
- **Lots** : chaque entrée garde son numéro de lot et sa date de péremption. Une entrée du même lot à la même date s'ajoute au lot existant.
- **Sorties** : elles prennent d'abord les lots qui périment le plus tôt et ne prennent jamais un lot périmé. Un lot périmé se met au rebut avec une raison.
- **Inventaire** : on corrige la quantité comptée d'un lot avec une raison. Chaque mouvement est gardé avec son auteur, et passe dans le journal d'audit.
- **Alertes** : le tableau de bord signale les articles sous le seuil ou en rupture, et les lots périmés ou qui périment dans 30 jours.
- **Droits** : médecins et assistante. L'administrateur n'y a pas accès.
- **Pas de lien automatique** avec les actes au cabinet ni avec les dépenses pour l'instant : un vaccin fait en consultation ne sort pas du stock tout seul. À décider avec l'assistante.

## Lot 3 : dictée vocale (CO-08)

- **Désactivée par défaut**, à deux niveaux : la plateforme choisit un mode (`GESDOC_DICTATION_DRIVER`), puis chaque cabinet l'active dans Paramètres > Cabinet. Seuls les médecins (droit d'écrire au dossier) la voient.
- **Mode `server`** (recommandé) : le navigateur enregistre au plus 2 minutes, GesDoc envoie l'audio à un serveur de transcription compatible OpenAI (par exemple Whisper auto-hébergé au Maroc, `GESDOC_STT_URL`), puis renvoie le texte. L'audio n'est jamais stocké ; le journal d'audit garde seulement la taille et la langue.
- **Mode `browser`** : reconnaissance vocale du navigateur, sans serveur. La voix part chez l'éditeur du navigateur, hors de l'hébergement GesDoc, d'où un avertissement dans les paramètres.
- **Langues** : français et arabe (ar-MA), au choix sur le bouton. Le texte s'ajoute à la fin du champ et s'enregistre comme une saisie normale.
- **Interactions médicamenteuses** : non faites, le cahier des charges les réserve au choix d'une base sous licence.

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
  Pour le stock : sortie automatique quand un acte (vaccin, injection) est saisi en consultation, ou sortie à la main comme aujourd'hui.

Pour le portail patient : ouvert à toutes les formules ou réservé au Pro, délai minimum et délai de déplacement par défaut, création de fiches par les patients eux-mêmes.

Pour la dictée : mode `browser` acceptable ou non au regard de la loi 09-08 (la voix sort de l'hébergement), sinon prévoir un serveur de transcription hébergé au Maroc pour le mode `server`.

## Intégration des lots 2 et 3 dans la plateforme SaaS (16 décembre 2026)

- Les fonctionnalités des lots 2 et 3 sont reprises : AMO (organismes, tiers payant, feuille de soins, accords préalables), rappels, documents et analyses, statistiques, portail patient, stock, dictée.
- **Une seule couche SaaS** : celle de la plateforme (`/plateforme`, plans, abonnements, métiers et modules). L'inscription libre, la page Abonnement du cabinet, les codes promo, les factures GesDoc, les annonces et l'assistant de démarrage du lot 2 ne sont pas repris (ils restent dans l'historique de `feature/lot3`).
- Les « fonctions de la formule Pro » deviennent des **modules** : `amo`, `rappels_sms`, `stats_avancees`. Ils sont inclus dans les plans Cabinet et Clinique, et peuvent être ajoutés à n'importe quel cabinet depuis la plateforme.
- La liste des organismes se gère dans `/plateforme/organismes` (aucune donnée patient).
- **Une seule adresse par cabinet** : `/c/{slug}` est la page publique du portail patient, `/c/{slug}/connexion` la page de connexion du personnel. L'adresse est toujours remplie.
- Le quota de stockage est celui du plan ; sans abonnement, le réglage du cabinet s'applique.
- Le code importé ajoute des erreurs phpstan anciennes au baseline, comme pour le reste du code. Il sera réduit progressivement.

## Deux bases de données : PostgreSQL et MySQL (16 décembre 2026)

- Le même code tourne sur **PostgreSQL** (cible principale, sécurité par ligne entre cabinets, journal d'audit « ajout seul » en base) et sur **MySQL / MariaDB** (hébergement mutualisé Hostinger).
- Les petites différences SQL passent par `App\Support\Sql` (ILIKE, concaténation, intervalles, verrous de transaction).
- Sur MySQL, l'isolation entre cabinets repose uniquement sur l'application (scope Eloquent). **MySQL sert à la démo et aux tests, avec des données fictives** ; les vrais patients iront sur PostgreSQL, sur un serveur au Maroc.
- La CI lance les tests sur les deux bases ; les deux tests de sécurité par ligne ne tournent que sur PostgreSQL.
- Branches : `dev` (travail quotidien, les PR arrivent ici), `prod` (recette), `main` (version stable), `hostinger-build` (version compilée, générée automatiquement depuis `main`).
