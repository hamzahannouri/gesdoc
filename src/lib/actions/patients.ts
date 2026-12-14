"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { canSeeMedical, requireUser } from "@/lib/auth";
import { FormError, handle, oneOf, req, str, type ActionState } from "@/lib/form";
import { Insurance, type Role } from "@/generated/prisma/enums";

const INSURANCES = Object.values(Insurance);

function readPatient(fd: FormData) {
  const birth = str(fd, "birthDate");
  const sex = str(fd, "sex");
  return {
    firstName: req(fd, "firstName", "Prénom"),
    lastName: req(fd, "lastName", "Nom").toUpperCase(),
    sex: sex === "M" || sex === "F" ? sex : null,
    birthDate: birth ? new Date(`${birth}T00:00:00Z`) : null,
    cin: str(fd, "cin")?.toUpperCase() ?? null,
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    address: str(fd, "address"),
    city: str(fd, "city"),
    profession: str(fd, "profession"),
    insurance: oneOf(fd, "insurance", INSURANCES, "AUCUNE"),
    insuranceNumber: str(fd, "insuranceNumber"),
    bloodGroup: str(fd, "bloodGroup"),
    allergies: str(fd, "allergies"),
    medicalHistory: str(fd, "medicalHistory"),
    surgicalHistory: str(fd, "surgicalHistory"),
    familyHistory: str(fd, "familyHistory"),
    currentTreatment: str(fd, "currentTreatment"),
    notes: str(fd, "notes"),
  } as const;
}

const MEDICAL_KEYS = [
  "bloodGroup",
  "allergies",
  "medicalHistory",
  "surgicalHistory",
  "familyHistory",
  "currentTreatment",
  "notes",
] as const;

/** La secrétaire ne lit ni n'écrit les données médicales. */
function readPatientFor(role: Role, fd: FormData) {
  const data: Partial<ReturnType<typeof readPatient>> = { ...readPatient(fd) };
  if (!canSeeMedical(role)) for (const k of MEDICAL_KEYS) delete data[k];
  return data as Omit<ReturnType<typeof readPatient>, (typeof MEDICAL_KEYS)[number]> &
    Partial<ReturnType<typeof readPatient>>;
}

export async function createPatient(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  let id = "";
  const res = await handle(async () => {
    const data = readPatientFor(user.role, fd);
    const patient = await db.$transaction(async (tx) => {
      const cab = await tx.cabinet.update({
        where: { id: user.cabinetId },
        data: { nextPatientNumber: { increment: 1 } },
        select: { nextPatientNumber: true },
      });
      return tx.patient.create({
        data: { ...data, cabinetId: user.cabinetId, fileNumber: cab.nextPatientNumber - 1 },
      });
    });
    id = patient.id;
  });
  if (res?.error) return res;
  revalidatePath("/patients");
  const next = str(fd, "next");
  if (next === "agenda") redirect(`/agenda/nouveau?patientId=${id}`);
  redirect(`/patients/${id}`);
}

export async function updatePatient(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const res = await handle(async () => {
    const data = readPatientFor(user.role, fd);
    const { count } = await db.patient.updateMany({ where: { id, cabinetId: user.cabinetId }, data });
    if (count === 0) throw new FormError("Patient introuvable.");
  });
  if (res?.error) return res;
  revalidatePath(`/patients/${id}`);
  redirect(`/patients/${id}`);
}

export async function deletePatient(id: string) {
  const user = await requireUser();
  if (user.role === "SECRETAIRE") throw new Error("Action non autorisée.");
  await db.patient.deleteMany({ where: { id, cabinetId: user.cabinetId } });
  revalidatePath("/patients");
  redirect("/patients");
}
