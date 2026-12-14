import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import { readSession } from "./session";
import type { Role } from "@/generated/prisma/enums";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  cabinetId: string;
  cabinetName: string;
  specialty: string;
};

/**
 * Data Access Layer entry point. Every page and server action calls this
 * first and scopes all queries with the returned `cabinetId`.
 */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const session = await readSession();
  if (!session) redirect("/login");

  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { cabinet: { select: { name: true, specialty: true } } },
  });
  if (!user || !user.active || user.cabinetId !== session.cabinetId) redirect("/login");

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    cabinetId: user.cabinetId,
    cabinetName: user.cabinet.name,
    specialty: user.cabinet.specialty,
  };
});

/** Médecins et admin: accès au dossier médical (consultations, ordonnances). */
export function canSeeMedical(role: Role) {
  return role === "ADMIN" || role === "MEDECIN";
}

export async function requireMedical() {
  const user = await requireUser();
  if (!canSeeMedical(user.role)) redirect("/dashboard?denied=1");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard?denied=1");
  return user;
}
