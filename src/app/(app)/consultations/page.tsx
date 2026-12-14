import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { Empty } from "@/components/empty";

export const metadata: Metadata = { title: "Consultations" };

export default async function ConsultationsPage({ searchParams }: PageProps<"/consultations">) {
  const user = await requireMedical();
  const sp = await searchParams;
  const mine = sp.mine === "1";
  const rows = await db.consultation.findMany({
    where: { cabinetId: user.cabinetId, ...(mine ? { doctorId: user.id } : {}) },
    orderBy: { date: "desc" },
    take: 100,
    include: { patient: { select: { id: true, firstName: true, lastName: true } }, doctor: { select: { name: true } } },
  });
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Consultations</h1>
        <div className="flex gap-2">
          <Link href={mine ? "/consultations" : "/consultations?mine=1"} className="btn-secondary">{mine ? "Tout le cabinet" : "Mes consultations"}</Link>
          <Link href="/consultations/nouveau" className="btn-primary">+ Nouvelle consultation</Link>
        </div>
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Aucune consultation.</Empty> : (
          <table className="data-table">
            <thead><tr><th>Date</th><th>Patient</th><th>Motif</th><th>Diagnostic</th><th>Médecin</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap"><Link href={`/consultations/${c.id}`} className="font-medium text-brand-700 hover:underline">{formatDateTime(c.date)}</Link></td>
                  <td><Link href={`/patients/${c.patient.id}`} className="hover:underline">{c.patient.lastName} {c.patient.firstName}</Link></td>
                  <td>{c.reason ?? "—"}</td>
                  <td>{c.diagnosis ?? "—"}</td>
                  <td>{c.doctor?.name ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
