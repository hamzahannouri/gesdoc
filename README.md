# GesDoc — Gestion de cabinet médical (SaaS)

Application web multi-cabinets pour toutes les spécialités: médecine générale, dentaire, dermatologie,
pédiatrie, gynécologie, ophtalmologie, cardiologie, ORL, kinésithérapie…
Interface en français, adaptée au Maroc (dirhams, CNSS / CNOPS / AMO Tadamon, CIN, INPE, ICE).

## Fonctionnalités

| Module | Contenu |
| --- | --- |
| **Cabinets (multi-tenant)** | Chaque cabinet crée son compte; toutes les données sont isolées par cabinet. |
| **Utilisateurs & rôles** | Administrateur (médecin titulaire), Médecin, Secrétaire. La secrétaire n'a pas accès aux données médicales. |
| **Patients** | N° de dossier, identité, CIN, couverture médicale, antécédents, allergies (alerte visible), recherche rapide. |
| **Agenda** | Vue jour + semaine, par médecin, détection des chevauchements, statuts (salle d'attente, en consultation…). |
| **Consultations** | Motif, anamnèse, examen, diagnostic, conduite à tenir, constantes (poids, taille, IMC, TA, pouls, glycémie) + **champs propres à la spécialité**. |
| **Ordonnances** | Saisie rapide avec suggestions, renouvellement, impression A4 sur l'en-tête du cabinet. |
| **Facturation** | Catalogue d'actes et tarifs, factures numérotées, remise, paiements partiels (espèces, chèque, carte, virement, tiers payant), montant en lettres, impression, recettes par période. |
| **Module dentaire** | Schéma dentaire FDI (dents permanentes et temporaires), état de chaque dent, plan de traitement, facturation des soins terminés. |
| **Tableau de bord** | RDV du jour, salle d'attente, recette du jour / du mois. |

Les champs spécifiques à chaque spécialité sont définis dans `src/lib/specialties.ts`
(ajouter une spécialité ne demande pas de migration de base de données).

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions, Cache Components) + React 19 + TypeScript
- [Prisma 7](https://www.prisma.io) + PostgreSQL
- Tailwind CSS 4
- Sessions: cookie JWT signé (`jose`), mots de passe `bcrypt`

## Démarrage en local

Prérequis: Node.js 20+ et PostgreSQL 14+.

```bash
npm install                      # génère aussi le client Prisma
cp .env.example .env             # puis renseigner DATABASE_URL et SESSION_SECRET
npx prisma migrate deploy        # crée les tables
npm run db:seed                  # (optionnel) données de démonstration
npm run dev                      # http://localhost:3000
```

Comptes de démonstration créés par le seed (mot de passe `demo1234`):

| Cabinet | Médecin | Secrétaire |
| --- | --- | --- |
| Cabinet Dr. Alaoui (généraliste) | `medecin@demo.ma` | `secretaire@demo.ma` |
| Centre Dentaire Sourire (dentiste) | `dentiste@demo.ma` | `assistante@demo.ma` |

## Mise en production

1. Une base PostgreSQL managée (Neon, Supabase, Railway, OVH…).
2. Variables d'environnement: `DATABASE_URL` et `SESSION_SECRET` (au moins 32 caractères aléatoires, ex. `openssl rand -base64 48`).
3. `npm run build` puis `npx prisma migrate deploy` et `npm start` (ou déploiement sur Vercel / un VPS).

> Données de santé: au Maroc, le traitement de données médicales relève de la loi 09-08 et doit être
> déclaré / autorisé auprès de la **CNDP**. Prévoir hébergement sécurisé, sauvegardes et HTTPS.

## Structure

```
prisma/schema.prisma        modèle de données (toutes les tables portent cabinetId)
src/lib/auth.ts             requireUser / requireMedical / requireAdmin (contrôle d'accès)
src/lib/actions/*.ts        server actions (écritures), toujours filtrées par cabinet
src/lib/specialties.ts      champs de consultation par spécialité
src/app/(auth)/             inscription, connexion
src/app/(app)/              application (dashboard, agenda, patients, consultations, ordonnances, factures, paramètres)
src/components/dental/      schéma dentaire
```

## Prochaines étapes possibles

- Pièces jointes (radios, analyses, photos dermato avant/après) avec stockage S3
- Rappels de rendez-vous par SMS / WhatsApp
- Certificats médicaux et lettres d'orientation
- Abonnements et paiement des cabinets (SaaS)
- Courbes de croissance et carnet de vaccination (pédiatrie)
