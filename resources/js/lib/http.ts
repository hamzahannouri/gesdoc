/** JSON calls outside Inertia visits (search boxes, autosave, agenda events). */
function xsrfToken(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);

    return match ? decodeURIComponent(match[1]) : '';
}

export class HttpError extends Error {
    constructor(
        public status: number,
        public data: { message?: string; errors?: Record<string, string[]> },
    ) {
        super(data?.message ?? `HTTP ${status}`);
    }

    firstError(): string {
        const errors = this.data?.errors;
        if (errors) {
            const first = Object.values(errors)[0];
            if (first?.length) {
                return first[0];
            }
        }

        return this.data?.message ?? this.message;
    }
}

export async function http<T = unknown>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    body?: unknown,
    headers: Record<string, string> = {},
): Promise<T> {
    const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrfToken(),
            ...(body !== undefined
                ? { 'Content-Type': 'application/json' }
                : {}),
            ...headers,
        },
        ...(method !== 'GET' && body !== undefined
            ? { body: JSON.stringify(body) }
            : {}),
    });
    if (res.status === 401 || res.status === 419) {
        window.location.href = '/login';
        throw new HttpError(res.status, { message: 'Session expirée' });
    }
    const data = res.headers.get('content-type')?.includes('application/json')
        ? await res.json()
        : {};
    if (!res.ok) {
        throw new HttpError(res.status, data);
    }

    return data as T;
}

export const getJson = <T>(url: string, headers: Record<string, string> = {}) =>
    http<T>('GET', url, undefined, headers);
export const postJson = <T>(url: string, body: unknown = {}) =>
    http<T>('POST', url, body);
export const putJson = <T>(url: string, body: unknown = {}) =>
    http<T>('PUT', url, body);

export function qs(
    params: Record<string, string | number | boolean | null | undefined>,
): string {
    const s = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v !== null && v !== undefined && v !== '') {
            s.set(k, String(v));
        }
    }
    const str = s.toString();

    return str ? `?${str}` : '';
}

/** Multipart upload outside Inertia (file previews). */
export async function postForm<T>(url: string, form: FormData): Promise<T> {
    const res = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrfToken(),
        },
        body: form,
    });
    if (res.status === 401 || res.status === 419) {
        window.location.href = '/login';
        throw new HttpError(res.status, { message: 'Session expirée' });
    }
    const data = res.headers.get('content-type')?.includes('application/json')
        ? await res.json()
        : {};
    if (!res.ok) {
        throw new HttpError(res.status, data);
    }

    return data as T;
}
