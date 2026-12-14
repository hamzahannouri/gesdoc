"use client";

import { useState } from "react";

type Item = { key: number; medication: string; dosage: string; posology: string; duration: string; quantity: string };

const POSOLOGY_HINTS = [
  "1 comprimé 3 fois par jour après les repas",
  "1 comprimé matin et soir",
  "1 comprimé le soir au coucher",
  "1 sachet 3 fois par jour",
  "1 cuillère à café 3 fois par jour",
  "2 pulvérisations 2 fois par jour",
  "Application locale 2 fois par jour",
  "1 gélule par jour",
];

let counter = 1;
const blank = (): Item => ({ key: counter++, medication: "", dosage: "", posology: "", duration: "", quantity: "" });

export function PrescriptionItems({ knownMeds, initial }: { knownMeds: string[]; initial?: Omit<Item, "key">[] }) {
  const [items, setItems] = useState<Item[]>(() => (initial?.length ? initial.map((i) => ({ ...i, key: counter++ })) : [blank()]));
  const update = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  return (
    <div className="space-y-3">
      <datalist id="meds">{knownMeds.map((m) => <option key={m} value={m} />)}</datalist>
      <datalist id="posology">{POSOLOGY_HINTS.map((m) => <option key={m} value={m} />)}</datalist>
      {items.map((it, idx) => (
        <div key={it.key} className="rounded-lg border border-slate-200 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">{idx + 1}.</span>
            {items.length > 1 && (
              <button type="button" className="text-sm text-rose-600 hover:underline" onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}>Retirer</button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-6">
            <input className="input sm:col-span-4" name="medication" list="meds" placeholder="Médicament (ex. Doliprane)" value={it.medication} onChange={(e) => update(it.key, { medication: e.target.value })} />
            <input className="input sm:col-span-2" name="dosage" placeholder="Dosage (ex. 1 g)" value={it.dosage} onChange={(e) => update(it.key, { dosage: e.target.value })} />
            <input className="input sm:col-span-4" name="posology" list="posology" placeholder="Posologie" value={it.posology} onChange={(e) => update(it.key, { posology: e.target.value })} />
            <input className="input" name="duration" placeholder="Durée" value={it.duration} onChange={(e) => update(it.key, { duration: e.target.value })} />
            <input className="input" name="quantity" placeholder="Qté (ex. 2 boîtes)" value={it.quantity} onChange={(e) => update(it.key, { quantity: e.target.value })} />
          </div>
        </div>
      ))}
      <button type="button" className="btn-secondary" onClick={() => setItems((l) => [...l, blank()])}>+ Ajouter un médicament</button>
    </div>
  );
}
