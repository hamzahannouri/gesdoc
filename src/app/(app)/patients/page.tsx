import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { age, formatDate } from "@/lib/format";
import { INSURANCE_LABELS } from "@/lib/labels";
import { Empty } from "@/components/empty";
import type { Prisma } from "@/generated/prisma/client";

export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  const where: Prisma.PatientWhereInput = { cabinetId: user.cabinetId };
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    where.AND = terms.map((t) => {
      const n = Number(t);
      return {
        OR: [
          { lastName: { contains: t, mode: "insensitive" } },
          { firstName: { contains: t, mode: "insensitive" } },
          { cin: { contains: t, mode: "insensitive" } },
          { phone: { contains: t } },
          ...(Number.isInteger(n) ? [{ fileNumber: n }] : []),
        ],
      } satisfies Prisma.PatientWhereInput;
    });
  }

  const [patients, total] = await Promise.all([
    db.patient.findMany({ where, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], take: 100 }),
    db.patient.count({ where: { cabinetId: user.cabinetId } }),
  ]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Patients</h1>
          <p className="text-sm text-slate-500">{total} patient{total > 1 ? "s" : ""} au total</p>
        </div>
        <Link href="/patients/nouveau" className="btn-primary">+ Nouveau patient</Link>
      </div>

      <form className="mb-4 flex gap-2" role="search">
        <input className="input max-w-md" name="q" defaultValue={q} placeholder="Rechercher: nom, prénom, CIN, téléphone, n° dossier…" />
        <button className="btn-secondary">Rechercher</button>
      </form>

      <div className="card overflow-x-auto">
        {patients.length === 0 ? (
          <Empty>{q ? "Aucun patient ne correspond à la recherche." : "Aucun patient pour le moment."}</Empty>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Nom</th>
                <th>Âge</th>
                <th>Téléphone</th>
                <th>CIN</th>
                <th>Couverture</th>
                <th>Créé le</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="text-slate-500">{p.fileNumber}</td>
                  <td>
                    <Link href={`/patients/${p.id}`} className="font-medium text-brand-700 hover:underline">
                      {p.lastName} {p.firstName}
                    </Link>
                  </td>
                  <td>{age(p.birthDate) ?? "—"}</td>
                  <td>{p.phone ?? "—"}</td>
                  <td>{p.cin ?? "—"}</td>
                  <td>{INSURANCE_LABELS[p.insurance]}</td>
                  <td className="text-slate-500">{formatDate(p.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
