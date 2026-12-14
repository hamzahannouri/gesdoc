"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { FormError, handle, num, oneOf, req, str, type ActionState } from "@/lib/form";
import { localToUTC } from "@/lib/format";
import { invoiceBalance } from "@/lib/invoices";
import { PaymentMethod } from "@/generated/prisma/enums";

const METHODS = Object.values(PaymentMethod);

function readItems(fd: FormData) {
  const labels = fd.getAll("itemLabel").map(String);
  const qty = fd.getAll("itemQty").map(String);
  const price = fd.getAll("itemPrice").map(String);
  const tooth = fd.getAll("itemTooth").map(String);
  return labels
    .map((l, i) => {
      const t = Number(tooth[i]);
      return {
        label: l.trim(),
        quantity: Math.max(1, Math.round(Number(qty[i]) || 1)),
        unitPrice: Math.max(0, Number(String(price[i]).replace(",", ".")) || 0),
        tooth: Number.isInteger(t) && t > 0 ? t : null,
      };
    })
    .filter((i) => i.label);
}

export async function createInvoice(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  let id = "";
  const res = await handle(async () => {
    const patientId = req(fd, "patientId", "Patient");
    const patient = await db.patient.findFirst({ where: { id: patientId, cabinetId: user.cabinetId } });
    if (!patient) throw new FormError("Patient introuvable.");
    const items = readItems(fd);
    if (items.length === 0) throw new FormError("Ajoutez au moins un acte.");
    const total = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
    const discount = Math.min(total, Math.max(0, num(fd, "discount") ?? 0));
    const date = str(fd, "date");
    const paid = Math.max(0, num(fd, "paid") ?? 0);
    const method = oneOf(fd, "method", METHODS, "ESPECES");
    const treatmentIds = fd.getAll("treatmentId").map(String).filter(Boolean);

    const inv = await db.$transaction(async (tx) => {
      const cab = await tx.cabinet.update({
        where: { id: user.cabinetId },
        data: { nextInvoiceNumber: { increment: 1 } },
        select: { nextInvoiceNumber: true },
      });
      const created = await tx.invoice.create({
        data: {
          cabinetId: user.cabinetId,
          patientId,
          number: cab.nextInvoiceNumber - 1,
          date: date ? localToUTC(date, "12:00") : new Date(),
          total,
          discount,
          notes: str(fd, "notes"),
          items: { create: items },
        },
      });
      if (paid > 0) {
        await tx.payment.create({
          data: { cabinetId: user.cabinetId, invoiceId: created.id, amount: Math.min(paid, total - discount), method },
        });
      }
      if (treatmentIds.length) {
        await tx.dentalTreatment.updateMany({
          where: { id: { in: treatmentIds }, cabinetId: user.cabinetId, patientId },
          data: { invoiceId: created.id },
        });
      }
      return created;
    });
    id = inv.id;
  });
  if (res?.error) return res;
  revalidatePath("/factures");
  redirect(`/factures/${id}`);
}

export async function addPayment(invoiceId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const res = await handle(async () => {
    const inv = await db.invoice.findFirst({
      where: { id: invoiceId, cabinetId: user.cabinetId },
      include: { payments: { select: { amount: true } } },
    });
    if (!inv) throw new FormError("Facture introuvable.");
    const amount = num(fd, "amount");
    if (!amount || amount <= 0) throw new FormError("Montant invalide.");
    const { due } = invoiceBalance(inv);
    if (amount > due + 0.001) throw new FormError(`Le montant dépasse le reste à payer (${due.toFixed(2)} DH).`);
    await db.payment.create({
      data: {
        cabinetId: user.cabinetId,
        invoiceId,
        amount,
        method: oneOf(fd, "method", METHODS, "ESPECES"),
        reference: str(fd, "reference"),
      },
    });
  });
  revalidatePath(`/factures/${invoiceId}`);
  return res;
}

export async function deletePayment(id: string) {
  const user = await requireUser();
  const p = await db.payment.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!p) return;
  await db.payment.delete({ where: { id } });
  revalidatePath(`/factures/${p.invoiceId}`);
}

export async function deleteInvoice(id: string) {
  const user = await requireUser();
  if (user.role === "SECRETAIRE") throw new Error("Action non autorisée.");
  const inv = await db.invoice.findFirst({ where: { id, cabinetId: user.cabinetId } });
  if (!inv) return;
  await db.$transaction([
    db.dentalTreatment.updateMany({ where: { invoiceId: id }, data: { invoiceId: null } }),
    db.invoice.delete({ where: { id } }),
  ]);
  revalidatePath("/factures");
  redirect("/factures");
}
