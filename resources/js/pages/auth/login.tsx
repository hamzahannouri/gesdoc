import { Form, Head, router } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/lib/i18n';

type Props = {
    status?: string;
    canResetPassword: boolean;
    googleEnabled?: boolean;
};

export default function Login({
    status,
    canResetPassword,
    googleEnabled,
}: Props) {
    const t = useT();
    const { locale } = useLocale();

    return (
        <>
            <Head title={t('Connexion')} />

            <div className="-mt-2 flex justify-center gap-1 text-sm lg:justify-start">
                {(['fr', 'ar'] as const).map((l) => (
                    <button
                        key={l}
                        type="button"
                        aria-pressed={locale === l}
                        className={`rounded-md border px-3 py-1 ${locale === l ? 'border-primary bg-accent font-semibold text-accent-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                        onClick={() =>
                            router.post(
                                '/locale',
                                { locale: l },
                                { onSuccess: () => window.location.reload() },
                            )
                        }
                    >
                        {l === 'fr' ? 'Français' : 'العربية'}
                    </button>
                ))}
            </div>

            <Form
                action="/login"
                method="post"
                resetOnSuccess={['password']}
                className="flex flex-col gap-5"
            >
                {({ processing, errors }) => (
                    <div className="grid gap-5">
                        <div className="grid gap-2">
                            <Label htmlFor="email">{t('Adresse e-mail')}</Label>
                            <Input
                                id="email"
                                type="email"
                                name="email"
                                required
                                autoFocus
                                tabIndex={1}
                                autoComplete="email"
                                dir="ltr"
                                placeholder="email@exemple.ma"
                            />
                            <InputError message={errors.email} />
                        </div>

                        <div className="grid gap-2">
                            <div className="flex items-center">
                                <Label htmlFor="password">
                                    {t('Mot de passe')}
                                </Label>
                                {canResetPassword && (
                                    <TextLink
                                        href="/forgot-password"
                                        className="ms-auto text-sm"
                                        tabIndex={5}
                                    >
                                        {t('Mot de passe oublié ?')}
                                    </TextLink>
                                )}
                            </div>
                            <PasswordInput
                                id="password"
                                name="password"
                                required
                                tabIndex={2}
                                autoComplete="current-password"
                            />
                            <InputError message={errors.password} />
                        </div>

                        <div className="flex items-center gap-3">
                            <Checkbox
                                id="remember"
                                name="remember"
                                tabIndex={3}
                            />
                            <Label htmlFor="remember">
                                {t('Rester connecté sur ce poste')}
                            </Label>
                        </div>

                        <Button
                            type="submit"
                            className="mt-2 w-full"
                            tabIndex={4}
                            disabled={processing}
                            data-test="login-button"
                        >
                            {processing && <Spinner />}
                            {t('Se connecter')}
                        </Button>

                        {googleEnabled && (
                            <>
                                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    <span className="h-px flex-1 bg-border" />
                                    {t('ou')}
                                    <span className="h-px flex-1 bg-border" />
                                </div>
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    asChild
                                >
                                    <a href="/auth/google">
                                        <svg
                                            viewBox="0 0 24 24"
                                            className="size-4"
                                            aria-hidden="true"
                                        >
                                            <path
                                                fill="#4285F4"
                                                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
                                            />
                                            <path
                                                fill="#34A853"
                                                d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
                                            />
                                            <path
                                                fill="#FBBC05"
                                                d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"
                                            />
                                            <path
                                                fill="#EA4335"
                                                d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
                                            />
                                        </svg>
                                        {t('Se connecter avec Google')}
                                    </a>
                                </Button>
                            </>
                        )}

                        <p className="text-center text-xs text-muted-foreground">
                            {t(
                                "Pas de compte ? L'accès est créé par le médecin titulaire du cabinet.",
                            )}
                        </p>
                    </div>
                )}
            </Form>

            {status && (
                <div className="mb-4 text-center text-sm font-medium text-green-600">
                    {status}
                </div>
            )}
        </>
    );
}

Login.layout = {
    title: 'GesDoc',
    description: 'Connectez-vous à votre cabinet',
};
