import { usePage } from '@inertiajs/react';
import { HardDriveDownload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Field } from '@/components/gesdoc/fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { formatTime, useTimezone } from '@/lib/format';
import { useT } from '@/lib/i18n';
import {
    enableOffline,
    offlineMeta,
    registerServiceWorker,
    syncSnapshot,
    wipeOffline,
} from '@/lib/offline';

/** 4.16: keeps an encrypted copy of today's agenda for members allowed offline. */
export function OfflineControl() {
    const t = useT();
    const tz = useTimezone();
    const { auth } = usePage().props;
    const allowed = auth?.offline_allowed;
    const userId = auth?.user?.id as number | undefined;
    const [savedAt, setSavedAt] = useState<string | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [open, setOpen] = useState(false);
    const [pin, setPin] = useState('');
    const [pin2, setPin2] = useState('');

    useEffect(() => {
        registerServiceWorker();
        if (!userId) {
            return;
        }
        let timer: number | undefined;
        void (async () => {
            const meta = await offlineMeta();
            if (meta && meta.userId !== userId) {
                await wipeOffline();

                return;
            }
            if (!allowed) {
                if (meta) {
                    await wipeOffline();
                }

                return;
            }
            if (meta) {
                setEnabled(true);
                setSavedAt(meta.savedAt);
                const sync = async () => {
                    if (navigator.onLine) {
                        const at = await syncSnapshot(userId);
                        if (at) {
                            setSavedAt(at);
                        }
                    }
                };
                void sync();
                timer = window.setInterval(sync, 5 * 60 * 1000);
            }
        })();

        return () => window.clearInterval(timer);
    }, [allowed, userId]);

    if (!allowed || !userId) {
        return null;
    }

    const activate = async () => {
        if (!/^\d{6}$/.test(pin) || pin !== pin2) {
            toast.error(
                t('Le code doit avoir 6 chiffres et être saisi deux fois.'),
            );

            return;
        }
        await enableOffline(userId, pin);
        const at = await syncSnapshot(userId);
        setEnabled(true);
        setSavedAt(at);
        setOpen(false);
        setPin('');
        setPin2('');
        toast.success(t('Copie hors ligne enregistrée.'));
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="hidden h-8 items-center gap-1 rounded-md border px-2 text-xs hover:bg-accent md:flex"
                title={t('Copie hors ligne')}
            >
                <HardDriveDownload className="size-4" />
                {enabled && savedAt
                    ? t('Copie de :h', { h: formatTime(savedAt, tz) })
                    : t('Hors ligne')}
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t("Copie hors ligne de l'agenda")}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                "En cas de coupure d'internet, l'agenda du jour et de demain reste lisible sur ce poste, chiffré avec votre code personnel. Aucune modification n'est possible hors ligne.",
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    {enabled && (
                        <p className="text-sm">
                            {savedAt
                                ? t('Dernière mise à jour : :h', {
                                      h: formatTime(savedAt, tz),
                                  })
                                : t('Pas encore synchronisée.')}
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field
                            label={
                                enabled
                                    ? t('Nouveau code (6 chiffres)')
                                    : t('Code (6 chiffres)')
                            }
                        >
                            <Input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={pin}
                                onChange={(e) => setPin(e.target.value)}
                            />
                        </Field>
                        <Field label={t('Confirmer le code')}>
                            <Input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={pin2}
                                onChange={(e) => setPin2(e.target.value)}
                            />
                        </Field>
                    </div>
                    <DialogFooter>
                        {enabled && (
                            <Button
                                variant="outline"
                                onClick={async () => {
                                    await wipeOffline();
                                    setEnabled(false);
                                    setSavedAt(null);
                                    setOpen(false);
                                }}
                            >
                                {t('Effacer la copie')}
                            </Button>
                        )}
                        <Button onClick={activate}>
                            {enabled ? t('Changer le code') : t('Activer')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
