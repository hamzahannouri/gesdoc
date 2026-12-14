// Libellés français pour les enums (utilisables côté client et serveur).

export const SPECIALTY_LABELS: Record<string, string> = {
  GENERALISTE: "Médecine générale",
  DENTISTE: "Médecine dentaire",
  DERMATOLOGUE: "Dermatologie",
  PEDIATRE: "Pédiatrie",
  GYNECOLOGUE: "Gynécologie",
  OPHTALMOLOGUE: "Ophtalmologie",
  CARDIOLOGUE: "Cardiologie",
  ORL: "ORL",
  KINESITHERAPEUTE: "Kinésithérapie",
  AUTRE: "Autre spécialité",
};

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrateur (médecin titulaire)",
  MEDECIN: "Médecin",
  SECRETAIRE: "Secrétaire / Assistant(e)",
};

export const INSURANCE_LABELS: Record<string, string> = {
  AUCUNE: "Aucune (payant)",
  CNSS: "CNSS (AMO)",
  CNOPS: "CNOPS",
  AMO_TADAMON: "AMO Tadamon (ex-RAMED)",
  FAR: "FAR",
  MUTUELLE_PRIVEE: "Assurance / mutuelle privée",
  AUTRE: "Autre",
};

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  PLANIFIE: "Planifié",
  CONFIRME: "Confirmé",
  ARRIVE: "En salle d'attente",
  EN_CONSULTATION: "En consultation",
  TERMINE: "Terminé",
  ANNULE: "Annulé",
  ABSENT: "Absent",
};

export const APPOINTMENT_STATUS_COLORS: Record<string, string> = {
  PLANIFIE: "bg-slate-100 text-slate-700",
  CONFIRME: "bg-sky-100 text-sky-800",
  ARRIVE: "bg-amber-100 text-amber-800",
  EN_CONSULTATION: "bg-violet-100 text-violet-800",
  TERMINE: "bg-emerald-100 text-emerald-800",
  ANNULE: "bg-rose-100 text-rose-700",
  ABSENT: "bg-zinc-200 text-zinc-600",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  ESPECES: "Espèces",
  CHEQUE: "Chèque",
  CARTE: "Carte bancaire",
  VIREMENT: "Virement",
  TIERS_PAYANT: "Tiers payant",
};

export const TOOTH_STATUS_LABELS: Record<string, string> = {
  SAIN: "Sain",
  CARIE: "Carie",
  OBTURE: "Obturé",
  COURONNE: "Couronne",
  DEVITALISE: "Dévitalisé",
  EXTRAIT: "Extrait",
  IMPLANT: "Implant",
  A_EXTRAIRE: "À extraire",
  ABSENT: "Absent",
};

export const TOOTH_STATUS_COLORS: Record<string, string> = {
  SAIN: "#ffffff",
  CARIE: "#f87171",
  OBTURE: "#60a5fa",
  COURONNE: "#fbbf24",
  DEVITALISE: "#a78bfa",
  EXTRAIT: "#d4d4d8",
  IMPLANT: "#34d399",
  A_EXTRAIRE: "#fb923c",
  ABSENT: "#e4e4e7",
};

export const TREATMENT_STATUS_LABELS: Record<string, string> = {
  PLANIFIE: "Planifié",
  EN_COURS: "En cours",
  TERMINE: "Terminé",
};

export const SEX_LABELS: Record<string, string> = { M: "Homme", F: "Femme" };
