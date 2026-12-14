import { usePage } from '@inertiajs/react';
import { Loader2, Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { HttpError, postForm } from '@/lib/http';
import { useT } from '@/lib/i18n';

/* CO-08: voice dictation. "browser" uses the speech recognition built into the browser,
   "server" records the voice and sends it to the cabinet's transcription server. */

type Lang = 'fr' | 'ar';
type Recognition = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult:
        | ((e: {
              resultIndex: number;
              results: ArrayLike<{
                  isFinal: boolean;
                  0: { transcript: string };
              }>;
          }) => void)
        | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
};

const MAX_SECONDS = 120;
const LANG_KEY = 'gesdoc.dictation.lang';

function recognitionClass(): (new () => Recognition) | null {
    const w = window as unknown as {
        SpeechRecognition?: new () => Recognition;
        webkitSpeechRecognition?: new () => Recognition;
    };

    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useDictation() {
    const { cabinet } = usePage().props;
    const mode = cabinet?.dictation ?? null;
    if (
        mode === 'browser' &&
        typeof window !== 'undefined' &&
        !recognitionClass()
    ) {
        return null;
    }
    if (
        mode === 'server' &&
        typeof window !== 'undefined' &&
        !('MediaRecorder' in window)
    ) {
        return null;
    }

    return mode;
}

export function DictationButton({
    onText,
    disabled,
    className = '',
}: {
    onText: (text: string) => void;
    disabled?: boolean;
    className?: string;
}) {
    const t = useT();
    const mode = useDictation();
    const [lang, setLang] = useState<Lang>(() =>
        typeof window !== 'undefined' &&
        window.localStorage.getItem(LANG_KEY) === 'ar'
            ? 'ar'
            : 'fr',
    );
    const [state, setState] = useState<'idle' | 'listening' | 'sending'>(
        'idle',
    );
    const stopRef = useRef<(() => void) | null>(null);
    const onTextRef = useRef(onText);
    onTextRef.current = onText;

    useEffect(() => () => stopRef.current?.(), []);

    if (!mode) {
        return null;
    }

    const fail = (message: string) => {
        toast.error(message);
        setState('idle');
        stopRef.current = null;
    };

    const startBrowser = () => {
        const Klass = recognitionClass();
        if (!Klass) {
            return;
        }
        const rec = new Klass();
        rec.lang = lang === 'ar' ? 'ar-MA' : 'fr-FR';
        rec.continuous = true;
        rec.interimResults = false;
        rec.onresult = (e) => {
            for (let i = e.resultIndex; i < e.results.length; i++) {
                if (e.results[i].isFinal) {
                    onTextRef.current(e.results[i][0].transcript.trim());
                }
            }
        };
        rec.onerror = (e) => {
            if (
                e.error === 'not-allowed' ||
                e.error === 'service-not-allowed'
            ) {
                fail(
                    t('Le micro est bloqué. Autorisez-le dans le navigateur.'),
                );
            } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
                fail(t("La dictée s'est arrêtée. Réessayez."));
            }
        };
        rec.onend = () => {
            setState('idle');
            stopRef.current = null;
        };
        rec.start();
        stopRef.current = () => rec.stop();
        setState('listening');
    };

    const startServer = async () => {
        let stream: MediaStream;
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
            fail(t('Le micro est bloqué. Autorisez-le dans le navigateur.'));

            return;
        }
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        const timer = window.setTimeout(
            () => recorder.state === 'recording' && recorder.stop(),
            MAX_SECONDS * 1000,
        );
        recorder.ondataavailable = (e) =>
            e.data.size > 0 && chunks.push(e.data);
        recorder.onstop = async () => {
            window.clearTimeout(timer);
            stream.getTracks().forEach((track) => track.stop());
            stopRef.current = null;
            if (chunks.length === 0) {
                setState('idle');

                return;
            }
            setState('sending');
            const form = new FormData();
            const blob = new Blob(chunks, {
                type: recorder.mimeType || 'audio/webm',
            });
            form.append(
                'audio',
                blob,
                `dictee.${blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'}`,
            );
            form.append('language', lang);
            try {
                const res = await postForm<{ text: string }>('/dictee', form);
                if (res.text) {
                    onTextRef.current(res.text);
                }
                setState('idle');
            } catch (e) {
                fail(
                    e instanceof HttpError
                        ? e.firstError()
                        : t(
                              "La dictée n'a pas pu être transcrite. Réessayez ou tapez le texte.",
                          ),
                );
            }
        };
        recorder.start();
        stopRef.current = () =>
            recorder.state === 'recording' && recorder.stop();
        setState('listening');
    };

    const toggle = () => {
        if (state === 'listening') {
            stopRef.current?.();

            return;
        }
        if (state === 'idle') {
            if (mode === 'browser') {
                startBrowser();
            } else {
                void startServer();
            }
        }
    };
    const switchLang = () => {
        const next: Lang = lang === 'fr' ? 'ar' : 'fr';
        window.localStorage.setItem(LANG_KEY, next);
        setLang(next);
    };

    return (
        <div className={`flex items-center gap-1 ${className}`}>
            <button
                type="button"
                onClick={switchLang}
                disabled={state !== 'idle'}
                title={t('Langue de la dictée')}
                className="rounded px-1 text-[10px] font-medium text-muted-foreground hover:bg-accent disabled:opacity-50"
            >
                {lang === 'fr' ? 'FR' : 'ع'}
            </button>
            <button
                type="button"
                onClick={toggle}
                disabled={disabled || state === 'sending'}
                aria-pressed={state === 'listening'}
                title={
                    state === 'listening' ? t('Arrêter la dictée') : t('Dicter')
                }
                className={`flex size-7 items-center justify-center rounded-full border bg-background shadow-xs disabled:opacity-50 ${state === 'listening' ? 'animate-pulse border-red-400 text-red-600' : 'text-muted-foreground hover:text-foreground'}`}
            >
                {state === 'sending' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                ) : state === 'listening' ? (
                    <Square className="size-3" />
                ) : (
                    <Mic className="size-3.5" />
                )}
            </button>
        </div>
    );
}

/** Appends dictated text to an existing value with a space between them. */
export function appendDictation(current: string, text: string): string {
    if (!text) {
        return current;
    }

    return current && !/\s$/.test(current)
        ? `${current} ${text}`
        : `${current}${text}`;
}
