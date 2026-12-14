import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ROLE_LABELS, SPECIALTY_LABELS } from "@/lib/labels";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { createAct, createUser, resetPassword, toggleAct, toggleUser, updateActPrice, updateCabinet } from "@/lib/actions/settings";

export const metadata: Metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const admin = await requireAdmin();
  const [cabinet, acts, users] = await Promise.all([
    db.cabinet.findUniqueOrThrow({ where: { id: admin.cabinetId } }),
    db.act.findMany({ where: { cabinetId: admin.cabinetId }, orderBy: [{ active: "desc" }, { label: "asc" }] }),
    db.user.findMany({ where: { cabinetId: admin.cabinetId }, orderBy: { createdAt: "asc" } }),
  ]);

  const text = (name: keyof typeof cabinet, label: string, placeholder?: string) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input className="input" id={name} name={name} placeholder={placeholder} defaultValue={(cabinet[name] as string | null) ?? ""} />
    </div>
  );

  return (
    <div className="space-y-8">
      <h1 className="page-title">Paramètres</h1>

      <section>
        <h2 className="section-title mb-3">Cabinet</h2>
        <ActionForm action={updateCabinet} className="card card-body" successMessage="Informations enregistrées.">
          <div className="grid gap-4 sm:grid-cols-2">
            {text("name", "Nom du cabinet")}
            <div>
              <label className="label" htmlFor="specialty">Spécialité</label>
              <select className="input" id="specialty" name="specialty" defaultValue={cabinet.specialty}>
                {Object.entries(SPECIALTY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            {text("phone", "Téléphone")}
            {text("email", "Email")}
            {text("address", "Adresse")}
            {text("city", "Ville")}
            {text("inpe", "N° INPE", "Identifiant national du professionnel de santé")}
            {text("ice", "ICE")}
            <div className="sm:col-span-2">{text("footer", "Pied de page (ordonnances et factures)", "Ex. Sur rendez-vous du lundi au samedi — Urgences: 06…")}</div>
          </div>
          <div className="mt-4 flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
        </ActionForm>
      </section>

      <section>
        <h2 className="section-title mb-3">Actes et tarifs (DH)</h2>
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Acte</th><th className="w-40">Prix</th><th className="w-48"></th></tr></thead>
            <tbody>
              {acts.map((a) => (
                <tr key={a.id} className={a.active ? "" : "opacity-50"}>
                  <td colSpan={2}>
                    <ActionForm action={updateActPrice.bind(null, a.id)} className="flex gap-2">
                      <input className="input" name="label" defaultValue={a.label} aria-label="Libellé" />
                      <input className="input w-32 text-right" name="price" inputMode="decimal" defaultValue={Number(a.price).toFixed(2)} aria-label="Prix" />
                      <SubmitButton className="btn-secondary btn-sm" pendingText="…">OK</SubmitButton>
                    </ActionForm>
                  </td>
                  <td className="text-right">
                    <form action={toggleAct.bind(null, a.id)}>
                      <button className="btn-secondary btn-sm">{a.active ? "Désactiver" : "Réactiver"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ActionForm action={createAct} className="flex flex-wrap gap-2 border-t border-slate-200 p-4">
            <input className="input flex-1" name="label" placeholder="Nouvel acte (ex. Échographie)" required />
            <input className="input w-32 text-right" name="price" inputMode="decimal" placeholder="Prix" required />
            <SubmitButton className="btn-primary">Ajouter</SubmitButton>
          </ActionForm>
        </div>
      </section>

      <section>
        <h2 className="section-title mb-3">Utilisateurs</h2>
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Nouveau mot de passe</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                  <td className="font-medium">{u.name}{u.id === admin.id && <span className="text-slate-400"> (vous)</span>}</td>
                  <td>{u.email}</td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td>
                    <ActionForm action={resetPassword.bind(null, u.id)} className="flex gap-2" successMessage="Mot de passe changé.">
                      <input className="input w-40" name="password" type="password" minLength={8} placeholder="8 caractères min." aria-label="Nouveau mot de passe" />
                      <SubmitButton className="btn-secondary btn-sm" pendingText="…">Changer</SubmitButton>
                    </ActionForm>
                  </td>
                  <td className="text-right">
                    {u.id !== admin.id && (
                      <form action={toggleUser.bind(null, u.id)}>
                        <button className="btn-secondary btn-sm">{u.active ? "Désactiver" : "Réactiver"}</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ActionForm action={createUser} className="grid gap-2 border-t border-slate-200 p-4 sm:grid-cols-5" successMessage="Utilisateur ajouté.">
            <input className="input" name="name" placeholder="Nom complet" required />
            <input className="input" name="email" type="email" placeholder="Email" required />
            <select className="input" name="role" defaultValue="SECRETAIRE" aria-label="Rôle">
              {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input className="input" name="password" type="password" minLength={8} placeholder="Mot de passe" required />
            <SubmitButton className="btn-primary">Ajouter</SubmitButton>
          </ActionForm>
        </div>
        <p className="mt-2 text-xs text-slate-500">La secrétaire gère les patients (données administratives), l&apos;agenda et la facturation, sans accès aux consultations ni aux ordonnances.</p>
      </section>
    </div>
  );
}
