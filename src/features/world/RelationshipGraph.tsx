import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Share2,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  X,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Campaign, Relationship } from '../../types/campaign';

interface RelationshipGraphProps {
  campaign: Campaign;
  onNotify?: (msg: string) => void;
}

interface GraphNode {
  id: string;
  name: string;
  category: 'faction' | 'npc' | 'location' | 'item' | 'hook' | 'monster';
  badge: string;
  fill: string;
  stroke: string;
}

const RELATIONSHIP_KINDS: Relationship['kind'][] = [
  'Liittolainen',
  'Vihollinen',
  'Sijaitsee',
  'Omistaa',
  'Salaisuus',
];

const KIND_STYLES: Record<
  Relationship['kind'],
  { color: string; badge: string; dashed?: boolean }
> = {
  Liittolainen: {
    color: '#34d399',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  Vihollinen: {
    color: '#fb7185',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  Sijaitsee: {
    color: '#38bdf8',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  Omistaa: {
    color: '#fbbf24',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  Salaisuus: {
    color: '#c084fc',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    dashed: true,
  },
};

const NODE_STYLES: Record<
  GraphNode['category'],
  { badge: string; fill: string; stroke: string }
> = {
  faction: { badge: 'Ryhmä', fill: '#3f2e10', stroke: '#f59e0b' },
  npc: { badge: 'NPC', fill: '#0f2f2b', stroke: '#2dd4bf' },
  location: { badge: 'Paikka', fill: '#0c2d48', stroke: '#38bdf8' },
  item: { badge: 'Esine', fill: '#3b2410', stroke: '#fb923c' },
  hook: { badge: 'Koukku', fill: '#2e1f4d', stroke: '#a78bfa' },
  monster: { badge: 'Olento', fill: '#3b1522', stroke: '#fb7185' },
};

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rel_${crypto.randomUUID()}`;
  }
  return `rel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function RelationshipGraph({ campaign, onNotify }: RelationshipGraphProps) {
  const entities = useLiveQuery(
    () => db.entities.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );
  const factions = useLiveQuery(
    () => db.factions.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );
  const relationships = useLiveQuery(
    () => db.relationships.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );

  const [playerView, setPlayerView] = useState(false);
  const [kindFilter, setKindFilter] = useState<Relationship['kind'] | 'Kaikki'>('Kaikki');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showIsolated, setShowIsolated] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    sourceId: '',
    targetId: '',
    kind: 'Liittolainen' as Relationship['kind'],
    label: '',
  });

  const notify = (msg: string) => onNotify?.(msg);

  const allNodes = useMemo<GraphNode[]>(() => {
    const fNodes: GraphNode[] = factions.map((f) => ({
      id: f.id,
      name: f.name,
      category: 'faction',
      ...NODE_STYLES.faction,
    }));
    const eNodes: GraphNode[] = entities.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.type,
      ...NODE_STYLES[e.type],
    }));
    return [...fNodes, ...eNodes];
  }, [entities, factions]);

  const nodeMap = useMemo(() => new Map(allNodes.map((n) => [n.id, n])), [allNodes]);

  const visibleRelationships = useMemo(() => {
    return relationships.filter((r) => {
      if (!nodeMap.has(r.sourceId) || !nodeMap.has(r.targetId)) return false;
      if (playerView && r.kind === 'Salaisuus') return false;
      if (kindFilter !== 'Kaikki' && r.kind !== kindFilter) return false;
      return true;
    });
  }, [relationships, nodeMap, playerView, kindFilter]);

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of visibleRelationships) {
      set.add(r.sourceId);
      set.add(r.targetId);
    }
    return set;
  }, [visibleRelationships]);

  const displayedNodes = useMemo(() => {
    if (showIsolated || connectedIds.size === 0) return allNodes;
    return allNodes.filter((n) => connectedIds.has(n.id));
  }, [allNodes, connectedIds, showIsolated]);

  // SVG radial layout
  const svgWidth = 640;
  const svgHeight = 400;
  const cx = svgWidth / 2;
  const cy = svgHeight / 2;
  const rx = displayedNodes.length > 6 ? 235 : 195;
  const ry = displayedNodes.length > 6 ? 148 : 128;

  const nodePositions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const count = displayedNodes.length;
    if (count === 0) return map;
    if (count === 1) {
      map.set(displayedNodes[0].id, { x: cx, y: cy });
      return map;
    }
    displayedNodes.forEach((node, idx) => {
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      map.set(node.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    });
    return map;
  }, [displayedNodes, cx, cy, rx, ry]);

  const filteredList = useMemo(() => {
    if (!selectedNodeId) return visibleRelationships;
    return visibleRelationships.filter(
      (r) => r.sourceId === selectedNodeId || r.targetId === selectedNodeId
    );
  }, [visibleRelationships, selectedNodeId]);

  const openNew = () => {
    setEditingId(null);
    const defaultSource = selectedNodeId || allNodes[0]?.id || '';
    const defaultTarget = allNodes.find((n) => n.id !== defaultSource)?.id || '';
    setForm({
      sourceId: defaultSource,
      targetId: defaultTarget,
      kind: 'Liittolainen',
      label: '',
    });
    setModalOpen(true);
  };

  const openEdit = (rel: Relationship) => {
    setEditingId(rel.id);
    setForm({
      sourceId: rel.sourceId,
      targetId: rel.targetId,
      kind: rel.kind,
      label: rel.label ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sourceId || !form.targetId) {
      notify('Valitse sekä lähde että kohde.');
      return;
    }
    if (form.sourceId === form.targetId) {
      notify('Valitse kaksi eri kohdetta.');
      return;
    }

    const payload = {
      sourceId: form.sourceId,
      targetId: form.targetId,
      kind: form.kind,
      label: form.label.trim() || undefined,
    };

    if (editingId) {
      await db.relationships.update(editingId, payload);
      notify('Suhde päivitetty!');
    } else {
      await db.relationships.add({
        id: makeId(),
        campaignId: campaign.id,
        ...payload,
      });
      notify('Uusi suhde lisätty!');
    }
    setModalOpen(false);
  };

  const handleDelete = async (id: string) => {
    await db.relationships.delete(id);
    notify('Suhde poistettu.');
  };

  const isFamily = Boolean(campaign.familyMode || campaign.ageRating === 'S');
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) : undefined;

  return (
    <section className="space-y-4">
      {/* Yläpalkki */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-2">
            <Share2 className="w-4 h-4" />
            {isFamily ? 'Suhteet & ystävyyssiteet' : 'Suhdeverkosto'} ({visibleRelationships.length})
          </h3>
          <p className="text-xs text-slate-400">
            Entiteettien ja ryhmien väliset linkit. Napauta solmua korostaaksesi sen suhteet.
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
            <button
              type="button"
              onClick={openNew}
              disabled={allNodes.length < 2}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Lisää suhde
            </button>
          )}
        </div>
      </div>

      {/* Suodattimet */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-500 flex items-center gap-1 mr-1">
          <Filter className="w-3 h-3" /> Tyyppi:
        </span>
        {(['Kaikki', ...RELATIONSHIP_KINDS] as const)
          .filter((k) => !(playerView && k === 'Salaisuus'))
          .map((kind) => {
            const active = kindFilter === kind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => setKindFilter(kind)}
                className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                  active
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {kind}
              </button>
            );
          })}

        <button
          type="button"
          onClick={() => setShowIsolated((v) => !v)}
          className={`ml-auto px-2.5 py-1 rounded-lg text-xs border transition ${
            showIsolated
              ? 'bg-slate-800 border-slate-600 text-slate-200'
              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          {showIsolated ? 'Piilota irralliset' : 'Näytä kaikki solmut'}
        </button>
      </div>

      {/* SVG-verkosto */}
      <div className="p-2 sm:p-3 rounded-2xl bg-slate-900 border border-slate-800 overflow-x-auto">
        {displayedNodes.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Lisää vähintään kaksi entiteettiä tai ryhmää rakentaaksesi suhdeverkoston.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[480px] h-auto select-none"
            role="img"
            aria-label={`Suhdeverkosto ${campaign.name}`}
          >
            {/* Kaaret */}
            {visibleRelationships.map((rel) => {
              const src = nodePositions.get(rel.sourceId);
              const dst = nodePositions.get(rel.targetId);
              if (!src || !dst) return null;

              const style = KIND_STYLES[rel.kind];
              const isHighlighted =
                !selectedNodeId ||
                rel.sourceId === selectedNodeId ||
                rel.targetId === selectedNodeId;
              const mx = (src.x + dst.x) / 2;
              const my = (src.y + dst.y) / 2;

              return (
                <g key={rel.id} opacity={isHighlighted ? 0.95 : 0.16}>
                  <line
                    x1={src.x}
                    y1={src.y}
                    x2={dst.x}
                    y2={dst.y}
                    stroke={style.color}
                    strokeWidth={selectedNodeId && isHighlighted ? 2.6 : 1.8}
                    strokeDasharray={style.dashed ? '6 4' : undefined}
                  />
                  {rel.label && isHighlighted && (
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect
                        x={-Math.min(62, rel.label.length * 3.1 + 8)}
                        y={-9}
                        width={Math.min(124, rel.label.length * 6.2 + 16)}
                        height={18}
                        rx={6}
                        fill="#0f172a"
                        stroke={style.color}
                        strokeWidth={0.8}
                        opacity={0.92}
                      />
                      <text
                        x={0}
                        y={3.5}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize="9"
                      >
                        {rel.label.length > 20 ? `${rel.label.slice(0, 19)}…` : rel.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Solmut */}
            {displayedNodes.map((node) => {
              const pos = nodePositions.get(node.id);
              if (!pos) return null;

              const isSelected = node.id === selectedNodeId;
              const isNeighbor =
                !selectedNodeId ||
                isSelected ||
                visibleRelationships.some(
                  (r) =>
                    (r.sourceId === selectedNodeId && r.targetId === node.id) ||
                    (r.targetId === selectedNodeId && r.sourceId === node.id)
                );

              const shortName = node.name.length > 16 ? `${node.name.slice(0, 15)}…` : node.name;
              const boxWidth = Math.max(92, shortName.length * 6.8 + 20);

              return (
                <g
                  key={node.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => setSelectedNodeId((prev) => (prev === node.id ? null : node.id))}
                  className="cursor-pointer transition-opacity"
                  opacity={isNeighbor ? 1 : 0.25}
                >
                  <rect
                    x={-boxWidth / 2}
                    y={-21}
                    width={boxWidth}
                    height={42}
                    rx={12}
                    fill={node.fill}
                    stroke={isSelected ? '#fbbf24' : node.stroke}
                    strokeWidth={isSelected ? 3 : 1.5}
                  />
                  <text
                    x={0}
                    y={-4}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {shortName}
                  </text>
                  <text
                    x={0}
                    y={11}
                    textAnchor="middle"
                    fill={node.stroke}
                    fontSize="8.5"
                  >
                    {node.badge}
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        {/* Värikartta */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-3 mt-2 border-t border-slate-800 text-[11px] text-slate-400">
          {RELATIONSHIP_KINDS.filter((k) => !(playerView && k === 'Salaisuus')).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0.5 inline-block"
                style={{
                  backgroundColor: KIND_STYLES[k].dashed ? 'transparent' : KIND_STYLES[k].color,
                  borderTop: KIND_STYLES[k].dashed
                    ? `2px dashed ${KIND_STYLES[k].color}`
                    : undefined,
                }}
              />
              {k}
            </span>
          ))}
        </div>
      </div>

      {/* Valitun solmun suodatinilmoitus */}
      {selectedNode && (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
          <span>
            Näytetään solmun <strong>{selectedNode.name}</strong> yhteydet ({filteredList.length})
          </span>
          <button
            type="button"
            onClick={() => setSelectedNodeId(null)}
            className="text-amber-300 hover:text-white flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" /> Näytä kaikki
          </button>
        </div>
      )}

      {/* Suhdelistaus */}
      <div className="space-y-2">
        {filteredList.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400 text-center">
            Ei näytettäviä suhteita. {!playerView && 'Lisää ensimmäinen suhde yläpuolelta.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredList.map((rel) => {
              const src = nodeMap.get(rel.sourceId);
              const dst = nodeMap.get(rel.targetId);
              const style = KIND_STYLES[rel.kind];
              if (!src || !dst) return null;

              return (
                <div
                  key={rel.id}
                  className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                      <span className="font-semibold text-slate-100 truncate">{src.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="font-semibold text-slate-100 truncate">{dst.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${style.badge}`}>
                        {rel.kind}
                      </span>
                      {rel.label && (
                        <span className="text-xs text-slate-400 truncate">{rel.label}</span>
                      )}
                    </div>
                  </div>

                  {!playerView && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(rel)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        title="Muokkaa suhdetta"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rel.id)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                        title="Poista suhde"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lisää / Muokkaa modaali */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-amber-300">
                {editingId ? 'Muokkaa suhdetta' : 'Uusi suhde'}
              </h4>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg bg-slate-800 text-slate-400 hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Lähde</span>
              <select
                value={form.sourceId}
                onChange={(e) => setForm((f) => ({ ...f, sourceId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.badge})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Kohde</span>
              <select
                value={form.targetId}
                onChange={(e) => setForm((f) => ({ ...f, targetId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.badge})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Suhteen tyyppi</span>
              <select
                value={form.kind}
                onChange={(e) =>
                  setForm((f) => ({ ...f, kind: e.target.value as Relationship['kind'] }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {RELATIONSHIP_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Kuvaus (valinnainen)</span>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="esim. Vanhat ystävät, Vartioi porttia..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-300"
              >
                Peruuta
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
