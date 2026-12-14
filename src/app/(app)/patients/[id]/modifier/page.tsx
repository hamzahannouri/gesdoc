import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, canSeeMedical } from "@/lib/auth";
import { updatePatient } from "@/lib/actions/patients";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PatientFields } from "@/components/patient-fields";

export default async function EditPatientPage({ params }: PageProps<"/patients/[id]/modifier">) {
  const user = await requireUser();
  const { id } = await params;
  const patient = await db.patient.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!patient) notFound();
  const medical = canSeeMedical(user.role);
  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Modifier {patient.lastName} {patient.firstName}</h1>
        <Link href={`/patients/${id}`} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={updatePatient.bind(null, id)}>
        <PatientFields patient={patient} showMedical={medical} />
        <div className="mt-6 flex justify-end">
          <SubmitButton>Enregistrer</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
