import { INSURANCE_LABELS } from "@/lib/labels";
import { toISODate } from "@/lib/format";

type P = {
  firstName?: string | null;
  lastName?: string | null;
  sex?: string | null;
  birthDate?: Date | null;
  cin?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  profession?: string | null;
  insurance?: string | null;
  insuranceNumber?: string | null;
  bloodGroup?: string | null;
  allergies?: string | null;
  medicalHistory?: string | null;
  surgicalHistory?: string | null;
  familyHistory?: string | null;
  currentTreatment?: string | null;
  notes?: string | null;
};

function Field({ name, label, p, type = "text", placeholder, required }: {
  name: keyof P; label: string; p: P; type?: string; placeholder?: string; required?: boolean;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      <input className="input" id={name} name={name} type={type} placeholder={placeholder} required={required}
        defaultValue={(p[name] as string | null | undefined) ?? ""} />
    </div>
  );
}

function Area({ name, label, p, placeholder }: { name: keyof P; label: string; p: P; placeholder?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea className="input min-h-20" id={name} name={name} placeholder={placeholder}
        defaultValue={(p[name] as string | null | undefined) ?? ""} />
    </div>
  );
}

export function PatientFields({ patient = {}, showMedical = true }: { patient?: P; showMedical?: boolean }) {
  const p = patient;
  return (
    <div className="space-y-6">
      <section className="card card-body">
        <h2 className="section-title mb-4">Identité</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field name="lastName" label="Nom" p={p} required />
          <Field name="firstName" label="Prénom" p={p} required />
          <div>
            <label className="label" htmlFor="sex">Sexe</label>
            <select className="input" id="sex" name="sex" defaultValue={p.sex ?? ""}>
              <option value="">—</option>
              <option value="F">Femme</option>
              <option value="M">Homme</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="birthDate">Date de naissance</label>
            <input className="input" id="birthDate" name="birthDate" type="date"
              defaultValue={p.birthDate ? toISODate(new Date(p.birthDate)) : ""} />
          </div>
          <Field name="cin" label="CIN" p={p} placeholder="AB123456" />
          <Field name="profession" label="Profession" p={p} />
          <Field name="phone" label="Téléphone" p={p} type="tel" placeholder="06 .. .. .. .." />
          <Field name="email" label="Email" p={p} type="email" />
          <Field name="city" label="Ville" p={p} />
          <div className="sm:col-span-2 lg:col-span-3">
            <Field name="address" label="Adresse" p={p} />
          </div>
        </div>
      </section>

      <section className="card card-body">
        <h2 className="section-title mb-4">Couverture médicale</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="insurance">Organisme</label>
            <select className="input" id="insurance" name="insurance" defaultValue={p.insurance ?? "AUCUNE"}>
              {Object.entries(INSURANCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <Field name="insuranceNumber" label="N° d'immatriculation / affiliation" p={p} />
        </div>
      </section>

      {showMedical && (
        <section className="card card-body">
          <h2 className="section-title mb-4">Informations médicales</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="bloodGroup">Groupe sanguin</label>
              <select className="input" id="bloodGroup" name="bloodGroup" defaultValue={p.bloodGroup ?? ""}>
                <option value="">Inconnu</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <option key={g}>{g}</option>)}
              </select>
            </div>
            <Field name="allergies" label="Allergies" p={p} placeholder="Pénicilline, latex…" />
            <Area name="medicalHistory" label="Antécédents médicaux" p={p} placeholder="Diabète, HTA, asthme…" />
            <Area name="surgicalHistory" label="Antécédents chirurgicaux" p={p} />
            <Area name="familyHistory" label="Antécédents familiaux" p={p} />
            <Area name="currentTreatment" label="Traitement en cours" p={p} />
            <div className="sm:col-span-2">
              <Area name="notes" label="Notes" p={p} />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
