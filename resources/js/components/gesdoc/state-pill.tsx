import { useT } from '@/lib/i18n';
import { STATE_COLORS, STATE_LABELS } from '@/lib/platform';
import { cn } from '@/lib/utils';

export function StatePill({ state }: { state: string }) {
    const t = useT();

    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                STATE_COLORS[state] ?? 'bg-muted',
            )}
        >
            {t(STATE_LABELS[state] ?? state)}
        </span>
    );
}
