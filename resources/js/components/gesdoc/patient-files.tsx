import { router, useForm } from '@inertiajs/react';
import {
    Download,
    Eye,
    FileImage,
    FileText,
    Minus,
    Pencil,
    Plus,
    Trash2,
    Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Empty, Field, NativeSelect, Panel } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/lib/format';
import { getJson } from '@/lib/http';
import { useT } from '@/lib/i18n';

export type PatientFileRow = {
    id: number;
    category: string;
    title: string;
    document_date: string;
    mime: string;
    size: number;
    scan_status: string;
    uploaded_by: string | null;
};

export const FILE_CATEGORY_LABELS: Record<string, string> = {
    biologie: 'Biologie',
    imagerie: 'Imagerie',
    compte_rendu: 'Compte rendu',
    courrier: 'Courrier',
    autre: 'Autre',
};

const today = () => new Date().toISOString().slice(0, 10);
const size = (b: number) =>
    b > 1024 * 1024
        ? `${(b / 1024 / 1024).toFixed(1)} Mo`
        : `${Math.max(1, Math.round(b / 1024))} Ko`;

/** DO-01 to DO-03: documents of the file, by type and date, opened in the built-in viewer. */
export function PatientFilesPanel({
    patientId,
    files,
    categories,
    canOpen,
    canDelete,
    viewRequest,
}: {
    patientId: number;
    files: PatientFileRow[];
    categories: string[];
    canOpen: boolean;
    canDelete: boolean;
    viewRequest?: number | null;
}) {
    const t = useT();
    const [category, setCategory] = useState('');
    const [viewing, setViewing] = useState<PatientFileRow | null>(null);
    const [editing, setEditing] = useState<PatientFileRow | null>(null);

    useEffect(() => {
        if (viewRequest) {
            setViewing(files.find((f) => f.id === viewRequest) ?? null);
        }
    }, [viewRequest, files]);

    const shown = files.filter((f) => !category || f.category === category);

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Panel
                title={t('Documents du dossier')}
                actions={
                    <NativeSelect
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-44"
                    >
                        <option value="">{t('Tous les types')}</option>
                        {categories.map((c) => (
                            <option key={c} value={c}>
                                {t(FILE_CATEGORY_LABELS[c] ?? c)}
                            </option>
                        ))}
                    </NativeSelect>
                }
            >
                {shown.length === 0 ? (
                    <Empty>{t('Aucun document.')}</Empty>
                ) : (
                    <ul className="divide-y text-sm">
                        {shown.map((f) => (
                            <li
                                key={f.id}
                                className="flex items-center gap-3 py-2"
                            >
                                {f.mime === 'application/pdf' ? (
                                    <FileText className="size-5 text-muted-foreground" />
                                ) : (
                                    <FileImage className="size-5 text-muted-foreground" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">
                                        {f.title}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {t(
                                            FILE_CATEGORY_LABELS[f.category] ??
                                                f.category,
                                        )}{' '}
                                        · {formatDate(f.document_date, 'UTC')} ·{' '}
                                        {size(f.size)}
                                        {f.uploaded_by
                                            ? ` · ${f.uploaded_by}`
                                            : ''}
                                    </div>
                                </div>
                                {canOpen && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setViewing(f)}
                                    >
                                        <Eye className="size-4" /> {t('Ouvrir')}
                                    </Button>
                                )}
                                <button
                                    type="button"
                                    title={t('Modifier')}
                                    onClick={() => setEditing(f)}
                                    className="text-muted-foreground hover:text-foreground"
                                >
                                    <Pencil className="size-4" />
                                </button>
                                {canDelete && (
                                    <button
                                        type="button"
                                        title={t('Retirer')}
                                        className="text-muted-foreground hover:text-destructive"
                                        onClick={() =>
                                            window.confirm(
                                                t(
                                                    'Retirer ce document du dossier ?',
                                                ),
                                            ) &&
                                            router.delete(`/fichiers/${f.id}`, {
                                                preserveScroll: true,
                                            })
                                        }
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
            <UploadForm patientId={patientId} categories={categories} />
            {viewing && (
                <FileViewer file={viewing} onClose={() => setViewing(null)} />
            )}
            {editing && (
                <EditDialog
                    file={editing}
                    categories={categories}
                    onClose={() => setEditing(null)}
                />
            )}
        </div>
    );
}

function UploadForm({
    patientId,
    categories,
}: {
    patientId: number;
    categories: string[];
}) {
    const t = useT();
    const form = useForm<{
        file: File | null;
        category: string;
        title: string;
        document_date: string;
    }>({ file: null, category: 'biologie', title: '', document_date: today() });
    const [key, setKey] = useState(0);

    return (
        <Panel title={t('Ajouter un document')}>
            <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/patients/${patientId}/fichiers`, {
                        forceFormData: true,
                        preserveScroll: true,
                        onSuccess: () => {
                            form.reset('file', 'title');
                            setKey((k) => k + 1);
                        },
                    });
                }}
            >
                <Field
                    label={t('Fichier (PDF, JPEG, PNG, HEIC, 20 Mo au plus)')}
                    error={form.errors.file}
                >
                    {/* capture lets a tablet open its camera to photograph a paper result (DO-01). */}
                    <Input
                        key={key}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/heic,image/heif"
                        onChange={(e) =>
                            form.setData('file', e.target.files?.[0] ?? null)
                        }
                    />
                </Field>
                <Field label={t('Type')} error={form.errors.category}>
                    <NativeSelect
                        value={form.data.category}
                        onChange={(e) =>
                            form.setData('category', e.target.value)
                        }
                    >
                        {categories.map((c) => (
                            <option key={c} value={c}>
                                {t(FILE_CATEGORY_LABELS[c] ?? c)}
                            </option>
                        ))}
                    </NativeSelect>
                </Field>
                <Field
                    label={t('Titre')}
                    error={form.errors.title}
                    hint={t('Par défaut, le nom du fichier.')}
                >
                    <Input
                        value={form.data.title}
                        onChange={(e) => form.setData('title', e.target.value)}
                    />
                </Field>
                <Field
                    label={t('Date du document')}
                    error={form.errors.document_date}
                >
                    <Input
                        type="date"
                        max={today()}
                        value={form.data.document_date}
                        onChange={(e) =>
                            form.setData('document_date', e.target.value)
                        }
                    />
                </Field>
                {form.progress && (
                    <progress
                        className="w-full"
                        value={form.progress.percentage}
                        max={100}
                    />
                )}
                <Button
                    type="submit"
                    disabled={!form.data.file || form.processing}
                >
                    <Upload className="size-4" /> {t('Ajouter au dossier')}
                </Button>
            </form>
        </Panel>
    );
}

function EditDialog({
    file,
    categories,
    onClose,
}: {
    file: PatientFileRow;
    categories: string[];
    onClose: () => void;
}) {
    const t = useT();
    const form = useForm({
        category: file.category,
        title: file.title,
        document_date: file.document_date,
    });

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('Modifier le document')}</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-3">
                    <Field label={t('Type')} error={form.errors.category}>
                        <NativeSelect
                            value={form.data.category}
                            onChange={(e) =>
                                form.setData('category', e.target.value)
                            }
                        >
                            {categories.map((c) => (
                                <option key={c} value={c}>
                                    {t(FILE_CATEGORY_LABELS[c] ?? c)}
                                </option>
                            ))}
                        </NativeSelect>
                    </Field>
                    <Field label={t('Titre')} error={form.errors.title}>
                        <Input
                            value={form.data.title}
                            onChange={(e) =>
                                form.setData('title', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t('Date du document')}
                        error={form.errors.document_date}
                    >
                        <Input
                            type="date"
                            max={today()}
                            value={form.data.document_date}
                            onChange={(e) =>
                                form.setData('document_date', e.target.value)
                            }
                        />
                    </Field>
                    <Button
                        onClick={() =>
                            form.put(`/fichiers/${file.id}`, {
                                preserveScroll: true,
                                onSuccess: onClose,
                            })
                        }
                        disabled={form.processing}
                    >
                        {t('Enregistrer')}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

/** DO-03: images with zoom, PDF in the browser's own reader, HEIC offered as a download. */
function FileViewer({
    file,
    onClose,
}: {
    file: PatientFileRow;
    onClose: () => void;
}) {
    const t = useT();
    const [link, setLink] = useState<{
        url: string;
        download: string;
        viewable: boolean;
        mime: string;
    } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [zoom, setZoom] = useState(1);

    useEffect(() => {
        getJson<{
            url: string;
            download: string;
            viewable: boolean;
            mime: string;
        }>(`/fichiers/${file.id}/lien`)
            .then(setLink)
            .catch(() => setError(t('Le document ne peut pas être ouvert.')));
    }, [file.id, t]);

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="flex h-[90vh] max-w-[95vw] flex-col sm:max-w-5xl">
                <DialogHeader>
                    <DialogTitle className="flex flex-wrap items-center gap-2">
                        <span className="truncate">{file.title}</span>
                        <span className="text-sm font-normal text-muted-foreground">
                            {formatDate(file.document_date, 'UTC')}
                        </span>
                    </DialogTitle>
                </DialogHeader>
                {error && <p className="text-sm text-destructive">{error}</p>}
                {link && (
                    <>
                        <div className="flex items-center gap-2">
                            {link.mime.startsWith('image/') &&
                                link.viewable && (
                                    <>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                setZoom((z) =>
                                                    Math.max(0.25, z - 0.25),
                                                )
                                            }
                                            title={t('Réduire')}
                                        >
                                            <Minus className="size-4" />
                                        </Button>
                                        <span className="w-12 text-center text-sm tabular-nums">
                                            {Math.round(zoom * 100)} %
                                        </span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                setZoom((z) =>
                                                    Math.min(4, z + 0.25),
                                                )
                                            }
                                            title={t('Agrandir')}
                                        >
                                            <Plus className="size-4" />
                                        </Button>
                                    </>
                                )}
                            <Button
                                size="sm"
                                variant="ghost"
                                className="ms-auto"
                                asChild
                            >
                                <a href={link.download}>
                                    <Download className="size-4" />{' '}
                                    {t('Télécharger')}
                                </a>
                            </Button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-auto rounded border bg-muted/30">
                            {!link.viewable ? (
                                <p className="p-6 text-sm text-muted-foreground">
                                    {t(
                                        'Ce format (HEIC) ne s’affiche pas dans tous les navigateurs. Téléchargez-le pour l’ouvrir.',
                                    )}
                                </p>
                            ) : link.mime === 'application/pdf' ? (
                                <iframe
                                    title={file.title}
                                    src={link.url}
                                    className="h-full w-full"
                                />
                            ) : (
                                <img
                                    src={link.url}
                                    alt={file.title}
                                    style={{
                                        width: `${zoom * 100}%`,
                                        maxWidth: 'none',
                                    }}
                                    className="mx-auto"
                                />
                            )}
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
