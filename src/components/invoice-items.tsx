"use client";

import { useState } from "react";

type Act = { id: string; label: string; price: number };
type Item = { key: number; label: string; qty: string; price: string; tooth: string };
export type InitialItem = { label: string; price: number; tooth?: number | null };

let counter = 1;

export function InvoiceItems({ acts, initial, dentist }: { acts: Act[]; initial?: InitialItem[]; dentist?: boolean }) {
  const [items, setItems] = useState<Item[]>(() =>
    initial?.length
      ? initial.map((i) => ({ key: counter++, label: i.label, qty: "1", price: String(i.price), tooth: i.tooth ? String(i.tooth) : "" }))
      : [],
  );
  const [discount, setDiscount] = useState("0");
  const [paid, setPaid] = useState("");
  const update = (key: number, patch: Partial<Item>) => setItems((l) => l.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const add = (label = "", price = "") => setItems((l) => [...l, { key: counter++, label, qty: "1", price, tooth: "" }]);

  const total = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price.replace(",", ".")) || 0), 0);
  const net = Math.max(0, total - (Number(discount) || 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select className="input max-w-sm" value="" onChange={(e) => {
          const a = acts.find((x) => x.id === e.target.value);
          if (a) add(a.label, String(a.price));
        }}>
          <option value="">+ Ajouter un acte du catalogue…</option>
          {acts.map((a) => <option key={a.id} value={a.id}>{a.label} — {a.price} DH</option>)}
        </select>
        <button type="button" className="btn-secondary" onClick={() => add()}>+ Ligne libre</button>
      </div>

      {items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>Acte</th>{dentist && <th className="w-20">Dent</th>}<th className="w-20">Qté</th><th className="w-32">Prix unit. (DH)</th><th className="w-28 text-right">Montant</th><th className="w-8"></th></tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.key}>
                  <td>
                    <input className="input" name="itemLabel" value={i.label} onChange={(e) => update(i.key, { label: e.target.value })} required />
                    {!dentist && <input type="hidden" name="itemTooth" value="" />}
                  </td>
                  {dentist && <td><input className="input" name="itemTooth" inputMode="numeric" value={i.tooth} onChange={(e) => update(i.key, { tooth: e.target.value })} /></td>}
                  <td><input className="input" name="itemQty" type="number" min="1" value={i.qty} onChange={(e) => update(i.key, { qty: e.target.value })} /></td>
                  <td><input className="input" name="itemPrice" inputMode="decimal" value={i.price} onChange={(e) => update(i.key, { price: e.target.value })} required /></td>
                  <td className="text-right font-medium">{((Number(i.qty) || 0) * (Number(i.price.replace(",", ".")) || 0)).toFixed(2)}</td>
                  <td><button type="button" aria-label="Retirer" className="text-rose-600" onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="ml-auto grid max-w-sm gap-2 text-sm">
        <div className="flex justify-between"><span>Total</span><strong>{total.toFixed(2)} DH</strong></div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="discount">Remise (DH)</label>
          <input className="input w-32 text-right" id="discount" name="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base"><span>Net à payer</span><strong>{net.toFixed(2)} DH</strong></div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <label htmlFor="paid">Payé maintenant</label>
          <div className="flex gap-1">
            <input className="input w-32 text-right" id="paid" name="paid" inputMode="decimal" placeholder="0.00" value={paid} onChange={(e) => setPaid(e.target.value)} />
            <button type="button" className="btn-secondary btn-sm" onClick={() => setPaid(net.toFixed(2))}>Tout</button>
          </div>
        </div>
      </div>
    </div>
  );
}
