import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { age, formatDate } from "@/lib/format";
import { Letterhead } from "@/components/letterhead";
import { PrintButton } from "@/components/print-button";
import { deletePrescription } from "@/lib/actions/prescriptions";
import { ConfirmButton } from "@/components/confirm-button";

export default async function PrescriptionPage({ params }: PageProps<"/ordonnances/[id]">) {
  const user = await requireMedical();
  const { id } = await params;
  const p = await db.prescription.findFirst({
    where: { id, cabinetId: user.cabinetId },
    include: { patient: true, doctor: { select: { name: true } }, cabinet: true, items: { orderBy: { position: "asc" } } },
  });
  if (!p) notFound();
  const years = age(p.patient.birthDate);

  return (
    <div>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/patients/${p.patientId}?tab=ordonnances`} className="btn-secondary">← Dossier patient</Link>
        <div className="flex gap-2">
          <Link href={`/ordonnances/nouveau?patientId=${p.patientId}&copy=${p.id}`} className="btn-secondary">Renouveler</Link>
          <form action={deletePrescription.bind(null, id)}>
            <ConfirmButton message="Supprimer cette ordonnance ?" className="btn-secondary text-rose-600">Supprimer</ConfirmButton>
          </form>
          <PrintButton label="Imprimer l'ordonnance" />
        </div>
      </div>

      <article className="mx-auto flex min-h-[260mm] max-w-[190mm] flex-col bg-white p-10 shadow-sm print:min-h-[265mm] print:p-0 print:shadow-none">
        <Letterhead cabinet={p.cabinet} doctorName={p.doctor?.name} />
        <div className="mt-6 flex justify-between text-sm">
          <div>
            <p><span className="text-slate-500">Patient:</span> <strong>{p.patient.lastName} {p.patient.firstName}</strong></p>
            {years !== null && <p><span className="text-slate-500">Âge:</span> {years} ans</p>}
          </div>
          <p>{p.cabinet.city ? `${p.cabinet.city}, le ` : "Le "}{formatDate(p.date)}</p>
        </div>
        <h1 className="my-8 text-center text-xl font-semibold tracking-[0.3em] uppercase">Ordonnance</h1>
        <ol className="flex-1 space-y-5">
          {p.items.map((i, idx) => (
            <li key={i.id} className="flex gap-3">
              <span className="font-semibold">{idx + 1}.</span>
              <div>
                <p className="font-semibold">{i.medication}{i.dosage ? ` ${i.dosage}` : ""}{i.quantity ? <span className="font-normal text-slate-600"> — QSP {i.quantity}</span> : null}</p>
                {(i.posology || i.duration) && (
                  <p className="text-slate-700">{[i.posology, i.duration && `pendant ${i.duration}`].filter(Boolean).join(", ")}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
        {p.notes && <p className="mt-6 text-sm whitespace-pre-line text-slate-700">{p.notes}</p>}
        <div className="mt-12 flex justify-end">
          <div className="w-56 border-t border-slate-400 pt-2 text-center text-sm text-slate-600">Signature et cachet</div>
        </div>
        {p.cabinet.footer && <footer className="mt-8 border-t border-slate-200 pt-2 text-center text-xs text-slate-500">{p.cabinet.footer}</footer>}
      </article>
    </div>
  );
}
