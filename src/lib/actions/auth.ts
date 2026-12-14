"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/session";
import { FormError, handle, oneOf, req, str, type ActionState } from "@/lib/form";
import { Specialty } from "@/generated/prisma/enums";

const SPECIALTIES = Object.values(Specialty);

const DEFAULT_ACTS: Record<string, { label: string; price: number }[]> = {
  DENTISTE: [
    { label: "Consultation", price: 200 },
    { label: "Détartrage", price: 400 },
    { label: "Soin carie (composite)", price: 500 },
    { label: "Extraction simple", price: 300 },
    { label: "Traitement canalaire", price: 1200 },
    { label: "Couronne céramo-métallique", price: 2500 },
    { label: "Radio panoramique", price: 250 },
  ],
  DERMATOLOGUE: [
    { label: "Consultation", price: 300 },
    { label: "Dermatoscopie", price: 400 },
    { label: "Cryothérapie", price: 300 },
    { label: "Biopsie cutanée", price: 800 },
  ],
  PEDIATRE: [
    { label: "Consultation", price: 250 },
    { label: "Vaccination (acte)", price: 100 },
  ],
};

export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await handle(async () => {
    const cabinetName = req(fd, "cabinetName", "Nom du cabinet");
    const name = req(fd, "name", "Nom du médecin");
    const email = req(fd, "email", "Email").toLowerCase();
    const password = req(fd, "password", "Mot de passe");
    const specialty = oneOf(fd, "specialty", SPECIALTIES, "GENERALISTE");
    if (password.length < 8) throw new FormError("Le mot de passe doit contenir au moins 8 caractères.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new FormError("Adresse email invalide.");

    const exists = await db.user.findUnique({ where: { email } });
    if (exists) throw new FormError("Un compte existe déjà avec cet email.");

    const passwordHash = await bcrypt.hash(password, 10);
    const acts = DEFAULT_ACTS[specialty] ?? [{ label: "Consultation", price: 200 }];

    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "ADMIN",
        cabinet: {
          create: {
            name: cabinetName,
            specialty,
            city: str(fd, "city"),
            phone: str(fd, "phone"),
          },
        },
      },
    });
    await db.act.createMany({
      data: acts.map((a) => ({ cabinetId: user.cabinetId, label: a.label, price: a.price })),
    });
    await createSession({ userId: user.id, cabinetId: user.cabinetId, role: user.role });
  });
  if (res?.error) return res;
  redirect("/dashboard");
}

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await handle(async () => {
    const email = req(fd, "email", "Email").toLowerCase();
    const password = req(fd, "password", "Mot de passe");
    const user = await db.user.findUnique({ where: { email } });
    const ok = user && user.active && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new FormError("Email ou mot de passe incorrect.");
    await createSession({ userId: user.id, cabinetId: user.cabinetId, role: user.role });
  });
  if (res?.error) return res;
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
