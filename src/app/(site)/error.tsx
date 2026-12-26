'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useT } from '@/site/lib/client';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="dx-status">
      <h1 className="dx-status-h">{t('This page could not be shown', 'แสดงหน้านี้ไม่ได้')}</h1>
      <p>{t('Something went wrong while loading it. Try again, or go back to the table.', 'เกิดปัญหาระหว่างโหลด ลองใหม่อีกครั้งหรือกลับไปที่ตาราง')}</p>
      <div className="dx-ctrls">
        <button type="button" className="dx-btn dx-btn-solid" onClick={() => reset()}>{t('Try again', 'ลองใหม่')}</button>
        <Link href="/" className="dx-btn">{t('Table', 'ตาราง')}</Link>
      </div>
    </div>
  );
}
