import { Form, Head } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/lib/i18n';

type Props = { trialDays: number };

/** SP-01 and RG-COM-01: create a cabinet and start the free trial, no card asked. */
export default function Register({ trialDays }: Props) {
    const t = useT();

    return (
        <>
            <Head title={t('Créer mon cabinet')} />
            <p className="-mt-2 text-center text-sm text-muted-foreground">
                {t(
                    'Essai gratuit de :n jours de la formule Pro, sans carte bancaire.',
                    { n: trialDays },
                )}
            </p>

            <Form
                action="/inscription"
                method="post"
                resetOnSuccess={['password', 'password_confirmation']}
                className="flex flex-col gap-5"
            >
                {({ processing, errors }) => (
                    <div className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="cabinet_name">
                                {t('Nom du cabinet')}
                            </Label>
                            <Input
                                id="cabinet_name"
                                name="cabinet_name"
                                required
                                autoFocus
                                placeholder={t('Cabinet du Dr Alami')}
                            />
                            <InputError message={errors.cabinet_name} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="city">{t('Ville')}</Label>
                            <Input id="city" name="city" required />
                            <InputError message={errors.city} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="name">
                                {t('Votre nom (médecin titulaire)')}
                            </Label>
                            <Input
                                id="name"
                                name="name"
                                required
                                autoComplete="name"
                            />
                            <InputError message={errors.name} />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Adresse e-mail')}
                                </Label>
                                <Input
                                    id="email"
                                    type="email"
                                    name="email"
                                    required
                                    autoComplete="email"
                                    dir="ltr"
                                    placeholder="email@exemple.ma"
                                />
                                <InputError message={errors.email} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="phone">{t('Téléphone')}</Label>
                                <Input
                                    id="phone"
                                    type="tel"
                                    name="phone"
                                    required
                                    autoComplete="tel"
                                    dir="ltr"
                                    placeholder="06 00 00 00 00"
                                />
                                <InputError message={errors.phone} />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="password">
                                {t('Mot de passe')}
                            </Label>
                            <PasswordInput
                                id="password"
                                name="password"
                                required
                                autoComplete="new-password"
                            />
                            <p className="text-xs text-muted-foreground">
                                {t('Au moins 12 caractères.')}
                            </p>
                            <InputError message={errors.password} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="password_confirmation">
                                {t('Confirmer le mot de passe')}
                            </Label>
                            <PasswordInput
                                id="password_confirmation"
                                name="password_confirmation"
                                required
                                autoComplete="new-password"
                            />
                        </div>

                        <Button
                            type="submit"
                            className="mt-2 w-full"
                            disabled={processing}
                        >
                            {processing && <Spinner />}
                            {t("Démarrer l'essai gratuit")}
                        </Button>
                        <p className="text-center text-sm text-muted-foreground">
                            {t('Déjà un compte ?')}{' '}
                            <TextLink href="/login">
                                {t('Se connecter')}
                            </TextLink>
                        </p>
                    </div>
                )}
            </Form>
        </>
    );
}

Register.layout = {
    title: 'GesDoc',
    description: 'Créez votre cabinet en quelques minutes',
};
