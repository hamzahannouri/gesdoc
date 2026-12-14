import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createInvoice } from "@/lib/actions/invoices";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PatientPicker } from "@/components/patient-picker";
import { InvoiceItems, type InitialItem } from "@/components/invoice-items";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { todayISO } from "@/lib/format";

export default async function NewInvoicePage({ searchParams }: PageProps<"/factures/nouveau">) {
  const user = await requireUser();
  const sp = await searchParams;
  const patientId = typeof sp.patientId === "string" ? sp.patientId : null;
  const fromDental = sp.from === "dentaire";
  const dentist = user.specialty === "DENTISTE";

  const [patient, acts, treatments] = await Promise.all([
    patientId ? db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } }) : null,
    db.act.findMany({ where: { cabinetId: user.cabinetId, active: true }, orderBy: { label: "asc" } }),
    patientId && fromDental
      ? db.dentalTreatment.findMany({ where: { cabinetId: user.cabinetId, patientId, status: "TERMINE", invoiceId: null } })
      : [],
  ]);

  const consultation = acts.find((a) => a.label.toLowerCase().startsWith("consultation"));
  const initial: InitialItem[] = treatments.length
    ? treatments.map((t) => ({ label: t.label, price: Number(t.price ?? 0), tooth: t.tooth }))
    : consultation
      ? [{ label: consultation.label, price: Number(consultation.price) }]
      : [];

  return (
    <div className="max-w-4xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Nouvelle facture</h1>
        <Link href={patient ? `/patients/${patient.id}?tab=factures` : "/factures"} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={createInvoice} className="space-y-6">
        {treatments.map((t) => <input key={t.id} type="hidden" name="treatmentId" value={t.id} />)}
        <div className="card card-body grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="label">Patient</label>
            <PatientPicker initial={patient ? { id: patient.id, name: `${patient.lastName} ${patient.firstName}` } : null} newHref="/patients/nouveau" />
          </div>
          <div>
            <label className="label" htmlFor="date">Date</label>
            <input className="input" id="date" name="date" type="date" defaultValue={todayISO()} />
          </div>
        </div>
        <div className="card card-body">
          <h2 className="section-title mb-4">Actes</h2>
          {fromDental && treatments.length === 0 && (
            <p className="mb-3 text-sm text-slate-500">Aucun soin dentaire terminé et non facturé pour ce patient.</p>
          )}
          <InvoiceItems acts={acts.map((a) => ({ id: a.id, label: a.label, price: Number(a.price) }))} initial={initial} dentist={dentist} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="method">Mode de paiement</label>
              <select className="input" id="method" name="method" defaultValue="ESPECES">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="notes">Notes</label>
              <input className="input" id="notes" name="notes" />
            </div>
          </div>
        </div>
        <div className="flex justify-end"><SubmitButton>Enregistrer la facture</SubmitButton></div>
      </ActionForm>
    </div>
  );
}
