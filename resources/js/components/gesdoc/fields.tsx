import type {
    ReactNode,
    SelectHTMLAttributes,
    TextareaHTMLAttributes,
} from 'react';
import { forwardRef } from 'react';
import InputError from '@/components/input-error';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export const fieldClass =
    'flex w-full min-w-0 rounded-md border border-input bg-card px-3 py-1.5 text-base shadow-xs sm:text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/70 disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30';

export const Textarea = forwardRef<
    HTMLTextAreaElement,
    TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
    return (
        <textarea
            ref={ref}
            className={cn(fieldClass, 'min-h-20 resize-y', className)}
            {...props}
        />
    );
});

export function NativeSelect({
    className,
    children,
    ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
    return (
        <select className={cn(fieldClass, 'h-9', className)} {...props}>
            {children}
        </select>
    );
}

export function Field({
    label,
    error,
    children,
    className,
    hint,
    required,
}: {
    label: ReactNode;
    error?: string;
    children: ReactNode;
    className?: string;
    hint?: ReactNode;
    required?: boolean;
}) {
    return (
        <div className={cn('grid gap-1.5', className)}>
            <Label>
                {label}
                {required && <span className="text-destructive"> *</span>}
            </Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            <InputError message={error} />
        </div>
    );
}

export function PageHeader({
    title,
    subtitle,
    actions,
}: {
    title: ReactNode;
    subtitle?: ReactNode;
    actions?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <h1 className="text-2xl leading-tight font-bold break-words">
                    {title}
                </h1>
                {subtitle && (
                    <p className="text-sm text-muted-foreground">{subtitle}</p>
                )}
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2">
                    {actions}
                </div>
            )}
        </div>
    );
}

export function Panel({
    title,
    actions,
    children,
    className,
    flush,
}: {
    title?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
    /** No body padding, for tables and row lists that run edge to edge. */
    flush?: boolean;
}) {
    return (
        <section
            className={cn('rounded-lg border bg-card shadow-xs', className)}
        >
            {(title || actions) && (
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                    {title && (
                        <h2 className="text-[15px] font-bold">{title}</h2>
                    )}
                    {actions}
                </div>
            )}
            <div className={cn('min-w-0 overflow-x-auto', !flush && 'p-4')}>
                {children}
            </div>
        </section>
    );
}

export function Empty({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {children}
        </p>
    );
}

/** Which tone of the charte a status takes (colours in app.css). */
const STATUS_TONES: Record<string, string> = {
    planned: 'planned',
    confirmed: 'confirmed',
    arrived: 'waiting',
    waiting: 'waiting',
    in_consultation: 'consult',
    done: 'done',
    to_pay: 'pay',
    left: 'planned',
    cancelled: 'missed',
    no_show: 'missed',
    unpaid: 'missed',
    partial: 'pay',
    paid: 'done',
    draft: 'planned',
    issued: 'done',
    pending: 'waiting',
    approved: 'done',
    rejected: 'missed',
    queued: 'planned',
    sent: 'confirmed',
    delivered: 'done',
    failed: 'missed',
    booked: 'done',
};

export function statusTone(status: string): string {
    return STATUS_TONES[status] ?? 'planned';
}

export function StatusPill({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    return (
        <span className="gd-pill" data-tone={statusTone(status)}>
            {label}
        </span>
    );
}
