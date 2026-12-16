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
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/50 px-6 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 md:px-4">
            <div className="flex items-center gap-2">
                <SidebarTrigger className="-ms-1" />
                <Breadcrumbs breadcrumbs={breadcrumbs} />
            </div>
            <div className="flex items-center gap-2 text-sm">
                {!online && (
                    <a
                        href="/hors-ligne"
                        className="flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-amber-900"
                    >
                        <WifiOff className="size-4" /> {t('Hors ligne')}
                    </a>
                )}
                {hasModule('hors_ligne') && <OfflineControl />}
                {cabinets && cabinets.length > 1 && (
                    <select
                        className="h-8 rounded-md border bg-transparent px-2 text-sm"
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
                    className="flex h-8 items-center gap-1 rounded-md border px-2 hover:bg-accent"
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
                    {locale === 'ar' ? 'Français' : 'العربية'}
                </button>
            </div>
        </header>
    );
}
