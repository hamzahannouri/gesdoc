import { router, usePage } from '@inertiajs/react';
import { Languages, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { OfflineControl } from '@/components/gesdoc/offline-control';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useT } from '@/lib/i18n';
import { useHasModule } from '@/lib/platform';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const t = useT();
    const hasModule = useHasModule();
    const { locale, cabinet, cabinets } = usePage().props;
    const [online, setOnline] = useState(
        typeof navigator === 'undefined' ? true : navigator.onLine,
    );

    useEffect(() => {
        const up = () => setOnline(true);
        const down = () => setOnline(false);
        window.addEventListener('online', up);
        window.addEventListener('offline', down);

        return () => {
            window.removeEventListener('online', up);
            window.removeEventListener('offline', down);
        };
    }, []);

    return (
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/50 bg-background/95 px-3 backdrop-blur transition-[width,height] ease-linear supports-[backdrop-filter]:bg-background/80 sm:px-4 lg:static lg:h-16 lg:bg-transparent lg:backdrop-blur-none lg:group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
            <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger className="-ms-1 size-9 lg:size-7" />
                <div className="hidden min-w-0 truncate sm:block">
                    <Breadcrumbs breadcrumbs={breadcrumbs} />
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-sm sm:gap-2">
                {!online && (
                    <a
                        href="/hors-ligne"
                        className="flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-amber-900"
                    >
                        <WifiOff className="size-4" />{' '}
                        <span className="hidden sm:inline">
                            {t('Hors ligne')}
                        </span>
                    </a>
                )}
                {hasModule('hors_ligne') && <OfflineControl />}
                {cabinets && cabinets.length > 1 && (
                    <select
                        className="h-9 max-w-32 truncate rounded-md border bg-transparent px-2 text-sm sm:h-8 sm:max-w-48"
                        value={cabinet?.id}
                        onChange={(e) =>
                            router.post(`/cabinets/${e.target.value}/switch`)
                        }
                        aria-label={t('Cabinet')}
                    >
                        {cabinets.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                )}
                <button
                    type="button"
                    className="flex h-9 items-center gap-1 rounded-md border px-2 hover:bg-accent sm:h-8"
                    onClick={() =>
                        router.post(
                            '/locale',
                            { locale: locale === 'ar' ? 'fr' : 'ar' },
                            { onSuccess: () => window.location.reload() },
                        )
                    }
                    title={t('Langue')}
                >
                    <Languages className="size-4" />
                    <span className="hidden sm:inline">
                        {locale === 'ar' ? 'Français' : 'العربية'}
                    </span>
                    <span className="sm:hidden">
                        {locale === 'ar' ? 'FR' : 'ع'}
                    </span>
                </button>
            </div>
        </header>
    );
}
