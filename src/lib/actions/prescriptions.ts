"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { FormError, handle, req, str, type ActionState } from "@/lib/form";

function readItems(fd: FormData) {
  const meds = fd.getAll("medication").map(String);
  const dosage = fd.getAll("dosage").map(String);
  const posology = fd.getAll("posology").map(String);
  const duration = fd.getAll("duration").map(String);
  const quantity = fd.getAll("quantity").map(String);
  const clean = (v?: string) => (v && v.trim() ? v.trim() : null);
  return meds
    .map((m, i) => ({
      position: i,
      medication: m.trim(),
      dosage: clean(dosage[i]),
      posology: clean(posology[i]),
      duration: clean(duration[i]),
      quantity: clean(quantity[i]),
    }))
    .filter((i) => i.medication);
}

export async function createPrescription(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireMedical();
  let id = "";
  const res = await handle(async () => {
    const patientId = req(fd, "patientId", "Patient");
    const patient = await db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } });
    if (!patient) throw new FormError("Patient introuvable.");
    let consultationId = str(fd, "consultationId");
    if (consultationId) {
      const c = await db.consultation.findFirst({ where: { id: consultationId, cabinetId: user.cabinetId, patientId } });
      if (!c) consultationId = null;
    }
    const items = readItems(fd);
    if (items.length === 0) throw new FormError("Ajoutez au moins un médicament.");
    const p = await db.prescription.create({
      data: {
        cabinetId: user.cabinetId,
        patientId,
        doctorId: user.id,
        consultationId,
        notes: str(fd, "notes"),
        items: { create: items },
      },
    });
    id = p.id;
  });
  if (res?.error) return res;
  revalidatePath(`/patients`);
  redirect(`/ordonnances/${id}`);
}

export async function deletePrescription(id: string) {
  const user = await requireMedical();
  const p = await db.prescription.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!p) return;
  await db.prescription.delete({ where: { id } });
  redirect(`/patients/${p.patientId}?tab=ordonnances`);
}
