import { SPECIALTY_FIELDS } from "@/lib/specialties";
import { localTime, toISODate, todayISO } from "@/lib/format";

type C = {
  date?: Date;
  reason?: string | null;
  history?: string | null;
  examination?: string | null;
  diagnosis?: string | null;
  plan?: string | null;
  notes?: string | null;
  weightKg?: number | null;
  heightCm?: number | null;
  temperatureC?: number | null;
  systolic?: number | null;
  diastolic?: number | null;
  pulse?: number | null;
  glycemia?: number | null;
  specialtyData?: unknown;
};

function Vital({ name, label, unit, c, step = "any" }: { name: keyof C; label: string; unit: string; c: C; step?: string }) {
  const v = c[name];
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="relative">
        <input className="input pr-12" id={name} name={name} type="number" step={step} inputMode="decimal" defaultValue={v === null || v === undefined ? "" : String(v)} />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">{unit}</span>
      </div>
    </div>
  );
}

function Area({ name, label, c, rows = 3, placeholder }: { name: keyof C; label: string; c: C; rows?: number; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea className="input" id={name} name={name} rows={rows} placeholder={placeholder} defaultValue={(c[name] as string | null | undefined) ?? ""} />
    </div>
  );
}

export function ConsultationFields({ c = {}, specialty, defaultReason }: { c?: C; specialty: string; defaultReason?: string | null }) {
  const spec = SPECIALTY_FIELDS[specialty];
  const sd = (c.specialtyData ?? {}) as Record<string, string>;
  return (
    <div className="space-y-6">
      <section className="card card-body grid gap-4 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor="date">Date</label>
          <input className="input" id="date" name="date" type="date" defaultValue={c.date ? toISODate(c.date) : todayISO()} required />
        </div>
        <div>
          <label className="label" htmlFor="time">Heure</label>
          <input className="input" id="time" name="time" type="time" defaultValue={localTime(c.date ?? new Date())} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="reason">Motif de consultation</label>
          <input className="input" id="reason" name="reason" defaultValue={c.reason ?? defaultReason ?? ""} />
        </div>
      </section>

      <section className="card card-body">
        <h2 className="section-title mb-4">Constantes</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Vital name="weightKg" label="Poids" unit="kg" c={c} />
          <Vital name="heightCm" label="Taille" unit="cm" c={c} />
          <Vital name="temperatureC" label="Température" unit="°C" c={c} />
          <Vital name="pulse" label="Pouls" unit="bpm" c={c} step="1" />
          <Vital name="systolic" label="TA systolique" unit="mmHg" c={c} step="1" />
          <Vital name="diastolic" label="TA diastolique" unit="mmHg" c={c} step="1" />
          <Vital name="glycemia" label="Glycémie" unit="g/L" c={c} />
        </div>
      </section>

      <section className="card card-body grid gap-4">
        <Area name="history" label="Histoire de la maladie / anamnèse" c={c} />
        <Area name="examination" label="Examen clinique" c={c} rows={4} />
      </section>

      {spec && (
        <section className="card card-body">
          <h2 className="section-title mb-4">{spec.title}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {spec.fields.map((f) => {
              const id = `sp_${f.key}`;
              const dv = sd[f.key] ?? "";
              return (
                <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                  <label className="label" htmlFor={id}>{f.label}</label>
                  {f.type === "textarea" ? (
                    <textarea className="input" id={id} name={id} rows={2} placeholder={f.placeholder} defaultValue={dv} />
                  ) : f.type === "select" ? (
                    <select className="input" id={id} name={id} defaultValue={dv}>
                      <option value="">—</option>
                      {f.options!.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input className="input" id={id} name={id} type={f.type === "date" ? "date" : "text"} placeholder={f.placeholder} defaultValue={dv} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card card-body grid gap-4">
        <Area name="diagnosis" label="Diagnostic" c={c} rows={2} />
        <Area name="plan" label="Conduite à tenir / traitement" c={c} />
        <Area name="notes" label="Notes privées" c={c} rows={2} />
      </section>
    </div>
  );
}
