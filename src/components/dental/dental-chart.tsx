"use client";

import { useActionState, useState, useTransition } from "react";
import { addTreatment, deleteTreatment, saveTooth, setTreatmentStatus } from "@/lib/actions/dental";
import {
  TOOTH_STATUS_COLORS,
  TOOTH_STATUS_LABELS,
  TREATMENT_STATUS_LABELS,
} from "@/lib/labels";

type ToothRec = { tooth: number; status: string; notes: string | null };
type Treatment = { id: string; tooth: number | null; label: string; price: number | null; status: string; date: string; notes: string | null };
type Act = { id: string; label: string; price: number };

const ADULT = {
  upper: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  lower: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
};
const CHILD = {
  upper: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65],
  lower: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75],
};

function isMolar(n: number) {
  const d = n % 10;
  return n >= 50 ? d >= 4 : d >= 6;
}

function Tooth({ n, rec, selected, hasPlan, onClick, upper }: {
  n: number; rec?: ToothRec; selected: boolean; hasPlan: boolean; onClick: () => void; upper: boolean;
}) {
  const status = rec?.status ?? "SAIN";
  const fill = TOOTH_STATUS_COLORS[status];
  const gone = status === "EXTRAIT" || status === "ABSENT";
  const w = isMolar(n) ? 34 : 26;
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Dent ${n} — ${TOOTH_STATUS_LABELS[status]}${rec?.notes ? `: ${rec.notes}` : ""}`}
      className={`flex flex-col items-center gap-1 rounded-md p-1 transition ${selected ? "bg-brand-100 ring-2 ring-brand-500" : "hover:bg-slate-100"}`}
    >
      {upper && <span className="text-[11px] font-medium text-slate-500">{n}</span>}
      <svg width={w} height="40" viewBox={`0 0 ${w} 40`} aria-hidden>
        <rect x="1.5" y="1.5" width={w - 3} height="37" rx="8" fill={fill} stroke={gone ? "#a1a1aa" : "#475569"} strokeWidth="1.5" strokeDasharray={gone ? "3 3" : undefined} />
        {gone && <path d={`M5 6 L${w - 5} 34 M${w - 5} 6 L5 34`} stroke="#71717a" strokeWidth="1.5" />}
        {status === "IMPLANT" && <path d={`M${w / 2} 8 V32 M${w / 2 - 5} 14 H${w / 2 + 5} M${w / 2 - 5} 20 H${w / 2 + 5} M${w / 2 - 5} 26 H${w / 2 + 5}`} stroke="#065f46" strokeWidth="1.5" />}
        {hasPlan && <circle cx={w - 7} cy="8" r="4" fill="#0f6f66" />}
      </svg>
      {!upper && <span className="text-[11px] font-medium text-slate-500">{n}</span>}
    </button>
  );
}

export function DentalChart({ patientId, teeth, treatments, acts }: {
  patientId: string; teeth: ToothRec[]; treatments: Treatment[]; acts: Act[];
}) {
  const [child, setChild] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const byTooth = new Map(teeth.map((t) => [t.tooth, t]));
  const planned = new Set(treatments.filter((t) => t.status !== "TERMINE" && t.tooth).map((t) => t.tooth!));
  const set = child ? CHILD : ADULT;
  const current = selected ? byTooth.get(selected) : undefined;

  const [toothState, toothAction, toothPending] = useActionState(saveTooth.bind(null, patientId), undefined);
  const [txState, txAction, txPending] = useActionState(addTreatment.bind(null, patientId), undefined);
  const [price, setPrice] = useState("");
  const [label, setLabel] = useState("");
  const [, startTransition] = useTransition();

  const row = (list: number[], upper: boolean) => (
    <div className="flex justify-center gap-0.5">
      {list.map((n, i) => (
        <div key={n} className={`flex ${i === list.length / 2 ? "ml-3 border-l border-slate-300 pl-3" : ""}`}>
          <Tooth n={n} rec={byTooth.get(n)} selected={selected === n} hasPlan={planned.has(n)} upper={upper} onClick={() => setSelected(n)} />
        </div>
      ))}
    </div>
  );

  const visibleTx = selected ? treatments.filter((t) => t.tooth === selected) : treatments;

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="card card-body xl:col-span-2">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-title">Schéma dentaire (FDI)</h2>
          <div className="flex rounded-lg border border-slate-300 p-0.5 text-xs">
            <button type="button" onClick={() => setChild(false)} className={`rounded-md px-2.5 py-1 ${!child ? "bg-brand-600 text-white" : ""}`}>Permanentes</button>
            <button type="button" onClick={() => setChild(true)} className={`rounded-md px-2.5 py-1 ${child ? "bg-brand-600 text-white" : ""}`}>Temporaires</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="mx-auto w-max space-y-3 py-2">
            {row(set.upper, true)}
            <div className="border-t border-dashed border-slate-300" />
            {row(set.lower, false)}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-600">
          {Object.entries(TOOTH_STATUS_LABELS).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm border border-slate-400" style={{ background: TOOTH_STATUS_COLORS[k] }} />
              {l}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-brand-600" /> Soin planifié</span>
        </div>
      </div>

      <div className="space-y-4">
        {selected ? (
          <form key={`tooth-${selected}`} action={toothAction} className="card card-body space-y-3">
            <h3 className="section-title">Dent {selected}</h3>
            <input type="hidden" name="tooth" value={selected} />
            <div>
              <label className="label" htmlFor="status">État</label>
              <select className="input" id="status" name="status" defaultValue={current?.status ?? "SAIN"}>
                {Object.entries(TOOTH_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="tnotes">Notes</label>
              <textarea className="input min-h-16" id="tnotes" name="notes" defaultValue={current?.notes ?? ""} />
            </div>
            {toothState?.error && <p className="text-sm text-rose-600">{toothState.error}</p>}
            <button className="btn-primary w-full" disabled={toothPending}>{toothPending ? "…" : "Enregistrer l'état"}</button>
          </form>
        ) : (
          <div className="card card-body text-sm text-slate-500">Cliquez sur une dent pour modifier son état ou planifier un soin.</div>
        )}

        <form key={`tx-${selected ?? "all"}`} action={(fd) => { txAction(fd); setLabel(""); setPrice(""); }} className="card card-body space-y-3">
          <h3 className="section-title">Ajouter un soin {selected ? `(dent ${selected})` : ""}</h3>
          <input type="hidden" name="tooth" value={selected ?? ""} />
          <div>
            <label className="label" htmlFor="act">Acte</label>
            <select className="input" id="act" value="" onChange={(e) => {
              const a = acts.find((x) => x.id === e.target.value);
              if (a) { setLabel(a.label); setPrice(String(a.price)); }
            }}>
              <option value="">Choisir dans le catalogue…</option>
              {acts.map((a) => <option key={a.id} value={a.id}>{a.label} — {a.price} DH</option>)}
            </select>
          </div>
          <input className="input" name="label" placeholder="Libellé de l'acte" value={label} onChange={(e) => setLabel(e.target.value)} required />
          <div className="grid grid-cols-2 gap-2">
            <input className="input" name="price" type="number" step="0.01" min="0" placeholder="Prix (DH)" value={price} onChange={(e) => setPrice(e.target.value)} />
            <select className="input" name="status" defaultValue="PLANIFIE">
              {Object.entries(TREATMENT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {txState?.error && <p className="text-sm text-rose-600">{txState.error}</p>}
          <button className="btn-secondary w-full" disabled={txPending}>Ajouter au plan de traitement</button>
        </form>
      </div>

      <div className="card overflow-x-auto xl:col-span-3">
        <div className="flex items-center justify-between px-5 pt-4">
          <h3 className="section-title">Plan de traitement {selected ? `— dent ${selected}` : ""}</h3>
          {selected && <button type="button" className="text-sm text-brand-600 hover:underline" onClick={() => setSelected(null)}>Voir toutes les dents</button>}
        </div>
        {visibleTx.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">Aucun soin enregistré.</p>
        ) : (
          <table className="data-table mt-3">
            <thead><tr><th>Dent</th><th>Acte</th><th className="text-right">Prix</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {visibleTx.map((t) => (
                <tr key={t.id}>
                  <td>{t.tooth ?? "—"}</td>
                  <td>{t.label}</td>
                  <td className="text-right">{t.price !== null ? `${t.price.toFixed(2)} DH` : "—"}</td>
                  <td>
                    <select className="input py-1" value={t.status} onChange={(e) => startTransition(() => setTreatmentStatus(t.id, e.target.value))}>
                      {Object.entries(TREATMENT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </td>
                  <td className="text-right">
                    <button type="button" className="text-sm text-rose-600 hover:underline" onClick={() => {
                      if (confirm("Supprimer ce soin ?")) startTransition(() => deleteTreatment(t.id));
                    }}>Supprimer</button>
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
