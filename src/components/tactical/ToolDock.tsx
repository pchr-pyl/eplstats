'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Highlighter,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Redo2,
  Spline,
  Square,
  Trash2,
  Type,
  Undo2,
  CircleDot,
  Grid2X2,
  Orbit,
  Sliders,
} from 'lucide-react';
import { useTacticalStore } from '@/lib/tactical/store';
import type { DrawingTool } from '@/lib/tactical/types';
import styles from './TacticalBoardStudio.module.css';

interface ToolItem {
  id: DrawingTool;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  group: 'nav' | 'arrows' | 'shapes' | 'markers';
}

export const TACTICAL_TOOLS: ToolItem[] = [
  { id: 'select', label: 'Select / Move / Multi-Select', shortcut: 'V', icon: MousePointer2, group: 'nav' },
  { id: 'line', label: 'Straight Line', shortcut: 'L', icon: Minus, group: 'arrows' },
  { id: 'arrow', label: 'Straight Arrow', shortcut: 'A', icon: ArrowUpRight, group: 'arrows' },
  { id: 'dashed-arrow', label: 'Dashed Arrow (Run / Pass)', shortcut: 'D', icon: MoveUpRight, group: 'arrows' },
  { id: 'curved-arrow', label: 'Curved Arrow (Bendable)', shortcut: 'C', icon: Spline, group: 'arrows' },
  { id: 'freehand', label: 'Freehand Pen', shortcut: 'P', icon: Pencil, group: 'arrows' },
  { id: 'circle', label: 'Circle', shortcut: 'O', icon: Circle, group: 'shapes' },
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R', icon: Square, group: 'shapes' },
  { id: 'highlight', label: 'Zone Highlight', shortcut: 'H', icon: Highlighter, group: 'shapes' },
  { id: 'ellipse-highlight', label: 'Ellipse Highlight', shortcut: 'E', icon: Orbit, group: 'shapes' },
  { id: 'text', label: 'Text Annotation', shortcut: 'T', icon: Type, group: 'markers' },
  { id: 'ball', label: 'Football Marker', shortcut: 'B', icon: CircleDot, group: 'markers' },
  { id: 'eraser', label: 'Eraser', shortcut: 'X', icon: Eraser, group: 'markers' },
];

export const QUICK_COLORS = [
  '#facc15', // Tactical Yellow
  '#ffffff', // White
  '#38bdf8', // Sky Cyan
  '#22c55e', // Emerald
  '#ef4444', // Red
  '#fb923c', // Orange
  '#a78bfa', // Violet
];

