// Helpers de formatage (fr-MA, fuseau Africa/Casablanca).

export const TZ = "Africa/Casablanca";

const moneyFmt = new Intl.NumberFormat("fr-MA", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMAD(value: number | string | { toString(): string } | null | undefined) {
  const n = Number(value ?? 0);
  return `${moneyFmt.format(Number.isFinite(n) ? n : 0)} DH`;
}

export function formatDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, dateStyle: "medium" }).format(new Date(d));
}

export function formatDateLong(d: Date | string) {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(d));
}

export function formatTime(d: Date | string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(
    new Date(d),
  );
}

export function formatDateTime(d: Date | string) {
  return `${formatDate(d)} ${formatTime(d)}`;
}

/** Âge en années à partir de la date de naissance. */
export function age(birthDate: Date | string | null | undefined) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--;
  return a;
}

/** "YYYY-MM-DD" du jour courant au Maroc. */
export function todayISO() {
  return toISODate(new Date());
}

export function toISODate(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}

/** Décalage (en minutes) d'Africa/Casablanca pour une date donnée. */
function tzOffsetMinutes(d: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    timeZoneName: "longOffset",
  }).formatToParts(d);
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = name.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Convertit une date + heure locales (Maroc) en instant UTC. */
export function localToUTC(dateISO: string, time = "00:00") {
  const [y, mo, da] = dateISO.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = new Date(Date.UTC(y, mo - 1, da, h, mi));
  const offset = tzOffsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60_000);
}

/** Bornes [début, fin) d'une journée locale. */
export function dayRange(dateISO: string) {
  const start = localToUTC(dateISO, "00:00");
  const [y, m, d] = dateISO.split("-").map(Number);
  const next = toISODate(new Date(Date.UTC(y, m - 1, d + 1, 12)));
  return { start, end: localToUTC(next, "00:00") };
}

export function addDaysISO(dateISO: string, days: number) {
  const [y, m, d] = dateISO.split("-").map(Number);
  return toISODate(new Date(Date.UTC(y, m - 1, d + days, 12)));
}

/** Heure locale "HH:mm" d'un instant. */
export function localTime(d: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}
