import type { Auth } from '@/types/auth';
import type { Announcement, CabinetRef, Role } from '@/types/gesdoc';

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
            announcements?: Announcement[];
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
