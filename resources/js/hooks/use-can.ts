import { usePage } from '@inertiajs/react';

export function useCan() {
    const { auth } = usePage().props;
    const abilities = auth?.abilities ?? [];

    return (ability: string) => abilities.includes(ability);
}

const FEATURE_MODULES: Record<string, string> = {
    sms_reminders: 'rappels_sms',
    amo: 'amo',
    advanced_stats: 'stats_avancees',
};

/** Lot 2/3 features (SMS reminders, AMO, advanced statistics), switched on as cabinet modules. */
export function useFeature() {
    const { cabinet } = usePage().props;
    const modules = cabinet?.modules;

    return (feature: string) =>
        modules === undefined ||
        modules.includes(FEATURE_MODULES[feature] ?? feature);
}
