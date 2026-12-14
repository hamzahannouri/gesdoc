import { SPECIALTY_LABELS } from "@/lib/labels";

type Cabinet = {
  name: string; specialty: string; address: string | null; city: string | null; phone: string | null; email: string | null; inpe: string | null; ice?: string | null;
};

/** En-tête imprimable du cabinet (ordonnances, factures). */
export function Letterhead({ cabinet, doctorName }: { cabinet: Cabinet; doctorName?: string | null }) {
  return (
    <header className="flex items-start justify-between border-b-2 border-brand-600 pb-4">
      <div>
        {doctorName && <p className="text-lg font-semibold">{doctorName}</p>}
        <p className={doctorName ? "text-sm font-medium text-slate-700" : "text-lg font-semibold"}>{cabinet.name}</p>
        <p className="text-sm text-slate-600">{SPECIALTY_LABELS[cabinet.specialty]}</p>
        {cabinet.inpe && <p className="text-xs text-slate-500">INPE: {cabinet.inpe}</p>}
      </div>
      <div className="text-right text-sm text-slate-600">
        {cabinet.address && <p>{cabinet.address}</p>}
        {cabinet.city && <p>{cabinet.city}</p>}
        {cabinet.phone && <p>Tél: {cabinet.phone}</p>}
        {cabinet.email && <p>{cabinet.email}</p>}
        {cabinet.ice && <p className="text-xs">ICE: {cabinet.ice}</p>}
      </div>
    </header>
  );
}
