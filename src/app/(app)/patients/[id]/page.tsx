import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { canSeeMedical, requireUser } from "@/lib/auth";
import { age, formatDate, formatDateTime, formatMAD } from "@/lib/format";
import {
  APPOINTMENT_STATUS_COLORS,
  APPOINTMENT_STATUS_LABELS,
  INSURANCE_LABELS,
  SEX_LABELS,
} from "@/lib/labels";
import { Empty } from "@/components/empty";
import { DentalTab } from "@/components/dental/dental-tab";
import { deletePatient } from "@/lib/actions/patients";
import { ConfirmButton } from "@/components/confirm-button";
import { invoiceBalance } from "@/lib/invoices";

type Tab = { key: string; label: string };

export default async function PatientPage({ params, searchParams }: PageProps<"/patients/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const medical = canSeeMedical(user.role);

  const patient = await db.patient.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!patient) notFound();

  const tabs: Tab[] = [
    ...(medical ? [{ key: "resume", label: "Résumé" }] : []),
    ...(medical && user.specialty === "DENTISTE" ? [{ key: "dentaire", label: "Schéma dentaire" }] : []),
    ...(medical ? [{ key: "consultations", label: "Consultations" }, { key: "ordonnances", label: "Ordonnances" }] : []),
    { key: "rdv", label: "Rendez-vous" },
    { key: "factures", label: "Factures" },
    { key: "infos", label: "Informations" },
  ];
  const requested = typeof sp.tab === "string" ? sp.tab : undefined;
  const tab = tabs.find((t) => t.key === requested)?.key ?? tabs[0].key;
  const years = age(patient.birthDate);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Dossier n° {patient.fileNumber}</p>
          <h1 className="page-title">{patient.lastName} {patient.firstName}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {[patient.sex && SEX_LABELS[patient.sex], years !== null && `${years} ans`, patient.phone, INSURANCE_LABELS[patient.insurance]]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {medical && patient.allergies && (
            <p className="mt-2 inline-block rounded-md bg-rose-50 px-2 py-1 text-sm font-medium text-rose-700">
              ⚠ Allergies: {patient.allergies}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/agenda/nouveau?patientId=${id}`} className="btn-secondary">Rendez-vous</Link>
          {medical && <Link href={`/consultations/nouveau?patientId=${id}`} className="btn-primary">Nouvelle consultation</Link>}
          <Link href={`/factures/nouveau?patientId=${id}`} className="btn-secondary">Facturer</Link>
        </div>
      </div>

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/patients/${id}?tab=${t.key}`}
            className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium ${
              t.key === tab ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "resume" && <Resume patientId={id} cabinetId={user.cabinetId} patient={patient} />}
      {tab === "dentaire" && <DentalTab patientId={id} cabinetId={user.cabinetId} />}
      {tab === "consultations" && <Consultations patientId={id} cabinetId={user.cabinetId} />}
      {tab === "ordonnances" && <Prescriptions patientId={id} cabinetId={user.cabinetId} />}
      {tab === "rdv" && <Appointments patientId={id} cabinetId={user.cabinetId} />}
      {tab === "factures" && <Invoices patientId={id} cabinetId={user.cabinetId} />}
      {tab === "infos" && (
        <div className="space-y-6">
          <div className="card card-body">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Info label="Date de naissance" value={formatDate(patient.birthDate)} />
              <Info label="CIN" value={patient.cin} />
              <Info label="Profession" value={patient.profession} />
              <Info label="Téléphone" value={patient.phone} />
              <Info label="Email" value={patient.email} />
              <Info label="Ville" value={patient.city} />
              <Info label="Adresse" value={patient.address} />
              <Info label="Couverture" value={INSURANCE_LABELS[patient.insurance]} />
              <Info label="N° d'immatriculation" value={patient.insuranceNumber} />
            </dl>
          </div>
          <div className="flex justify-between">
            <Link href={`/patients/${id}/modifier`} className="btn-secondary">Modifier</Link>
            {medical && (
              <form action={deletePatient.bind(null, id)}>
                <ConfirmButton message="Supprimer définitivement ce patient et tout son dossier ?" className="btn-danger">
                  Supprimer le patient
                </ConfirmButton>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium whitespace-pre-line">{value || "—"}</dd>
    </div>
  );
}

async function Resume({ patientId, cabinetId, patient }: {
  patientId: string;
  cabinetId: string;
  patient: { bloodGroup: string | null; allergies: string | null; medicalHistory: string | null; surgicalHistory: string | null; familyHistory: string | null; currentTreatment: string | null; notes: string | null };
}) {
  const last = await db.consultation.findMany({
    where: { patientId, cabinetId },
    orderBy: { date: "desc" },
    take: 3,
    include: { doctor: { select: { name: true } } },
  });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="card card-body lg:col-span-2">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Antécédents</h2>
          <Link href={`/patients/${patientId}/modifier`} className="text-sm text-brand-600 hover:underline">Modifier</Link>
        </div>
        <dl className="space-y-3 text-sm">
          <Info label="Groupe sanguin" value={patient.bloodGroup} />
          <Info label="Allergies" value={patient.allergies} />
          <Info label="Médicaux" value={patient.medicalHistory} />
          <Info label="Chirurgicaux" value={patient.surgicalHistory} />
          <Info label="Familiaux" value={patient.familyHistory} />
          <Info label="Traitement en cours" value={patient.currentTreatment} />
          <Info label="Notes" value={patient.notes} />
        </dl>
      </div>
      <div className="space-y-4 lg:col-span-3">
        <h2 className="section-title">Dernières consultations</h2>
        {last.length === 0 && <div className="card"><Empty>Aucune consultation.</Empty></div>}
        {last.map((c) => (
          <Link key={c.id} href={`/consultations/${c.id}`} className="card card-body block hover:border-brand-500">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{formatDate(c.date)}</span>
              <span className="text-slate-500">{c.doctor?.name}</span>
            </div>
            {c.reason && <p className="mt-1 text-sm"><span className="text-slate-500">Motif:</span> {c.reason}</p>}
            {c.diagnosis && <p className="text-sm"><span className="text-slate-500">Diagnostic:</span> {c.diagnosis}</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}

async function Consultations({ patientId, cabinetId }: { patientId: string; cabinetId: string }) {
  const rows = await db.consultation.findMany({
    where: { patientId, cabinetId },
    orderBy: { date: "desc" },
    include: { doctor: { select: { name: true } } },
  });
  return (
    <div className="card overflow-x-auto">
      {rows.length === 0 ? <Empty>Aucune consultation.</Empty> : (
        <table className="data-table">
          <thead><tr><th>Date</th><th>Motif</th><th>Diagnostic</th><th>Médecin</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td><Link className="font-medium text-brand-700 hover:underline" href={`/consultations/${c.id}`}>{formatDateTime(c.date)}</Link></td>
                <td>{c.reason ?? "—"}</td>
                <td>{c.diagnosis ?? "—"}</td>
                <td>{c.doctor?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

async function Prescriptions({ patientId, cabinetId }: { patientId: string; cabinetId: string }) {
  const rows = await db.prescription.findMany({
    where: { patientId, cabinetId },
    orderBy: { date: "desc" },
    include: { items: { orderBy: { position: "asc" } }, doctor: { select: { name: true } } },
  });
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link href={`/ordonnances/nouveau?patientId=${patientId}`} className="btn-primary">+ Nouvelle ordonnance</Link>
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Aucune ordonnance.</Empty> : (
          <table className="data-table">
            <thead><tr><th>Date</th><th>Médicaments</th><th>Médecin</th><th></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{formatDate(p.date)}</td>
                  <td>{p.items.map((i) => i.medication).join(", ")}</td>
                  <td>{p.doctor?.name ?? "—"}</td>
                  <td className="text-right"><Link className="btn-secondary btn-sm" href={`/ordonnances/${p.id}`}>Voir / imprimer</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

async function Appointments({ patientId, cabinetId }: { patientId: string; cabinetId: string }) {
  const rows = await db.appointment.findMany({
    where: { patientId, cabinetId },
    orderBy: { start: "desc" },
    include: { doctor: { select: { name: true } } },
  });
  return (
    <div className="card overflow-x-auto">
      {rows.length === 0 ? <Empty>Aucun rendez-vous.</Empty> : (
        <table className="data-table">
          <thead><tr><th>Date</th><th>Motif</th><th>Médecin</th><th>Statut</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td>{formatDateTime(a.start)}</td>
                <td>{a.reason ?? "—"}</td>
                <td>{a.doctor?.name ?? "—"}</td>
                <td><span className={`badge ${APPOINTMENT_STATUS_COLORS[a.status]}`}>{APPOINTMENT_STATUS_LABELS[a.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

async function Invoices({ patientId, cabinetId }: { patientId: string; cabinetId: string }) {
  const rows = await db.invoice.findMany({
    where: { patientId, cabinetId },
    orderBy: { date: "desc" },
    include: { payments: { select: { amount: true } } },
  });
  const due = rows.reduce((s, r) => s + invoiceBalance(r).due, 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm">Reste à payer: <span className={`font-semibold ${due > 0 ? "text-rose-600" : "text-emerald-700"}`}>{formatMAD(due)}</span></p>
        <Link href={`/factures/nouveau?patientId=${patientId}`} className="btn-primary">+ Nouvelle facture</Link>
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Aucune facture.</Empty> : (
          <table className="data-table">
            <thead><tr><th>N°</th><th>Date</th><th className="text-right">Total</th><th className="text-right">Payé</th><th className="text-right">Reste</th></tr></thead>
            <tbody>
              {rows.map((inv) => {
                const b = invoiceBalance(inv);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td><Link className="font-medium text-brand-700 hover:underline" href={`/factures/${inv.id}`}>{inv.number}</Link></td>
                    <td>{formatDate(inv.date)}</td>
                    <td className="text-right">{formatMAD(b.net)}</td>
                    <td className="text-right">{formatMAD(b.paid)}</td>
                    <td className={`text-right font-medium ${b.due > 0 ? "text-rose-600" : "text-emerald-700"}`}>{formatMAD(b.due)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
