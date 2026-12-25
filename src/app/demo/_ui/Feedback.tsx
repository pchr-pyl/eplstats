'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { BASE, useT } from '../_lib/client';
import { Tabs } from './bits';
import { Sheet } from './Sheet';

const OK = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
type Kind = 'bug' | 'idea' | 'other';

/** Sends to the same address as the form on the current site. */
export function Feedback({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  const path = usePathname();
  const [kind, setKind] = useState<Kind>('bug');
  const [msg, setMsg] = useState('');
  const [contact, setContact] = useState('');
  const [img, setImg] = useState<File | null>(null);
  const [bad, setBad] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const busy = useRef(false);
  const preview = useMemo(() => (img ? URL.createObjectURL(img) : null), [img]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f: File | null | undefined) => {
    const ok = !f || (OK.includes(f.type) && f.size <= 5 * 1024 * 1024);
    setBad(!ok);
    if (ok) setImg(f ?? null);
  };
  const send = async () => {
    if (!msg.trim() || busy.current) return;
    busy.current = true;
    setState('busy');
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 15000);
    try {
      const fd = new FormData();
      fd.append('type', kind);
      fd.append('message', msg.trim());
      if (contact.trim()) fd.append('contact', contact.trim());
      fd.append('page', path ?? '');
      if (img) fd.append('image', img);
      const r = await fetch(`${BASE}/api/feedback`, { method: 'POST', body: fd, signal: stop.signal });
      if (!r.ok) throw new Error(String(r.status));
      setMsg('');
      setImg(null);
      setState('sent');
    } catch {
      setState('error');
    } finally {
      clearTimeout(timer);
      busy.current = false;
    }
  };
  const close = () => { if (state !== 'busy') { setState('idle'); onClose(); } };

  return (
    <Sheet
      open={open} onClose={close} title={t('Send feedback', 'แจ้งปัญหาหรือเสนอแนะ')}
      onPaste={(e) => {
        const f = [...e.clipboardData.items].find((x) => x.type.startsWith('image/'))?.getAsFile();
        if (f) { e.preventDefault(); pick(f); }
      }}
    >
      {state === 'sent' ? (
        <div className="dx-fform">
          <p>{t('Sent. Thank you.', 'ส่งแล้ว ขอบคุณ')}</p>
          <button type="button" className="dx-btn dx-btn-solid" onClick={close}>{t('Close', 'ปิด')}</button>
        </div>
      ) : (
        <form className="dx-fform" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <Tabs<Kind> label={t('Type', 'ประเภท')} value={kind} onChange={setKind} options={[{ v: 'bug', label: t('Problem', 'ปัญหา') }, { v: 'idea', label: t('Idea', 'ไอเดีย') }, { v: 'other', label: t('Other', 'อื่น ๆ') }]} />
          <label>{t('Message', 'ข้อความ')}<textarea required rows={5} maxLength={4000} value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
          <label>{t('Contact, if you want a reply', 'ช่องทางติดต่อ ถ้าต้องการคำตอบ')}<input type="text" maxLength={200} value={contact} onChange={(e) => setContact(e.target.value)} /></label>
          <label className="dx-btn dx-filebtn">
            <ImagePlus size={17} aria-hidden />{img ? t('Change image', 'เปลี่ยนรูป') : t('Attach an image', 'แนบรูป')}
            <input type="file" accept={OK.join()} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {preview ? (
            <div className="dx-fform-img">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt={t('Attached image', 'รูปที่แนบ')} />
              <button type="button" className="dx-btn" onClick={() => pick(null)}>{t('Remove image', 'ลบรูป')}</button>
            </div>
          ) : <small>{t('You can also paste a screenshot here.', 'วางภาพหน้าจอที่นี่ได้เลย')}</small>}
          {bad && <p role="alert" className="dx-err">{t('Use a PNG, JPEG, WebP or GIF up to 5 MB.', 'ใช้รูป PNG, JPEG, WebP หรือ GIF ไม่เกิน 5 MB')}</p>}
          {state === 'error' && <p role="alert" className="dx-err">{t('Could not send. Try again.', 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง')}</p>}
          <button type="submit" className="dx-btn dx-btn-solid" disabled={!msg.trim() || state === 'busy'}>{state === 'busy' ? t('Sending', 'กำลังส่ง') : t('Send', 'ส่ง')}</button>
        </form>
      )}
    </Sheet>
  );
}
