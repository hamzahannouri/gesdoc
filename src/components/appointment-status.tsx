"use client";

import { useTransition } from "react";
import { setAppointmentStatus } from "@/lib/actions/appointments";
import { APPOINTMENT_STATUS_COLORS, APPOINTMENT_STATUS_LABELS } from "@/lib/labels";

export function AppointmentStatusSelect({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Statut du rendez-vous"
      className={`badge cursor-pointer border-0 py-1 pr-6 ${APPOINTMENT_STATUS_COLORS[status]} ${pending ? "opacity-50" : ""}`}
      value={status}
      disabled={pending}
      onChange={(e) => start(() => setAppointmentStatus(id, e.target.value))}
    >
      {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}
