import { Link, usePage } from '@inertiajs/react';
import {
    BarChart3,
    BellRing,
    Building2,
    CalendarDays,
    Clock3,
    FileCheck2,
    HandCoins,
    Layers,
    LayoutGrid,
    Package,
    Receipt,
    Settings2,
    Users,
    Wallet,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useCan } from '@/hooks/use-can';
import { useLocale, useT } from '@/lib/i18n';
import { useHasModule, useIsPlatformAdmin } from '@/lib/platform';
import type { NavItem } from '@/types';

export function AppSidebar() {
    const t = useT();
    const can = useCan();
    const { dir } = useLocale();
    const { cabinet, cabinet_branding } = usePage().props;
    const hasModule = useHasModule();
    const isPlatform = useIsPlatformAdmin();
    const home = isPlatform ? '/plateforme' : '/dashboard';

    const platformItems: NavItem[] = [
        { title: t("Vue d'ensemble"), href: '/plateforme', icon: LayoutGrid },
        { title: t('Cabinets'), href: '/plateforme/cabinets', icon: Building2 },
        {
            title: t("Plans d'abonnement"),
            href: '/plateforme/plans',
            icon: Layers,
        },
        {
            title: t('Organismes'),
            href: '/plateforme/organismes',
            icon: FileCheck2,
        },
    ];

    type Entry = NavItem & {
        ability?: string;
        module?: string;
        group: 'daily' | 'billing' | 'practice';
    };
    const items: Entry[] = [
        {
            title: t('Tableau de bord'),
            href: '/dashboard',
            icon: LayoutGrid,
            group: 'daily',
        },
        {
            title: t('Agenda'),
            href: '/agenda',
            group: 'daily',
            icon: CalendarDays,
            ability: 'agenda.read',
        },
        {
            title: t("Salle d'attente"),
            href: '/salle-attente',
            group: 'daily',
            icon: Clock3,
            ability: 'agenda.read',
        },
        {
            title: t('Patients'),
            href: '/patients',
            group: 'daily',
            icon: Users,
            ability: 'patients.read',
        },
        {
            title: t('Caisse'),
            href: '/caisse',
            group: 'billing',
            icon: Wallet,
            ability: 'billing.read',
        },
        {
            title: t("Notes d'honoraires"),
            href: '/factures',
            group: 'billing',
            icon: Receipt,
            ability: 'billing.read',
        },
        {
            title: t('Rappels'),
            href: '/rappels',
            group: 'daily',
            icon: BellRing,
            ability: 'agenda.read',
        },
        {
            title: t('Accords préalables'),
            href: '/accords-prealables',
            group: 'billing',
            icon: FileCheck2,
            ability: 'amo.manage',
            module: 'amo',
        },
        {
            title: t('Statistiques'),
            href: '/statistiques',
            group: 'practice',
            icon: BarChart3,
            ability: 'stats.read',
            module: 'stats_avancees',
        },
        {
            title: t('Mes statistiques'),
            href: '/statistiques',
            group: 'practice',
            icon: BarChart3,
            ability: 'stats.read_own',
            module: 'stats_avancees',
        },
        {
            title: t('Dépenses'),
            href: '/depenses',
            group: 'billing',
            icon: HandCoins,
            ability: 'expenses.manage',
            module: 'depenses',
        },
        {
            title: t('Stock'),
            href: '/stock',
            group: 'practice',
            icon: Package,
            ability: 'stock.manage',
        },
        {
            title: t('Paramètres du cabinet'),
            href: '/parametres',
            group: 'practice',
            icon: Settings2,
            ability: 'settings.read',
        },
    ];

    const visible = items.filter(
        (i) =>
            (!i.ability || can(i.ability)) &&
            (!i.module || hasModule(i.module)),
    );
    const sections = isPlatform
        ? [{ label: 'Plateforme', items: platformItems }]
        : (
              [
                  ['daily', 'Au quotidien'],
                  ['billing', 'Facturation'],
                  ['practice', 'Gestion'],
              ] as const
          )
              .map(([group, label]) => ({
                  label,
                  items: visible.filter((i) => i.group === group),
              }))
              .filter((s) => s.items.length > 0);

    return (
        <Sidebar collapsible="icon" side={dir === 'rtl' ? 'right' : 'left'}>
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={home} prefetch>
                                <AppLogo
                                    logoUrl={
                                        isPlatform
                                            ? null
                                            : cabinet_branding?.logo_url
                                    }
                                />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                {!isPlatform && cabinet && (
                    <div
                        className="truncate border-t border-sidebar-border px-2 pt-2.5 font-display text-[15px] font-bold text-sidebar-primary group-data-[collapsible=icon]:hidden"
                        title={cabinet.name}
                    >
                        {cabinet.name}
                    </div>
                )}
            </SidebarHeader>

            <SidebarContent className="gap-1">
                {sections.map((section) => (
                    <NavMain
                        key={section.label}
                        label={section.label}
                        items={section.items}
                    />
                ))}
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
