'use client';

import Link from 'next/link';
import { useT } from '../lib/client';

/** Shown for an address that does not exist. */
export function Lost() {
  const { t } = useT();
  return (
    <div className="dx-status">
      <h1 className="dx-status-h">{t('Page not found', 'ไม่พบหน้านี้')}</h1>
      <p>{t('The address may have changed, or the club is not on this site.', 'ที่อยู่อาจเปลี่ยนไป หรือไม่มีสโมสรนี้ในเว็บ')}</p>
      <div className="dx-ctrls">
        <Link href="/" className="dx-btn dx-btn-solid">{t('Table', 'ตาราง')}</Link>
        <Link href="/insights/" className="dx-btn">{t('Insights', 'เจาะลึก')}</Link>
        <Link href="/clubs-compare/" className="dx-btn">{t('Compare clubs', 'เทียบสโมสร')}</Link>
      </div>
    </div>
  );
}
