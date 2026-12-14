import Link from "next/link";
import { db } from "@/lib/db";
import { DentalChart } from "./dental-chart";
import { formatMAD } from "@/lib/format";

export async function DentalTab({ patientId, cabinetId }: { patientId: string; cabinetId: string }) {
  const [teeth, treatments, acts] = await Promise.all([
    db.toothRecord.findMany({ where: { patientId, cabinetId } }),
    db.dentalTreatment.findMany({ where: { patientId, cabinetId }, orderBy: { date: "desc" } }),
    db.act.findMany({ where: { cabinetId, active: true }, orderBy: { label: "asc" } }),
  ]);
  const planned = treatments.filter((t) => t.status !== "TERMINE").reduce((s, t) => s + Number(t.price ?? 0), 0);
  return (
    <div className="space-y-4">
      <DentalChart
        patientId={patientId}
        teeth={teeth.map((t) => ({ tooth: t.tooth, status: t.status, notes: t.notes }))}
        treatments={treatments.map((t) => ({
          id: t.id,
          tooth: t.tooth,
          label: t.label,
          price: t.price === null ? null : Number(t.price),
          status: t.status,
          date: t.date.toISOString(),
          notes: t.notes,
        }))}
        acts={acts.map((a) => ({ id: a.id, label: a.label, price: Number(a.price) }))}
      />
      <div className="flex items-center justify-between text-sm">
        <span>Plan de traitement restant: <strong>{formatMAD(planned)}</strong></span>
        <Link href={`/factures/nouveau?patientId=${patientId}&from=dentaire`} className="btn-secondary">
          Facturer les actes terminés
        </Link>
      </div>
    </div>
  );
}
