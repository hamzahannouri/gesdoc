/** Petites aides pour lire un FormData dans les server actions. */

export function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

export function req(fd: FormData, key: string, label: string): string {
  const v = str(fd, key);
  if (!v) throw new FormError(`Le champ « ${label} » est obligatoire.`);
  return v;
}

export function num(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === null) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function int(fd: FormData, key: string): number | null {
  const n = num(fd, key);
  return n === null ? null : Math.round(n);
}

export function oneOf<T extends string>(fd: FormData, key: string, values: readonly T[], fallback: T): T {
  const v = str(fd, key);
  return v && (values as readonly string[]).includes(v) ? (v as T) : fallback;
}

export class FormError extends Error {}

export type ActionState = { error?: string; ok?: boolean } | undefined;

/** Exécute une action et convertit les FormError en état d'erreur affichable. */
export async function handle(fn: () => Promise<void>): Promise<ActionState> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof FormError) return { error: e.message };
    throw e;
  }
}
