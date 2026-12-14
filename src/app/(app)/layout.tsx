import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/actions/auth";
import { Logo } from "@/components/logo";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { ROLE_LABELS, SPECIALTY_LABELS } from "@/lib/labels";

// Every page here is per-user and per-request: let the shell block on the session.
export const instant = false;

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  const items: NavItem[] = [
    { href: "/dashboard", label: "Tableau de bord", icon: "home" },
    { href: "/agenda", label: "Agenda", icon: "calendar" },
    { href: "/patients", label: "Patients", icon: "users" },
    ...(user.role !== "SECRETAIRE" ? [{ href: "/consultations", label: "Consultations", icon: "steth" }] : []),
    { href: "/factures", label: "Facturation", icon: "receipt" },
    ...(user.role === "ADMIN" ? [{ href: "/parametres", label: "Paramètres", icon: "settings" }] : []),
  ];

  return (
    <div className="min-h-screen md:flex">
      <aside className="no-print border-b border-slate-200 bg-white md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:border-r md:border-b-0">
        <div className="flex items-center justify-between px-5 py-4">
          <Link href="/dashboard"><Logo /></Link>
          <form action={logoutAction} className="md:hidden">
            <button className="btn-secondary btn-sm">Déconnexion</button>
          </form>
        </div>
        <div className="hidden px-5 pb-4 md:block">
          <p className="truncate text-sm font-medium text-slate-900">{user.cabinetName}</p>
          <p className="text-xs text-slate-500">{SPECIALTY_LABELS[user.specialty]}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible">
          <NavLinks items={items} />
        </nav>
        <div className="hidden border-t border-slate-200 px-5 py-4 md:block">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="mb-3 text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
          <form action={logoutAction}>
            <button className="btn-secondary btn-sm w-full">Se déconnecter</button>
          </form>
        </div>
      </aside>
      <main className="flex-1 md:pl-64 print:pl-0">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8 print:max-w-none print:p-0">{children}</div>
      </main>
    </div>
  );
}
