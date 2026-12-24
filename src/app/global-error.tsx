'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f7f7f8',
          color: '#18181b',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <main style={{ maxWidth: '480px', textAlign: 'center' }}>
          <p
            style={{
              margin: '0 0 8px',
              fontSize: '12px',
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#c42318',
            }}
          >
            EPL Stats
          </p>
          <h1 style={{ margin: 0, fontSize: '28px', lineHeight: 1.3 }}>
            Something went wrong
          </h1>
          <p style={{ margin: '10px 0 0', fontSize: '15px', color: '#52525b' }}>
            เกิดข้อผิดพลาดที่ไม่คาดคิด · Please reload or return home.
          </p>
          <div
            style={{
              marginTop: '24px',
              display: 'flex',
              gap: '12px',
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              style={{
                borderRadius: '9999px',
                border: 'none',
                backgroundColor: '#c42318',
                color: '#ffffff',
                padding: '10px 20px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Try again · ลองอีกครั้ง
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload intended on root error */}
            <a
              href="/"
              style={{
                borderRadius: '9999px',
                border: '1px solid #d4d4d8',
                backgroundColor: '#ffffff',
                color: '#18181b',
                padding: '10px 20px',
                fontSize: '14px',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Home · หน้าแรก
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
