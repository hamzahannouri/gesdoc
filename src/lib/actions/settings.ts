"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { FormError, handle, num, oneOf, req, str, type ActionState } from "@/lib/form";
import { Role, Specialty } from "@/generated/prisma/enums";

export async function updateCabinet(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const res = await handle(async () => {
    await db.cabinet.update({
      where: { id: user.cabinetId },
      data: {
        name: req(fd, "name", "Nom du cabinet"),
        specialty: oneOf(fd, "specialty", Object.values(Specialty), "GENERALISTE"),
        phone: str(fd, "phone"),
        email: str(fd, "email"),
        address: str(fd, "address"),
        city: str(fd, "city"),
        inpe: str(fd, "inpe"),
        ice: str(fd, "ice"),
        footer: str(fd, "footer"),
      },
    });
  });
  revalidatePath("/", "layout");
  return res;
}

export async function createAct(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const res = await handle(async () => {
    const price = num(fd, "price");
    if (price === null || price < 0) throw new FormError("Prix invalide.");
    await db.act.create({
      data: { cabinetId: user.cabinetId, label: req(fd, "label", "Libellé"), code: str(fd, "code"), price },
    });
  });
  revalidatePath("/parametres");
  return res;
}

export async function updateActPrice(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireAdmin();
  const res = await handle(async () => {
    const price = num(fd, "price");
    if (price === null || price < 0) throw new FormError("Prix invalide.");
    await db.act.updateMany({ where: { id, cabinetId: user.cabinetId }, data: { price, label: req(fd, "label", "Libellé") } });
  });
  revalidatePath("/parametres");
  return res;
}

export async function toggleAct(id: string) {
  const user = await requireAdmin();
  const act = await db.act.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!act) return;
  await db.act.update({ where: { id }, data: { active: !act.active } });
  revalidatePath("/parametres");
}

export async function createUser(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const res = await handle(async () => {
    const email = req(fd, "email", "Email").toLowerCase();
    const password = req(fd, "password", "Mot de passe");
    if (password.length < 8) throw new FormError("Le mot de passe doit contenir au moins 8 caractères.");
    if (await db.user.findUnique({ where: { email } })) throw new FormError("Cet email est déjà utilisé.");
    await db.user.create({
      data: {
        cabinetId: admin.cabinetId,
        name: req(fd, "name", "Nom"),
        email,
        role: oneOf(fd, "role", Object.values(Role), "SECRETAIRE"),
        passwordHash: await bcrypt.hash(password, 10),
      },
    });
  });
  revalidatePath("/parametres");
  return res;
}

export async function toggleUser(id: string) {
  const admin = await requireAdmin();
  if (id === admin.id) return; // on ne se désactive pas soi-même
  const u = await db.user.findFirst({ where: { id, cabinetId: admin.cabinetId } });
  if (!u) return;
  await db.user.update({ where: { id }, data: { active: !u.active } });
  revalidatePath("/parametres");
}

export async function resetPassword(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const res = await handle(async () => {
    const password = req(fd, "password", "Nouveau mot de passe");
    if (password.length < 8) throw new FormError("8 caractères minimum.");
    const { count } = await db.user.updateMany({
      where: { id, cabinetId: admin.cabinetId },
      data: { passwordHash: await bcrypt.hash(password, 10) },
    });
    if (!count) throw new FormError("Utilisateur introuvable.");
  });
  return res;
}