export function ToolDock({
  className,
  onOpenStyleTab,
}: {
  className?: string;
  onOpenStyleTab: () => void;
}) {
  const tool = useTacticalStore((s) => s.tool);
  const drawStyle = useTacticalStore((s) => s.drawStyle);
  const selectedIds = useTacticalStore((s) => s.selectedIds);
  const pastLen = useTacticalStore((s) => s.past.length);
  const futureLen = useTacticalStore((s) => s.future.length);

  const setTool = useTacticalStore((s) => s.setTool);
  const setDrawStyle = useTacticalStore((s) => s.setDrawStyle);
  const updateSelectedDrawingsStyle = useTacticalStore(
    (s) => s.updateSelectedDrawingsStyle,
  );
  const undo = useTacticalStore((s) => s.undo);
  const redo = useTacticalStore((s) => s.redo);
  const clearDrawings = useTacticalStore((s) => s.clearDrawings);
  const deleteSelected = useTacticalStore((s) => s.deleteSelected);
  const [toolsOpen, setToolsOpen] = useState(false);
  const mobileDockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!mobileDockRef.current?.contains(event.target as Node)) setToolsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [toolsOpen]);

  const applyColor = (color: string) => {
    setDrawStyle({ color });
    if (selectedIds.length > 0) {
      updateSelectedDrawingsStyle({ color });
    }
  };

  const isQuickTool = tool === 'select' || tool === 'arrow';
  const selectTool = (next: DrawingTool) => {
    setTool(next);
    setToolsOpen(false);
  };
  const clearOrDelete = selectedIds.length > 0 ? deleteSelected : clearDrawings;
  const toolButton = 'flex min-h-11 min-w-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-tb-muted hover:bg-tb-hover disabled:opacity-35 aria-pressed:bg-tb-accent-soft aria-pressed:text-tb-accent aria-expanded:bg-tb-accent-soft aria-expanded:text-tb-accent';

  return (
    <>
      <div ref={mobileDockRef} className={`${className ?? ''} ${styles.mobileDock} relative z-20 flex shrink-0 items-center gap-1 border-t border-tb-border bg-tb-panel p-1.5 lg:hidden`} role="group" aria-label="Pitch tools">
        <button type="button" aria-label="Move" aria-pressed={tool === 'select'} onClick={() => selectTool('select')} className={toolButton}>
          <MousePointer2 size={17} /> <span>Move</span>
        </button>
        <button type="button" aria-label="Arrow" aria-pressed={tool === 'arrow'} onClick={() => selectTool('arrow')} className={toolButton}>
          <ArrowUpRight size={18} /> <span>Arrow</span>
        </button>
        <button type="button" aria-label="All drawing tools" aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)} className={`${toolButton} ${!isQuickTool ? 'bg-tb-accent-soft text-tb-accent' : ''}`}>
          <Grid2X2 size={17} className="shrink-0" />
          <span className="line-clamp-2 leading-tight">{isQuickTool ? 'Tools' : TACTICAL_TOOLS.find((item) => item.id === tool)?.label.split(' (')[0]}</span>
        </button>
        <button type="button" aria-label="Undo" onClick={undo} disabled={pastLen === 0} className={`${toolButton} flex-none`}>
          <Undo2 size={18} />
        </button>
        <button type="button" aria-label="Redo" onClick={redo} disabled={futureLen === 0} className={`${toolButton} flex-none`}>
          <Redo2 size={18} />
        </button>
        {toolsOpen && (
          <div className={`${styles.mobileToolMenu} absolute inset-x-2 bottom-full mb-1.5 max-h-[calc(100dvh-11rem)] max-w-md overflow-y-auto overscroll-contain rounded-xl border border-tb-border bg-tb-card p-2 shadow-xl`}>
            <div className="grid grid-cols-2 gap-1 min-[360px]:grid-cols-3">
              {TACTICAL_TOOLS.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={tool === id} onClick={() => selectTool(id)} className={`${toolButton} justify-start text-left`}>
                  <Icon size={16} className="shrink-0" />
                  {label.split(' (')[0]}
                </button>
              ))}
            </div>
            <div className="mt-1 flex flex-wrap items-center border-t border-tb-border pt-1">
              {QUICK_COLORS.slice(0, 5).map((color) => (
                <button key={color} type="button" aria-label={`Select color ${color}`} aria-pressed={drawStyle.color.toLowerCase() === color} onClick={() => applyColor(color)} className="grid size-11 place-items-center rounded-lg aria-pressed:bg-tb-hover">
                  <span className="size-5 rounded-full border border-tb-border" style={{ backgroundColor: color }} />
                </button>
              ))}
              <button type="button" aria-label="Drawing style" onClick={() => { setToolsOpen(false); onOpenStyleTab(); }} className={toolButton}>
                <Sliders size={17} />
              </button>
              <button type="button" aria-label={selectedIds.length > 0 ? 'Delete selected' : 'Clear drawings'} onClick={() => { clearOrDelete(); setToolsOpen(false); }} className={`${toolButton} text-rose-500`}>
                <Trash2 size={17} />
              </button>
            </div>
          </div>
        )}
      </div>
      <aside
      aria-label="Drawing Tools"
      className="hidden w-[52px] shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-tb-border bg-tb-panel px-1.5 py-1.5 lg:flex"
    >
      {TACTICAL_TOOLS.map((item, idx) => {
        const Icon = item.icon;
        const active = tool === item.id;
        const prevGroup = idx > 0 ? TACTICAL_TOOLS[idx - 1].group : item.group;
        return (
          <div key={item.id} className="flex items-center lg:flex-col">
            {idx > 0 && prevGroup !== item.group && (
              <div className="mx-1 h-5 w-px bg-tb-border lg:mx-0 lg:my-0.5 lg:h-px lg:w-7" />
            )}
            <button
              type="button"
              onClick={() => setTool(item.id)}
              title={`${item.label} (${item.shortcut})`}
              aria-label={item.label}
              aria-pressed={active}
              className={`group relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all ${
                active
                  ? 'bg-emerald-500/20 text-emerald-500 ring-1 ring-emerald-500/60 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                  : 'text-tb-muted hover:bg-tb-hover hover:text-tb-text'
              }`}
            >
              <Icon size={16} />
              <span className="pointer-events-none absolute right-0.5 bottom-0 hidden text-[7.5px] font-bold opacity-55 lg:inline">
                {item.shortcut}
              </span>
            </button>
          </div>
        );
      })}

      <div className="mx-1 h-5 w-px bg-tb-border lg:mx-0 lg:my-1 lg:h-px lg:w-7" />

      {/* Quick Color Swatches (compact 2-col grid on desktop rail) */}
      <div className="flex items-center gap-0.5 lg:grid lg:grid-cols-2 lg:gap-0.5">
        {QUICK_COLORS.slice(0, 5).map((col) => (
          <button
            key={col}
            type="button"
            onClick={() => applyColor(col)}
            title={`Color ${col}`}
            aria-label={`Select color ${col}`}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <span
              className={`h-3.5 w-3.5 rounded-full border ${
                drawStyle.color.toLowerCase() === col.toLowerCase()
                  ? 'scale-110 border-tb-text ring-2 ring-sky-400/70'
                  : 'border-tb-border'
              }`}
              style={{ backgroundColor: col }}
            />
          </button>
        ))}
        <button
          type="button"
          onClick={onOpenStyleTab}
          title="Full Style & Opacity Controls"
          aria-label={`Style controls (stroke width ${Math.round(drawStyle.strokeWidth)})`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-tb-border bg-tb-input text-[10px] font-bold text-tb-text-2 hover:border-tb-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          {Math.round(drawStyle.strokeWidth)}
        </button>
      </div>

      <div className="mx-1 h-5 w-px bg-tb-border lg:mx-0 lg:my-1 lg:h-px lg:w-7" />

      {/* History & Clear Actions */}
      <div className="flex items-center gap-1 lg:flex-col lg:gap-0.5">
        <button
          type="button"
          onClick={undo}
          disabled={pastLen === 0}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-tb-text-2 transition-colors hover:bg-tb-hover disabled:opacity-30"
        >
          <Undo2 size={15} />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={futureLen === 0}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-tb-text-2 transition-colors hover:bg-tb-hover disabled:opacity-30"
        >
          <Redo2 size={15} />
        </button>
        <button
          type="button"
          onClick={clearOrDelete}
          title={
            selectedIds.length > 0
              ? 'Delete Selected (Del)'
              : 'Clear Drawings in Scene'
          }
          aria-label="Clear or Delete"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-500 transition-colors hover:bg-rose-500/15"
        >
          <Trash2 size={15} />
        </button>
      </div>
      </aside>
    </>
  );
}
