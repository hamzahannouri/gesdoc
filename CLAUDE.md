# GesDoc — notes pour les agents

- Multi-tenant: every query and mutation MUST filter by `cabinetId` from `requireUser()` (`src/lib/auth.ts`). Never trust an id from the client without checking it belongs to the cabinet.
- Secretary role (`SECRETAIRE`) must not read or write medical data: use `requireMedical()` for consultations, prescriptions, dental chart; patient medical fields are stripped in `src/lib/actions/patients.ts`.
- Next.js 16 with `cacheComponents`: the `(app)` layout sets `export const instant = false`; read `node_modules/next/dist/docs/` before using Next APIs. Middleware is `src/proxy.ts`.
- Prisma 7: client generated to `src/generated/prisma` (`npx prisma generate` after schema changes; `postinstall` does it on install).
- UI text is French; dates use the `Africa/Casablanca` time zone via `src/lib/format.ts`; money in DH via `formatMAD`.
- Checks: `npx tsc --noEmit`, `npx eslint src`, `npx next build`.
