import Link from "next/link";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { createConsultation } from "@/lib/actions/consultations";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConsultationFields } from "@/components/consultation-fields";
import { PatientPicker } from "@/components/patient-picker";
import { age } from "@/lib/format";

export default async function NewConsultationPage({ searchParams }: PageProps<"/consultations/nouveau">) {
  const user = await requireMedical();
  const sp = await searchParams;
  const patientId = typeof sp.patientId === "string" ? sp.patientId : null;
  const appointmentId = typeof sp.appointmentId === "string" ? sp.appointmentId : null;

  const [patient, appointment] = await Promise.all([
    patientId ? db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } }) : null,
    appointmentId ? db.appointment.findFirst({ where: { id: appointmentId, cabinetId: user.cabinetId } }) : null,
  ]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Nouvelle consultation</h1>
        <Link href={patient ? `/patients/${patient.id}` : "/consultations"} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={createConsultation}>
        {appointment && <input type="hidden" name="appointmentId" value={appointment.id} />}
        <div className="card card-body mb-6">
          <label className="label">Patient</label>
          <PatientPicker initial={patient ? { id: patient.id, name: `${patient.lastName} ${patient.firstName}` } : null} newHref="/patients/nouveau" />
          {patient && (
            <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-3">
              {age(patient.birthDate) !== null && <p>Âge: <strong>{age(patient.birthDate)} ans</strong></p>}
              {patient.allergies && <p className="text-rose-700">⚠ Allergies: <strong>{patient.allergies}</strong></p>}
              {patient.medicalHistory && <p>Antécédents: {patient.medicalHistory}</p>}
              {patient.currentTreatment && <p>Traitement: {patient.currentTreatment}</p>}
            </div>
          )}
        </div>
        <ConsultationFields specialty={user.specialty} defaultReason={appointment?.reason} />
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <SubmitButton className="btn-secondary">Enregistrer</SubmitButton>
          <button type="submit" name="then" value="ordonnance" className="btn-primary">Enregistrer et rédiger l&apos;ordonnance</button>
        </div>
      </ActionForm>
    </div>
  );
}
