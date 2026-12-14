import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { registerAction } from "@/lib/actions/auth";
import { SPECIALTY_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Créer un compte cabinet" };

export default function RegisterPage() {
  return (
    <div className="card card-body">
      <h1 className="mb-1 text-xl font-semibold">Créer votre cabinet</h1>
      <p className="mb-6 text-sm text-slate-500">
        Vous serez l&apos;administrateur. Vous pourrez ensuite ajouter vos confrères et votre secrétaire.
      </p>
      <ActionForm action={registerAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="cabinetName">Nom du cabinet</label>
          <input className="input" id="cabinetName" name="cabinetName" placeholder="Cabinet Dr. Alaoui" required />
        </div>
        <div>
          <label className="label" htmlFor="specialty">Spécialité</label>
          <select className="input" id="specialty" name="specialty" defaultValue="GENERALISTE">
            {Object.entries(SPECIALTY_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="city">Ville</label>
            <input className="input" id="city" name="city" placeholder="Casablanca" />
          </div>
          <div>
            <label className="label" htmlFor="phone">Téléphone</label>
            <input className="input" id="phone" name="phone" placeholder="05 22 .. .. .." />
          </div>
        </div>
        <hr className="border-slate-200" />
        <div>
          <label className="label" htmlFor="name">Votre nom complet</label>
          <input className="input" id="name" name="name" placeholder="Dr. Youssef Alaoui" required />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Mot de passe (8 caractères min.)</label>
          <input className="input" id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
        </div>
        <SubmitButton className="btn-primary w-full" pendingText="Création…">Créer mon cabinet</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-slate-500">
        Déjà inscrit ?{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">Se connecter</Link>
      </p>
    </div>
  );
}
