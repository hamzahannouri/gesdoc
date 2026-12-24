import AppLogoIcon from '@/components/app-logo-icon';

/** GesDoc mark, or the cabinet's own logo when it has uploaded one. */
export default function AppLogo({ logoUrl }: { logoUrl?: string | null }) {
    return (
        <>
            {logoUrl ? (
                <div className="flex aspect-square size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white">
                    <img
                        src={logoUrl}
                        alt=""
                        className="size-full object-contain"
                    />
                </div>
            ) : (
                <AppLogoIcon className="size-8 shrink-0 text-sidebar-primary" />
            )}
            <span className="ms-1 truncate text-lg leading-none font-bold tracking-tight text-sidebar-primary group-data-[collapsible=icon]:hidden">
                GesDoc
            </span>
        </>
    );
}
