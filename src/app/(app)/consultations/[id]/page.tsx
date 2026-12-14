import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { SPECIALTY_FIELDS } from "@/lib/specialties";
import { deleteConsultation } from "@/lib/actions/consultations";
import { ConfirmButton } from "@/components/confirm-button";

export default async function ConsultationPage({ params }: PageProps<"/consultations/[id]">) {
  const user = await requireMedical();
  const { id } = await params;
  const c = await db.consultation.findFirst({
    where: { id, cabinetId: user.cabinetId },
    include: {
      patient: true,
      doctor: { select: { name: true } },
      prescriptions: { include: { items: { orderBy: { position: "asc" } } }, orderBy: { date: "desc" } },
    },
  });
  if (!c) notFound();

  const bmi = c.weightKg && c.heightCm ? c.weightKg / (c.heightCm / 100) ** 2 : null;
  const vitals = [
    c.weightKg && ["Poids", `${c.weightKg} kg`],
    c.heightCm && ["Taille", `${c.heightCm} cm`],
    bmi && ["IMC", bmi.toFixed(1)],
    c.temperatureC && ["Température", `${c.temperatureC} °C`],
    c.systolic && c.diastolic && ["Tension", `${c.systolic}/${c.diastolic} mmHg`],
    c.pulse && ["Pouls", `${c.pulse} bpm`],
    c.glycemia && ["Glycémie", `${c.glycemia} g/L`],
  ].filter(Boolean) as [string, string][];

  const spec = SPECIALTY_FIELDS[user.specialty];
  const sd = (c.specialtyData ?? {}) as Record<string, string>;
  const specRows = spec?.fields.filter((f) => sd[f.key]).map((f) => [f.label, f.type === "date" ? formatDate(sd[f.key]) : sd[f.key]]) ?? [];

  const sections: [string, string | null][] = [
    ["Motif", c.reason],
    ["Histoire de la maladie", c.history],
    ["Examen clinique", c.examination],
    ["Diagnostic", c.diagnosis],
    ["Conduite à tenir", c.plan],
    ["Notes", c.notes],
  ];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Consultation du {formatDateTime(c.date)} · {c.doctor?.name}</p>
          <h1 className="page-title">
            <Link href={`/patients/${c.patientId}`} className="hover:underline">{c.patient.lastName} {c.patient.firstName}</Link>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/consultations/${id}/modifier`} className="btn-secondary">Modifier</Link>
          <Link href={`/ordonnances/nouveau?consultationId=${id}`} className="btn-primary">Rédiger une ordonnance</Link>
          <Link href={`/factures/nouveau?patientId=${c.patientId}`} className="btn-secondary">Facturer</Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card card-body space-y-4">
            {sections.filter(([, v]) => v).map(([l, v]) => (
              <div key={l}>
                <h3 className="text-sm font-medium text-slate-500">{l}</h3>
                <p className="whitespace-pre-line">{v}</p>
              </div>
            ))}
            {sections.every(([, v]) => !v) && <p className="text-sm text-slate-500">Aucune observation saisie.</p>}
          </div>
          {specRows.length > 0 && (
            <div className="card card-body">
              <h2 className="section-title mb-3">{spec!.title}</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {specRows.map(([l, v]) => (
                  <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-medium whitespace-pre-line">{v}</dd></div>
                ))}
              </dl>
            </div>
          )}
        </div>
        <div className="space-y-6">
          <div className="card card-body">
            <h2 className="section-title mb-3">Constantes</h2>
            {vitals.length === 0 ? <p className="text-sm text-slate-500">Non renseignées.</p> : (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {vitals.map(([l, v]) => <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-medium">{v}</dd></div>)}
              </dl>
            )}
          </div>
          <div className="card card-body">
            <h2 className="section-title mb-3">Ordonnances</h2>
            {c.prescriptions.length === 0 && <p className="text-sm text-slate-500">Aucune ordonnance.</p>}
            <ul className="space-y-2">
              {c.prescriptions.map((p) => (
                <li key={p.id}>
                  <Link href={`/ordonnances/${p.id}`} className="block rounded-lg border border-slate-200 p-3 text-sm hover:border-brand-500">
                    <span className="font-medium">{formatDate(p.date)}</span>
                    <span className="block text-slate-600">{p.items.map((i) => i.medication).join(", ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <form action={deleteConsultation.bind(null, id)}>
            <ConfirmButton message="Supprimer cette consultation ?" className="btn-secondary w-full text-rose-600">Supprimer la consultation</ConfirmButton>
          </form>
        </div>
      </div>
    </div>
  );
}
