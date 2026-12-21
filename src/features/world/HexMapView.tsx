import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Eye,
  EyeOff,
  MapPin,
  MousePointerClick,
  Paintbrush,
  CloudFog,
  Link2,
  X,
  Save,
  RotateCcw,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Campaign, Entity, HexTile } from '../../types/campaign';

const COLS = 7;
const ROWS = 6;
const HEX_RADIUS = 38;
const SQRT3 = Math.sqrt(3);

interface HexMapViewProps {
  campaign: Campaign;
  onNotify?: (msg: string) => void;
  onOpenEntity?: (entity: Entity) => void;
}

type ToolMode = 'select' | 'paint' | 'fog';

interface TerrainStyle {
  label: string;
  fill: string;
  stroke: string;
  badge: string;
  dot: string;
  glyph: string;
}

const TERRAIN_STYLES: Record<HexTile['terrain'], TerrainStyle> = {
  Metsä: {
    label: 'Metsä',
    fill: '#14532d',
    stroke: '#22c55e',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500',
    glyph: 'M0,-12 L-8,2 L-3,2 L-10,12 L10,12 L3,2 L8,2 Z',
  },
  Vuori: {
    label: 'Vuori',
    fill: '#334155',
    stroke: '#94a3b8',
    badge: 'bg-slate-500/20 text-slate-200 border-slate-500/30',
    dot: 'bg-slate-400',
    glyph: 'M-13,11 L-3,-10 L4,4 L8,-3 L14,11 Z',
  },
  Pelto: {
    label: 'Pelto',
    fill: '#713f12',
    stroke: '#eab308',
    badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
    dot: 'bg-yellow-400',
    glyph: 'M-11,8 Q-4,2 0,8 Q4,2 11,8 M-11,1 Q-4,-5 0,1 Q4,-5 11,1 M-11,-6 Q-4,-12 0,-6 Q4,-12 11,-6',
  },
  Vesi: {
    label: 'Vesi',
    fill: '#0c4a6e',
    stroke: '#38bdf8',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dot: 'bg-sky-400',
    glyph: 'M-13,-3 Q-6,-9 0,-3 Q6,3 13,-3 M-13,5 Q-6,-1 0,5 Q6,11 13,5',
  },
  Kaupunki: {
    label: 'Kaupunki',
    fill: '#78350f',
    stroke: '#f59e0b',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-400',
    glyph: 'M-10,11 L-10,-2 L-5,-2 L-5,-10 L5,-10 L5,0 L10,0 L10,11 Z',
  },
  Suo: {
    label: 'Suo',
    fill: '#134e4a',
    stroke: '#2dd4bf',
    badge: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    dot: 'bg-teal-400',
    glyph: 'M-12,7 L12,7 M-8,7 L-8,-5 M-2,7 L-2,-9 M4,7 L4,-4 M9,7 L9,-7',
  },
  Aavikko: {
    label: 'Aavikko',
    fill: '#7c2d12',
    stroke: '#fb923c',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    dot: 'bg-orange-400',
    glyph: 'M-13,9 Q-5,-4 3,4 Q8,8 13,2 M-10,-4 A4,4 0 1,1 -9.9,-4',
  },
  Luola: {
    label: 'Luola',
    fill: '#312e81',
    stroke: '#a78bfa',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    dot: 'bg-violet-400',
    glyph: 'M-13,11 A13,16 0 0,1 13,11 L6,11 A6,9 0 0,0 -6,11 Z',
  },
};

const TERRAIN_LIST: HexTile['terrain'][] = [
  'Metsä',
  'Pelto',
  'Vesi',
  'Vuori',
  'Kaupunki',
  'Suo',
  'Aavikko',
  'Luola',
];

function isLineGlyph(terrain: HexTile['terrain']): boolean {
  return terrain === 'Pelto' || terrain === 'Vesi' || terrain === 'Suo' || terrain === 'Aavikko';
}

function normalizeHexGrid(existing: HexTile[] | undefined): HexTile[] {
  const byKey = new Map<string, HexTile>();
  for (const tile of existing ?? []) {
    byKey.set(`${tile.q},${tile.r}`, tile);
  }
  const result: HexTile[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let q = 0; q < COLS; q++) {
      const key = `${q},${r}`;
      const found = byKey.get(key);
      if (found) {
        result.push(found);
      } else {
        result.push({
          key,
          q,
          r,
          terrain: q + r > 7 ? 'Vuori' : 'Metsä',
          revealed: false,
          label: '',
          gmNotes: '',
        });
      }
    }
  }
  return result;
}

