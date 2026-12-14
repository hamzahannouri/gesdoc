import Link from "next/link";
import { Logo } from "@/components/logo";

const FEATURES = [
  { t: "Dossier patient", d: "Identité, CIN, couverture CNSS / CNOPS / AMO, antécédents, allergies et historique complet." },
  { t: "Agenda & salle d'attente", d: "Rendez-vous par médecin, statut en temps réel: arrivé, en consultation, terminé." },
  { t: "Consultations", d: "Motif, examen, diagnostic, constantes (tension, poids, glycémie…)." },
  { t: "Ordonnances", d: "Rédaction rapide et impression sur l'en-tête de votre cabinet." },
  { t: "Facturation en dirhams", d: "Actes et tarifs, paiements partiels, reçus, recettes du jour." },
  { t: "Modules par spécialité", d: "Schéma dentaire pour les dentistes, et d'autres modules selon votre métier." },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo className="text-lg" />
        <nav className="flex items-center gap-3">
          <Link href="/login" className="btn-secondary">Connexion</Link>
          <Link href="/register" className="btn-primary">Créer un compte</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6">
        <section className="py-16 md:py-24">
          <p className="mb-4 text-sm font-medium text-brand-600">Pour les cabinets médicaux au Maroc</p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">
            Gérez votre cabinet, quelle que soit votre spécialité.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-600">
            Généralistes, dentistes, dermatologues, pédiatres… Patients, rendez-vous, consultations, ordonnances et
            facturation réunis dans un seul outil, accessible depuis l&apos;ordinateur ou le téléphone.
          </p>
          <div className="mt-8 flex gap-3">
            <Link href="/register" className="btn-primary px-6 py-3 text-base">Commencer</Link>
            <Link href="/login" className="btn-secondary px-6 py-3 text-base">J&apos;ai déjà un compte</Link>
          </div>
        </section>
        <section className="grid gap-4 pb-24 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.t} className="card card-body">
              <h2 className="font-semibold">{f.t}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{f.d}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
