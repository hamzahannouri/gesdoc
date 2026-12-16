import { usePage } from '@inertiajs/react';

import AppLogoIcon from '@/components/app-logo-icon';

/** GesDoc mark, or the cabinet's own logo when it has uploaded one. */
export default function AppLogo({ logoUrl }: { logoUrl?: string | null }) {
    const { name } = usePage().props;

    return (
        <>
            {logoUrl ? (
                <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-md bg-white">
                    <img
                        src={logoUrl}
                        alt=""
                        className="size-full object-contain"
                    />
                </div>
            ) : (
                <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                    <AppLogoIcon className="size-5 fill-current text-white dark:text-black" />
                </div>
            )}
            <div className="ms-1 grid flex-1 text-start text-sm">
                <span className="mb-0.5 truncate leading-tight font-semibold">
                    {name}
                </span>
            </div>
        </>
    );
}
