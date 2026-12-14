import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDaysISO, dayRange, formatDate, formatMAD, todayISO } from "@/lib/format";
import { PAYMENT_METHOD_LABELS } from "@/lib/labels";
import { invoiceBalance } from "@/lib/invoices";
import { Empty } from "@/components/empty";

export const metadata: Metadata = { title: "Facturation" };

export default async function InvoicesPage({ searchParams }: PageProps<"/factures">) {
  const user = await requireUser();
  const sp = await searchParams;
  const valid = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const to = valid(sp.to) ? (sp.to as string) : todayISO();
  const from = valid(sp.from) ? (sp.from as string) : addDaysISO(to, -29);
  const unpaidOnly = sp.unpaid === "1";
  const range = { gte: dayRange(from).start, lt: dayRange(to).end };

  const [invoices, payments] = await Promise.all([
    db.invoice.findMany({
      where: { cabinetId: user.cabinetId, date: range },
      orderBy: [{ date: "desc" }, { number: "desc" }],
      include: { patient: { select: { id: true, firstName: true, lastName: true } }, payments: { select: { amount: true } } },
    }),
    db.payment.groupBy({
      by: ["method"],
      where: { cabinetId: user.cabinetId, date: range },
      _sum: { amount: true },
    }),
  ]);

  const rows = invoices.map((inv) => ({ inv, b: invoiceBalance(inv) })).filter((r) => !unpaidOnly || r.b.due > 0);
  const billed = invoices.reduce((s, i) => s + invoiceBalance(i).net, 0);
  const collected = payments.reduce((s, p) => s + Number(p._sum.amount ?? 0), 0);
  const outstanding = invoices.reduce((s, i) => s + invoiceBalance(i).due, 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Facturation</h1>
        <Link href="/factures/nouveau" className="btn-primary">+ Nouvelle facture</Link>
      </div>

      <form className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <div><label className="label" htmlFor="from">Du</label><input className="input" type="date" id="from" name="from" defaultValue={from} /></div>
        <div><label className="label" htmlFor="to">Au</label><input className="input" type="date" id="to" name="to" defaultValue={to} /></div>
        <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="unpaid" value="1" defaultChecked={unpaidOnly} /> Impayées seulement</label>
        <button className="btn-secondary">Filtrer</button>
      </form>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Facturé" value={formatMAD(billed)} />
        <Stat label="Encaissé" value={formatMAD(collected)} sub={payments.map((p) => `${PAYMENT_METHOD_LABELS[p.method]}: ${formatMAD(p._sum.amount)}`).join(" · ")} />
        <Stat label="Reste à encaisser" value={formatMAD(outstanding)} tone={outstanding > 0 ? "text-rose-600" : undefined} />
      </div>

      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Aucune facture sur la période.</Empty> : (
          <table className="data-table">
            <thead><tr><th>N°</th><th>Date</th><th>Patient</th><th className="text-right">Net</th><th className="text-right">Payé</th><th className="text-right">Reste</th></tr></thead>
            <tbody>
              {rows.map(({ inv, b }) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td><Link href={`/factures/${inv.id}`} className="font-medium text-brand-700 hover:underline">{inv.number}</Link></td>
                  <td>{formatDate(inv.date)}</td>
                  <td><Link href={`/patients/${inv.patient.id}`} className="hover:underline">{inv.patient.lastName} {inv.patient.firstName}</Link></td>
                  <td className="text-right">{formatMAD(b.net)}</td>
                  <td className="text-right">{formatMAD(b.paid)}</td>
                  <td className={`text-right font-medium ${b.due > 0 ? "text-rose-600" : "text-emerald-700"}`}>{b.due > 0 ? formatMAD(b.due) : "Payée"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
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
