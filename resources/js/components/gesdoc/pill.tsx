import type { ReactNode } from 'react';

export type PillTone = 'green' | 'amber' | 'red' | 'gray' | 'blue';

const tones: Record<PillTone, string> = {
    green: 'done',
    amber: 'waiting',
    red: 'missed',
    gray: 'planned',
    blue: 'confirmed',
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
        <span className="gd-pill" data-tone={tones[tone]}>
            {children}
        </span>
    );
}
