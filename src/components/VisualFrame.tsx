'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Maximize2, Minimize2, MoveHorizontal, X } from 'lucide-react';
import { exportVisualToPng } from '@/lib/exportPng';

export interface VisualFrameProps {
  /** Chart or table content. Receives `{ fit, fullscreen }` when passed as a render prop. */
  children: ReactNode | ((state: { fit: boolean; fullscreen: boolean }) => ReactNode);
  /** Used in fullscreen modal header and PNG export title */
  title: string;
  subtitle?: string;
  /** Filename (without extension) for PNG download */
  filename: string;
  /** Optional legend items appended to exported PNG for charts with external legends */
  legend?: { label: string; color: string }[];
  /** Thai UI flag */
  th: boolean;
  /**
   * 'table': uses CSS transform scaling to fit wide HTML tables cleanly on mobile.
   * 'svg': toggles responsive width (`w-full`) vs scrollable expanded view on mobile.
   * 'none': no fit/scroll toggle (still provides Fullscreen + Download PNG).
   */
  fitMode?: 'table' | 'svg' | 'none';
  /** Start fitted to screen on mobile (defaults to false for tables so they scroll natively) */
  defaultFit?: boolean;
  /** Extra controls placed to the left of the toolbar buttons */
  extraActions?: ReactNode;
  className?: string;
}

export function VisualFrame({
  children,
  title,
  subtitle,
  filename,
  legend,
  th,
  fitMode = 'none',
  defaultFit,
  extraActions,
  className = '',
}: VisualFrameProps) {
  const [fit, setFit] = useState(defaultFit ?? fitMode !== 'table');
  const [fullscreen, setFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  const inlineRef = useRef<HTMLDivElement>(null);
  const fsRef = useRef<HTMLDivElement>(null);
  const scaleHostRef = useRef<HTMLDivElement>(null);
  const scaleInnerRef = useRef<HTMLDivElement>(null);
  const [scaleState, setScaleState] = useState<{ scale: number; height: number | null }>({
    scale: 1,
    height: null,
  });

  // Dynamically measure wide tables when fitMode === 'table' and fit === true
  useLayoutEffect(() => {
    if (fitMode !== 'table' || !fit || fullscreen) return;
    const host = scaleHostRef.current;
    const inner = scaleInnerRef.current;
    if (!host || !inner) return;

    const measure = () => {
      const hostW = host.clientWidth;
      const innerW = inner.scrollWidth;
      const innerH = inner.scrollHeight;
      if (hostW > 0 && innerW > hostW + 4) {
        const s = Math.max(0.32, hostW / innerW);
        setScaleState({ scale: s, height: Math.ceil(innerH * s) + 2 });
      } else {
        setScaleState((prev) => (prev.scale === 1 && prev.height === null ? prev : { scale: 1, height: null }));
      }
    };

    const ro = new ResizeObserver(measure);
    ro.observe(host);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [fitMode, fit, fullscreen]);

  // Lock body scroll & Esc key in fullscreen modal
  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [fullscreen]);

  const handleDownload = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const target = fullscreen ? fsRef.current : inlineRef.current;
      const ok = await exportVisualToPng(target, {
        filename,
        title,
        subtitle,
        legend,
      });
      if (ok) {
        setExported(true);
        setTimeout(() => setExported(false), 1800);
      }
    } finally {
      setExporting(false);
    }
  };

  const renderBody = (isFs: boolean) =>
    typeof children === 'function' ? children({ fit: isFs ? false : fit, fullscreen: isFs }) : children;

  const isScaled = fitMode === 'table' && fit && !fullscreen && scaleState.scale < 0.99;

  return (
    <div className={`min-w-0 ${className}`}>
      {/* Action Toolbar */}
      <div className="mb-2 flex flex-wrap items-center justify-end gap-1.5">
        {extraActions}

        {fitMode !== 'none' && (
          <button
            type="button"
            onClick={() => setFit((v) => !v)}
            aria-pressed={fit}
            title={
              fit
                ? th
                  ? 'สลับเป็นโหมดเลื่อนดูขนาดจริง'
                  : 'Switch to scrollable full-size view'
                : th
                ? 'บีบให้พอดีหน้าจอ (ไม่ต้องเลื่อน)'
                : 'Fit entire visual to screen'
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors sm:hidden ${
              fit
                ? 'border-brand/40 bg-brand-soft text-brand'
                : 'border-border bg-bg-secondary text-secondary hover:text-primary'
            }`}
          >
            {fit ? <Minimize2 size={12} /> : <MoveHorizontal size={12} />}
            <span>{fit ? (th ? 'พอดีจอ' : 'Fit') : th ? 'เลื่อนดู' : 'Scroll'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setFullscreen(true)}
          title={th ? 'เปิดเต็มจอ' : 'View fullscreen'}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-secondary px-2 py-1 text-[11px] font-semibold text-secondary transition-colors hover:border-primary/30 hover:text-primary"
        >
          <Maximize2 size={12} />
          <span className="hidden xs:inline sm:inline">{th ? 'เต็มจอ' : 'Full'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={exporting}
          title={th ? 'ดาวน์โหลดเป็นภาพ PNG' : 'Download PNG image'}
          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
            exported
              ? 'border-success bg-success/15 text-success'
              : 'border-border bg-bg-secondary text-secondary hover:border-primary/30 hover:text-primary'
          }`}
        >
          {exported ? <Check size={12} /> : <Download size={12} />}
          <span>{exported ? (th ? 'บันทึกแล้ว' : 'Saved') : th ? 'ภาพ PNG' : 'PNG'}</span>
        </button>
      </div>

      {/* Inline Visual Body */}
      <div
        ref={inlineRef}
        className={fitMode === 'table' && !fit ? 'overflow-x-auto' : 'min-w-0'}
      >
        {fitMode === 'table' ? (
          <div
            ref={scaleHostRef}
            className={fit ? 'w-full overflow-hidden' : 'w-full overflow-x-auto'}
            style={isScaled && scaleState.height ? { height: scaleState.height } : undefined}
          >
            <div
              ref={scaleInnerRef}
              style={
                isScaled
                  ? {
                      transform: `scale(${scaleState.scale})`,
                      transformOrigin: 'top left',
                      width: `${100 / scaleState.scale}%`,
                    }
                  : undefined
              }
            >
              {renderBody(false)}
            </div>
          </div>
        ) : (
          renderBody(false)
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {fullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed inset-0 z-[85] flex flex-col bg-surface"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-primary sm:text-lg">
                  {title}
                </h3>
                {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={exporting}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                    exported
                      ? 'border-success bg-success/15 text-success'
                      : 'border-border bg-bg-secondary text-primary hover:bg-border'
                  }`}
                >
                  {exported ? <Check size={14} /> : <Download size={14} />}
                  <span>{exported ? (th ? 'บันทึกแล้ว' : 'Saved') : th ? 'ดาวน์โหลด PNG' : 'Download PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  aria-label={th ? 'ปิดเต็มจอ' : 'Close fullscreen'}
                  className="rounded-lg border border-border bg-bg-secondary p-1.5 text-secondary hover:text-primary"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div
              ref={fsRef}
              className="min-h-0 flex-1 overflow-auto p-4 sm:p-6"
            >
              <div className="mx-auto max-w-[1400px]">{renderBody(true)}</div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
