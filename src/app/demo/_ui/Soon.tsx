'use client';

import { useT } from '../_lib/client';
import { Notice } from './bits';

/** Holds the place of a section while its new version is being made. */
export function Soon({ href }: { href: string }) {
  const { t } = useT();
  return <Notice title={t('This section is still being redesigned', 'หัวข้อนี้กำลังทำดีไซน์ใหม่')} body={t('It will appear here shortly. The current version works as usual.', 'จะเปิดที่นี่เร็ว ๆ นี้ ระหว่างนี้ใช้หน้าเดิมได้ตามปกติ')} action={<a className="dx-btn dx-btn-solid" href={href}>{t('Open the current version', 'เปิดหน้าเดิม')}</a>} />;
}
