'use client';

import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Circle,
  CircleDot,
  Compass,
  Copy,
  Database,
  Download,
  Eraser,
  Eye,
  EyeOff,
  GripVertical,
  Highlighter,
  Minus,
  MousePointer2,
  MoveUpRight,
  Orbit,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Spline,
  Square,
  Trash2,
  Type,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { exportProjectJson } from '@/lib/tactical/export';
import {
  deleteCustomFormation,
  FORMATIONS,
  loadCustomFormations,
  saveCustomFormation,
  TACTICAL_PHASE_PRESETS,
} from '@/lib/tactical/formations';
import { useTacticalStore } from '@/lib/tactical/store';
import type {
  CustomFormationPreset,
  DrawingTool,
  PitchOrientation,
  PitchTheme,
  PitchView,
  PlayerRoleGroup,
  RosterPlayer,
  TeamSide,
  ZoneOverlay,
} from '@/lib/tactical/types';
import { useT } from '../_lib/client';
import { seasonName, useSeason } from '../_lib/season';
import { clubName } from '../_lib/theme';
import { Crest, Tabs } from './bits';
import { Check, SearchBox, n2 } from './kit';

export interface BoardTool {
  id: DrawingTool;
  en: string;
  th: string;
  shortcut: string;
  group: 'nav' | 'arrows' | 'shapes' | 'markers';
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export const BOARD_TOOLS: BoardTool[] = [
  { id: 'select', en: 'Select and move', th: 'เลือกและย้าย', shortcut: 'V', icon: MousePointer2, group: 'nav' },
  { id: 'line', en: 'Straight line', th: 'เส้นตรง', shortcut: 'L', icon: Minus, group: 'arrows' },
  { id: 'arrow', en: 'Arrow', th: 'ลูกศรตรง', shortcut: 'A', icon: ArrowUpRight, group: 'arrows' },
  { id: 'dashed-arrow', en: 'Dashed arrow', th: 'ลูกศรเส้นประ', shortcut: 'D', icon: MoveUpRight, group: 'arrows' },
  { id: 'curved-arrow', en: 'Curved arrow', th: 'ลูกศรโค้ง', shortcut: 'C', icon: Spline, group: 'arrows' },
  { id: 'freehand', en: 'Freehand pen', th: 'วาดอิสระ', shortcut: 'P', icon: Pencil, group: 'arrows' },
  { id: 'circle', en: 'Circle', th: 'วงกลม', shortcut: 'O', icon: Circle, group: 'shapes' },
  { id: 'rectangle', en: 'Rectangle', th: 'สี่เหลี่ยม', shortcut: 'R', icon: Square, group: 'shapes' },
  { id: 'highlight', en: 'Zone box', th: 'ไฮไลต์พื้นที่', shortcut: 'H', icon: Highlighter, group: 'shapes' },
  { id: 'ellipse-highlight', en: 'Ellipse zone', th: 'วงรีไฮไลต์', shortcut: 'E', icon: Orbit, group: 'shapes' },
  { id: 'text', en: 'Text note', th: 'ข้อความ', shortcut: 'T', icon: Type, group: 'markers' },
  { id: 'ball', en: 'Ball', th: 'ลูกฟุตบอล', shortcut: 'B', icon: CircleDot, group: 'markers' },
  { id: 'eraser', en: 'Eraser', th: 'ยางลบ', shortcut: 'X', icon: Eraser, group: 'markers' },
];

export const BOARD_COLORS = [
  '#facc15',
  '#ffffff',
  '#38bdf8',
  '#22c55e',
  '#ef4444',
  '#fb923c',
  '#a78bfa',
];

export const BOARD_ZONES: { id: ZoneOverlay; shortEn: string; shortTh: string; en: string; th: string; descEn: string; descTh: string }[] = [
  { id: 'none', shortEn: 'Zones: Off', shortTh: 'โซน: ปิด', en: 'Off', th: 'ปิด', descEn: 'Clean pitch without zone lines', descTh: 'สนามโล่งไม่มีเส้นโซน' },
  { id: 'channels', shortEn: '5 Channels', shortTh: '5 ช่องทาง', en: '5 Vertical Channels', th: '5 ช่องทางแนวตั้ง', descEn: 'Flanks, half-spaces and centre', descTh: 'ริมเส้น ฮาล์ฟสเปซ และกลางสนาม' },
  { id: 'jdp-20', shortEn: 'Pep 20-Zone', shortTh: '20 โซน (JdP)', en: 'Juego de Posición (20-Zone)', th: '20 โซน (Juego de Posición)', descEn: '5 channels × 4 lines + Zone 14', descTh: '5 ช่องทาง × 4 แถว + โซน 14' },
  { id: 'zone-14', shortEn: 'Zone 14 & Traps', shortTh: 'โซน 14 และกับดัก', en: 'Zone 14 & Pressing Traps', th: 'โซน 14 และกับดักเพรสซิง', descEn: 'Zone 14, half-spaces and wide traps', descTh: 'โซน 14 ฮาล์ฟสเปซ และกับดักริมเส้น' },
  { id: 'grid-18', shortEn: '18-Zone + Z14', shortTh: '18 โซน + Z14', en: '18-Zone Grid (Z14)', th: 'กริด 18 โซน (Z14)', descEn: 'Standard 6×3 grid highlighting Zone 14', descTh: 'กริดมาตรฐาน 6×3 เน้นโซน 14' },
  { id: 'thirds', shortEn: 'Thirds', shortTh: '3 แดน', en: 'Pitch Thirds', th: 'แบ่ง 3 แดน', descEn: 'Defensive, middle and final third', descTh: 'แดนรับ แดนกลาง และแดนบุก' },
];

const SURFACES: { id: PitchTheme; en: string; th: string; dot: string }[] = [
  { id: 'emerald', en: 'Emerald turf', th: 'หญ้าเขียวเข้ม', dot: '#166534' },
  { id: 'dark-slate', en: 'Dark slate', th: 'โทนมืดวิเคราะห์', dot: '#131d2b' },
  { id: 'blueprint', en: 'Tactical blue', th: 'พิมพ์เขียวน้ำเงิน', dot: '#102442' },
  { id: 'broadcast', en: 'Broadcast green', th: 'หญ้าถ่ายทอดสด', dot: '#1f773c' },
  { id: 'light-tactical', en: 'Light paper', th: 'พื้นสว่าง', dot: '#e8f1ec' },
];

const POS_FILTERS: ('ALL' | PlayerRoleGroup)[] = ['ALL', 'GK', 'DF', 'MF', 'FW'];

const PHASE_TH: Record<string, [string, string]> = {
  'buildup-325': ['เซตบอล 3-2-5', 'ขึ้นเกม'],
  'attack-235': ['บุก 2-3-5', 'แดนสุดท้าย'],
  'high-press-442': ['เพรสสูง 4-4-2', 'บีบพื้นที่'],
  'low-block-541': ['รับลึก 5-4-1', 'บล็อกต่ำ'],
};

/* ---------- squad panel ---------- */

export function SquadPanel() {
  const { lang, t } = useT();
  const { map } = useSeason();
  const project = useTacticalStore((s) => s.project);
  const clubs = useTacticalStore((s) => s.clubs);
  const getTeamRoster = useTacticalStore((s) => s.getTeamRoster);
  const setClub = useTacticalStore((s) => s.setClub);
  const setTeamVisible = useTacticalStore((s) => s.setTeamVisible);
  const setTeamColors = useTacticalStore((s) => s.setTeamColors);
  const addPlayerToPitch = useTacticalStore((s) => s.addPlayerToPitch);
  const removePlayerFromPitch = useTacticalStore((s) => s.removePlayerFromPitch);
  const addCustomPlayer = useTacticalStore((s) => s.addCustomPlayer);
  const deleteCustomPlayer = useTacticalStore((s) => s.deleteCustomPlayer);
  const selectOnly = useTacticalStore((s) => s.selectOnly);

  const [side, setSide] = useState<TeamSide>('home');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | PlayerRoleGroup>('ALL');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customNum, setCustomNum] = useState('');
  const [customPos, setCustomPos] = useState<PlayerRoleGroup>('MF');

