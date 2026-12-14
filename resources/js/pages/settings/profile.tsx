import { Form, Head, usePage } from '@inertiajs/react';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/lib/i18n';
import type { Auth } from '@/types';

export default function Profile() {
    const { auth } = usePage<{ auth: Auth }>().props;
    const t = useT();

    return (
        <>
            <Head title={t('Mon profil')} />
            <div className="space-y-6">
                <Heading
                    variant="small"
                    title={t('Mon profil')}
                    description={t('Votre nom et votre adresse e-mail')}
                />
                <Form
                    action="/settings/profile"
                    method="patch"
                    options={{ preserveScroll: true }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">{t('Nom complet')}</Label>
                                <Input
                                    id="name"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                />
                                <InputError message={errors.name} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="email">
                                    {t('Adresse e-mail')}
                                </Label>
                                <Input
                                    id="email"
                                    type="email"
                                    dir="ltr"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    required
                                    autoComplete="username"
                                />
                                <InputError message={errors.email} />
                            </div>
                            <Button
                                disabled={processing}
                                data-test="update-profile-button"
                            >
                                {t('Enregistrer')}
                            </Button>
                        </>
                    )}
                </Form>
                <p className="text-sm text-muted-foreground">
                    {t(
                        'Pour supprimer votre compte, demandez au médecin titulaire de le désactiver : les données médicales du cabinet sont conservées.',
                    )}
                </p>
            </div>
        </>
    );
}

Profile.layout = {
    breadcrumbs: [{ title: 'Mon profil', href: '/settings/profile' }],
};
