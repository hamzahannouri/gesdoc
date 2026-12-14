"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMedical } from "@/lib/auth";
import { FormError, handle, int, num, req, str, type ActionState } from "@/lib/form";
import { localToUTC } from "@/lib/format";
import { SPECIALTY_FIELDS } from "@/lib/specialties";
import { Prisma } from "@/generated/prisma/client";

function readConsultation(fd: FormData, specialty: string) {
  const spec = SPECIALTY_FIELDS[specialty];
  const specialtyData: Record<string, string> = {};
  for (const f of spec?.fields ?? []) {
    const v = str(fd, `sp_${f.key}`);
    if (v) specialtyData[f.key] = v;
  }
  const date = str(fd, "date");
  const time = str(fd, "time") ?? "09:00";
  return {
    date: date ? localToUTC(date, time) : new Date(),
    reason: str(fd, "reason"),
    history: str(fd, "history"),
    examination: str(fd, "examination"),
    diagnosis: str(fd, "diagnosis"),
    plan: str(fd, "plan"),
    notes: str(fd, "notes"),
    weightKg: num(fd, "weightKg"),
    heightCm: num(fd, "heightCm"),
    temperatureC: num(fd, "temperatureC"),
    systolic: int(fd, "systolic"),
    diastolic: int(fd, "diastolic"),
    pulse: int(fd, "pulse"),
    glycemia: num(fd, "glycemia"),
    specialtyData: Object.keys(specialtyData).length ? specialtyData : Prisma.DbNull,
  };
}

export async function createConsultation(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireMedical();
  let id = "";
  const res = await handle(async () => {
    const patientId = req(fd, "patientId", "Patient");
    const patient = await db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } });
    if (!patient) throw new FormError("Patient introuvable.");

    let appointmentId = str(fd, "appointmentId");
    if (appointmentId) {
      const appt = await db.appointment.findFirst({
        where: { id: appointmentId, cabinetId: user.cabinetId, patientId },
        include: { consultation: { select: { id: true } } },
      });
      if (!appt || appt.consultation) appointmentId = null;
    }

    const c = await db.consultation.create({
      data: {
        ...readConsultation(fd, user.specialty),
        cabinetId: user.cabinetId,
        patientId,
        doctorId: user.id,
        appointmentId,
      },
    });
    if (appointmentId) {
      await db.appointment.update({ where: { id: appointmentId }, data: { status: "TERMINE" } });
    }
    id = c.id;
  });
  if (res?.error) return res;
  revalidatePath("/consultations");
  redirect(str(fd, "then") === "ordonnance" ? `/ordonnances/nouveau?consultationId=${id}` : `/consultations/${id}`);
}

export async function updateConsultation(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireMedical();
  const res = await handle(async () => {
    const { count } = await db.consultation.updateMany({
      where: { id, cabinetId: user.cabinetId },
      data: readConsultation(fd, user.specialty),
    });
    if (count === 0) throw new FormError("Consultation introuvable.");
  });
  if (res?.error) return res;
  revalidatePath(`/consultations/${id}`);
  redirect(`/consultations/${id}`);
}

export async function deleteConsultation(id: string) {
  const user = await requireMedical();
  const c = await db.consultation.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!c) return;
  await db.consultation.delete({ where: { id } });
  revalidatePath("/consultations");
  redirect(`/patients/${c.patientId}?tab=consultations`);
}
