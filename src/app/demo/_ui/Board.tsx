'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronUp,
  Copy,
  Download,
  FileCode2,
  FileJson,
  Film,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  MousePointer2,
  PanelRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Presentation,
  Redo2,
  Repeat,
  RotateCcw,
  RotateCw,
  Save,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { TacticalCanvas } from '@/components/tactical/TacticalCanvas';
import {
  exportAnimationWebm,
  exportPitchPng,
  exportPitchSvg,
  exportPresentationPng,
  exportProjectJson,
} from '@/lib/tactical/export';
import { useTacticalStore } from '@/lib/tactical/store';
import type { DrawingTool, PitchOrientation, PitchView, TacticalBootstrapData } from '@/lib/tactical/types';
import { loadDemo, useFile, useMedia, useQuery, useT } from '../_lib/client';
import { Notice, Tabs } from './bits';
import { BOARD_COLORS, BOARD_TOOLS, BOARD_ZONES, ProjectsBody, SquadPanel, StylePanel, TacticsPanel } from './BoardPanels';
import { Skeleton } from './kit';
import { Sheet } from './Sheet';

const loadBoard = () => loadDemo<TacticalBootstrapData>('board');
const SPEEDS = [0.5, 0.75, 1, 1.5, 2];
type InspectorTab = 'squad' | 'tactics' | 'style';

export function Board() {
  const { t } = useT();
  const [homeSlug] = useQuery('home', '');
  const [awaySlug] = useQuery('away', '');
  const [file, retry] = useFile('board', loadBoard);

  if (file.state === 'loading') {
    return (
      <div className="dx-wrap dx-stack">
        <h1 className="dx-sr">{t('Tactical board', 'กระดานแท็กติก')}</h1>
        <Skeleton h={640} />
      </div>
    );
  }
  if (file.state === 'error') {
    return (
      <>
        <h1 className="dx-sr">{t('Tactical board', 'กระดานแท็กติก')}</h1>
        <Notice
          title={t('The tactical board could not be loaded', 'โหลดกระดานแท็กติกไม่ได้')}
          action={<button type="button" className="dx-btn dx-btn-solid" onClick={retry}>{t('Try again', 'ลองใหม่')}</button>}
        />
      </>
    );
  }
  return <Studio bootstrap={file.data} homeSlug={homeSlug || undefined} awaySlug={awaySlug || undefined} />;
}

