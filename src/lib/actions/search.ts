"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export type PatientHit = { id: string; name: string; fileNumber: number; phone: string | null; cin: string | null };

export async function searchPatients(q: string): Promise<PatientHit[]> {
  const user = await requireUser();
  const terms = q.trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (terms.length === 0) return [];
  const rows = await db.patient.findMany({
    where: {
      cabinetId: user.cabinetId,
      AND: terms.map((t) => ({
        OR: [
          { lastName: { contains: t, mode: "insensitive" as const } },
          { firstName: { contains: t, mode: "insensitive" as const } },
          { cin: { contains: t, mode: "insensitive" as const } },
          { phone: { contains: t } },
          ...(/^\d+$/.test(t) ? [{ fileNumber: Number(t) }] : []),
        ],
      })),
    },
    orderBy: [{ lastName: "asc" }],
    take: 10,
    select: { id: true, firstName: true, lastName: true, fileNumber: true, phone: true, cin: true },
  });
  return rows.map((r) => ({ id: r.id, name: `${r.lastName} ${r.firstName}`, fileNumber: r.fileNumber, phone: r.phone, cin: r.cin }));
}
