import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        return router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;
            const printUrl = flash?.print_url as string | undefined;

            if (data) {
                toast[data.type](
                    data.message,
                    printUrl
                        ? {
                              action: {
                                  label:
                                      document.documentElement.lang === 'ar'
                                          ? 'طباعة'
                                          : 'Imprimer',
                                  onClick: () =>
                                      window.open(printUrl, '_blank'),
                              },
                              duration: 15000,
                          }
                        : undefined,
                );
            } else if (printUrl) {
                toast.info('Document prêt', {
                    action: {
                        label: 'Imprimer',
                        onClick: () => window.open(printUrl, '_blank'),
                    },
                    duration: 15000,
                });
            }
        });
    }, []);
}
