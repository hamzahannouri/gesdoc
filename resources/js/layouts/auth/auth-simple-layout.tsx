import { Link, usePage } from '@inertiajs/react';
import type { CSSProperties } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

/** Black or white text, whichever reads better on the cabinet colour. */
function foregroundFor(hex: string): string {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];

    return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111827' : '#ffffff';
}

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const { brand } = usePage().props;
    const style = brand?.color
        ? ({
              // Theme tokens resolve at :root, so the colour utilities are overridden directly.
              '--color-primary': brand.color,
              '--color-primary-foreground': foregroundFor(brand.color),
              '--color-ring': brand.color,
          } as CSSProperties)
        : undefined;
    const withBackground = Boolean(brand?.background_url);

    return (
        <div
            className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background bg-cover bg-center p-6 md:p-10"
            style={{
                ...style,
                ...(withBackground
                    ? { backgroundImage: `url(${brand?.background_url})` }
                    : {}),
            }}
            data-test={brand ? 'cabinet-login' : undefined}
        >
            <div
                className={
                    withBackground
                        ? 'w-full max-w-sm rounded-2xl bg-background/95 p-6 shadow-xl backdrop-blur md:p-8'
                        : 'w-full max-w-sm'
                }
            >
                <div className="flex flex-col gap-8">
                    <div className="flex flex-col items-center gap-4">
                        <Link
                            href={
                                brand?.slug
                                    ? `/c/${brand.slug}/connexion`
                                    : home()
                            }
                            className="flex flex-col items-center gap-2 font-medium"
                        >
                            {brand?.logo_url ? (
                                <img
                                    src={brand.logo_url}
                                    alt={brand.name}
                                    className="mb-1 max-h-16 max-w-56 object-contain"
                                />
                            ) : (
                                <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-md">
                                    <AppLogoIcon className="size-9 fill-current text-[var(--foreground)] dark:text-white" />
                                </div>
                            )}
                            <span className="sr-only">
                                {brand?.name ?? title}
                            </span>
                        </Link>

                        <div className="space-y-2 text-center">
                            <h1 className="text-xl font-medium">
                                {brand?.name ?? title}
                            </h1>
                            <p className="text-center text-sm text-muted-foreground">
                                {description}
                            </p>
                        </div>
                    </div>
                    {children}
                </div>
            </div>
            {brand && (
                <p
                    className={`text-xs ${withBackground ? 'rounded bg-background/80 px-2 py-0.5' : ''} text-muted-foreground`}
                >
                    GesDoc
                </p>
            )}
        </div>
    );
}
