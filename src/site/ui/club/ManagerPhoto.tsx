import { UserRound } from 'lucide-react';
import manifest from '../../../../data/manager-photos.json';
import { useT } from '../../lib/client';

type Credit = { path: string; source: string; author: string; license: string; licenseUrl: string; changes: string };
const photos: Record<string, Credit> = manifest.photos;

export function ManagerPhoto({ name }: { name: string }) {
  const { t } = useT();
  return <div className="dx-manager-photos">{name.split(' & ').map((person) => {
    const photo = photos[person];
    return <figure className="dx-manager-photo" key={person}>
      {photo ? <img src={photo.path} alt={person} width={96} height={96} loading="lazy" />
        : <div className="dx-manager-photo-placeholder" role="img" aria-label={t(`No photo available for ${person}`, `ไม่มีภาพของ ${person}`)}><UserRound size={38} aria-hidden /></div>}
      {photo && <figcaption>{t('Photo', 'ภาพ')}: <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a> · {photo.changes.startsWith('Resized') ? t('resized with padding', 'ปรับขนาดและเพิ่มขอบ') : t('cropped and resized', 'ตัดและปรับขนาด')} · {t('background removed', 'ลบพื้นหลัง')}</figcaption>}
    </figure>;
  })}</div>;
}
