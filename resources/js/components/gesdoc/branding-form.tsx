import { useForm } from '@inertiajs/react';
import { Copy, ExternalLink, ImageOff } from 'lucide-react';
import { useState } from 'react';
import { Field, Panel } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useT } from '@/lib/i18n';

export type Branding = {
    name: string;
    slug: string | null;
    logo_url: string | null;
    background_url: string | null;
    color: string | null;
    login_url: string | null;
};

const DEFAULT_COLOR = '#24479b';

/** Logo, sign-in background, accent colour and address of the cabinet's own sign-in page. */
export function BrandingForm({
    branding,
    canWrite,
}: {
    branding: Branding;
    canWrite: boolean;
}) {
    const t = useT();
    const [copied, setCopied] = useState(false);
    const form = useForm<{
        slug: string;
        brand_color: string;
        logo: File | null;
        background: File | null;
        remove_logo: boolean;
        remove_background: boolean;
    }>({
        slug: branding.slug ?? '',
        brand_color: branding.color ?? '',
        logo: null,
        background: null,
        remove_logo: false,
        remove_background: false,
    });
    const { data, setData, errors } = form;
    const preview = (
        file: File | null,
        current: string | null,
        removed: boolean,
    ) => (file ? URL.createObjectURL(file) : removed ? null : current);
    const logo = preview(data.logo, branding.logo_url, data.remove_logo);
    const background = preview(
        data.background,
        branding.background_url,
        data.remove_background,
    );
    const color = data.brand_color || DEFAULT_COLOR;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.post('/parametres/identite', {
                    forceFormData: true,
                    preserveScroll: true,
                    onSuccess: () =>
                        form.setData((d) => ({
                            ...d,
                            logo: null,
                            background: null,
                            remove_logo: false,
                            remove_background: false,
                        })),
                });
            }}
        >
            <Panel title={t('Identité visuelle et page de connexion')}>
                <div className="grid gap-6 lg:grid-cols-2">
                    <div className="grid content-start gap-3">
                        <Field
                            label={t('Adresse de connexion du cabinet')}
                            error={errors.slug}
                            hint={t(
                                'Lettres minuscules, chiffres et tirets. Donnez ce lien à votre équipe.',
                            )}
                        >
                            <div className="flex items-center gap-2" dir="ltr">
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    /c/
                                </span>
                                <Input
                                    disabled={!canWrite}
                                    value={data.slug}
                                    onChange={(e) =>
                                        setData(
                                            'slug',
                                            e.target.value.toLowerCase(),
                                        )
                                    }
                                />
                            </div>
                        </Field>
                        {branding.login_url && (
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <code
                                    className="max-w-full rounded-md bg-muted px-2 py-1 break-all"
                                    dir="ltr"
                                >
                                    {branding.login_url}
                                </code>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        void navigator.clipboard
                                            .writeText(branding.login_url ?? '')
                                            .then(() => setCopied(true));
                                    }}
                                >
                                    <Copy />
                                    {copied ? t('Copié') : t('Copier')}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    asChild
                                >
                                    <a
                                        href={branding.login_url}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        <ExternalLink />
                                        {t('Ouvrir')}
                                    </a>
                                </Button>
                            </div>
                        )}
                        <Field
                            label={t('Logo (PNG, JPG ou WebP, 1 Mo max.)')}
                            error={errors.logo}
                        >
                            <ImageInput
                                disabled={!canWrite}
                                current={logo}
                                onPick={(f) =>
                                    form.setData((d) => ({
                                        ...d,
                                        logo: f,
                                        remove_logo: false,
                                    }))
                                }
                                onRemove={() =>
                                    form.setData((d) => ({
                                        ...d,
                                        logo: null,
                                        remove_logo: true,
                                    }))
                                }
                            />
                        </Field>
                        <Field
                            label={t(
                                "Fond d'écran de connexion (PNG, JPG ou WebP, 4 Mo max.)",
                            )}
                            error={errors.background}
                        >
                            <ImageInput
                                disabled={!canWrite}
                                current={background}
                                onPick={(f) =>
                                    form.setData((d) => ({
                                        ...d,
                                        background: f,
                                        remove_background: false,
                                    }))
                                }
                                onRemove={() =>
                                    form.setData((d) => ({
                                        ...d,
                                        background: null,
                                        remove_background: true,
                                    }))
                                }
                            />
                        </Field>
                        <Field
                            label={t('Couleur principale')}
                            error={errors.brand_color}
                        >
                            <div className="flex items-center gap-2">
                                <input
                                    type="color"
                                    disabled={!canWrite}
                                    value={color}
                                    onChange={(e) =>
                                        setData('brand_color', e.target.value)
                                    }
                                    className="h-9 w-14 cursor-pointer rounded border"
                                    aria-label={t('Couleur principale')}
                                />
                                <code className="text-sm" dir="ltr">
                                    {color}
                                </code>
                                {data.brand_color && canWrite && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                            setData('brand_color', '')
                                        }
                                    >
                                        {t('Couleur par défaut')}
                                    </Button>
                                )}
                            </div>
                        </Field>
                    </div>
                    <div className="grid content-start gap-2">
                        <span className="text-sm font-medium">
                            {t('Aperçu de la page de connexion')}
                        </span>
                        <div
                            className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border bg-muted bg-cover bg-center"
                            style={
                                background
                                    ? { backgroundImage: `url(${background})` }
                                    : undefined
                            }
                        >
                            <div className="flex w-1/2 flex-col items-center gap-2 rounded-lg bg-background/95 p-4 shadow">
                                {logo ? (
                                    <img
                                        src={logo}
                                        alt=""
                                        className="h-10 max-w-full object-contain"
                                    />
                                ) : (
                                    <span className="text-xs text-muted-foreground">
                                        {t('Pas de logo')}
                                    </span>
                                )}
                                <span className="text-center text-xs font-medium">
                                    {branding.name}
                                </span>
                                <span className="h-2 w-full rounded bg-muted" />
                                <span className="h-2 w-full rounded bg-muted" />
                                <span
                                    className="h-3 w-full rounded"
                                    style={{ backgroundColor: color }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
                {canWrite && (
                    <Button
                        type="submit"
                        className="mt-4"
                        disabled={form.processing}
                    >
                        {t('Enregistrer')}
                    </Button>
                )}
            </Panel>
        </form>
    );
}

function ImageInput({
    current,
    disabled,
    onPick,
    onRemove,
}: {
    current: string | null;
    disabled: boolean;
    onPick: (file: File) => void;
    onRemove: () => void;
}) {
    const t = useT();

    return (
        <div className="flex flex-wrap items-center gap-3">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
                {current ? (
                    <img
                        src={current}
                        alt=""
                        className="size-full object-contain"
                    />
                ) : (
                    <ImageOff className="size-5 text-muted-foreground" />
                )}
            </div>
            <Input
                type="file"
                className="min-w-0 flex-1 basis-48"
                accept="image/png,image/jpeg,image/webp"
                disabled={disabled}
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                        onPick(file);
                    }
                }}
            />
            {current && !disabled && (
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onRemove}
                >
                    {t('Retirer')}
                </Button>
            )}
        </div>
    );
}
