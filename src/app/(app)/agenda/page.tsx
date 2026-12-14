import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { canSeeMedical, requireUser } from "@/lib/auth";
import { addDaysISO, dayRange, formatDateLong, formatTime, todayISO } from "@/lib/format";
import { AppointmentStatusSelect } from "@/components/appointment-status";
import { Empty } from "@/components/empty";
import { deleteAppointment } from "@/lib/actions/appointments";
import { ConfirmButton } from "@/components/confirm-button";

export const metadata: Metadata = { title: "Agenda" };

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayISO();
  const doctorId = typeof sp.doctor === "string" ? sp.doctor : "";
  const { start, end } = dayRange(date);

  // semaine (lundi → dimanche) contenant la date
  const dow = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDaysISO(date, -dow);
  const week = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i));
  const weekRange = { start: dayRange(week[0]).start, end: dayRange(week[6]).end };

  const doctorFilter = doctorId ? { doctorId } : {};
  const [appointments, weekAppts, doctors] = await Promise.all([
    db.appointment.findMany({
      where: { cabinetId: user.cabinetId, start: { gte: start, lt: end }, ...doctorFilter },
      orderBy: { start: "asc" },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, phone: true } },
        doctor: { select: { name: true } },
        consultation: { select: { id: true } },
      },
    }),
    db.appointment.findMany({
      where: { cabinetId: user.cabinetId, start: { gte: weekRange.start, lt: weekRange.end }, status: { not: "ANNULE" }, ...doctorFilter },
      select: { start: true },
    }),
    db.user.findMany({
      where: { cabinetId: user.cabinetId, active: true, role: { in: ["ADMIN", "MEDECIN"] } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const countByDay = new Map<string, number>();
  for (const a of weekAppts) {
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(a.start);
    countByDay.set(d, (countByDay.get(d) ?? 0) + 1);
  }
  const medical = canSeeMedical(user.role);
  const qs = (d: string) => `/agenda?date=${d}${doctorId ? `&doctor=${doctorId}` : ""}`;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Agenda</h1>
          <p className="text-sm text-slate-500 first-letter:uppercase">{formatDateLong(start)}</p>
        </div>
        <Link href={`/agenda/nouveau?date=${date}`} className="btn-primary">+ Nouveau rendez-vous</Link>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs(addDaysISO(date, -7))} className="btn-secondary btn-sm" aria-label="Semaine précédente">«</Link>
        <div className="flex flex-1 gap-1 overflow-x-auto">
          {week.map((d, i) => {
            const n = countByDay.get(d) ?? 0;
            const active = d === date;
            return (
              <Link key={d} href={qs(d)} className={`min-w-16 flex-1 rounded-lg border px-2 py-1.5 text-center text-sm ${active ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 bg-white hover:border-brand-500"} ${d === todayISO() && !active ? "font-semibold text-brand-700" : ""}`}>
                <div className="text-xs opacity-80">{WEEKDAYS[i]}</div>
                <div>{Number(d.slice(8))}</div>
                <div className={`text-[10px] ${active ? "text-white/80" : "text-slate-400"}`}>{n > 0 ? `${n} rdv` : "·"}</div>
              </Link>
            );
          })}
        </div>
        <Link href={qs(addDaysISO(date, 7))} className="btn-secondary btn-sm" aria-label="Semaine suivante">»</Link>
        <Link href="/agenda" className="btn-secondary btn-sm">Aujourd&apos;hui</Link>
      </div>

      {doctors.length > 1 && (
        <form className="mb-4 flex items-center gap-2 text-sm">
          <input type="hidden" name="date" value={date} />
          <label htmlFor="doctor" className="text-slate-600">Médecin:</label>
          <select id="doctor" name="doctor" defaultValue={doctorId} className="input w-auto py-1">
            <option value="">Tous</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button className="btn-secondary btn-sm">Filtrer</button>
        </form>
      )}

      <div className="card overflow-x-auto">
        {appointments.length === 0 ? (
          <Empty>Aucun rendez-vous ce jour.</Empty>
        ) : (
          <table className="data-table">
            <thead>
              <tr><th>Heure</th><th>Patient</th><th>Motif</th>{doctors.length > 1 && <th>Médecin</th>}<th>Statut</th><th></th></tr>
            </thead>
            <tbody>
              {appointments.map((a) => (
                <tr key={a.id} className={a.status === "ANNULE" ? "opacity-50" : ""}>
                  <td className="font-medium whitespace-nowrap">{formatTime(a.start)}<span className="text-slate-400"> – {formatTime(a.end)}</span></td>
                  <td>
                    <Link href={`/patients/${a.patient.id}`} className="font-medium text-brand-700 hover:underline">
                      {a.patient.lastName} {a.patient.firstName}
                    </Link>
                    {a.patient.phone && <div className="text-xs text-slate-500">{a.patient.phone}</div>}
                  </td>
                  <td>{a.reason ?? "—"}</td>
                  {doctors.length > 1 && <td>{a.doctor?.name ?? "—"}</td>}
                  <td><AppointmentStatusSelect id={a.id} status={a.status} /></td>
                  <td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-2">
                      {medical && (a.consultation ? (
                        <Link href={`/consultations/${a.consultation.id}`} className="btn-secondary btn-sm">Consultation</Link>
                      ) : (
                        a.status !== "ANNULE" && <Link href={`/consultations/nouveau?patientId=${a.patient.id}&appointmentId=${a.id}`} className="btn-primary btn-sm">Consulter</Link>
                      ))}
                      <form action={deleteAppointment.bind(null, a.id)}>
                        <ConfirmButton message="Supprimer ce rendez-vous ?" className="btn-secondary btn-sm">✕</ConfirmButton>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
