import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type PillTone = 'green' | 'amber' | 'red' | 'gray' | 'blue';

const tones: Record<PillTone, string> = {
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100',
    red: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-100',
    gray: 'bg-muted text-muted-foreground',
    blue: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100',
};

/** A small coloured label, for statuses that have no entry in StatusPill. */
export function Pill({
    tone = 'gray',
    children,
}: {
    tone?: PillTone;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                tones[tone],
            )}
        >
            {children}
        </span>
    );
}