// Pointy-top odd-r offset coordinates -> pixel center
function hexCenter(q: number, r: number): { x: number; y: number } {
  const width = SQRT3 * HEX_RADIUS;
  const x = width * (q + 0.5 * (r & 1)) + HEX_RADIUS + 8;
  const y = HEX_RADIUS * 1.5 * r + HEX_RADIUS + 8;
  return { x, y };
}

function hexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return pts.join(' ');
}

export default function HexMapView({ campaign, onNotify, onOpenEntity }: HexMapViewProps) {
  const entities = useLiveQuery(
    () => db.entities.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );

  const tiles = useMemo(() => normalizeHexGrid(campaign.hexMap), [campaign.hexMap]);
  const entityMap = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);

  const [tool, setTool] = useState<ToolMode>('select');
  const [paintTerrain, setPaintTerrain] = useState<HexTile['terrain']>('Metsä');
  const [playerView, setPlayerView] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string>('1,1');

  const [draftLabel, setDraftLabel] = useState('');
  const [draftTerrain, setDraftTerrain] = useState<HexTile['terrain']>('Metsä');
  const [draftRevealed, setDraftRevealed] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');
  const [draftEntityId, setDraftEntityId] = useState('');
  const [editorSyncedKey, setEditorSyncedKey] = useState<string | null>(null);

  const selectedTile = useMemo(
    () => tiles.find((t) => t.key === selectedKey) ?? tiles[0],
    [tiles, selectedKey]
  );

  // Sync draft editor when user selects another tile
  if (selectedTile && editorSyncedKey !== selectedTile.key) {
    setEditorSyncedKey(selectedTile.key);
    setDraftLabel(selectedTile.label ?? '');
    setDraftTerrain(selectedTile.terrain);
    setDraftRevealed(selectedTile.revealed);
    setDraftNotes(selectedTile.gmNotes ?? '');
    setDraftEntityId(selectedTile.linkedEntityId ?? '');
  }

  const notify = (msg: string) => onNotify?.(msg);

  const persistTiles = async (nextTiles: HexTile[], message?: string) => {
    await db.campaigns.update(campaign.id, {
      hexMap: nextTiles,
      updatedAt: Date.now(),
    });
    if (message) notify(message);
  };

  const updateTile = async (key: string, updater: (tile: HexTile) => HexTile, message?: string) => {
    const next = tiles.map((t) => (t.key === key ? updater(t) : t));
    await persistTiles(next, message);
  };

  const handleTileClick = async (tile: HexTile) => {
    if (playerView) {
      setSelectedKey(tile.key);
      return;
    }

    if (tool === 'paint') {
      await updateTile(tile.key, (t) => ({ ...t, terrain: paintTerrain }));
      if (tile.key === selectedKey) {
        setDraftTerrain(paintTerrain);
      }
      return;
    }

    if (tool === 'fog') {
      const nextRev = !tile.revealed;
      await updateTile(tile.key, (t) => ({ ...t, revealed: nextRev }));
      if (tile.key === selectedKey) {
        setDraftRevealed(nextRev);
      }
      return;
    }

    setSelectedKey(tile.key);
  };

  const handleSaveSelected = async () => {
    if (!selectedTile) return;
    await updateTile(
      selectedTile.key,
      (t) => ({
        ...t,
        label: draftLabel.trim() || undefined,
        terrain: draftTerrain,
        revealed: draftRevealed,
        gmNotes: draftNotes.trim() || undefined,
        linkedEntityId: draftEntityId || undefined,
      }),
      `Ruutu ${selectedTile.q},${selectedTile.r} tallennettu!`
    );
  };

  const handleSetAllReveal = async (revealed: boolean) => {
    const next = tiles.map((t) => ({ ...t, revealed }));
    await persistTiles(
      next,
      revealed ? 'Koko kartta paljastettu pelaajille!' : 'Koko kartta peitetty sumulla.'
    );
    setDraftRevealed(revealed);
  };

  const svgWidth = SQRT3 * HEX_RADIUS * (COLS + 0.5) + HEX_RADIUS * 2 - 4;
  const svgHeight = HEX_RADIUS * 1.5 * ROWS + HEX_RADIUS * 0.5 + 22;

  const revealedCount = tiles.filter((t) => t.revealed).length;
  const isFamily = Boolean(campaign.familyMode || campaign.ageRating === 'S');
  const linkedEntity = selectedTile?.linkedEntityId
    ? entityMap.get(selectedTile.linkedEntityId)
    : undefined;

  return (
    <section className="space-y-4">
      {/* Yläpalkki */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            Heksakartta ({COLS}×{ROWS})
          </h3>
          <p className="text-xs text-slate-400">
            Paljastettu {revealedCount}/{tiles.length} ruutua
            {isFamily ? ' • Lempeä tutkimuskartta (7+)' : ' • Klikkaa ruutua tutkiaksesi tai maalataksesi'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPlayerView((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition ${
              playerView
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {playerView ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {playerView ? 'Pelaajanäkymä' : 'GM-näkymä'}
          </button>

          {!playerView && (
            <>
              <button
                type="button"
                onClick={() => handleSetAllReveal(true)}
                className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800"
                title="Paljasta kaikki ruudut"
              >
                Paljasta kaikki
              </button>
              <button
                type="button"
                onClick={() => handleSetAllReveal(false)}
                className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 flex items-center gap-1"
                title="Peitä kaikki ruudut sumulla"
              >
                <RotateCcw className="w-3 h-3" /> Sumuta
              </button>
            </>
          )}
        </div>
      </div>

      {/* Työkalupalkki (GM-tilassa) */}
      {!playerView && (
        <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTool('select')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition ${
                tool === 'select'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" /> Valitse & muokkaa
            </button>
            <button
              type="button"
              onClick={() => setTool('paint')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition ${
                tool === 'paint'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" /> Maalaa maastoa
            </button>
            <button
              type="button"
              onClick={() => setTool('fog')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition ${
                tool === 'fog'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <CloudFog className="w-3.5 h-3.5" /> Tutkimussumu
            </button>
          </div>

          {tool === 'paint' && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {TERRAIN_LIST.map((t) => {
                const style = TERRAIN_STYLES[t];
                const active = paintTerrain === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPaintTerrain(t)}
                    className={`px-2.5 py-1 rounded-lg text-xs border flex items-center gap-1.5 transition ${
                      active
                        ? `${style.badge} ring-1 ring-amber-400`
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                    {style.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Kartta + sivupaneeli */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        <div className="p-2 sm:p-3 rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[460px] h-auto select-none touch-manipulation"
            role="img"
            aria-label={`Heksakartta ${campaign.name}`}
          >
            <defs>
              <pattern id="fogPattern" width="8" height="8" patternUnits="userSpaceOnUse">
                <rect width="8" height="8" fill="#0f172a" />
                <path d="M0,8 L8,0" stroke="#1e293b" strokeWidth="1.5" />
              </pattern>
            </defs>

            {tiles.map((tile) => {
              const { x, y } = hexCenter(tile.q, tile.r);
              const style = TERRAIN_STYLES[tile.terrain];
              const isSelected = tile.key === selectedKey;
              const isHiddenForPlayer = playerView && !tile.revealed;
              const hasEntity = Boolean(tile.linkedEntityId && entityMap.has(tile.linkedEntityId));
              const pts = hexPoints(x, y, HEX_RADIUS - 1.5);

              return (
                <g
                  key={tile.key}
                  onClick={() => handleTileClick(tile)}
                  className="cursor-pointer transition-opacity"
                  opacity={!playerView && !tile.revealed ? 0.55 : 1}
                >
                  <polygon
                    points={pts}
                    fill={isHiddenForPlayer ? 'url(#fogPattern)' : style.fill}
                    stroke={isSelected ? '#fbbf24' : isHiddenForPlayer ? '#334155' : style.stroke}
                    strokeWidth={isSelected ? 3 : 1.4}
                  />

                  {isHiddenForPlayer ? (
                    <text
                      x={x}
                      y={y + 4}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="14"
                      fontWeight="600"
                    >
                      ?
                    </text>
                  ) : (
                    <>
                      <g transform={`translate(${x}, ${y - (tile.label ? 6 : 2)})`}>
                        {isLineGlyph(tile.terrain) ? (
                          <path
                            d={style.glyph}
                            fill="none"
                            stroke={style.stroke}
                            strokeWidth="2"
                            strokeLinecap="round"
                            opacity="0.85"
                          />
                        ) : (
                          <path
                            d={style.glyph}
                            fill={style.stroke}
                            opacity="0.7"
                          />
                        )}
                      </g>

                      {tile.label && (
                        <text
                          x={x}
                          y={y + 18}
                          textAnchor="middle"
                          fill="#f8fafc"
                          fontSize="8.5"
                          fontWeight="600"
                        >
                          {tile.label.length > 12 ? `${tile.label.slice(0, 11)}…` : tile.label}
                        </text>
                      )}

                      {hasEntity && (
                        <circle
                          cx={x + 17}
                          cy={y - 16}
                          r={4.5}
                          fill="#fbbf24"
                          stroke="#0f172a"
                          strokeWidth="1.5"
                        />
                      )}

                      {!playerView && !tile.revealed && (
                        <text
                          x={x - 16}
                          y={y - 12}
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="8"
                        >
                          S
                        </text>
                      )}
                    </>
                  )}

                  {!playerView && (
                    <text
                      x={x}
                      y={y + HEX_RADIUS - 10}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="6.5"
                      opacity="0.6"
                    >
                      {tile.q},{tile.r}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Selite */}
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-3 mt-2 border-t border-slate-800 text-[11px] text-slate-400">
            {TERRAIN_LIST.map((t) => (
              <span key={t} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${TERRAIN_STYLES[t].dot}`} />
                {t}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400" /> Linkitetty entiteetti
            </span>
          </div>
        </div>

        {/* Valitun ruudun tiedot / muokkain */}
        {selectedTile && (
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Ruutu ({selectedTile.q}, {selectedTile.r})
                </p>
                <h4 className="font-semibold text-base text-amber-100">
                  {playerView && !selectedTile.revealed
                    ? 'Tutkimaton alue'
                    : selectedTile.label || selectedTile.terrain}
                </h4>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full border ${
                  selectedTile.revealed
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {selectedTile.revealed ? 'Paljastettu' : 'Sumussa'}
              </span>
            </div>

            {playerView ? (
              selectedTile.revealed ? (
                <div className="space-y-3 text-sm">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border ${
                      TERRAIN_STYLES[selectedTile.terrain].badge
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${TERRAIN_STYLES[selectedTile.terrain].dot}`} />
                    {selectedTile.terrain}
                  </span>

                  {linkedEntity && (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                      <p className="text-xs font-semibold text-amber-300">{linkedEntity.name}</p>
                      <p className="text-xs text-slate-300">
                        {linkedEntity.firstImpression || linkedEntity.description}
                      </p>
                      {onOpenEntity && (
                        <button
                          type="button"
                          onClick={() => onOpenEntity(linkedEntity)}
                          className="mt-1 text-xs text-amber-400 hover:text-amber-300 underline"
                        >
                          Avaa pelaajakortti
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Tämä ruutu on vielä tutkimussumun peitossa.
                </p>
              )
            ) : (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Ruudun nimi / otsikko</span>
                  <input
                    type="text"
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                    placeholder="esim. Samettilaakso"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">Maasto</span>
                  <select
                    value={draftTerrain}
                    onChange={(e) => setDraftTerrain(e.target.value as HexTile['terrain'])}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                  >
                    {TERRAIN_LIST.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() => setDraftRevealed((v) => !v)}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-medium border flex items-center justify-center gap-2 transition ${
                    draftRevealed
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-slate-950 border-slate-700 text-slate-300'
                  }`}
                >
                  {draftRevealed ? <Eye className="w-4 h-4" /> : <CloudFog className="w-4 h-4" />}
                  {draftRevealed ? 'Näkyy pelaajille (Paljastettu)' : 'Piilossa tutkimussumussa'}
                </button>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <Link2 className="w-3.5 h-3.5" /> Linkitetty entiteetti
                  </span>
                  <div className="flex gap-1.5">
                    <select
                      value={draftEntityId}
                      onChange={(e) => setDraftEntityId(e.target.value)}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                    >
                      <option value="">— Ei linkkiä —</option>
                      {entities.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.name} ({ent.type})
                        </option>
                      ))}
                    </select>
                    {draftEntityId && (
                      <button
                        type="button"
                        onClick={() => setDraftEntityId('')}
                        className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-slate-200"
                        title="Poista linkki"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </label>

                {linkedEntity && onOpenEntity && (
                  <button
                    type="button"
                    onClick={() => onOpenEntity(linkedEntity)}
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" /> Avaa {linkedEntity.name}
                  </button>
                )}

                <label className="block space-y-1">
                  <span className="text-xs text-slate-400">GM-muistiinpanot</span>
                  <textarea
                    rows={3}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Salaisuudet, kohtaamiset, vinkit..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400 resize-y"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleSaveSelected}
                  className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-1.5 transition"
                >
                  <Save className="w-4 h-4" /> Tallenna ruutu
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
