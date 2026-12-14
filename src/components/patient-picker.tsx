"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { searchPatients, type PatientHit } from "@/lib/actions/search";

/**
 * Champ de recherche de patient. Écrit l'id choisi dans un input caché `name`.
 */
export function PatientPicker({ name = "patientId", initial, newHref }: {
  name?: string;
  initial?: { id: string; name: string } | null;
  newHref?: string;
}) {
  const [selected, setSelected] = useState(initial ?? null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[]>([]);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      startTransition(async () => setHits(await searchPatients(q)));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-brand-500 bg-brand-50 px-3 py-2 text-sm">
        <input type="hidden" name={name} value={selected.id} />
        <span className="font-medium">{selected.name}</span>
        <button type="button" className="text-brand-700 hover:underline" onClick={() => setSelected(null)}>Changer</button>
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        className="input"
        placeholder="Rechercher un patient (nom, CIN, téléphone, n° dossier)…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoComplete="off"
      />
      {/* Champ requis vide pour bloquer l'envoi tant qu'aucun patient n'est choisi */}
      <input type="text" name={name} required value="" onChange={() => {}} className="pointer-events-none absolute inset-0 opacity-0" tabIndex={-1} aria-hidden />
      {q.trim().length >= 2 && (
        <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {pending && hits.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">Recherche…</p>}
          {!pending && hits.length === 0 && (
            <p className="px-3 py-2 text-sm text-slate-500">
              Aucun patient trouvé.{" "}
              {newHref && <Link href={newHref} className="font-medium text-brand-600 hover:underline">Créer un nouveau patient</Link>}
            </p>
          )}
          {hits.map((h) => (
            <button
              key={h.id}
              type="button"
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
              onClick={() => { setSelected({ id: h.id, name: h.name }); setQ(""); }}
            >
              <span className="font-medium">{h.name}</span>
              <span className="text-xs text-slate-500">n° {h.fileNumber}{h.phone ? ` · ${h.phone}` : ""}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
