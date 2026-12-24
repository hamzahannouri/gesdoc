import type { ReactNode } from 'react';
import { statusTone } from '@/components/gesdoc/fields';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/**
 * The day rail: appointments on one time line, one stop per patient,
 * in the colour of their state. Styles live in app.css (.gd-spine).
 */
export function Spine({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return <ol className={cn('gd-spine text-sm', className)}>{children}</ol>;
}

export function SpineItem({
    time,
    status,
    current = false,
    children,
}: {
    time: ReactNode;
    status: string;
    current?: boolean;
    children: ReactNode;
}) {
    return (
        <li
            data-tone={statusTone(status)}
            data-current={current || undefined}
            // A filled stop: the patient is, or has been, in the practice.
            data-filled={
                !['planned', 'confirmed', 'cancelled', 'no_show'].includes(
                    status,
                ) || undefined
            }
            data-past={
                ['done', 'left', 'cancelled', 'no_show'].includes(status) ||
                undefined
            }
        >
            <span className="gd-spine-time">{time}</span>
            <span className="gd-spine-rail" aria-hidden />
            <div className="gd-spine-body">{children}</div>
        </li>
    );
}

/** Where the day stands, placed between two appointments. */
export function SpineNow({ time }: { time: string }) {
    const t = useT();

    return (
        <li className="gd-now">
            <span className="gd-spine-time">{time}</span>
            <span className="gd-spine-rail" aria-hidden />
            <span className="gd-now-line">{t('Maintenant')}</span>
        </li>
    );
}
