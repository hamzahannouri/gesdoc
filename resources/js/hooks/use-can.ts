import { usePage } from '@inertiajs/react';

export function useCan() {
    const { auth } = usePage().props;
    const abilities = auth?.abilities ?? [];

    return (ability: string) => abilities.includes(ability);
}
