import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { canSeeMedical, requireUser } from "@/lib/auth";
import { dayRange, formatDateLong, formatMAD, formatTime, todayISO } from "@/lib/format";
import { AppointmentStatusSelect } from "@/components/appointment-status";
import { Empty } from "@/components/empty";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const { start, end } = dayRange(today);
  const monthStart = dayRange(`${today.slice(0, 7)}-01`).start;
  const medical = canSeeMedical(user.role);
  const c = user.cabinetId;

  const [appointments, patientsCount, newPatientsMonth, consultsToday, paidToday, paidMonth] = await Promise.all([
    db.appointment.findMany({
      where: { cabinetId: c, start: { gte: start, lt: end }, status: { not: "ANNULE" } },
      orderBy: { start: "asc" },
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, consultation: { select: { id: true } } },
    }),
    db.patient.count({ where: { cabinetId: c } }),
    db.patient.count({ where: { cabinetId: c, createdAt: { gte: monthStart } } }),
    db.consultation.count({ where: { cabinetId: c, date: { gte: start, lt: end } } }),
    db.payment.aggregate({ where: { cabinetId: c, date: { gte: start, lt: end } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { cabinetId: c, date: { gte: monthStart } }, _sum: { amount: true } }),
  ]);

  const waiting = appointments.filter((a) => a.status === "ARRIVE");
  const remaining = appointments.filter((a) => ["PLANIFIE", "CONFIRME", "ARRIVE"].includes(a.status));

  return (
    <div className="space-y-6">
      {sp.denied === "1" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">Accès réservé aux médecins / administrateurs.</div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Bonjour, {user.name}</h1>
          <p className="text-sm text-slate-500 first-letter:uppercase">{formatDateLong(new Date())}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/patients/nouveau" className="btn-secondary">+ Patient</Link>
          <Link href="/agenda/nouveau" className="btn-primary">+ Rendez-vous</Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Rendez-vous aujourd'hui" value={String(appointments.length)} sub={`${remaining.length} restant${remaining.length > 1 ? "s" : ""}`} />
        <Stat label="En salle d'attente" value={String(waiting.length)} tone={waiting.length ? "text-amber-600" : undefined} />
        <Stat label="Recette du jour" value={formatMAD(paidToday._sum.amount)} sub={`Mois: ${formatMAD(paidMonth._sum.amount)}`} />
        <Stat label="Patients" value={String(patientsCount)} sub={`+${newPatientsMonth} ce mois · ${consultsToday} consultation${consultsToday > 1 ? "s" : ""} aujourd'hui`} />
      </div>

      <section className="card">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="section-title">Rendez-vous du jour</h2>
          <Link href="/agenda" className="text-sm text-brand-600 hover:underline">Ouvrir l&apos;agenda</Link>
        </div>
        {appointments.length === 0 ? <Empty>Aucun rendez-vous aujourd&apos;hui.</Empty> : (
          <ul className="mt-2 divide-y divide-slate-100">
            {appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="w-14 font-medium tabular-nums">{formatTime(a.start)}</span>
                <Link href={`/patients/${a.patient.id}`} className="min-w-40 flex-1 font-medium text-brand-700 hover:underline">
                  {a.patient.lastName} {a.patient.firstName}
                  {a.reason && <span className="block text-xs font-normal text-slate-500">{a.reason}</span>}
                </Link>
                <AppointmentStatusSelect id={a.id} status={a.status} />
                {medical && !a.consultation && (
                  <Link href={`/consultations/nouveau?patientId=${a.patient.id}&appointmentId=${a.id}`} className="btn-primary btn-sm">Consulter</Link>
                )}
                {medical && a.consultation && (
                  <Link href={`/consultations/${a.consultation.id}`} className="btn-secondary btn-sm">Voir</Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="card card-body">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone ?? ""}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}
