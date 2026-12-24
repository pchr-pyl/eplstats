'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { ImagePlus, MessageSquare, X } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const TYPES = ['bug', 'idea', 'other'] as const;
const MAX_IMG_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMG_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/**
 * Legacy root-level export retained for layout compatibility.
 * The trigger now lives cleanly in AppHeader (zero data overlap).
 */
export function FeedbackButton() {
  return null;
}

export function FeedbackTrigger({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const titleId = useId();
  const msgId = useId();
  const contactId = useId();

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<(typeof TYPES)[number]>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);

  const setImageWithPreview = useCallback((f: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (!f) {
      setImage(null);
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(f);
    previewUrlRef.current = url;
    setImage(f);
    setPreviewUrl(url);
  }, []);

  // Revoke any remaining object URL on unmount.
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setState('idle');
    setErrorDetail(null);
    const btn = triggerRef.current;
    if (btn) {
      requestAnimationFrame(() => btn.focus());
    }
  }, []);

  // Escape handler, scroll lock, and initial focus when modal opens.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = requestAnimationFrame(() => {
      if (state === 'sent') closeBtnRef.current?.focus();
      else messageRef.current?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close, state]);

  const pickImage = (f: File | null) => {
    setImgErr(false);
    if (!f) {
      setImageWithPreview(null);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    if (!ALLOWED_IMG_MIMES.has(f.type) || f.size > MAX_IMG_BYTES) {
      setImgErr(true);
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    setImageWithPreview(f);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const item = Array.from(e.clipboardData.items).find((i) =>
      i.type.startsWith('image/'),
    );
    const f = item?.getAsFile();
    if (!f) return;
    e.preventDefault();
    pickImage(
      f.name
        ? f
        : new File([f], `screenshot-${Date.now()}.png`, { type: f.type }),
    );
  };

  if (
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/tactical-board') ||
    pathname?.includes('/tactics')
  ) {
    return null;
  }

  const submit = async () => {
    if (!message.trim() || inFlightRef.current) return;
    inFlightRef.current = true;
    setState('sending');
    setErrorDetail(null);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);

    try {
      const fd = new FormData();
      fd.append('type', type);
      fd.append('message', message.trim());
      if (contact.trim()) fd.append('contact', contact.trim());
      fd.append('page', pathname ?? '');
      if (image) fd.append('image', image);
      const r = await fetch(`${BASE_PATH}/api/feedback`, {
        method: 'POST',
        body: fd,
        signal: ctrl.signal,
      });
      if (r.ok) {
        setState('sent');
        setMessage('');
        setImageWithPreview(null);
        if (fileRef.current) fileRef.current.value = '';
      } else {
        let detail: string | null = null;
        try {
          const body = (await r.json()) as { error?: unknown; message?: unknown };
          if (typeof body?.error === 'string' && body.error.trim()) {
            detail = body.error.trim();
          } else if (typeof body?.message === 'string' && body.message.trim()) {
            detail = body.message.trim();
          }
        } catch {
          // Non-JSON error body; fall back to localized generic message.
        }
        setErrorDetail(detail);
        setState('error');
      }
    } catch {
      setErrorDetail(null);
      setState('error');
    } finally {
      clearTimeout(timer);
      inFlightRef.current = false;
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('feedback.button')}
        title={t('feedback.title')}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-bg-secondary text-primary transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${className}`}
      >
        <MessageSquare size={16} aria-hidden />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) close();
            }}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onPaste={onPaste}
              className="w-full max-w-md rounded-t-2xl border border-border bg-surface p-5 shadow-xl sm:rounded-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 id={titleId} className="font-display text-lg font-semibold text-primary">
                  {t('feedback.title')}
                </h2>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={close}
                  aria-label={t('feedback.close')}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-bg-secondary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <X size={16} />
                </button>
              </div>

              {state === 'sent' ? (
                <p className="py-6 text-center text-sm text-primary">{t('feedback.thanks')}</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2" role="group" aria-label={t('feedback.title')}>
                    {TYPES.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setType(k)}
                        aria-pressed={type === k}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                          type === k
                            ? 'bg-brand-soft text-brand'
                            : 'border border-border bg-surface text-secondary hover:text-primary'
                        }`}
                      >
                        {t(`feedback.${k}`)}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor={msgId} className="sr-only">
                      {t('feedback.message')}
                    </label>
                    <textarea
                      ref={messageRef}
                      id={msgId}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      rows={4}
                      placeholder={t('feedback.message')}
                      aria-label={t('feedback.message')}
                      className="w-full resize-none rounded-lg border border-border bg-bg px-3 py-2 text-sm text-primary placeholder:text-muted focus:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor={contactId} className="sr-only">
                      {t('feedback.contact')}
                    </label>
                    <input
                      id={contactId}
                      type="email"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder={t('feedback.contact')}
                      aria-label={t('feedback.contact')}
                      className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-primary placeholder:text-muted focus:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    />
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    aria-label={t('feedback.attach')}
                    className="hidden"
                    onChange={(e) => pickImage(e.target.files?.[0] ?? null)}
                  />
                  {image && previewUrl ? (
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt=""
                        className="h-10 w-10 rounded object-cover"
                      />
                      <span className="min-w-0 flex-1 truncate text-xs text-secondary">
                        {image.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => pickImage(null)}
                        aria-label={t('feedback.removeImg')}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-bg-secondary hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted transition-colors hover:border-brand hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      <ImagePlus size={14} />
                      {t('feedback.attach')}
                    </button>
                  )}
                  {!image && (
                    <p className="-mt-1 text-[11px] text-muted">
                      {t('feedback.pasteHint')}
                    </p>
                  )}
                  {imgErr && <p className="text-xs text-danger">{t('feedback.imgErr')}</p>}
                  {state === 'error' && (
                    <p role="alert" className="text-xs text-danger">
                      {errorDetail ?? t('feedback.error')}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!message.trim() || state === 'sending'}
                    aria-busy={state === 'sending'}
                    className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {state === 'sending' ? t('feedback.sending') : t('feedback.submit')}
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
