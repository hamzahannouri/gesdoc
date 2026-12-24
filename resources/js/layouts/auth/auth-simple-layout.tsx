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
    // The cabinet colour tints the night panel; without one it stays "bleu nuit".
    const tint = brand?.color
        ? `color-mix(in oklab, ${brand.color} 45%, #0b1026)`
        : 'var(--sidebar)';

    return (
        <div
            className="flex min-h-svh flex-col bg-card lg:flex-row"
            style={style}
            data-test={brand ? 'cabinet-login' : undefined}
        >
            <div
                className="relative flex flex-col items-center justify-between gap-4 overflow-hidden bg-cover bg-center px-6 py-6 text-white lg:w-[45%] lg:items-start lg:p-12"
                style={{
                    backgroundColor: tint,
                    ...(withBackground
                        ? {
                              backgroundImage: `linear-gradient(color-mix(in oklab, ${tint} 45%, transparent), color-mix(in oklab, ${tint} 85%, transparent)), url(${brand?.background_url})`,
                          }
                        : {}),
                }}
            >
                <span
                    className={`hidden font-display text-lg font-bold lg:block ${brand ? '' : 'invisible'}`}
                    aria-hidden={!brand}
                >
                    GesDoc
                </span>
                <Link
                    href={brand?.slug ? `/c/${brand.slug}/connexion` : home()}
                    className="flex flex-col items-center gap-4 rounded-md lg:items-start"
                >
                    {brand?.logo_url ? (
                        <span className="rounded-lg bg-white p-3">
                            <img
                                src={brand.logo_url}
                                alt={brand.name}
                                className="max-h-12 max-w-56 object-contain lg:max-h-20 lg:max-w-72"
                            />
                        </span>
                    ) : (
                        <AppLogoIcon className="size-12 text-white lg:size-20" />
                    )}
                    <span className="hidden font-display text-4xl leading-tight font-bold lg:block">
                        {brand?.name ?? 'GesDoc'}
                    </span>
                    <span className="sr-only lg:hidden">
                        {brand?.name ?? title}
                    </span>
                </Link>
                {/* The day rail: a morning's appointments, one of them now. Decorative. */}
                <div
                    className="relative hidden w-full max-w-sm items-center justify-between lg:flex"
                    aria-hidden
                >
                    <span className="absolute inset-x-0 h-0.5 bg-white/20" />
                    {[0, 1, 2].map((i) => (
                        <span
                            key={i}
                            className="relative size-3 rounded-full bg-white/70"
                        />
                    ))}
                    <span className="relative size-3.5 rounded-full bg-[#4fd1d9] shadow-[0_0_0_6px_rgb(79_209_217/0.25)]" />
                    {[0, 1, 2, 3].map((i) => (
                        <span
                            key={i}
                            className="relative size-3 rounded-full border-2 border-white/60"
                            style={{ backgroundColor: tint }}
                        />
                    ))}
                </div>
            </div>

            <main className="flex flex-1 flex-col items-center gap-6 p-6 pt-10 md:p-10 lg:justify-center">
                <div className="flex w-full max-w-sm flex-col gap-6">
                    <div className="space-y-1 text-center lg:text-start">
                        <h1
                            className={`text-2xl leading-tight font-bold ${!brand && title === 'GesDoc' ? 'lg:sr-only' : ''}`}
                        >
                            {brand?.name ?? title}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {description}
                        </p>
                    </div>
                    {children}
                </div>
                {brand && (
                    <p className="text-xs text-muted-foreground lg:hidden">
                        GesDoc
                    </p>
                )}
            </main>
        </div>
    );
}
