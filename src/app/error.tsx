'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useI18n } from '@/i18n/I18nContext';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang } = useI18n();
  const isTh = lang === 'th';

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-danger">
        {isTh ? 'เกิดข้อผิดพลาด' : 'Unexpected Error'}
      </p>
      <h1 className="font-display text-3xl font-bold text-primary">
        {isTh ? 'ไม่สามารถแสดงหน้านี้ได้' : 'Something went wrong'}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
        {isTh
          ? 'เกิดปัญหาระหว่างโหลดข้อมูล ลองกดโหลดใหม่อีกครั้งหรือกลับไปที่หน้าแรก'
          : 'An unexpected error occurred while rendering this page. Please try again or return home.'}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {isTh ? 'ลองอีกครั้ง' : 'Try again'}
        </button>
        <Link
          href="/"
          className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-brand hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {isTh ? 'กลับหน้าแรก' : 'Back to Home'}
        </Link>
      </div>
    </main>
  );
}
