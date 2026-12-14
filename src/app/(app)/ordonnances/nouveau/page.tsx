import Link from "next/link";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { createPrescription } from "@/lib/actions/prescriptions";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PatientPicker } from "@/components/patient-picker";
import { PrescriptionItems } from "@/components/prescription-items";

export default async function NewPrescriptionPage({ searchParams }: PageProps<"/ordonnances/nouveau">) {
  const user = await requireMedical();
  const sp = await searchParams;
  const consultationId = typeof sp.consultationId === "string" ? sp.consultationId : null;
  const copyId = typeof sp.copy === "string" ? sp.copy : null;
  const consultation = consultationId
    ? await db.consultation.findFirst({ where: { id: consultationId, cabinetId: user.cabinetId }, include: { patient: true } })
    : null;
  const patientId = consultation?.patientId ?? (typeof sp.patientId === "string" ? sp.patientId : null);

  const [patient, known, copy] = await Promise.all([
    consultation?.patient ?? (patientId ? db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } }) : null),
    db.prescriptionItem.findMany({
      where: { prescription: { cabinetId: user.cabinetId } },
      distinct: ["medication"],
      select: { medication: true },
      orderBy: { medication: "asc" },
      take: 500,
    }),
    copyId
      ? db.prescription.findFirst({ where: { id: copyId, cabinetId: user.cabinetId }, include: { items: { orderBy: { position: "asc" } } } })
      : null,
  ]);

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Nouvelle ordonnance</h1>
        <Link href={patient ? `/patients/${patient.id}?tab=ordonnances` : "/patients"} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={createPrescription} className="space-y-6">
        {consultation && <input type="hidden" name="consultationId" value={consultation.id} />}
        <div className="card card-body">
          <label className="label">Patient</label>
          <PatientPicker initial={patient ? { id: patient.id, name: `${patient.lastName} ${patient.firstName}` } : null} />
          {patient?.allergies && <p className="mt-2 text-sm font-medium text-rose-700">⚠ Allergies: {patient.allergies}</p>}
        </div>
        <div className="card card-body">
          <h2 className="section-title mb-4">Médicaments</h2>
          <PrescriptionItems
            knownMeds={known.map((k) => k.medication)}
            initial={copy?.items.map((i) => ({
              medication: i.medication,
              dosage: i.dosage ?? "",
              posology: i.posology ?? "",
              duration: i.duration ?? "",
              quantity: i.quantity ?? "",
            }))}
          />
        </div>
        <div className="card card-body">
          <label className="label" htmlFor="notes">Recommandations (imprimées sur l&apos;ordonnance)</label>
          <textarea className="input" id="notes" name="notes" rows={2} defaultValue={copy?.notes ?? ""} />
        </div>
        <div className="flex justify-end"><SubmitButton>Enregistrer et imprimer</SubmitButton></div>
      </ActionForm>
    </div>
  );
}
