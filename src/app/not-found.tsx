import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page Not Found',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">404</p>
      <h1 className="font-display text-3xl font-bold text-primary sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-2 font-display text-lg font-medium text-secondary">
        ไม่พบหน้าที่คุณต้องการ
      </p>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
        This URL may have moved or the club/route does not exist in our Premier League archive.
        <br />
        ลิงก์นี้อาจถูกย้ายหรือไม่มีอยู่ในฐานข้อมูลพรีเมียร์ลีกของเรา
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Back to Home · กลับหน้าแรก
        </Link>
        <Link
          href="/insights/"
          className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-brand hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Insights
        </Link>
        <Link
          href="/clubs-compare/"
          className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-brand hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          Clubs Compare
        </Link>
      </div>
    </main>
  );
}
