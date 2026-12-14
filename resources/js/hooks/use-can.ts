import { usePage } from '@inertiajs/react';

export function useCan() {
    const { auth } = usePage().props;
    const abilities = auth?.abilities ?? [];

    return (ability: string) => abilities.includes(ability);
}

/** Chapter 8.1: modules included in the cabinet's plan (sms_reminders, amo, advanced_stats). */
export function useFeature() {
    const { cabinet } = usePage().props;
    const features = cabinet?.features;

    return (feature: string) =>
        features === undefined || features.includes(feature);
}
