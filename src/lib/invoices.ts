type Num = number | string | { toString(): string };

export function invoiceBalance(inv: { total: Num; discount: Num; payments: { amount: Num }[] }) {
  const total = Number(inv.total);
  const discount = Number(inv.discount);
  const net = Math.max(0, total - discount);
  const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
  const due = Math.round((net - paid) * 100) / 100;
  return { total, discount, net, paid, due: due > 0 ? due : 0 };
}
