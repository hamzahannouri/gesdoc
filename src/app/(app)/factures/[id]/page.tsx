import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatMAD } from "@/lib/format";
import { INSURANCE_LABELS, PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { invoiceBalance } from "@/lib/invoices";
import { addPayment, deleteInvoice, deletePayment } from "@/lib/actions/invoices";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Letterhead } from "@/components/letterhead";
import { PrintButton } from "@/components/print-button";
import { amountInWords } from "@/lib/words";

export default async function InvoicePage({ params }: PageProps<"/factures/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const inv = await db.invoice.findFirst({
    where: { id, cabinetId: user.cabinetId },
    include: { patient: true, cabinet: true, items: true, payments: { orderBy: { date: "asc" } } },
  });
  if (!inv) notFound();
  const b = invoiceBalance(inv);
  const dentist = inv.items.some((i) => i.tooth);
  const year = new Date(inv.date).getFullYear();

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/patients/${inv.patientId}?tab=factures`} className="btn-secondary">← Dossier patient</Link>
        <div className="flex gap-2">
          {user.role !== "SECRETAIRE" && (
            <form action={deleteInvoice.bind(null, id)}>
              <ConfirmButton message="Supprimer cette facture et ses paiements ?" className="btn-secondary text-rose-600">Supprimer</ConfirmButton>
            </form>
          )}
          <PrintButton label="Imprimer la facture" />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <article className="bg-white p-10 shadow-sm xl:col-span-2 print:p-0 print:shadow-none">
          <Letterhead cabinet={inv.cabinet} />
          <div className="mt-6 flex justify-between gap-6 text-sm">
            <div>
              <h1 className="text-xl font-semibold">Facture n° {year}-{String(inv.number).padStart(4, "0")}</h1>
              <p className="text-slate-600">Date: {formatDate(inv.date)}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold">{inv.patient.lastName} {inv.patient.firstName}</p>
              {inv.patient.cin && <p>CIN: {inv.patient.cin}</p>}
              {inv.patient.insurance !== "AUCUNE" && (
                <p>{INSURANCE_LABELS[inv.patient.insurance]}{inv.patient.insuranceNumber ? ` n° ${inv.patient.insuranceNumber}` : ""}</p>
              )}
            </div>
          </div>
          <table className="data-table mt-8">
            <thead>
              <tr><th>Désignation</th>{dentist && <th>Dent</th>}<th className="text-right">Qté</th><th className="text-right">P.U.</th><th className="text-right">Montant</th></tr>
            </thead>
            <tbody>
              {inv.items.map((i) => (
                <tr key={i.id}>
                  <td>{i.label}</td>
                  {dentist && <td>{i.tooth ?? ""}</td>}
                  <td className="text-right">{i.quantity}</td>
                  <td className="text-right">{formatMAD(i.unitPrice)}</td>
                  <td className="text-right">{formatMAD(Number(i.unitPrice) * i.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
            <div className="flex justify-between"><span>Total</span><span>{formatMAD(b.total)}</span></div>
            {b.discount > 0 && <div className="flex justify-between"><span>Remise</span><span>− {formatMAD(b.discount)}</span></div>}
            <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-semibold"><span>Net à payer</span><span>{formatMAD(b.net)}</span></div>
            <div className="flex justify-between text-slate-600"><span>Payé</span><span>{formatMAD(b.paid)}</span></div>
            <div className={`flex justify-between font-medium ${b.due > 0 ? "text-rose-600" : "text-emerald-700"}`}><span>Reste</span><span>{formatMAD(b.due)}</span></div>
          </div>
          <p className="mt-6 text-sm">Arrêtée la présente facture à la somme de : <strong>{amountInWords(b.net)}</strong>.</p>
          <div className="mt-12 flex justify-end">
            <div className="w-56 border-t border-slate-400 pt-2 text-center text-sm text-slate-600">Signature et cachet</div>
          </div>
          {inv.cabinet.footer && <footer className="mt-8 border-t border-slate-200 pt-2 text-center text-xs text-slate-500">{inv.cabinet.footer}</footer>}
        </article>

        <div className="no-print space-y-6">
          <div className="card card-body">
            <h2 className="section-title mb-3">Paiements</h2>
            {inv.payments.length === 0 && <p className="text-sm text-slate-500">Aucun paiement.</p>}
            <ul className="divide-y divide-slate-100">
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <p className="font-medium">{formatMAD(p.amount)} · {PAYMENT_METHOD_LABELS[p.method]}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(p.date)}{p.reference ? ` · ${p.reference}` : ""}</p>
                  </div>
                  <form action={deletePayment.bind(null, p.id)}>
                    <ConfirmButton message="Annuler ce paiement ?" className="text-xs text-rose-600 hover:underline">Annuler</ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          </div>
          {b.due > 0 && (
            <ActionForm action={addPayment.bind(null, id)} className="card card-body space-y-3" successMessage="Paiement enregistré.">
              <h2 className="section-title">Encaisser</h2>
              <div>
                <label className="label" htmlFor="amount">Montant (DH)</label>
                <input className="input" id="amount" name="amount" inputMode="decimal" defaultValue={b.due.toFixed(2)} required />
              </div>
              <div>
                <label className="label" htmlFor="method">Mode</label>
                <select className="input" id="method" name="method" defaultValue="ESPECES">
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="reference">Référence (n° chèque…)</label>
                <input className="input" id="reference" name="reference" />
              </div>
              <SubmitButton className="btn-primary w-full">Enregistrer le paiement</SubmitButton>
            </ActionForm>
          )}
        </div>
      </div>
    </div>
  );
}
