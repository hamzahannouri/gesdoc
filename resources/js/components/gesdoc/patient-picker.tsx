import { Search, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { getJson, qs } from '@/lib/http';
import { useT } from '@/lib/i18n';
import type { PatientSummary } from '@/types/gesdoc';

/** AG-02: find a patient by name, phone, CIN or file number. */
export function PatientPicker({
    value,
    onChange,
    onCreate,
    autoFocus,
}: {
    value: PatientSummary | null;
    onChange: (p: PatientSummary | null) => void;
    onCreate?: (term: string) => void;
    autoFocus?: boolean;
}) {
    const t = useT();
    const [term, setTerm] = useState('');
    const [results, setResults] = useState<PatientSummary[]>([]);
    const [loading, setLoading] = useState(false);
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        window.clearTimeout(timer.current);
        if (term.trim().length < 2) {
            setResults([]);

            return;
        }
        timer.current = window.setTimeout(async () => {
            setLoading(true);
            try {
                setResults(
                    await getJson<PatientSummary[]>(
                        `/patients/search${qs({ q: term })}`,
                    ),
                );
            } finally {
                setLoading(false);
            }
        }, 250);

        return () => window.clearTimeout(timer.current);
    }, [term]);

    if (value) {
        return (
            <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <div>
                    <div className="font-medium">{value.full_name}</div>
                    <div className="text-xs text-muted-foreground">
                        {value.file_number} · {value.phone ?? '—'}{' '}
                        {value.age !== null ? `· ${value.age} ${t('ans')}` : ''}
                    </div>
                </div>
                <button
                    type="button"
                    className="text-xs text-primary underline"
                    onClick={() => onChange(null)}
                >
                    {t('Changer')}
                </button>
            </div>
        );
    }

    return (
        <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 size-4 text-muted-foreground ltr:left-2.5 rtl:right-2.5" />
            <Input
                autoFocus={autoFocus}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder={t('Nom, téléphone, CIN ou n° de dossier')}
                className="ltr:pl-8 rtl:pr-8"
            />
            {(results.length > 0 || (term.length >= 2 && !loading)) && (
                <div className="absolute z-50 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-popover shadow-md">
                    {results.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            className="block w-full px-3 py-2 text-start text-sm hover:bg-accent"
                            onClick={() => {
                                onChange(p);
                                setTerm('');
                            }}
                        >
                            <div className="font-medium">
                                {p.full_name}{' '}
                                {p.full_name_ar && (
                                    <span className="text-muted-foreground">
                                        · {p.full_name_ar}
                                    </span>
                                )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {p.file_number} · {p.phone ?? '—'}{' '}
                                {p.birth_date ? `· ${p.birth_date}` : ''}{' '}
                                {p.cin ? `· ${p.cin}` : ''}
                            </div>
                        </button>
                    ))}
                    {results.length === 0 && !loading && (
                        <div className="px-3 py-2 text-sm text-muted-foreground">
                            {t('Aucun patient trouvé.')}
                        </div>
                    )}
                    {onCreate && (
                        <button
                            type="button"
                            className="flex w-full items-center gap-2 border-t px-3 py-2 text-start text-sm text-primary hover:bg-accent"
                            onClick={() => onCreate(term)}
                        >
                            <UserPlus className="size-4" />{' '}
                            {t('Créer un nouveau patient')}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
