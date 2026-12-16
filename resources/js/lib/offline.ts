/**
 * 4.16 Offline read-only mode.
 * The snapshot of today's agenda is encrypted (AES-GCM, key derived from a
 * personal offline code with PBKDF2) before it is stored on this computer.
 * The non-extractable key stays in IndexedDB for automatic refreshes.
 */
const DB = 'gesdoc-offline';
const STORE = 'kv';

function idb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
    const db = await idb();

    return new Promise((resolve, reject) => {
        const r = db.transaction(STORE).objectStore(STORE).get(key);
        r.onsuccess = () => resolve(r.result as T);
        r.onerror = () => reject(r.error);
    });
}

async function idbSet(key: string, value: unknown): Promise<void> {
    const db = await idb();

    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

const b64 = (buf: ArrayBuffer | Uint8Array) =>
    btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer)));

export async function deriveKey(
    pin: string,
    salt: Uint8Array,
): Promise<CryptoKey> {
    const base = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(pin),
        'PBKDF2',
        false,
        ['deriveKey'],
    );

    return crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt as BufferSource,
            iterations: 210000,
            hash: 'SHA-256',
        },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
    );
}

export type OfflineMeta = {
    userId: number;
    salt: string;
    savedAt: string | null;
};

export async function offlineMeta(): Promise<OfflineMeta | undefined> {
    return idbGet<OfflineMeta>('meta');
}

/** First activation: the user chooses a personal code. */
export async function enableOffline(
    userId: number,
    pin: string,
): Promise<void> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(pin, salt);
    await idbSet('key', key);
    await idbSet('meta', {
        userId,
        salt: b64(salt),
        savedAt: null,
    } satisfies OfflineMeta);
    localStorage.removeItem('gesdoc.offline.snapshot');
}

/** Refreshes the encrypted copy (called every few minutes while online). */
export async function syncSnapshot(userId: number): Promise<string | null> {
    const meta = await offlineMeta();
    const key = await idbGet<CryptoKey>('key');
    if (!meta || !key || meta.userId !== userId) {
        return null;
    }
    const res = await fetch('/offline/snapshot', {
        headers: { Accept: 'application/json', 'X-Background-Poll': '1' },
        credentials: 'same-origin',
    });
    if (!res.ok) {
        return null;
    }
    const json = await res.text();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(json),
    );
    const savedAt = new Date().toISOString();
    localStorage.setItem(
        'gesdoc.offline.snapshot',
        JSON.stringify({
            salt: meta.salt,
            iv: b64(iv),
            data: b64(data),
            savedAt,
        }),
    );
    await idbSet('meta', { ...meta, savedAt });

    return savedAt;
}

/** RG-HL: the copy is wiped at sign-out or when the account changes. */
export async function wipeOffline(): Promise<void> {
    localStorage.removeItem('gesdoc.offline.snapshot');
    try {
        indexedDB.deleteDatabase(DB);
    } catch {
        // ignore
    }
}

export function registerServiceWorker(): void {
    if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
}