  const activeScene = useMemo(() => {
    if (!project) return null;
    return project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  }, [project]);

  if (!project || !activeScene) return null;

  const team = project[side];
  const roster = getTeamRoster(side);
  const onPitchPlayers = activeScene.players.filter((p) => p.team === side);
  const onPitchRosterIds = new Set(onPitchPlayers.map((p) => p.rosterId).filter(Boolean) as string[]);

  const matchesFilter = (p: { name: string; number: string; pos: PlayerRoleGroup; subPos?: string | null }) => {
    if (posFilter !== 'ALL' && p.pos !== posFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.number.toLowerCase().includes(q) || (p.subPos?.toLowerCase().includes(q) ?? false);
  };

  const benchRoster = roster.filter((r) => !onPitchRosterIds.has(r.id) && matchesFilter(r));
  const filteredPitch = onPitchPlayers.filter((p) => matchesFilter({ name: p.name, number: p.number, pos: p.pos, subPos: p.slotRole }));

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    addCustomPlayer(side, { name: customName.trim(), number: customNum.trim(), pos: customPos }, true);
    setCustomName('');
    setCustomNum('');
    setShowCustomForm(false);
  };

  const handleDragStart = (e: React.DragEvent, player: RosterPlayer) => {
    e.dataTransfer.setData('application/x-tactical-player', JSON.stringify({ side, player }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const homeCount = activeScene.players.filter((p) => p.team === 'home').length;
  const awayCount = activeScene.players.filter((p) => p.team === 'away').length;
  const clubLabel = (slug: string | null, fallback: string) => (slug && map[slug] ? clubName(map[slug], lang, true) : fallback);

  return (
    <div className="dx-tb-sec">
      <Tabs
        label={t('Team side', 'ฝั่งทีม')}
        value={side}
        onChange={setSide}
        options={[
          { v: 'home', label: `${t('Home', 'เหย้า')} (${homeCount})` },
          { v: 'away', label: `${t('Away', 'เยือน')} (${awayCount})` },
        ]}
      />

      <div className="dx-tb-card">
        <div className="dx-tb-row">
          <div className="dx-tb-clubid">
            <Crest slug={team.clubSlug} name={team.clubName} size={22} />
            <b>{clubLabel(team.clubSlug, team.clubName)}</b>
          </div>
          <button
            type="button"
            className="dx-tb-chip"
            aria-pressed={team.visible}
            onClick={() => setTeamVisible(side, !team.visible)}
          >
            {team.visible ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
            <span>{team.visible ? t('Shown', 'แสดง') : t('Hidden', 'ซ่อน')}</span>
          </button>
        </div>

        <label className="dx-tb-lbl" htmlFor={`dx-tb-club-${side}`}>
          <span>{t('Club squad', 'เลือกสโมสร')}</span>
          <select
            id={`dx-tb-club-${side}`}
            className="dx-select"
            value={team.clubSlug ?? ''}
            onChange={(e) => setClub(side, e.target.value)}
          >
            <optgroup label={t('Current Premier League', 'พรีเมียร์ลีกฤดูกาลนี้')}>
              {clubs.filter((c) => c.isCurrentPl).map((c) => (
                <option key={c.slug} value={c.slug}>{clubLabel(c.slug, c.name)}</option>
              ))}
            </optgroup>
            <optgroup label={t('Past Premier League clubs', 'สโมสรพรีเมียร์ลีกฤดูกาลก่อน')}>
              {clubs.filter((c) => !c.isCurrentPl).map((c) => (
                <option key={c.slug} value={c.slug}>{clubLabel(c.slug, c.name)} ({seasonName(c.latestSeason)})</option>
              ))}
            </optgroup>
          </select>
        </label>

        <div className="dx-tb-colors">
          <label>
            <span>{t('Kit', 'เสื้อ')}</span>
            <input type="color" value={team.primaryColor} onChange={(e) => setTeamColors(side, { primaryColor: e.target.value })} />
          </label>
          <label>
            <span>{t('Number', 'เบอร์')}</span>
            <input type="color" value={team.secondaryColor} onChange={(e) => setTeamColors(side, { secondaryColor: e.target.value })} />
          </label>
          <label>
            <span>{t('GK', 'โกล')}</span>
            <input type="color" value={team.gkColor} onChange={(e) => setTeamColors(side, { gkColor: e.target.value })} />
          </label>
        </div>
      </div>

      <div className="dx-tb-filter">
        <SearchBox value={search} onChange={setSearch} label={t('Search squad', 'ค้นหานักเตะ')} />
        <button
          type="button"
          className="dx-tb-chip"
          aria-pressed={showCustomForm}
          onClick={() => setShowCustomForm((v) => !v)}
        >
          <UserPlus size={14} aria-hidden />
          <span>{t('Custom', 'เพิ่มเอง')}</span>
        </button>
      </div>

      <div className="dx-tb-pos" role="group" aria-label={t('Position filter', 'กรองตำแหน่ง')}>
        {POS_FILTERS.map((pos) => (
          <button key={pos} type="button" aria-pressed={posFilter === pos} onClick={() => setPosFilter(pos)}>
            {pos === 'ALL' ? t('All', 'ทั้งหมด') : pos}
          </button>
        ))}
      </div>

      {showCustomForm && (
        <form onSubmit={handleCreateCustom} className="dx-tb-card dx-tb-custom">
          <div className="dx-tb-row">
            <b>{t('New custom player', 'เพิ่มนักเตะเอง')}</b>
            <small className="dx-tb-tag">{t('Custom', 'กำหนดเอง')}</small>
          </div>
          <input
            type="text"
            required
            className="dx-input"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={t('Player name', 'ชื่อนักเตะ')}
          />
          <div className="dx-tb-2col">
            <input
              type="text"
              maxLength={3}
              className="dx-input"
              value={customNum}
              onChange={(e) => setCustomNum(e.target.value)}
              placeholder={t('Number', 'เบอร์')}
            />
            <select
              aria-label={t('Position', 'ตำแหน่ง')}
              className="dx-select"
              value={customPos}
              onChange={(e) => setCustomPos(e.target.value as PlayerRoleGroup)}
            >
              <option value="GK">GK</option>
              <option value="DF">DF</option>
              <option value="MF">MF</option>
              <option value="FW">FW</option>
            </select>
          </div>
          <button type="submit" className="dx-btn dx-btn-solid">{t('Add to pitch', 'วางลงสนาม')}</button>
        </form>
      )}

      <div>
        <div className="dx-tb-subh">
          <span>{t(`On pitch (${onPitchPlayers.length})`, `ในสนาม (${onPitchPlayers.length})`)}</span>
          <small>{t('Press to inspect', 'กดเพื่อแก้ไข')}</small>
        </div>
        <ul className="dx-tb-plist">
          {filteredPitch.map((p) => (
            <li key={p.id}>
              <button type="button" className="dx-tb-prow" onClick={() => selectOnly(p.id)}>
                <span className="dx-tb-num" style={{ background: p.isGk ? team.gkColor : team.primaryColor, color: p.isGk ? '#111827' : team.secondaryColor }}>
                  {p.number || '—'}
                </span>
                <span className="dx-tb-pinfo">
                  <b>{p.name}</b>
                  <small>{p.slotRole}{p.source === 'custom' ? ` · ${t('Custom', 'กำหนดเอง')}` : ''}</small>
                </span>
              </button>
              <button
                type="button"
                className="dx-tb-x"
                aria-label={t(`Move ${p.name} to bench`, `ย้าย ${p.name} ไปสำรอง`)}
                title={t('Move to bench', 'ย้ายไปสำรอง')}
                onClick={() => removePlayerFromPitch(p.id)}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="dx-tb-subh">
          <span>{t(`Bench (${benchRoster.length})`, `สำรอง (${benchRoster.length})`)}</span>
          <small>{t('Drag or press +', 'ลากหรือกด +')}</small>
        </div>
        {benchRoster.length === 0 ? (
          <p className="dx-tb-empty">{t('No matching bench players.', 'ไม่มีนักเตะสำรองตามที่กรอง')}</p>
        ) : (
          <ul className="dx-tb-plist">
            {benchRoster.map((r) => (
              <li key={r.id} draggable onDragStart={(e) => handleDragStart(e, r)} className="dx-tb-bench">
                <span className="dx-tb-prow">
                  <GripVertical size={13} aria-hidden className="dx-tb-grip" />
                  <span className="dx-tb-bnum">{r.number || '—'}</span>
                  <span className="dx-tb-pinfo">
                    <b>{r.name}</b>
                    <small>
                      {r.subPos || r.pos}
                      {r.min != null && r.min > 0 ? ` · ${r.min}'` : ''}
                      {r.source === 'custom' ? ` · ${t('Custom', 'กำหนดเอง')}` : ''}
                    </small>
                  </span>
                </span>
                <span className="dx-tb-bact">
                  <button
                    type="button"
                    className="dx-tb-x"
                    aria-label={t(`Place ${r.name} on pitch`, `วาง ${r.name} ลงสนาม`)}
                    title={t('Place on pitch', 'วางลงสนาม')}
                    onClick={() => addPlayerToPitch(side, r)}
                  >
                    <Plus size={15} aria-hidden />
                  </button>
                  {r.source === 'custom' && (
                    <button
                      type="button"
                      className="dx-tb-x dx-tb-del"
                      aria-label={t(`Delete ${r.name}`, `ลบ ${r.name}`)}
                      onClick={() => deleteCustomPlayer(side, r.id)}
                    >
                      <Trash2 size={13} aria-hidden />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ---------- tactics panel ---------- */

export function TacticsPanel({
  orientation,
  onChangeOrientation,
}: {
  orientation: PitchOrientation;
  onChangeOrientation: (orientation: PitchOrientation) => void;
}) {
  const { lang, t } = useT();
  const { map } = useSeason();
  const project = useTacticalStore((s) => s.project);
  const setTeamFormation = useTacticalStore((s) => s.setTeamFormation);
  const applyTacticalPhasePreset = useTacticalStore((s) => s.applyTacticalPhasePreset);
  const setPitchConfig = useTacticalStore((s) => s.setPitchConfig);
  const showToast = useTacticalStore((s) => s.showToast);

  const [side, setSide] = useState<TeamSide>('home');
  const [customPresets, setCustomPresets] = useState<CustomFormationPreset[]>(() => loadCustomFormations());
  const [customName, setCustomName] = useState('');

  if (!project) return null;

  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const currentFormation = project[side].formation;
  const sideLabel = (s: TeamSide) => {
    const slug = project[s].clubSlug;
    return slug && map[slug] ? clubName(map[slug], lang, true) : project[s].clubName;
  };

  const handleSaveCustomFormation = () => {
    const teamPlayers = activeScene.players.filter((p) => p.team === side);
    if (!teamPlayers.length) return;
    const name = customName.trim() || `${t('Custom', 'แผนเอง')} ${customPresets.length + 1}`;
    const slots = teamPlayers.slice(0, 11).map((p) => ({
      role: p.slotRole,
      group: p.pos,
      x: side === 'home' ? p.x : 1050 - p.x,
      y: side === 'home' ? p.y : 680 - p.y,
    }));
    setCustomPresets(saveCustomFormation({ id: `cf-${Date.now()}`, name, slots }));
    setCustomName('');
    showToast(t(`Saved formation "${name}"`, `บันทึกแผน "${name}" แล้ว`));
  };

  return (
    <div className="dx-tb-sec">
      <div>
        <div className="dx-tb-subh"><span>{t('Apply formation to', 'ใช้แผนกับทีม')}</span></div>
        <Tabs
          label={t('Team for formation', 'เลือกทีมที่จะจัดแผน')}
          value={side}
          onChange={setSide}
          options={[{ v: 'home', label: sideLabel('home') }, { v: 'away', label: sideLabel('away') }]}
        />
      </div>

      <div>
        <div className="dx-tb-subh"><span>{t('Formations', 'ระบบการเล่น')}</span></div>
        <div className="dx-tb-grid3">
          {FORMATIONS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="dx-tb-opt"
              aria-pressed={currentFormation === f.id}
              title={f.description}
              onClick={() => setTeamFormation(side, f.id)}
            >
              <b>{f.label}</b>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="dx-tb-subh">
          <span><Compass size={13} aria-hidden /> {t('Phase shapes', 'โครงสร้างตามจังหวะเกม')}</span>
        </div>
        <div className="dx-tb-grid2">
          {TACTICAL_PHASE_PRESETS.map((preset) => {
            const th = PHASE_TH[preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                className="dx-tb-opt dx-tb-opt-l"
                title={preset.description}
                onClick={() => applyTacticalPhasePreset(side, preset.id)}
              >
                <b>{lang === 'th' && th ? th[0] : preset.label}</b>
                <small>{lang === 'th' && th ? th[1] : preset.tag}</small>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="dx-tb-subh"><span>{t('Tactical zones', 'เส้นแบ่งโซนสนาม')}</span></div>
        <div className="dx-tb-grid2">
          {BOARD_ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              className="dx-tb-opt dx-tb-opt-l"
              aria-pressed={project.pitch.zoneOverlay === z.id}
              onClick={() => setPitchConfig({ zoneOverlay: z.id })}
            >
              <b>{t(z.shortEn, z.shortTh)}</b>
            </button>
          ))}
        </div>
      </div>

      <div className="dx-tb-card">
        <div className="dx-tb-subh"><span>{t('Custom shapes', 'แผนที่บันทึกเอง')}</span></div>
        <div className="dx-tb-inline">
          <input
            type="text"
            className="dx-input"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder={t('Save current shape as…', 'ตั้งชื่อแผนปัจจุบัน…')}
          />
          <button type="button" className="dx-btn dx-btn-solid" onClick={handleSaveCustomFormation}>
            {t('Save', 'บันทึก')}
          </button>
        </div>
        {customPresets.length > 0 && (
          <ul className="dx-tb-plist">
            {customPresets.map((cp) => (
              <li key={cp.id}>
                <button type="button" className="dx-tb-prow" onClick={() => setTeamFormation(side, 'custom', cp.slots)}>
                  <b>{cp.name}</b>
                </button>
                <button
                  type="button"
                  className="dx-tb-x dx-tb-del"
                  aria-label={t(`Delete ${cp.name}`, `ลบ ${cp.name}`)}
                  onClick={() => setCustomPresets(deleteCustomFormation(cp.id))}
                >
                  <Trash2 size={13} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="dx-tb-subh"><span>{t('Pitch view and direction', 'มุมมองและแนวสนาม')}</span></div>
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
        <div className="dx-tb-gap-xs">
          <Tabs
            label={t('Pitch direction', 'แนวสนาม')}
            value={orientation}
            onChange={onChangeOrientation}
            options={[
              { v: 'horizontal', label: t('Horizontal', 'แนวนอน') },
              { v: 'vertical', label: t('Vertical', 'แนวตั้ง') },
            ]}
          />
        </div>
      </div>

      <div>
        <div className="dx-tb-subh"><span>{t('Pitch surface', 'พื้นสนาม')}</span></div>
        <div className="dx-tb-grid2">
          {SURFACES.map((s) => (
            <button
              key={s.id}
              type="button"
              className="dx-tb-opt dx-tb-surf"
              aria-pressed={project.pitch.theme === s.id}
              onClick={() => setPitchConfig({ theme: s.id })}
            >
              <i style={{ background: s.dot }} aria-hidden />
              <span>{t(s.en, s.th)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="dx-tb-card">
        <div className="dx-tb-subh"><span>{t('Player tokens', 'การแสดงหมากผู้เล่น')}</span></div>
        <label className="dx-tb-range">
          <span><span>{t('Token size', 'ขนาดหมาก')}</span><b>{Math.round(project.pitch.playerSize * 100)}%</b></span>
          <input
            type="range"
            min={0.7}
            max={1.45}
            step={0.05}
            value={project.pitch.playerSize}
            onChange={(e) => setPitchConfig({ playerSize: parseFloat(e.target.value) })}
          />
        </label>
        <div className="dx-tb-checks">
          <Check checked={project.pitch.showNames} onChange={(v) => setPitchConfig({ showNames: v })}>{t('Names', 'ชื่อ')}</Check>
          <Check checked={project.pitch.showNumbers} onChange={(v) => setPitchConfig({ showNumbers: v })}>{t('Numbers', 'เบอร์เสื้อ')}</Check>
          <Check checked={project.pitch.showRoles} onChange={(v) => setPitchConfig({ showRoles: v })}>{t('Roles', 'ตำแหน่ง')}</Check>
          <Check checked={project.pitch.showTrails} onChange={(v) => setPitchConfig({ showTrails: v })}>{t('Motion trails', 'เส้นทางเคลื่อนที่')}</Check>
        </div>
      </div>
    </div>
  );
}

/* ---------- style inspector panel ---------- */

export function StylePanel() {
  const { t } = useT();
  const project = useTacticalStore((s) => s.project);
  const drawStyle = useTacticalStore((s) => s.drawStyle);
  const selectedIds = useTacticalStore((s) => s.selectedIds);
  const setDrawStyle = useTacticalStore((s) => s.setDrawStyle);
  const updateSelectedDrawingsStyle = useTacticalStore((s) => s.updateSelectedDrawingsStyle);
  const updateBoardPlayer = useTacticalStore((s) => s.updateBoardPlayer);
  const removePlayerFromPitch = useTacticalStore((s) => s.removePlayerFromPitch);
  const updateDrawing = useTacticalStore((s) => s.updateDrawing);
  const deleteSelected = useTacticalStore((s) => s.deleteSelected);

  if (!project) return null;
  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const selectedPlayers = activeScene.players.filter((p) => selectedIds.includes(p.id));
  const selectedDrawings = activeScene.drawings.filter((d) => selectedIds.includes(d.id));
  const singlePlayer = selectedIds.length === 1 && selectedPlayers.length === 1 ? selectedPlayers[0] : null;
  const singleText = selectedIds.length === 1 && selectedDrawings.length === 1 && selectedDrawings[0].type === 'text' ? selectedDrawings[0] : null;

  const applyStyle = (patch: Partial<typeof drawStyle>) => {
    setDrawStyle(patch);
    if (selectedDrawings.length > 0) updateSelectedDrawingsStyle(patch);
  };

  return (
    <div className="dx-tb-sec">
      {selectedIds.length > 0 && (
        <div className="dx-tb-card dx-tb-sel">
          <div className="dx-tb-row">
            <b>{singlePlayer ? t('Selected player', 'นักเตะที่เลือก') : t(`${selectedIds.length} selected`, `เลือก ${selectedIds.length} รายการ`)}</b>
            <button type="button" className="dx-tb-chip dx-tb-del" onClick={deleteSelected}>
              <Trash2 size={13} aria-hidden />
              <span>{t('Delete', 'ลบ')}</span>
            </button>
          </div>

          {singlePlayer && (
            <div className="dx-tb-selbody">
              <label className="dx-tb-lbl">
                <span>{t('Display name', 'ชื่อที่แสดง')}</span>
                <input
                  type="text"
                  className="dx-input"
                  value={singlePlayer.shortName}
                  onChange={(e) => updateBoardPlayer(singlePlayer.id, { shortName: e.target.value })}
                />
              </label>
              <div className="dx-tb-2col">
                <label className="dx-tb-lbl">
                  <span>{t('Shirt #', 'เบอร์เสื้อ')}</span>
                  <input
                    type="text"
                    maxLength={3}
                    className="dx-input"
                    value={singlePlayer.number}
                    onChange={(e) => updateBoardPlayer(singlePlayer.id, { number: e.target.value })}
                  />
                </label>
                <label className="dx-tb-lbl">
                  <span>{t('Role', 'บทบาท')}</span>
                  <input
                    type="text"
                    maxLength={5}
                    className="dx-input"
                    value={singlePlayer.slotRole}
                    onChange={(e) => updateBoardPlayer(singlePlayer.id, { slotRole: e.target.value.toUpperCase() })}
                  />
                </label>
              </div>
              <label className="dx-tb-range">
                <span><span>{t('Individual size', 'ขนาดเฉพาะคน')}</span><b>{Math.round(singlePlayer.size * 100)}%</b></span>
                <input
                  type="range"
                  min={0.75}
                  max={1.5}
                  step={0.05}
                  value={singlePlayer.size}
                  onChange={(e) => updateBoardPlayer(singlePlayer.id, { size: parseFloat(e.target.value) })}
                />
              </label>
              <div className="dx-tb-row">
                <label className="dx-tb-color-one">
                  <span>{t('Custom colour', 'สีเฉพาะคน')}</span>
                  <input
                    type="color"
                    value={singlePlayer.customColor ?? project[singlePlayer.team].primaryColor}
                    onChange={(e) => updateBoardPlayer(singlePlayer.id, { customColor: e.target.value })}
                  />
                </label>
                {singlePlayer.customColor && (
                  <button type="button" className="dx-link" onClick={() => updateBoardPlayer(singlePlayer.id, { customColor: undefined })}>
                    {t('Reset', 'รีเซต')}
                  </button>
                )}
              </div>
              <button type="button" className="dx-btn" onClick={() => removePlayerFromPitch(singlePlayer.id)}>
                {t('Move to bench', 'ย้ายไปสำรอง')}
              </button>
            </div>
          )}

          {singleText && (
            <label className="dx-tb-lbl">
              <span>{t('Text label', 'ข้อความ')}</span>
              <input
                type="text"
                className="dx-input"
                value={singleText.text}
                onChange={(e) => updateDrawing(singleText.id, { text: e.target.value })}
              />
            </label>
          )}

          {!singlePlayer && !singleText && (
            <p className="dx-tb-empty">
              {t('Drag any selected item on the pitch to move the group together, or change drawing style below.', 'ลากวัตถุที่เลือกเพื่อย้ายพร้อมกัน หรือปรับสีและเส้นด้านล่าง')}
            </p>
          )}
        </div>
      )}

      <div className="dx-tb-card">
        <div className="dx-tb-subh">
          <span><Palette size={13} aria-hidden /> {t('Drawing style', 'รูปแบบเส้นและสี')}</span>
        </div>
        <div className="dx-tb-swatches">
          {BOARD_COLORS.map((col) => (
            <button
              key={col}
              type="button"
              aria-label={t(`Colour ${col}`, `สี ${col}`)}
              aria-pressed={drawStyle.color.toLowerCase() === col.toLowerCase()}
              onClick={() => applyStyle({ color: col })}
            >
              <i style={{ background: col }} />
            </button>
          ))}
          <input
            type="color"
            aria-label={t('Custom colour', 'เลือกสีเอง')}
            value={drawStyle.color}
            onChange={(e) => applyStyle({ color: e.target.value })}
            className="dx-tb-colorpick"
          />
        </div>

        <label className="dx-tb-range">
          <span><span>{t('Stroke width', 'ความหนาเส้น')}</span><b>{n2(drawStyle.strokeWidth)} px</b></span>
          <input type="range" min={1} max={10} step={0.5} value={drawStyle.strokeWidth} onChange={(e) => applyStyle({ strokeWidth: parseFloat(e.target.value) })} />
        </label>
        <label className="dx-tb-range">
          <span><span>{t('Opacity', 'ความทึบ')}</span><b>{Math.round(drawStyle.opacity * 100)}%</b></span>
          <input type="range" min={0.15} max={1} step={0.05} value={drawStyle.opacity} onChange={(e) => applyStyle({ opacity: parseFloat(e.target.value) })} />
        </label>
        <label className="dx-tb-range">
          <span><span>{t('Shape fill', 'ความทึบพื้นหลังรูปทรง')}</span><b>{Math.round(drawStyle.fillOpacity * 100)}%</b></span>
          <input type="range" min={0} max={0.7} step={0.04} value={drawStyle.fillOpacity} onChange={(e) => applyStyle({ fillOpacity: parseFloat(e.target.value) })} />
        </label>
        <label className="dx-tb-range">
          <span><span>{t('Text size', 'ขนาดตัวอักษร')}</span><b>{drawStyle.fontSize} px</b></span>
          <input type="range" min={11} max={34} step={1} value={drawStyle.fontSize} onChange={(e) => applyStyle({ fontSize: parseInt(e.target.value, 10) })} />
        </label>
      </div>

      <div className="dx-tb-card dx-tb-keys">
        <div className="dx-tb-subh"><span>{t('Keyboard shortcuts', 'คีย์ลัด')}</span></div>
        <dl>
          <div><dt>V</dt><dd>{t('Select / box', 'เลือก / ตีกรอบ')}</dd></div>
          <div><dt>A / D / C</dt><dd>{t('Arrows', 'ลูกศร')}</dd></div>
          <div><dt>Space</dt><dd>{t('Play / pause', 'เล่น / หยุด')}</dd></div>
          <div><dt>Ctrl+Z / Y</dt><dd>{t('Undo / redo', 'ย้อนกลับ / ทำซ้ำ')}</dd></div>
          <div><dt>F</dt><dd>{t('Full screen', 'เต็มจอ')}</dd></div>
          <div><dt>Arrows</dt><dd>{t('Nudge / scenes', 'ขยับ / เปลี่ยนซีน')}</dd></div>
          <div><dt>Del</dt><dd>{t('Delete selected', 'ลบที่เลือก')}</dd></div>
          <div><dt>Ctrl+S / D</dt><dd>{t('Save / dup scene', 'บันทึก / คัดลอกซีน')}</dd></div>
        </dl>
      </div>
    </div>
  );
}

/* ---------- projects modal body ---------- */

export function ProjectsBody({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const project = useTacticalStore((s) => s.project);
  const savedProjects = useTacticalStore((s) => s.savedProjects);
  const provider = useTacticalStore((s) => s.provider);
  const newProject = useTacticalStore((s) => s.newProject);
  const openProject = useTacticalStore((s) => s.openProject);
  const duplicateCurrentProject = useTacticalStore((s) => s.duplicateCurrentProject);
  const deleteProjectById = useTacticalStore((s) => s.deleteProjectById);
  const resetBoard = useTacticalStore((s) => s.resetBoard);
  const importProjectJson = useTacticalStore((s) => s.importProjectJson);
  const showToast = useTacticalStore((s) => s.showToast);

  const [newName, setNewName] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!project) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await newProject(newName.trim() || undefined);
    setNewName('');
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErr(null);
    try {
      await importProjectJson(await file.text());
      onClose();
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : t('Could not read that project file.', 'อ่านไฟล์โปรเจกต์ไม่สำเร็จ'));
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="dx-tb-proj">
      <form onSubmit={handleCreate} className="dx-tb-inline">
        <input
          type="text"
          className="dx-input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('New project name…', 'ชื่อโปรเจกต์ใหม่…')}
        />
        <button type="submit" className="dx-btn dx-btn-solid">
          <Plus size={15} aria-hidden /> {t('New project', 'สร้างใหม่')}
        </button>
      </form>

      <div className="dx-ctrls dx-ctrls-tight">
        <button type="button" className="dx-btn" onClick={() => void duplicateCurrentProject()}>
          <Copy size={15} aria-hidden /> {t('Duplicate', 'ทำสำเนา')}
        </button>
        <button type="button" className="dx-btn" onClick={() => { exportProjectJson(project); showToast(t('Exported project JSON', 'ส่งออกไฟล์ JSON แล้ว')); }}>
          <Download size={15} aria-hidden /> {t('Export JSON', 'ส่งออก JSON')}
        </button>
        <button type="button" className="dx-btn" onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden /> {t('Import JSON', 'นำเข้า JSON')}
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={(e) => void handleFileChange(e)} className="dx-sr" />
        <button type="button" className="dx-btn" onClick={() => { resetBoard(); onClose(); }}>
          <RotateCcw size={15} aria-hidden /> {t('Reset board', 'รีเซตกระดาน')}
        </button>
      </div>

      {importErr && <p className="dx-tb-err" role="alert">{importErr}</p>}

      <div>
        <div className="dx-tb-subh">
          <span>{t(`Saved in this browser (${savedProjects.length})`, `โปรเจกต์ที่บันทึกในเบราว์เซอร์ (${savedProjects.length})`)}</span>
        </div>
        <ul className="dx-tb-projlist">
          {savedProjects.map((p) => {
            const active = p.id === project.id;
            const slugFrom = (logo: string | null) => logo?.match(/\/logos\/([^.]+)\.png$/)?.[1] ?? null;
            return (
              <li key={p.id} data-active={active || undefined}>
                <div className="dx-tb-projmeta">
                  <b>{p.name}{active && <span className="dx-tb-tag">{t('Open', 'เปิดอยู่')}</span>}</b>
                  <small>
                    <Crest slug={slugFrom(p.homeLogo)} name={p.homeClub} size={15} /> {p.homeClub} {t('v', 'พบ')}{' '}
                    <Crest slug={slugFrom(p.awayLogo)} name={p.awayClub} size={15} /> {p.awayClub} ·{' '}
                    {t(`${p.sceneCount} ${p.sceneCount === 1 ? 'scene' : 'scenes'}`, `${p.sceneCount} ซีน`)} ·{' '}
                    {new Date(p.updatedAt).toLocaleString()}
                  </small>
                </div>
                <div className="dx-tb-projact">
                  {!active && (
                    <button type="button" className="dx-btn" onClick={async () => { await openProject(p.id); onClose(); }}>
                      {t('Open', 'เปิด')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="dx-tb-x dx-tb-del"
                    aria-label={t(`Delete ${p.name}`, `ลบ ${p.name}`)}
                    onClick={() => void deleteProjectById(p.id)}
                  >
                    <Trash2 size={15} aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="dx-tb-card">
        <div className="dx-tb-subh"><span><Database size={13} aria-hidden /> {t('Squad data', 'แหล่งข้อมูลนักเตะ')}</span></div>
        <p className="dx-tb-empty">
          {provider?.label}: {provider?.description}. {t('Projects are stored locally in your browser via IndexedDB.', 'โปรเจกต์ถูกบันทึกไว้ในเครื่องของคุณผ่าน IndexedDB')}
        </p>
      </div>
    </div>
  );
}
