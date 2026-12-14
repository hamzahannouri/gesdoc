"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { FormError, handle, int, req, str, type ActionState } from "@/lib/form";
import { localToUTC } from "@/lib/format";
import { AppointmentStatus } from "@/generated/prisma/enums";

const STATUSES = Object.values(AppointmentStatus);

export async function createAppointment(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  let date = "";
  const res = await handle(async () => {
    const patientId = req(fd, "patientId", "Patient");
    date = req(fd, "date", "Date");
    const time = req(fd, "time", "Heure");
    const duration = int(fd, "duration") ?? 20;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new FormError("Date ou heure invalide.");
    if (duration < 5 || duration > 480) throw new FormError("Durée invalide.");

    const patient = await db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } });
    if (!patient) throw new FormError("Patient introuvable.");

    const doctorId = str(fd, "doctorId");
    if (doctorId) {
      const doc = await db.user.findFirst({ where: { id: doctorId, cabinetId: user.cabinetId } });
      if (!doc) throw new FormError("Médecin introuvable.");
    }

    const start = localToUTC(date, time);
    const end = new Date(start.getTime() + duration * 60_000);

    // Conflit avec un autre rendez-vous du même médecin ?
    if (doctorId && str(fd, "force") !== "1") {
      const clash = await db.appointment.findFirst({
        where: {
          cabinetId: user.cabinetId,
          doctorId,
          status: { notIn: ["ANNULE", "ABSENT"] },
          start: { lt: end },
          end: { gt: start },
        },
        include: { patient: { select: { lastName: true, firstName: true } } },
      });
      if (clash) {
        throw new FormError(
          `Ce créneau chevauche le rendez-vous de ${clash.patient.lastName} ${clash.patient.firstName}. Cochez « Forcer » pour l'enregistrer quand même.`,
        );
      }
    }

    await db.appointment.create({
      data: {
        cabinetId: user.cabinetId,
        patientId,
        doctorId,
        start,
        end,
        reason: str(fd, "reason"),
        notes: str(fd, "notes"),
        status: "PLANIFIE",
      },
    });
  });
  if (res?.error) return res;
  revalidatePath("/agenda");
  redirect(`/agenda?date=${date}`);
}

export async function setAppointmentStatus(id: string, status: string) {
  const user = await requireUser();
  if (!(STATUSES as string[]).includes(status)) return;
  await db.appointment.updateMany({
    where: { id, cabinetId: user.cabinetId },
    data: { status: status as AppointmentStatus },
  });
  revalidatePath("/agenda");
  revalidatePath("/dashboard");
}

export async function deleteAppointment(id: string) {
  const user = await requireUser();
  await db.appointment.deleteMany({ where: { id, cabinetId: user.cabinetId } });
  revalidatePath("/agenda");
}
