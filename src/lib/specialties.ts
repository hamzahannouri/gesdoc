/**
 * Champs spécifiques à chaque spécialité, stockés dans Consultation.specialtyData (JSON).
 * Pour ajouter une spécialité: ajouter une entrée ici, sans migration de base.
 */
export type SpecialtyField = {
  key: string;
  label: string;
  type?: "text" | "textarea" | "select" | "date";
  options?: string[];
  placeholder?: string;
};

export const SPECIALTY_FIELDS: Record<string, { title: string; fields: SpecialtyField[] }> = {
  DENTISTE: {
    title: "Examen bucco-dentaire",
    fields: [
      { key: "teeth", label: "Dents concernées", placeholder: "ex. 36, 37" },
      { key: "hygiene", label: "Hygiène bucco-dentaire", type: "select", options: ["Bonne", "Moyenne", "Mauvaise"] },
      { key: "gums", label: "État gingival / parodontal", type: "textarea" },
      { key: "xray", label: "Radiographie", type: "textarea", placeholder: "Rétro-alvéolaire, panoramique…" },
    ],
  },
  DERMATOLOGUE: {
    title: "Examen dermatologique",
    fields: [
      { key: "location", label: "Localisation", placeholder: "Visage, tronc, membres…" },
      { key: "lesionType", label: "Type de lésion", type: "select", options: ["Macule", "Papule", "Nodule", "Vésicule", "Bulle", "Pustule", "Plaque", "Ulcération", "Squame", "Croûte", "Autre"] },
      { key: "phototype", label: "Phototype", type: "select", options: ["I", "II", "III", "IV", "V", "VI"] },
      { key: "extent", label: "Étendue / surface", placeholder: "ex. 5 cm, 10 % SC" },
      { key: "dermoscopy", label: "Dermatoscopie", type: "textarea" },
    ],
  },
  PEDIATRE: {
    title: "Suivi pédiatrique",
    fields: [
      { key: "headCircumference", label: "Périmètre crânien (cm)" },
      { key: "development", label: "Développement psychomoteur", type: "textarea" },
      { key: "feeding", label: "Alimentation", placeholder: "Allaitement, diversification…" },
      { key: "vaccines", label: "Vaccins", type: "select", options: ["À jour", "Retard", "Non renseigné"] },
    ],
  },
  GYNECOLOGUE: {
    title: "Examen gynécologique",
    fields: [
      { key: "lmp", label: "Date des dernières règles (DDR)", type: "date" },
      { key: "gp", label: "Gestité / Parité", placeholder: "G2 P1" },
      { key: "pregnancy", label: "Grossesse", type: "select", options: ["Non", "Oui", "Suspectée"] },
      { key: "ultrasound", label: "Échographie", type: "textarea" },
      { key: "contraception", label: "Contraception" },
    ],
  },
  OPHTALMOLOGUE: {
    title: "Examen ophtalmologique",
    fields: [
      { key: "vaOD", label: "Acuité visuelle OD" },
      { key: "vaOG", label: "Acuité visuelle OG" },
      { key: "iopOD", label: "Tension oculaire OD (mmHg)" },
      { key: "iopOG", label: "Tension oculaire OG (mmHg)" },
      { key: "refraction", label: "Réfraction", type: "textarea", placeholder: "OD: … / OG: … / Add: …" },
      { key: "fundus", label: "Fond d'œil", type: "textarea" },
    ],
  },
  CARDIOLOGUE: {
    title: "Examen cardiologique",
    fields: [
      { key: "ecg", label: "ECG", type: "textarea" },
      { key: "auscultation", label: "Auscultation", type: "textarea" },
      { key: "echo", label: "Échocardiographie", type: "textarea" },
      { key: "riskFactors", label: "Facteurs de risque", placeholder: "Tabac, diabète, HTA, dyslipidémie…" },
    ],
  },
  ORL: {
    title: "Examen ORL",
    fields: [
      { key: "otoscopy", label: "Otoscopie", type: "textarea" },
      { key: "rhinoscopy", label: "Rhinoscopie", type: "textarea" },
      { key: "pharynx", label: "Pharynx / larynx", type: "textarea" },
      { key: "audiometry", label: "Audiométrie", type: "textarea" },
    ],
  },
  KINESITHERAPEUTE: {
    title: "Bilan kinésithérapique",
    fields: [
      { key: "region", label: "Région traitée" },
      { key: "pain", label: "Douleur (EVA 0–10)", type: "select", options: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] },
      { key: "sessions", label: "Séance n° / total", placeholder: "3 / 10" },
      { key: "techniques", label: "Techniques utilisées", type: "textarea" },
    ],
  },
};
