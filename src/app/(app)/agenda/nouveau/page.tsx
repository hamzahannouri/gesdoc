import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createAppointment } from "@/lib/actions/appointments";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PatientPicker } from "@/components/patient-picker";
import { todayISO } from "@/lib/format";

export default async function NewAppointmentPage({ searchParams }: PageProps<"/agenda/nouveau">) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = typeof sp.date === "string" ? sp.date : todayISO();
  const patientId = typeof sp.patientId === "string" ? sp.patientId : null;

  const [patient, doctors] = await Promise.all([
    patientId ? db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } }) : null,
    db.user.findMany({
      where: { cabinetId: user.cabinetId, active: true, role: { in: ["ADMIN", "MEDECIN"] } },
      orderBy: { name: "asc" },
    }),
  ]);
  const defaultDoctor = doctors.find((d) => d.id === user.id)?.id ?? doctors[0]?.id ?? "";

  return (
    <div className="max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="page-title">Nouveau rendez-vous</h1>
        <Link href={`/agenda?date=${date}`} className="btn-secondary">Annuler</Link>
      </div>
      <ActionForm action={createAppointment} className="card card-body space-y-4">
        <div>
          <label className="label">Patient</label>
          <PatientPicker initial={patient ? { id: patient.id, name: `${patient.lastName} ${patient.firstName}` } : null} newHref="/patients/nouveau?next=agenda" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="date">Date</label>
            <input className="input" id="date" name="date" type="date" defaultValue={date} required />
          </div>
          <div>
            <label className="label" htmlFor="time">Heure</label>
            <input className="input" id="time" name="time" type="time" step={300} defaultValue="09:00" required />
          </div>
          <div>
            <label className="label" htmlFor="duration">Durée</label>
            <select className="input" id="duration" name="duration" defaultValue="20">
              {[10, 15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </div>
        </div>
        {doctors.length > 0 && (
          <div>
            <label className="label" htmlFor="doctorId">Médecin</label>
            <select className="input" id="doctorId" name="doctorId" defaultValue={defaultDoctor}>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="reason">Motif</label>
          <input className="input" id="reason" name="reason" placeholder="Contrôle, première visite, douleur…" />
        </div>
        <div>
          <label className="label" htmlFor="notes">Notes</label>
          <textarea className="input" id="notes" name="notes" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" name="force" value="1" /> Forcer même si le créneau est déjà pris
        </label>
        <div className="flex justify-end">
          <SubmitButton>Enregistrer le rendez-vous</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
