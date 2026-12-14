import Link from "next/link";
import { requireUser, canSeeMedical } from "@/lib/auth";
import { createPatient } from "@/lib/actions/patients";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PatientFields } from "@/components/patient-fields";

export default async function NewPatientPage({ searchParams }: PageProps<"/patients/nouveau">) {
  const user = await requireUser();
  const { next } = await searchParams;
  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Nouveau patient</h1>
        <Link href="/patients" className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={createPatient}>
        {next === "agenda" && <input type="hidden" name="next" value="agenda" />}
        <PatientFields showMedical={canSeeMedical(user.role)} />
        <div className="mt-6 flex justify-end">
          <SubmitButton>Enregistrer le patient</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