function Studio({
  bootstrap,
  homeSlug,
  awaySlug,
}: {
  bootstrap: TacticalBootstrapData;
  homeSlug?: string;
  awaySlug?: string;
}) {
  const { t } = useT();
  const initialized = useTacticalStore((s) => s.initialized);
  const project = useTacticalStore((s) => s.project);
  const isDirty = useTacticalStore((s) => s.isDirty);
  const isPlaying = useTacticalStore((s) => s.isPlaying);
  const playhead = useTacticalStore((s) => s.playhead);
  const playbackSpeed = useTacticalStore((s) => s.playbackSpeed);
  const loop = useTacticalStore((s) => s.loop);
  const tool = useTacticalStore((s) => s.tool);
  const drawStyle = useTacticalStore((s) => s.drawStyle);
  const selectedIds = useTacticalStore((s) => s.selectedIds);
  const pastLen = useTacticalStore((s) => s.past.length);
  const futureLen = useTacticalStore((s) => s.future.length);
  const toast = useTacticalStore((s) => s.toast);

  const init = useTacticalStore((s) => s.init);
  const saveCurrentProject = useTacticalStore((s) => s.saveCurrentProject);
  const renameProject = useTacticalStore((s) => s.renameProject);
  const setTool = useTacticalStore((s) => s.setTool);
  const setDrawStyle = useTacticalStore((s) => s.setDrawStyle);
  const updateSelectedDrawingsStyle = useTacticalStore((s) => s.updateSelectedDrawingsStyle);
  const setPitchConfig = useTacticalStore((s) => s.setPitchConfig);
  const loadHalfSpaceDemo = useTacticalStore((s) => s.loadHalfSpaceDemo);
  const clearDrawings = useTacticalStore((s) => s.clearDrawings);
  const resetBoard = useTacticalStore((s) => s.resetBoard);
  const undo = useTacticalStore((s) => s.undo);
  const redo = useTacticalStore((s) => s.redo);
  const deleteSelected = useTacticalStore((s) => s.deleteSelected);
  const clearSelection = useTacticalStore((s) => s.clearSelection);
  const togglePlaying = useTacticalStore((s) => s.togglePlaying);
  const resetPlayback = useTacticalStore((s) => s.resetPlayback);
  const setPlayhead = useTacticalStore((s) => s.setPlayhead);
  const setPlaybackSpeed = useTacticalStore((s) => s.setPlaybackSpeed);
  const setLoop = useTacticalStore((s) => s.setLoop);
  const selectScene = useTacticalStore((s) => s.selectScene);
  const addScene = useTacticalStore((s) => s.addScene);
  const duplicateScene = useTacticalStore((s) => s.duplicateScene);
  const renameScene = useTacticalStore((s) => s.renameScene);
  const updateSceneNotes = useTacticalStore((s) => s.updateSceneNotes);
  const deleteScene = useTacticalStore((s) => s.deleteScene);
  const moveSelectedBy = useTacticalStore((s) => s.moveSelectedBy);
  const captureHistory = useTacticalStore((s) => s.captureHistory);
  const showToast = useTacticalStore((s) => s.showToast);

  const studioRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const mobileDockRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLElement | null>(null);

  const desktop = useMedia('(min-width: 1024px)');
  const portraitPhone = useMedia('(max-width: 767px) and (orientation: portrait)');
  const [sidebarOverride, setSidebarOpen] = useState<boolean | null>(null);
  const [sidebarTab, setSidebarTab] = useState<InspectorTab>('squad');
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [phoneOrientation, setPhoneOrientation] = useState<PitchOrientation | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [openMenu, setOpenMenu] = useState<'zone' | 'export' | 'more' | null>(null);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [sceneDraft, setSceneDraft] = useState('');

  const sidebarOpen = sidebarOverride ?? desktop;
  const orientation: PitchOrientation = portraitPhone ? (phoneOrientation ?? 'vertical') : (project?.pitch.orientation ?? 'horizontal');

  const changeOrientation = (next: PitchOrientation) => {
    if (portraitPhone) setPhoneOrientation(next);
    else setPitchConfig({ orientation: next });
  };

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        if (next && studioRef.current?.requestFullscreen) {
          studioRef.current.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    void init(bootstrap, { homeSlug, awaySlug });
  }, [init, bootstrap, homeSlug, awaySlug]);

  useEffect(() => {
    if (!initialized || !isDirty || !project) return;
    const id = setTimeout(() => void saveCurrentProject(true), 1400);
    return () => clearTimeout(id);
  }, [initialized, isDirty, project, saveCurrentProject]);

  useEffect(() => {
    if (!openMenu && !toolsOpen && !timelineOpen) return;
    const onDown = (e: PointerEvent) => {
      const node = e.target as Node;
      if (openMenu && menuRef.current && !menuRef.current.contains(node)) setOpenMenu(null);
      if (toolsOpen && mobileDockRef.current && !mobileDockRef.current.contains(node)) setToolsOpen(false);
      if (timelineOpen && timelineRef.current && !timelineRef.current.contains(node)) setTimelineOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setToolsOpen(false);
        setTimelineOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu, toolsOpen, timelineOpen]);

  // 60fps scene interpolation loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      const st = useTacticalStore.getState();
      if (!st.isPlaying || !st.project) return;
      const scenes = st.project.scenes;
      if (scenes.length < 2) { st.setPlaying(false); return; }
      const maxPos = scenes.length - 1;
      const curIdx = Math.min(maxPos - 1, Math.floor(st.playhead));
      const dur = Math.max(400, scenes[curIdx]?.durationMs ?? 1600);
      const next = st.playhead + (dt / dur) * st.playbackSpeed;
      if (next >= maxPos) {
        if (st.loop) { st.setPlayhead(0); rafId = requestAnimationFrame(tick); }
        else { st.setPlayhead(maxPos); st.setPlaying(false); }
        return;
      }
      st.setPlayhead(next);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Physical e.code keyboard shortcuts (works on Thai and English keyboards)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const editing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        if (e.code === 'KeyS') { e.preventDefault(); void saveCurrentProject(false); return; }
        if (!editing && e.code === 'KeyZ') {
          e.preventDefault();
          const st = useTacticalStore.getState();
          if (e.shiftKey) { if (st.future.length) { redo(); showToast(t('Redo', 'ทำซ้ำ')); } }
          else if (st.past.length) { undo(); showToast(t('Undo', 'ย้อนกลับ')); }
          return;
        }
        if (!editing && e.code === 'KeyY') {
          e.preventDefault();
          if (useTacticalStore.getState().future.length) { redo(); showToast(t('Redo', 'ทำซ้ำ')); }
          return;
        }
        if (!editing && e.code === 'KeyD') {
          e.preventDefault();
          const st = useTacticalStore.getState();
          if (st.project) { st.duplicateScene(st.project.activeSceneId); showToast(t('Duplicated scene', 'คัดลอกซีนแล้ว')); }
          return;
        }
        return;
      }
      if (editing) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlaying(); return; }
      if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
      if (e.code === 'Escape') {
        if (isFullscreen) { toggleFullscreen(); return; }
        clearSelection();
        setTool('select');
        return;
      }
      if (e.code === 'KeyF') { e.preventDefault(); toggleFullscreen(); return; }
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const st = useTacticalStore.getState();
        if (st.selectedIds.length) {
          e.preventDefault();
          const step = e.shiftKey ? 18 : 6;
          let dx = 0, dy = 0;
          if (orientation !== 'vertical') {
            if (e.code === 'ArrowLeft') dx = -step;
            if (e.code === 'ArrowRight') dx = step;
            if (e.code === 'ArrowUp') dy = -step;
            if (e.code === 'ArrowDown') dy = step;
          } else {
            if (e.code === 'ArrowUp') dx = step;
            if (e.code === 'ArrowDown') dx = -step;
            if (e.code === 'ArrowLeft') dy = -step;
            if (e.code === 'ArrowRight') dy = step;
          }
          captureHistory();
          moveSelectedBy(dx, dy);
          return;
        }
        if (st.project && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
          const idx = st.project.scenes.findIndex((sc) => sc.id === st.project!.activeSceneId);
          const next = e.code === 'ArrowLeft' ? Math.max(0, idx - 1) : Math.min(st.project.scenes.length - 1, idx + 1);
          if (idx >= 0 && next !== idx) { e.preventDefault(); st.selectScene(st.project.scenes[next].id); }
          return;
        }
      }
      if (e.code.startsWith('Key') && e.code.length === 4) {
        const matched = BOARD_TOOLS.find((item) => item.shortcut === e.code.slice(3));
        if (matched) { e.preventDefault(); setTool(matched.id); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveCurrentProject, undo, redo, deleteSelected, clearSelection, setTool, togglePlaying, toggleFullscreen, isFullscreen, orientation, moveSelectedBy, captureHistory, showToast, t]);

  if (!initialized || !project) {
    return (
      <div className="dx-wrap dx-stack">
        <h1 className="dx-sr">{t('Tactical board', 'กระดานแท็กติก')}</h1>
        <Skeleton h={640} />
      </div>
    );
  }

  const scenes = project.scenes;
  const activeIdx = Math.max(0, scenes.findIndex((sc) => sc.id === project.activeSceneId));
  const activeScene = scenes[activeIdx] ?? scenes[0];
  const currentZone = BOARD_ZONES.find((z) => z.id === project.pitch.zoneOverlay) ?? BOARD_ZONES[0];
  const rotatePitch = () => changeOrientation(orientation === 'horizontal' ? 'vertical' : 'horizontal');
  const applyColor = (color: string) => {
    setDrawStyle({ color });
    if (selectedIds.length > 0) updateSelectedDrawingsStyle({ color });
  };
  const selectTool = (next: DrawingTool) => { setTool(next); setToolsOpen(false); };
  const clearOrDelete = selectedIds.length > 0 ? deleteSelected : clearDrawings;
  const isQuickTool = tool === 'select' || tool === 'arrow';
  const curTool = BOARD_TOOLS.find((x) => x.id === tool);

  const runExport = async (kind: 'png' | 'slide' | 'svg' | 'json' | 'video') => {
    setOpenMenu(null);
    if (kind === 'json') { exportProjectJson(project); showToast(t('Exported project JSON', 'ส่งออกไฟล์ JSON แล้ว')); return; }
    if (!svgRef.current) return;
    if (kind === 'svg') { exportPitchSvg(svgRef.current, project.name, activeScene.name); showToast(t('Exported pitch SVG', 'ส่งออกไฟล์ SVG แล้ว')); return; }
    setExportBusy(kind === 'video' ? t('Video 0%', 'วิดีโอ 0%') : kind === 'slide' ? t('Slide…', 'สไลด์…') : 'PNG…');
    try {
      if (kind === 'png') {
        await exportPitchPng(svgRef.current, project.name, activeScene.name, 2);
        showToast(t('Exported pitch PNG', 'ส่งออกภาพ PNG แล้ว'));
      } else if (kind === 'slide') {
        await exportPresentationPng(svgRef.current, project, activeScene, activeIdx);
        showToast(t('Exported 16:9 slide PNG', 'ส่งออกสไลด์ 16:9 แล้ว'));
      } else {
        await exportAnimationWebm({
          getSvg: () => svgRef.current,
          sceneCount: scenes.length,
          speed: playbackSpeed,
          projectName: project.name,
          setPlayhead,
          onProgress: (pct) => setExportBusy(`${t('Video', 'วิดีโอ')} ${pct}%`),
        });
        showToast(t('Exported video (WebM)', 'ส่งออกวิดีโอ WebM แล้ว'));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('Export failed', 'ส่งออกไม่สำเร็จ'));
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div ref={studioRef} className="dx-tb" data-full={isFullscreen || undefined}>
      <h1 className="dx-sr">{t('Tactical board', 'กระดานแท็กติก')}</h1>

      {/* Top studio bar */}
      <div className="dx-tb-bar" ref={menuRef}>
        <div className="dx-tb-bar-l">
          <span className="dx-tb-badge">{t('Tactical board', 'กระดานแท็กติก')}</span>
          {editingTitle ? (
            <input
              autoFocus
              className="dx-input dx-tb-titlein"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => { renameProject(titleDraft); setEditingTitle(false); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { renameProject(titleDraft); setEditingTitle(false); }
                if (e.key === 'Escape') setEditingTitle(false);
              }}
            />
          ) : (
            <button
              type="button"
              className="dx-tb-title"
              title={t('Press to rename project', 'กดเพื่อเปลี่ยนชื่อโปรเจกต์')}
              onClick={() => { setTitleDraft(project.name); setEditingTitle(true); }}
            >
              {project.name}
            </button>
          )}
          <button
            type="button"
            className="dx-tb-btn dx-tb-desk"
            data-dirty={isDirty || undefined}
            title={t('Save project (Ctrl+S)', 'บันทึกโปรเจกต์ (Ctrl+S)')}
            onClick={() => void saveCurrentProject(false)}
          >
            {isDirty ? <Save size={14} aria-hidden /> : <Check size={14} aria-hidden />}
            <span>{isDirty ? t('Save', 'บันทึก') : t('Saved', 'บันทึกแล้ว')}</span>
          </button>
          <button
            type="button"
            className="dx-tb-btn dx-tb-desk"
            onClick={() => setProjectsOpen(true)}
          >
            <FolderOpen size={14} aria-hidden />
            <span>{t('Projects', 'โปรเจกต์')}</span>
          </button>
        </div>

        <div className="dx-tb-bar-c dx-tb-xl">
          <Tabs
            label={t('Pitch view', 'มุมมองสนาม')}
            value={project.pitch.view}
            onChange={(v: PitchView) => setPitchConfig({ view: v })}
            options={[
              { v: 'full', label: t('Full', 'เต็มสนาม') },
              { v: 'half-left', label: t('Left half', 'ครึ่งซ้าย') },
              { v: 'half-right', label: t('Right half', 'ครึ่งขวา') },
            ]}
          />
          <button type="button" className="dx-tb-btn" onClick={rotatePitch} title={t('Rotate pitch', 'หมุนสนาม')}>
            <RotateCw size={14} aria-hidden />
            <span>{orientation === 'horizontal' ? t('Horizontal', 'แนวนอน') : t('Vertical', 'แนวตั้ง')}</span>
          </button>
          <div className="dx-tb-popwrap">
            <button
              type="button"
              className="dx-tb-btn"
              aria-expanded={openMenu === 'zone'}
              data-on={project.pitch.zoneOverlay !== 'none' || undefined}
              onClick={() => setOpenMenu(openMenu === 'zone' ? null : 'zone')}
            >
              <Grid3X3 size={14} aria-hidden />
              <span>{t(currentZone.shortEn, currentZone.shortTh)}</span>
            </button>
            {openMenu === 'zone' && (
              <div className="dx-tb-menu">
                {BOARD_ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    aria-pressed={project.pitch.zoneOverlay === z.id}
                    onClick={() => { setPitchConfig({ zoneOverlay: z.id }); setOpenMenu(null); }}
                  >
                    <b>{t(z.en, z.th)}</b>
                    <small>{t(z.descEn, z.descTh)}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="dx-tb-bar-r">
          <button type="button" className="dx-tb-btn dx-tb-desk" onClick={loadHalfSpaceDemo}>
            <Sparkles size={14} aria-hidden />
            <span>{t('4-scene demo', 'ตัวอย่าง 4 ซีน')}</span>
          </button>
          <button type="button" className="dx-tb-btn dx-tb-desk" title={t('Clear drawings', 'ล้างเส้นวาด')} onClick={clearDrawings}>
            <Trash2 size={14} aria-hidden />
          </button>
          <button type="button" className="dx-tb-btn dx-tb-desk" title={t('Reset board', 'รีเซตกระดาน')} onClick={resetBoard}>
            <RotateCcw size={14} aria-hidden />
          </button>
          <button
            type="button"
            className="dx-tb-btn dx-tb-desk"
            aria-label={isFullscreen ? t('Exit full screen', 'ออกจากเต็มจอ') : t('Full screen', 'เต็มจอ')}
            title={isFullscreen ? t('Exit full screen (F / Esc)', 'ออกจากเต็มจอ (F / Esc)') : t('Full screen (F)', 'เต็มจอ (F)')}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
          </button>

          <div className="dx-tb-popwrap">
            <button
              type="button"
              className="dx-tb-btn dx-tb-solid"
              disabled={Boolean(exportBusy)}
              aria-expanded={openMenu === 'export'}
              onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            >
              <Download size={14} aria-hidden />
              <span>{exportBusy ?? t('Export', 'ส่งออก')}</span>
            </button>
            {openMenu === 'export' && (
              <div className="dx-tb-menu dx-tb-menu-r">
                <button type="button" onClick={() => void runExport('png')}>
                  <ImageIcon size={15} aria-hidden />
                  <span><b>{t('Pitch PNG (2×)', 'ภาพสนาม PNG (2×)')}</b><small>{t('High-resolution image', 'ภาพความละเอียดสูง')}</small></span>
                </button>
                <button type="button" onClick={() => void runExport('slide')}>
                  <Presentation size={15} aria-hidden />
                  <span><b>{t('Presentation slide (16:9)', 'สไลด์นำเสนอ (16:9)')}</b><small>{t('1920×1080 with title and note', '1920×1080 พร้อมชื่อและโน้ต')}</small></span>
                </button>
                <button type="button" onClick={() => void runExport('svg')}>
                  <FileCode2 size={15} aria-hidden />
                  <span><b>{t('Pitch SVG', 'เวกเตอร์ SVG')}</b><small>{t('Scalable vector graphic', 'ขยายได้ไม่แตก')}</small></span>
                </button>
                <button type="button" onClick={() => void runExport('json')}>
                  <FileJson size={15} aria-hidden />
                  <span><b>{t('Project JSON', 'ไฟล์โปรเจกต์ JSON')}</b><small>{t('Editable backup file', 'ไฟล์สำรองสำหรับนำเข้าภายหลัง')}</small></span>
                </button>
                <hr />
                <button type="button" onClick={() => void runExport('video')}>
                  <Film size={15} aria-hidden />
                  <span><b>{t('Animation video (WebM)', 'วิดีโอแอนิเมชัน (WebM)')}</b><small>{t('Record multi-scene playback', 'บันทึกการเล่นหลายซีน')}</small></span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="dx-tb-btn"
            aria-label={t('Squad and tactics panel', 'แผงทีมและแท็กติก')}
            aria-expanded={sidebarOpen}
            data-on={sidebarOpen || undefined}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {desktop ? <PanelRight size={15} aria-hidden /> : <Users size={15} aria-hidden />}
            <span className="dx-tb-mob-lbl">{t('Squad', 'ทีม')}</span>
          </button>

          <div className="dx-tb-popwrap dx-tb-mob">
            <button
              type="button"
              className="dx-tb-btn"
              aria-label={t('Board options', 'ตัวเลือกกระดาน')}
              aria-expanded={openMenu === 'more'}
              onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
            >
              <MoreHorizontal size={17} aria-hidden />
            </button>
            {openMenu === 'more' && (
              <div className="dx-tb-menu dx-tb-menu-r">
                <button type="button" onClick={() => { setOpenMenu(null); rotatePitch(); }}><RotateCw size={15} aria-hidden /><b>{t('Rotate pitch', 'หมุนสนาม')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); setProjectsOpen(true); }}><FolderOpen size={15} aria-hidden /><b>{t('Projects', 'โปรเจกต์')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); void saveCurrentProject(false); }}><Save size={15} aria-hidden /><b>{t('Save project', 'บันทึกโปรเจกต์')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); toggleFullscreen(); }}>{isFullscreen ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}<b>{isFullscreen ? t('Exit full screen', 'ออกจากเต็มจอ') : t('Full screen', 'เต็มจอ')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); loadHalfSpaceDemo(); }}><Sparkles size={15} aria-hidden /><b>{t('Load 4-scene demo', 'โหลดตัวอย่าง 4 ซีน')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); clearDrawings(); }}><Trash2 size={15} aria-hidden /><b>{t('Clear drawings', 'ล้างเส้นวาด')}</b></button>
                <button type="button" onClick={() => { setOpenMenu(null); resetBoard(); }}><RotateCcw size={15} aria-hidden /><b>{t('Reset board', 'รีเซตกระดาน')}</b></button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main workspace: Tool dock + Canvas + Inspector */}
      <div className="dx-tb-work">
        {/* Desktop left tool rail */}
        <aside className="dx-tb-rail" aria-label={t('Drawing tools', 'เครื่องมือวาด')}>
          {BOARD_TOOLS.map((item, idx) => {
            const Icon = item.icon;
            const prev = idx > 0 ? BOARD_TOOLS[idx - 1].group : item.group;
            return (
              <div key={item.id} className="dx-tb-rail-i">
                {idx > 0 && prev !== item.group && <hr />}
                <button
                  type="button"
                  aria-label={t(item.en, item.th)}
                  aria-pressed={tool === item.id}
                  title={`${t(item.en, item.th)} (${item.shortcut})`}
                  onClick={() => setTool(item.id)}
                >
                  <Icon size={16} aria-hidden />
                  <span>{item.shortcut}</span>
                </button>
              </div>
            );
          })}
          <hr />
          <div className="dx-tb-rail-col">
            {BOARD_COLORS.slice(0, 5).map((col) => (
              <button
                key={col}
                type="button"
                aria-label={t(`Colour ${col}`, `สี ${col}`)}
                aria-pressed={drawStyle.color.toLowerCase() === col.toLowerCase()}
                onClick={() => applyColor(col)}
              >
                <i style={{ background: col }} />
              </button>
            ))}
            <button
              type="button"
              className="dx-tb-rail-w"
              aria-label={t('Style settings', 'ตั้งค่ารูปแบบ')}
              title={t('Style settings', 'ตั้งค่ารูปแบบ')}
              onClick={() => { setSidebarTab('style'); setSidebarOpen(true); }}
            >
              {Math.round(drawStyle.strokeWidth)}
            </button>
          </div>
          <hr />
          <button type="button" disabled={!pastLen} aria-label={t('Undo', 'ย้อนกลับ')} title={t('Undo (Ctrl+Z)', 'ย้อนกลับ (Ctrl+Z)')} onClick={undo}>
            <Undo2 size={15} aria-hidden />
          </button>
          <button type="button" disabled={!futureLen} aria-label={t('Redo', 'ทำซ้ำ')} title={t('Redo (Ctrl+Y)', 'ทำซ้ำ (Ctrl+Y)')} onClick={redo}>
            <Redo2 size={15} aria-hidden />
          </button>
          <button type="button" className="dx-tb-del" aria-label={selectedIds.length ? t('Delete selected', 'ลบที่เลือก') : t('Clear drawings', 'ล้างเส้นวาด')} title={selectedIds.length ? t('Delete selected (Del)', 'ลบที่เลือก (Del)') : t('Clear drawings', 'ล้างเส้นวาด')} onClick={clearOrDelete}>
            <Trash2 size={15} aria-hidden />
          </button>
        </aside>

        {/* Interactive pitch canvas */}
        <div className="dx-tb-stage">
          <TacticalCanvas svgRef={svgRef} orientation={orientation} />
        </div>

        {/* Mobile quick tool dock */}
        <div ref={mobileDockRef} className="dx-tb-mdock" role="group" aria-label={t('Pitch tools', 'เครื่องมือสนาม')}>
          <button type="button" aria-pressed={tool === 'select'} onClick={() => selectTool('select')}>
            <MousePointer2 size={16} aria-hidden /><span>{t('Move', 'ย้าย')}</span>
          </button>
          <button type="button" aria-pressed={tool === 'arrow'} onClick={() => selectTool('arrow')}>
            <ArrowUpRight size={17} aria-hidden /><span>{t('Arrow', 'ลูกศร')}</span>
          </button>
          <button type="button" aria-expanded={toolsOpen} data-on={!isQuickTool || undefined} onClick={() => setToolsOpen(!toolsOpen)}>
            <Grid2X2 size={16} aria-hidden /><span>{isQuickTool ? t('Tools', 'เครื่องมือ') : curTool ? t(curTool.en, curTool.th) : t('Tools', 'เครื่องมือ')}</span>
          </button>
          <button type="button" disabled={!pastLen} aria-label={t('Undo', 'ย้อนกลับ')} onClick={undo}><Undo2 size={17} aria-hidden /></button>
          <button type="button" disabled={!futureLen} aria-label={t('Redo', 'ทำซ้ำ')} onClick={redo}><Redo2 size={17} aria-hidden /></button>
          {toolsOpen && (
            <div className="dx-tb-mtools">
              <div className="dx-tb-mtools-g">
                {BOARD_TOOLS.map(({ id, en, th, icon: Icon }) => (
                  <button key={id} type="button" aria-pressed={tool === id} onClick={() => selectTool(id)}>
                    <Icon size={15} aria-hidden /><span>{t(en, th)}</span>
                  </button>
                ))}
              </div>
              <div className="dx-tb-mtools-b">
                {BOARD_COLORS.slice(0, 5).map((col) => (
                  <button key={col} type="button" aria-label={t(`Colour ${col}`, `สี ${col}`)} aria-pressed={drawStyle.color.toLowerCase() === col} onClick={() => applyColor(col)}>
                    <i style={{ background: col }} />
                  </button>
                ))}
                <button type="button" aria-label={t('Style', 'รูปแบบ')} onClick={() => { setToolsOpen(false); setSidebarTab('style'); setSidebarOpen(true); }}><Sliders size={16} aria-hidden /></button>
                <button type="button" className="dx-tb-del" aria-label={selectedIds.length ? t('Delete selected', 'ลบที่เลือก') : t('Clear drawings', 'ล้างเส้นวาด')} onClick={() => { clearOrDelete(); setToolsOpen(false); }}><Trash2 size={16} aria-hidden /></button>
              </div>
            </div>
          )}
        </div>

        {/* Right inspector panel (docked on desktop, overlay drawer on mobile) */}
        {sidebarOpen && (
          <>
            {!desktop && <div className="dx-tb-back" onClick={() => setSidebarOpen(false)} aria-hidden />}
            <aside className="dx-tb-insp" aria-label={t('Squad, tactics and style', 'ทีม แท็กติก และรูปแบบ')}>
              <div className="dx-tb-itabs">
                {([
                  { id: 'squad', en: 'Squad', th: 'ทีม', icon: Users },
                  { id: 'tactics', en: 'Tactics', th: 'แท็กติก', icon: Layers },
                  { id: 'style', en: selectedIds.length ? `Style (${selectedIds.length})` : 'Style', th: selectedIds.length ? `สไตล์ (${selectedIds.length})` : 'สไตล์', icon: Sliders },
                ] as const).map(({ id, en, th, icon: Icon }) => (
                  <button key={id} type="button" aria-pressed={sidebarTab === id} onClick={() => setSidebarTab(id)}>
                    <Icon size={14} aria-hidden />
                    <span>{t(en, th)}</span>
                  </button>
                ))}
                {!desktop && (
                  <button type="button" className="dx-tb-x" aria-label={t('Close panel', 'ปิดแผง')} onClick={() => setSidebarOpen(false)}>
                    <X size={16} aria-hidden />
                  </button>
                )}
              </div>
              <div className="dx-tb-ibody">
                {sidebarTab === 'squad' && <SquadPanel />}
                {sidebarTab === 'tactics' && <TacticsPanel orientation={orientation} onChangeOrientation={changeOrientation} />}
                {sidebarTab === 'style' && <StylePanel />}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Bottom scene timeline */}
      <section ref={timelineRef} className="dx-tb-time" aria-label={t('Scenes and animation', 'ซีนและแอนิเมชัน')}>
        {/* Mobile compact transport */}
        <div className="dx-tb-mtime">
          <button type="button" className="dx-tb-btn dx-tb-solid" disabled={scenes.length < 2} aria-label={isPlaying ? t('Pause', 'หยุด') : t('Play', 'เล่น')} onClick={togglePlaying}>
            {isPlaying ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          </button>
          <button type="button" className="dx-tb-btn" disabled={activeIdx === 0} aria-label={t('Previous scene', 'ซีนก่อนหน้า')} onClick={() => selectScene(scenes[Math.max(0, activeIdx - 1)].id)}>
            <SkipBack size={15} aria-hidden />
          </button>
          <button type="button" className="dx-tb-btn dx-tb-mscene" aria-expanded={timelineOpen} onClick={() => setTimelineOpen(!timelineOpen)}>
            <span className="dx-trunc">{activeScene.name}</span>
            <small>{activeIdx + 1}/{scenes.length}</small>
            <ChevronUp size={14} aria-hidden className={timelineOpen ? 'dx-tb-rot' : ''} />
          </button>
          <button type="button" className="dx-tb-btn" disabled={activeIdx >= scenes.length - 1} aria-label={t('Next scene', 'ซีนถัดไป')} onClick={() => selectScene(scenes[Math.min(scenes.length - 1, activeIdx + 1)].id)}>
            <SkipForward size={15} aria-hidden />
          </button>
          <button type="button" className="dx-tb-btn" aria-label={t('Add scene', 'เพิ่มซีน')} onClick={() => addScene('clone')}>
            <Plus size={16} aria-hidden />
          </button>
        </div>

        <div className="dx-tb-tdrawer" data-open={timelineOpen || undefined}>
          <div className="dx-tb-trow">
            <div className="dx-tb-trans">
              <button type="button" className="dx-tb-btn" title={t('Back to scene 1', 'กลับซีน 1')} aria-label={t('Back to scene 1', 'กลับซีน 1')} onClick={resetPlayback}><RotateCcw size={13} aria-hidden /></button>
              <button type="button" className="dx-tb-btn dx-tb-desk" disabled={activeIdx === 0} aria-label={t('Previous scene', 'ซีนก่อนหน้า')} onClick={() => selectScene(scenes[Math.max(0, activeIdx - 1)].id)}><SkipBack size={13} aria-hidden /></button>
              <button type="button" className="dx-tb-btn dx-tb-solid dx-tb-desk" disabled={scenes.length < 2} onClick={togglePlaying}>
                {isPlaying ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
                <span>{isPlaying ? t('Pause', 'หยุด') : t('Play', 'เล่น')}</span>
              </button>
              <button type="button" className="dx-tb-btn dx-tb-desk" disabled={activeIdx >= scenes.length - 1} aria-label={t('Next scene', 'ซีนถัดไป')} onClick={() => selectScene(scenes[Math.min(scenes.length - 1, activeIdx + 1)].id)}><SkipForward size={13} aria-hidden /></button>
              <button type="button" className="dx-tb-btn" aria-pressed={loop} aria-label={t('Loop playback', 'เล่นวนซ้ำ')} title={t('Loop playback', 'เล่นวนซ้ำ')} onClick={() => setLoop(!loop)}><Repeat size={13} aria-hidden /></button>
              <div className="dx-tb-speeds" role="group" aria-label={t('Playback speed', 'ความเร็วการเล่น')}>
                {SPEEDS.map((sp) => (
                  <button key={sp} type="button" aria-pressed={playbackSpeed === sp} onClick={() => setPlaybackSpeed(sp)}>
                    {Number.isInteger(sp) ? sp : sp.toFixed(2)}×
                  </button>
                ))}
              </div>
            </div>

            {scenes.length > 1 && (
              <label className="dx-tb-scrub">
                <span>S{(playhead + 1).toFixed(2)}/{scenes.length}</span>
                <input type="range" min={0} max={scenes.length - 1} step={0.01} value={playhead} onChange={(e) => setPlayhead(parseFloat(e.target.value))} aria-label={t('Scene scrubber', 'แถบเลื่อนซีน')} />
              </label>
            )}

            <label className="dx-tb-note">
              <span>{t('Note', 'โน้ต')}</span>
              <input
                type="text"
                className="dx-input"
                value={activeScene.notes}
                onChange={(e) => updateSceneNotes(activeScene.id, e.target.value)}
                placeholder={t('Scene note (shown on exported slide)…', 'บันทึกประจำซีน (แสดงบนสไลด์ที่ส่งออก)…')}
              />
            </label>
          </div>

          <div className="dx-tb-scenes">
            {scenes.map((sc, idx) => {
              const active = sc.id === project.activeSceneId;
              const isRenaming = renamingId === sc.id;
              return (
                <div key={sc.id} className="dx-tb-scard" data-active={active || undefined} onClick={() => selectScene(sc.id)}>
                  <div className="dx-tb-scard-h">
                    <b>#{idx + 1}</b>
                    <span>
                      <button type="button" aria-label={t('Rename scene', 'เปลี่ยนชื่อซีน')} onClick={(e) => { e.stopPropagation(); setRenamingId(sc.id); setSceneDraft(sc.name); }}><Pencil size={12} aria-hidden /></button>
                      <button type="button" aria-label={t('Duplicate scene', 'คัดลอกซีน')} onClick={(e) => { e.stopPropagation(); duplicateScene(sc.id); }}><Copy size={12} aria-hidden /></button>
                      <button type="button" disabled={scenes.length <= 1} aria-label={t('Delete scene', 'ลบซีน')} onClick={(e) => { e.stopPropagation(); deleteScene(sc.id); }}><Trash2 size={12} aria-hidden /></button>
                    </span>
                  </div>
                  {isRenaming ? (
                    <input
                      autoFocus
                      className="dx-input"
                      value={sceneDraft}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setSceneDraft(e.target.value)}
                      onBlur={() => { renameScene(sc.id, sceneDraft.trim() || `${t('Scene', 'ซีน')} ${idx + 1}`); setRenamingId(null); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { renameScene(sc.id, sceneDraft.trim() || `${t('Scene', 'ซีน')} ${idx + 1}`); setRenamingId(null); }
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                    />
                  ) : (
                    <p className="dx-trunc">{sc.name}</p>
                  )}
                  <small>{t(`${sc.players.length} players · ${sc.drawings.length} shapes`, `${sc.players.length} คน · ${sc.drawings.length} รูปทรง`)}</small>
                </div>
              );
            })}
            <button type="button" className="dx-tb-addsc" onClick={() => addScene('clone')}>
              <Plus size={15} aria-hidden />
              <span>{t('Add scene', 'เพิ่มซีน')}</span>
            </button>
          </div>
        </div>
      </section>

      <Sheet open={projectsOpen} onClose={() => setProjectsOpen(false)} title={t('Projects', 'โปรเจกต์')}>
        <ProjectsBody onClose={() => setProjectsOpen(false)} />
      </Sheet>

      {toast && <div role="status" className="dx-tb-toast">{toast}</div>}
    </div>
  );
}
