import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { loginAction } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <div className="card card-body">
      <h1 className="mb-1 text-xl font-semibold">Connexion</h1>
      <p className="mb-6 text-sm text-slate-500">Accédez à l&apos;espace de votre cabinet.</p>
      <ActionForm action={loginAction} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Mot de passe</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <SubmitButton className="btn-primary w-full" pendingText="Connexion…">Se connecter</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-center text-sm text-slate-500">
        Nouveau cabinet ?{" "}
        <Link href="/register" className="font-medium text-brand-600 hover:underline">Créer un compte</Link>
      </p>
    </div>
  );
}
