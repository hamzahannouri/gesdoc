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
    'flex w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1.5 text-base shadow-xs sm:text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30';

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
                <h1 className="text-xl font-semibold tracking-tight break-words">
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
}: {
    title?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn('rounded-xl border bg-card shadow-xs', className)}
        >
            {(title || actions) && (
                <div className="flex min-h-13 flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                    {title && (
                        <h2 className="text-[15px] font-semibold">{title}</h2>
                    )}
                    {actions}
                </div>
            )}
            <div className="min-w-0 overflow-x-auto p-4 sm:p-5">{children}</div>
        </section>
    );
}

export function Empty({ children }: { children: ReactNode }) {
    return (
        <p className="py-6 text-center text-sm text-muted-foreground">
            {children}
        </p>
    );
}

const statusColors: Record<string, string> = {
    planned:
        'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    confirmed: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100',
    arrived:
        'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100',
    waiting:
        'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100',
    in_consultation:
        'bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-100',
    done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100',
    to_pay: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-100',
    left: 'bg-slate-100 text-slate-500',
    cancelled: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-100',
    no_show: 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100',
    unpaid: 'bg-red-100 text-red-700',
    partial: 'bg-orange-100 text-orange-800',
    paid: 'bg-emerald-100 text-emerald-800',
    draft: 'bg-slate-100 text-slate-700',
    issued: 'bg-emerald-100 text-emerald-800',
    pending:
        'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100',
    approved: 'bg-emerald-100 text-emerald-800',
    rejected: 'bg-red-100 text-red-700',
    queued: 'bg-slate-100 text-slate-700',
    sent: 'bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100',
    delivered: 'bg-emerald-100 text-emerald-800',
    failed: 'bg-red-100 text-red-700',
    booked: 'bg-emerald-100 text-emerald-800',
};

export function StatusPill({
    status,
    label,
}: {
    status: string;
    label: string;
}) {
    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
                statusColors[status] ?? 'bg-muted',
            )}
        >
            {label}
        </span>
    );
}
