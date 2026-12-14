"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { FormError, handle, int, num, oneOf, req, str, type ActionState } from "@/lib/form";
import { ToothStatus, TreatmentStatus } from "@/generated/prisma/enums";

const TOOTH_STATUSES = Object.values(ToothStatus);
const TREATMENT_STATUSES = Object.values(TreatmentStatus);

function validTooth(n: number | null) {
  if (n === null) return false;
  const q = Math.floor(n / 10);
  const d = n % 10;
  return (q >= 1 && q <= 4 && d >= 1 && d <= 8) || (q >= 5 && q <= 8 && d >= 1 && d <= 5);
}

async function ownPatient(patientId: string, cabinetId: string) {
  const p = await db.patient.findFirst({ where: { id: patientId, cabinetId }, select: { id: true } });
  if (!p) throw new FormError("Patient introuvable.");
}

export async function saveTooth(patientId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireMedical();
  const res = await handle(async () => {
    await ownPatient(patientId, user.cabinetId);
    const tooth = int(fd, "tooth");
    if (!validTooth(tooth)) throw new FormError("Numéro de dent invalide.");
    const status = oneOf(fd, "status", TOOTH_STATUSES, "SAIN");
    const notes = str(fd, "notes");
    await db.toothRecord.upsert({
      where: { patientId_tooth: { patientId, tooth: tooth! } },
      create: { cabinetId: user.cabinetId, patientId, tooth: tooth!, status, notes },
      update: { status, notes },
    });
  });
  revalidatePath(`/patients/${patientId}`);
  return res;
}

export async function addTreatment(patientId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireMedical();
  const res = await handle(async () => {
    await ownPatient(patientId, user.cabinetId);
    const tooth = int(fd, "tooth");
    if (tooth !== null && !validTooth(tooth)) throw new FormError("Numéro de dent invalide.");
    await db.dentalTreatment.create({
      data: {
        cabinetId: user.cabinetId,
        patientId,
        tooth,
        label: req(fd, "label", "Acte"),
        price: num(fd, "price"),
        status: oneOf(fd, "status", TREATMENT_STATUSES, "PLANIFIE"),
        notes: str(fd, "notes"),
      },
    });
  });
  revalidatePath(`/patients/${patientId}`);
  return res;
}

export async function setTreatmentStatus(id: string, status: string) {
  const user = await requireMedical();
  if (!(TREATMENT_STATUSES as string[]).includes(status)) return;
  const t = await db.dentalTreatment.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!t) return;
  await db.dentalTreatment.update({ where: { id }, data: { status: status as TreatmentStatus } });
  revalidatePath(`/patients/${t.patientId}`);
}

export async function deleteTreatment(id: string) {
  const user = await requireMedical();
  const t = await db.dentalTreatment.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!t) return;
  await db.dentalTreatment.delete({ where: { id } });
  revalidatePath(`/patients/${t.patientId}`);
}
