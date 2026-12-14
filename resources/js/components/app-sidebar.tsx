import { Link, usePage } from '@inertiajs/react';
import {
    BarChart3,
    BellRing,
    Building2,
    CalendarDays,
    Clock3,
    CreditCard,
    FileCheck2,
    Gauge,
    HandCoins,
    LayoutGrid,
    Package,
    Receipt,
    Settings2,
    Tags,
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
import { useCan, useFeature } from '@/hooks/use-can';
import { useLocale, useT } from '@/lib/i18n';
import type { NavItem } from '@/types';

export function AppSidebar() {
    const t = useT();
    const can = useCan();
    const feature = useFeature();
    const { dir } = useLocale();
    const { cabinet, auth } = usePage().props;

    const items: (NavItem & { ability?: string; feature?: string })[] = [
        { title: t('Tableau de bord'), href: '/dashboard', icon: LayoutGrid },
        {
            title: t('Agenda'),
            href: '/agenda',
            icon: CalendarDays,
            ability: 'agenda.read',
        },
        {
            title: t("Salle d'attente"),
            href: '/salle-attente',
            icon: Clock3,
            ability: 'agenda.read',
        },
        {
            title: t('Patients'),
            href: '/patients',
            icon: Users,
            ability: 'patients.read',
        },
        {
            title: t('Caisse'),
            href: '/caisse',
            icon: Wallet,
            ability: 'billing.read',
        },
        {
            title: t("Notes d'honoraires"),
            href: '/factures',
            icon: Receipt,
            ability: 'billing.read',
        },
        {
            title: t('Rappels'),
            href: '/rappels',
            icon: BellRing,
            ability: 'agenda.read',
        },
        {
            title: t('Accords préalables'),
            href: '/accords-prealables',
            icon: FileCheck2,
            ability: 'amo.manage',
            feature: 'amo',
        },
        {
            title: t('Statistiques'),
            href: '/statistiques',
            icon: BarChart3,
            ability: 'stats.read',
            feature: 'advanced_stats',
        },
        {
            title: t('Mes statistiques'),
            href: '/statistiques',
            icon: BarChart3,
            ability: 'stats.read_own',
            feature: 'advanced_stats',
        },
        {
            title: t('Dépenses'),
            href: '/depenses',
            icon: HandCoins,
            ability: 'expenses.manage',
        },
        {
            title: t('Stock'),
            href: '/stock',
            icon: Package,
            ability: 'stock.manage',
        },
        {
            title: t('Paramètres du cabinet'),
            href: '/parametres',
            icon: Settings2,
            ability: 'settings.read',
        },
        {
            title: t('Abonnement'),
            href: '/abonnement',
            icon: CreditCard,
            ability: 'settings.write',
        },
    ];

    return (
        <Sidebar
            collapsible="icon"
            variant="inset"
            side={dir === 'rtl' ? 'right' : 'left'}
        >
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href="/dashboard" prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
                {cabinet && (
                    <div className="truncate px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                        {cabinet.name}
                    </div>
                )}
            </SidebarHeader>

            <SidebarContent>
                <NavMain
                    items={[
                        ...items.filter(
                            (i) =>
                                (!i.ability || can(i.ability)) &&
                                (!i.feature || feature(i.feature)),
                        ),
                        ...(auth.user?.is_super_admin
                            ? [
                                  {
                                      title: t('Console GesDoc'),
                                      href: '/console',
                                      icon: Gauge,
                                  },
                                  {
                                      title: t('Offre et codes promo'),
                                      href: '/console/offre',
                                      icon: Tags,
                                  },
                                  {
                                      title: t('Organismes (console)'),
                                      href: '/console/organismes',
                                      icon: Building2,
                                  },
                              ]
                            : []),
                    ]}
                />
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
