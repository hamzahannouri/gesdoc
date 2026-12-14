import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { updateConsultation } from "@/lib/actions/consultations";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConsultationFields } from "@/components/consultation-fields";

export default async function EditConsultationPage({ params }: PageProps<"/consultations/[id]/modifier">) {
  const user = await requireMedical();
  const { id } = await params;
  const c = await db.consultation.findFirst({ where: { id, cabinetId: user.cabinetId }, include: { patient: true } });
  if (!c) notFound();
  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Modifier la consultation — {c.patient.lastName} {c.patient.firstName}</h1>
        <Link href={`/consultations/${id}`} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={updateConsultation.bind(null, id)}>
        <ConsultationFields c={c} specialty={user.specialty} />
        <div className="mt-6 flex justify-end"><SubmitButton>Enregistrer</SubmitButton></div>
      </ActionForm>
    </div>
  );
}
