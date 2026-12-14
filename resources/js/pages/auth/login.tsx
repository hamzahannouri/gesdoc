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
    canRegister?: boolean;
};

export default function Login({
    status,
    canResetPassword,
    canRegister,
}: Props) {
    const t = useT();
    const { locale } = useLocale();

    return (
        <>
            <Head title={t('Connexion')} />

            <div className="-mt-4 flex justify-center gap-2 text-sm">
                {(['fr', 'ar'] as const).map((l) => (
                    <button
                        key={l}
                        type="button"
                        className={`rounded px-2 py-0.5 ${locale === l ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground'}`}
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
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
                    <div className="grid gap-6">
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

                        <p className="text-center text-xs text-muted-foreground">
                            {t(
                                "Pas de compte ? L'accès est créé par le médecin titulaire du cabinet.",
                            )}
                            {canRegister && (
                                <>
                                    {' '}
                                    <TextLink href="/inscription">
                                        {t('Créer un cabinet (essai gratuit)')}
                                    </TextLink>
                                </>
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
