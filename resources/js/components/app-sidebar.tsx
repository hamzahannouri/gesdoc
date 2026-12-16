import { Link, usePage } from '@inertiajs/react';
import {
    Building2,
    CalendarDays,
    Clock3,
    HandCoins,
    Layers,
    LayoutGrid,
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
    ];

    const items: (NavItem & { ability?: string; module?: string })[] = [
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
            title: t('Dépenses'),
            href: '/depenses',
            icon: HandCoins,
            ability: 'expenses.manage',
            module: 'depenses',
        },
        {
            title: t('Paramètres du cabinet'),
            href: '/parametres',
            icon: Settings2,
            ability: 'settings.read',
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
                    <div className="truncate px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                        {cabinet.name}
                    </div>
                )}
            </SidebarHeader>

            <SidebarContent>
                <NavMain
                    label={isPlatform ? 'Plateforme' : 'Cabinet'}
                    items={
                        isPlatform
                            ? platformItems
                            : items.filter(
                                  (i) =>
                                      (!i.ability || can(i.ability)) &&
                                      (!i.module || hasModule(i.module)),
                              )
                    }
                />
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
