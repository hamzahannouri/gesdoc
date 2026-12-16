import type { Auth } from '@/types/auth';
import type {
    CabinetBrand,
    CabinetRef,
    Role,
    SubscriptionBanner,
} from '@/types/gesdoc';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth & {
                role: Role | null;
                role_label: string | null;
                abilities: string[];
                offline_allowed: boolean;
            };
            locale: 'fr' | 'ar';
            dir: 'ltr' | 'rtl';
            translations: Record<string, string>;
            cabinet: CabinetRef | null;
            cabinets: CabinetRef[];
            subscription: SubscriptionBanner | null;
            brand?: CabinetBrand | null;
            cabinet_branding: {
                logo_url: string | null;
                color: string | null;
            } | null;
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
