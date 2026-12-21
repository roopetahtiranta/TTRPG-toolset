import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Plus,
  Trash2,
  Swords,
  Shield,
  Heart,
  Sparkles,
  BookOpen,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Users,
  Tag,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Campaign, Combatant, Entity } from '../../types/campaign';

interface EncounterPlannerViewProps {
  campaign: Campaign;
  onNotify?: (msg: string) => void;
}

type DaggerheartRole =
  | 'Minion'
  | 'Support'
  | 'Social'
  | 'Standard'
  | 'Skulk'
  | 'Horde'
  | 'Leader'
  | 'Bruiser'
  | 'Solo';

interface StagedEnemy {
  id: string;
  name: string;
  count: number;
  // D&D 5e
  cr: string;
  ac: number;
  // Daggerheart
  tier: 1 | 2 | 3 | 4;
  role: DaggerheartRole;
  difficulty: number;
  majorThreshold: number;
  severeThreshold: number;
  stress: number;
  // Shared
  hp: number;
  linkedEntityId?: string;
}

const CR_XP: Record<string, number> = {
  '0': 10,
  '1/8': 25,
  '1/4': 50,
  '1/2': 100,
  '1': 200,
  '2': 450,
  '3': 700,
  '4': 1100,
  '5': 1800,
  '6': 2300,
  '7': 2900,
  '8': 3900,
  '9': 5000,
  '10': 5900,
};

const CR_OPTIONS = Object.keys(CR_XP);

// Approximate D&D 5e XP thresholds per character (levels 1–12)
const DND_THRESHOLDS: Record<number, [number, number, number, number]> = {
  1: [25, 50, 75, 100],
  2: [50, 100, 150, 200],
  3: [75, 150, 225, 400],
  4: [125, 250, 375, 500],
  5: [250, 500, 750, 1100],
  6: [300, 600, 900, 1400],
  7: [350, 750, 1100, 1700],
  8: [450, 900, 1400, 2100],
  9: [550, 1100, 1600, 2400],
  10: [600, 1200, 1900, 2800],
  11: [800, 1600, 2400, 3600],
  12: [1000, 2000, 3000, 4500],
};

const DH_ROLE_COSTS: Record<DaggerheartRole, number> = {
  Minion: 1, // per ryhmä / 2 kpl; yksinkertaistettu 1 BP per 2 kpl (min 1)
  Support: 1,
  Social: 1,
  Standard: 2,
  Skulk: 2,
  Horde: 2,
  Leader: 3,
  Bruiser: 4,
  Solo: 5,
};

const DH_ROLE_LABELS: Record<DaggerheartRole, string> = {
  Minion: 'Kätyri',
  Support: 'Tuki',
  Social: 'Sosiaalinen',
  Standard: 'Perus',
  Skulk: 'Hiipijä',
  Horde: 'Lauma',
  Leader: 'Johtaja',
  Bruiser: 'Murskaaja',
  Solo: 'Soolo',
};

const DND_CONDITIONS = [
  'Kaatunut',
  'Peloissaan',
  'Lumottu',
  'Myrkytetty',
  'Tainnutettu',
  'Sokeutettu',
  'Sidottu',
  'Näkymätön',
];

const DH_CONDITIONS = ['Haavoittuva', 'Pidätelty', 'Piilossa', 'Peloissaan', 'Uupunut'];

const FAMILY_CONDITIONS = ['Hämmentynyt', 'Yllättynyt', 'Uupunut', 'Nauraa', 'Piilossa'];

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getDndMultiplier(count: number): number {
  if (count <= 1) return 1;
  if (count === 2) return 1.5;
  if (count <= 6) return 2;
  if (count <= 10) return 2.5;
  return 3;
}

function parseDaggerheartRole(raw?: string): DaggerheartRole {
  if (!raw) return 'Standard';
  const found = (Object.keys(DH_ROLE_COSTS) as DaggerheartRole[]).find(
    (r) => r.toLowerCase() === raw.trim().toLowerCase()
  );
  return found ?? 'Standard';
}

function getTemplates(isFamily: boolean): Omit<StagedEnemy, 'id'>[] {
  if (isFamily) {
    return [
      {
        name: 'Vallaton Oravapartio',
        count: 2,
        cr: '1/8',
        ac: 11,
        tier: 1,
        role: 'Minion',
        difficulty: 10,
        majorThreshold: 4,
        severeThreshold: 8,
        stress: 2,
        hp: 4,
      },
      {
        name: 'Sammalmörön Arvoitus',
        count: 1,
        cr: '1/2',
        ac: 12,
        tier: 1,
        role: 'Social',
        difficulty: 12,
        majorThreshold: 6,
        severeThreshold: 12,
        stress: 3,
        hp: 8,
      },
      {
        name: 'Kivipöllön Haaste',
        count: 1,
        cr: '1',
        ac: 13,
        tier: 1,
        role: 'Leader',
        difficulty: 13,
        majorThreshold: 7,
        severeThreshold: 14,
        stress: 3,
        hp: 10,
      },
    ];
  }

  return [
    {
      name: 'Hiisipartio',
      count: 3,
      cr: '1/4',
      ac: 13,
      tier: 1,
      role: 'Minion',
      difficulty: 11,
      majorThreshold: 5,
      severeThreshold: 9,
      stress: 2,
      hp: 7,
    },
    {
      name: 'Varjokuiskija',
      count: 1,
      cr: '1',
      ac: 14,
      tier: 1,
      role: 'Skulk',
      difficulty: 13,
      majorThreshold: 7,
      severeThreshold: 13,
      stress: 3,
      hp: 16,
    },
    {
      name: 'Kivigolemi',
      count: 1,
      cr: '3',
      ac: 15,
      tier: 2,
      role: 'Bruiser',
      difficulty: 15,
      majorThreshold: 11,
      severeThreshold: 22,
      stress: 4,
      hp: 36,
    },
  ];
}

export default function EncounterPlannerView({ campaign, onNotify }: EncounterPlannerViewProps) {
  const entities = useLiveQuery(
    () => db.entities.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );

  const isDaggerheart = campaign.system === 'daggerheart';
  const isFamily = Boolean(campaign.familyMode || campaign.ageRating === 'S');

  const [partySize, setPartySize] = useState(4);
  const [partyLevel, setPartyLevel] = useState(isFamily ? 1 : 3);
  const [bpAdjustment, setBpAdjustment] = useState(0);
  const [staged, setStaged] = useState<StagedEnemy[]>([]);
  const [gmScreenOpen, setGmScreenOpen] = useState(false);

  // Uuden vihollisen / haasteen lomake
  const [draft, setDraft] = useState<Omit<StagedEnemy, 'id'>>({
    name: '',
    count: 1,
    cr: isFamily ? '1/4' : '1',
    ac: 12,
    tier: 1,
    role: 'Standard',
    difficulty: isFamily ? 11 : 13,
    majorThreshold: 6,
    severeThreshold: 12,
    stress: 3,
    hp: isFamily ? 6 : 14,
  });

  // Tilavalitsin yksittäiselle taistelijalle
  const [condMenuId, setCondMenuId] = useState<string | null>(null);
  const [customCond, setCustomCond] = useState('');

  // Pelaajan lisäys pikana
  const [newPlayerName, setNewPlayerName] = useState('');

  const notify = (msg: string) => onNotify?.(msg);

  const importableEntities = useMemo(
    () => entities.filter((e) => e.type === 'monster' || e.type === 'npc'),
    [entities]
  );

  const templates = useMemo(() => getTemplates(isFamily), [isFamily]);

  const conditionPresets = useMemo(() => {
    if (isFamily) return FAMILY_CONDITIONS;
    return isDaggerheart ? DH_CONDITIONS : DND_CONDITIONS;
  }, [isFamily, isDaggerheart]);

  // --- D&D 5e laskuri ---
  const dndMetrics = useMemo(() => {
    const totalCount = staged.reduce((acc, e) => acc + e.count, 0);
    const rawXp = staged.reduce((acc, e) => acc + (CR_XP[e.cr] ?? 50) * e.count, 0);
    const adjustedXp = Math.round(rawXp * getDndMultiplier(totalCount));
    const perChar = DND_THRESHOLDS[Math.min(12, Math.max(1, partyLevel))] ?? DND_THRESHOLDS[1];
    const [easy, medium, hard, deadly] = perChar.map((v) => v * partySize);

    let label = isFamily ? 'Lempeä' : 'Helppo';
    let color = 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
    if (totalCount === 0) {
      label = 'Tyhjä';
      color = 'text-slate-400 bg-slate-800 border-slate-700';
    } else if (adjustedXp >= deadly) {
      label = isFamily ? 'Suuri haaste' : 'Hengenvaarallinen';
      color = 'text-rose-300 bg-rose-500/15 border-rose-500/30';
    } else if (adjustedXp >= hard) {
      label = isFamily ? 'Jännittävä' : 'Vaativa';
      color = 'text-orange-300 bg-orange-500/15 border-orange-500/30';
    } else if (adjustedXp >= medium) {
      label = isFamily ? 'Sopiva' : 'Kohtalainen';
      color = 'text-amber-300 bg-amber-500/15 border-amber-500/30';
    }

    return { totalCount, rawXp, adjustedXp, easy, medium, hard, deadly, label, color };
  }, [staged, partySize, partyLevel, isFamily]);

  // --- Daggerheart Battle Points -laskuri ---
  const dhMetrics = useMemo(() => {
    const budget = Math.max(1, 3 * partySize + 2 + bpAdjustment);
    const spent = staged.reduce((acc, e) => {
      if (e.role === 'Minion') {
        return acc + Math.max(1, Math.ceil(e.count / 2));
      }
      return acc + DH_ROLE_COSTS[e.role] * e.count;
    }, 0);
    const diff = budget - spent;
    let label = 'Tasapainoinen';
    let color = 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
    if (spent === 0) {
      label = 'Tyhjä';
      color = 'text-slate-400 bg-slate-800 border-slate-700';
    } else if (diff < -2) {
      label = isFamily ? 'Erittäin haastava' : 'Brutaali';
      color = 'text-rose-300 bg-rose-500/15 border-rose-500/30';
    } else if (diff < 0) {
      label = 'Haastava';
      color = 'text-amber-300 bg-amber-500/15 border-amber-500/30';
    } else if (diff > 3) {
      label = 'Kevyt';
      color = 'text-sky-300 bg-sky-500/15 border-sky-500/30';
    }
    return { budget, spent, diff, label, color };
  }, [staged, partySize, bpAdjustment, isFamily]);

  const addDraftToStaged = () => {
    const trimmed = draft.name.trim();
    if (!trimmed) {
      notify('Anna kohtaamisen vastustajalle tai haasteelle nimi.');
      return;
    }
    setStaged((prev) => [
      ...prev,
      {
        ...draft,
        name: trimmed,
        id: makeId('stg'),
      },
    ]);
    setDraft((d) => ({ ...d, name: '', count: 1 }));
    notify(`Lisättiin suunnitelmaan: ${trimmed}`);
  };

  const addEntityToStaged = (ent: Entity) => {
    const dhThresholds = ent.daggerheart?.thresholds;
    const item: StagedEnemy = {
      id: makeId('stg'),
      name: ent.name,
      count: 1,
      cr: ent.dnd5e?.cr ?? '1/2',
      ac: ent.dnd5e?.ac ?? 12,
      tier: ent.daggerheart?.tier ?? 1,
      role: parseDaggerheartRole(ent.daggerheart?.role),
      difficulty: ent.daggerheart?.difficulty ?? 12,
      majorThreshold: dhThresholds?.major ?? 6,
      severeThreshold: dhThresholds?.severe ?? 12,
      stress: ent.daggerheart?.maxStress ?? ent.daggerheart?.stress ?? 3,
      hp: isDaggerheart
        ? ent.daggerheart?.maxHp ?? ent.daggerheart?.hp ?? 6
        : ent.dnd5e?.maxHp ?? ent.dnd5e?.hp ?? 14,
      linkedEntityId: ent.id,
    };
    setStaged((prev) => [...prev, item]);
    notify(`${ent.name} lisätty suunnitelmaan!`);
  };

  const addTemplateToStaged = (tpl: Omit<StagedEnemy, 'id'>) => {
    setStaged((prev) => [...prev, { ...tpl, id: makeId('stg') }]);
    notify(`Mallipohja "${tpl.name}" lisätty.`);
  };

  const updateStagedCount = (id: string, delta: number) => {
    setStaged((prev) =>
      prev
        .map((s) => (s.id === id ? { ...s, count: Math.max(1, Math.min(12, s.count + delta)) } : s))
    );
  };

  const removeStaged = (id: string) => {
    setStaged((prev) => prev.filter((s) => s.id !== id));
  };

  const pushStagedToCombat = async () => {
    if (staged.length === 0) return;

    const newCombatants: Combatant[] = [];
    for (const item of staged) {
      for (let i = 0; i < item.count; i++) {
        const suffix = item.count > 1 ? ` #${i + 1}` : '';
        newCombatants.push({
          id: makeId('cmb'),
          name: `${item.name}${suffix}`,
          isPlayer: false,
          initiative: isDaggerheart ? undefined : Math.floor(Math.random() * 20) + 1,
          hp: item.hp,
          maxHp: item.hp,
          acOrDifficulty: isDaggerheart ? item.difficulty : item.ac,
          stress: isDaggerheart ? 0 : undefined,
          maxStress: isDaggerheart ? item.stress : undefined,
          conditions: [],
          linkedEntityId: item.linkedEntityId,
        });
      }
    }

    await db.campaigns.update(campaign.id, {
      combatants: [...campaign.combatants, ...newCombatants],
      updatedAt: Date.now(),
    });
    setStaged([]);
    notify(`${newCombatants.length} vastustajaa lisätty taisteluseurantaan!`);
  };

  const updateCombatants = async (next: Combatant[], msg?: string) => {
    await db.campaigns.update(campaign.id, {
      combatants: next,
      updatedAt: Date.now(),
    });
    if (msg) notify(msg);
  };

  const handleHp = async (id: string, delta: number) => {
    const next = campaign.combatants.map((c) =>
      c.id === id ? { ...c, hp: Math.max(0, Math.min(c.maxHp, c.hp + delta)) } : c
    );
    await updateCombatants(next);
  };

  const handleStress = async (id: string, delta: number) => {
    const next = campaign.combatants.map((c) => {
      if (c.id !== id) return c;
      const maxS = c.maxStress ?? 6;
      const cur = c.stress ?? 0;
      return { ...c, stress: Math.max(0, Math.min(maxS, cur + delta)), maxStress: maxS };
    });
    await updateCombatants(next);
  };

  const handleToggleCondition = async (id: string, condition: string) => {
    const trimmed = condition.trim();
    if (!trimmed) return;
    const next = campaign.combatants.map((c) => {
      if (c.id !== id) return c;
      const exists = c.conditions.includes(trimmed);
      return {
        ...c,
        conditions: exists
          ? c.conditions.filter((x) => x !== trimmed)
          : [...c.conditions, trimmed],
      };
    });
    await updateCombatants(next);
  };

  const handleRemoveCombatant = async (id: string) => {
    await updateCombatants(
      campaign.combatants.filter((c) => c.id !== id),
      'Poistettu taistelusta.'
    );
  };

  const handleClearEnemies = async () => {
    const remaining = campaign.combatants.filter((c) => c.isPlayer);
    await updateCombatants(remaining, 'Vastustajat tyhjennetty.');
  };

  const handleNextRound = async () => {
    await db.campaigns.update(campaign.id, {
      round: (campaign.round || 1) + 1,
      updatedAt: Date.now(),
    });
    notify(`Kierros ${(campaign.round || 1) + 1}!`);
  };

  const handleSortInitiative = async () => {
    const sorted = [...campaign.combatants].sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0));
    await updateCombatants(sorted, 'Järjestetty aloitteen mukaan.');
  };

  const handleAddPlayer = async () => {
    const name = newPlayerName.trim();
    if (!name) return;
    const player: Combatant = {
      id: makeId('cmb'),
      name,
      isPlayer: true,
      initiative: isDaggerheart ? undefined : 10,
      hp: isDaggerheart ? 6 : 20,
      maxHp: isDaggerheart ? 6 : 20,
      acOrDifficulty: isDaggerheart ? 12 : 14,
      stress: isDaggerheart ? 0 : undefined,
      maxStress: isDaggerheart ? 6 : undefined,
      conditions: [],
    };
    await updateCombatants([...campaign.combatants, player], `${name} lisätty ryhmään!`);
    setNewPlayerName('');
  };

  return (
    <div className="space-y-5">
      {/* Pika-GM-näyttö */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setGmScreenOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-800/50 transition"
        >
          <span className="text-sm font-semibold text-amber-300 flex items-center gap-2">
            <BookOpen className="w-4 h-4" />
            Pika-GM-näyttö ({isDaggerheart ? 'Daggerheart' : 'D&D 5e'})
          </span>
          {gmScreenOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {gmScreenOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {isDaggerheart ? (
              <>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <p className="font-semibold text-amber-200">Vaikeustasot (Difficulty)</p>
                  <p className="text-slate-300">Helppo: 10 • Kohtalainen: 15</p>
                  <p className="text-slate-300">Vaikea: 20 • Erittäin vaikea: 25</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <p className="font-semibold text-amber-200">Toivo & Pelko (2d12)</p>
                  <p className="text-slate-300">
                    Toivo korkeampi: +1 Toivo pelaajalle. Pelko korkeampi: GM saa +1 Pelkoa ja vuoron.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <p className="font-semibold text-amber-200">Vaikeusasteet (DC)</p>
                  <p className="text-slate-300">Helppo: 10 • Kohtalainen: 15</p>
                  <p className="text-slate-300">Vaikea: 20 • Melkein mahdoton: 25</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <p className="font-semibold text-amber-200">Pikavinkit</p>
                  <p className="text-slate-300">
                    Etu/Haitta: heitä 2d20 (korkein/matalin). Keskittyminen: CON-pelastus (DC 10 tai ½ vahinko).
                  </p>
                </div>
              </>
            )}

            {isFamily && (
              <div className="sm:col-span-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200">
                7+ perheystävällinen tila: viholliset eivät kuole vaan pelästyvät, pyörryvät tai luovuttavat – kannusta neuvotteluun ja nokkeluuteen!
              </div>
            )}
          </div>
        )}
      </section>

      {/* Kohtaamisen rakennin */}
      <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-2">
              <Swords className="w-4 h-4" />
              Kohtaamisen rakennin
            </h3>
            <p className="text-xs text-slate-400">
              {isDaggerheart
                ? 'Battle Points (3 × pelaajat + 2) & Tier/Difficulty/Thresholds'
                : 'CR / AC / HP -laskuri ja XP-tasapaino'}
            </p>
          </div>

          <div
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold w-fit ${
              isDaggerheart ? dhMetrics.color : dndMetrics.color
            }`}
          >
            {isDaggerheart
              ? `BP ${dhMetrics.spent} / ${dhMetrics.budget} • ${dhMetrics.label}`
              : `${dndMetrics.adjustedXp} XP • ${dndMetrics.label}`}
          </div>
        </div>

        {/* Ryhmän asetukset */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> Pelaajia
            </span>
            <input
              type="number"
              min={1}
              max={8}
              value={partySize}
              onChange={(e) => setPartySize(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
              className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
            />
          </label>

          {isDaggerheart ? (
            <label className="space-y-1">
              <span className="text-slate-400">BP-muunnos</span>
              <select
                value={bpAdjustment}
                onChange={(e) => setBpAdjustment(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
              >
                <option value={-2}>−2 (kevyt)</option>
                <option value={-1}>−1 (helposti)</option>
                <option value={0}>0 (normaali)</option>
                <option value={1}>+1 (tiukka)</option>
                <option value={2}>+2 (kova)</option>
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-slate-400">Keskitaso (1–12)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={partyLevel}
                onChange={(e) =>
                  setPartyLevel(Math.max(1, Math.min(12, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
              />
            </label>
          )}

          {!isDaggerheart && (
            <div className="col-span-2 p-2 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-around text-[11px] text-slate-400">
              <span>H: {dndMetrics.easy}</span>
              <span>K: {dndMetrics.medium}</span>
              <span>V: {dndMetrics.hard}</span>
              <span className="text-rose-300">Max: {dndMetrics.deadly}</span>
            </div>
          )}
        </div>

        {/* Pikapohjat & kampanjan olennot */}
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Pikalisää mallipohja</p>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => addTemplateToStaged(tpl)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
              >
                <Plus className="w-3 h-3 text-amber-400" />
                {tpl.name}
                <span className="text-slate-400">
                  ({isDaggerheart ? `T${tpl.tier} ${DH_ROLE_LABELS[tpl.role]}` : `CR ${tpl.cr}`})
                </span>
              </button>
            ))}
          </div>

          {importableEntities.length > 0 && (
            <div className="pt-1 space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Tuo kampanjan entiteeteistä
              </p>
              <div className="flex flex-wrap gap-1.5">
                {importableEntities.slice(0, 8).map((ent) => (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => addEntityToStaged(ent)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 hover:border-amber-400 text-xs text-amber-200 flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3 text-amber-400" />
                    {ent.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Oma vastustaja -lomake */}
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
          <p className="text-xs font-medium text-slate-300">Lisää oma vastustaja / haaste</p>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="Nimi (esim. Metsähiisi)"
              className="col-span-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 focus:outline-none focus:border-amber-400"
            />
            <label className="space-y-0.5">
              <span className="text-[10px] text-slate-500">Määrä</span>
              <input
                type="number"
                min={1}
                max={12}
                value={draft.count}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, count: Math.max(1, Math.min(12, Number(e.target.value) || 1)) }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-slate-500">HP</span>
              <input
                type="number"
                min={1}
                value={draft.hp}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, hp: Math.max(1, Number(e.target.value) || 1) }))
                }
                className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
              />
            </label>

            {isDaggerheart ? (
              <>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Rooli</span>
                  <select
                    value={draft.role}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, role: e.target.value as DaggerheartRole }))
                    }
                    className="w-full px-2 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    {(Object.keys(DH_ROLE_COSTS) as DaggerheartRole[]).map((role) => (
                      <option key={role} value={role}>
                        {DH_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">Vaikeus</span>
                  <input
                    type="number"
                    min={5}
                    max={30}
                    value={draft.difficulty}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, difficulty: Number(e.target.value) || 10 }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">CR</span>
                  <select
                    value={draft.cr}
                    onChange={(e) => setDraft((d) => ({ ...d, cr: e.target.value }))}
                    className="w-full px-2 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                  >
                    {CR_OPTIONS.map((cr) => (
                      <option key={cr} value={cr}>
                        {cr}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-slate-500">AC</span>
                  <input
                    type="number"
                    min={5}
                    max={30}
                    value={draft.ac}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, ac: Number(e.target.value) || 10 }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                  />
                </label>
              </>
            )}
          </div>

          {isDaggerheart && (
            <div className="grid grid-cols-4 gap-2 text-xs">
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Tier</span>
                <select
                  value={draft.tier}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, tier: Number(e.target.value) as 1 | 2 | 3 | 4 }))
                  }
                  className="w-full px-2 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                >
                  {[1, 2, 3, 4].map((t) => (
                    <option key={t} value={t}>
                      Tier {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Major</span>
                <input
                  type="number"
                  min={1}
                  value={draft.majorThreshold}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, majorThreshold: Number(e.target.value) || 1 }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Severe</span>
                <input
                  type="number"
                  min={1}
                  value={draft.severeThreshold}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, severeThreshold: Number(e.target.value) || 1 }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[10px] text-slate-500">Stress</span>
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={draft.stress}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, stress: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-100"
                />
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={addDraftToStaged}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Lisää suunnitelmaan
          </button>
        </div>

        {/* Suunnitellut viholliset */}
        {staged.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="space-y-2">
              {staged.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate">
                      {item.count}× {item.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      HP {item.hp} •{' '}
                      {isDaggerheart
                        ? `T${item.tier} ${DH_ROLE_LABELS[item.role]} • Diff ${item.difficulty} • Kynnykset ${item.majorThreshold}/${item.severeThreshold} • Stress ${item.stress}`
                        : `CR ${item.cr} • AC ${item.ac} • ${(CR_XP[item.cr] ?? 50) * item.count} XP`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateStagedCount(item.id, -1)}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStagedCount(item.id, 1)}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStaged(item.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      title="Poista suunnitelmasta"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={pushStagedToCombat}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              Lisää taisteluseurantaan <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* Aktiivinen taisteluseuranta & tilat */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
              Taisteluseuranta ({campaign.combatants.length}) • Kierros {campaign.round || 1}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleNextRound}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/35 text-amber-300 text-xs font-medium"
            >
              Seuraava kierros
            </button>
            {!isDaggerheart && campaign.combatants.length > 1 && (
              <button
                type="button"
                onClick={handleSortInitiative}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
              >
                Järjestä aloite
              </button>
            )}
            {campaign.combatants.some((c) => !c.isPlayer) && (
              <button
                type="button"
                onClick={handleClearEnemies}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 text-xs flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Poista vastustajat
              </button>
            )}
          </div>
        </div>

        {/* Pika-lisää pelaajahahmo */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddPlayer();
            }}
            placeholder="Lisää pelaajahahmo pikana..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={handleAddPlayer}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-emerald-300 shrink-0"
          >
            + Pelaaja
          </button>
        </div>

        {campaign.combatants.length === 0 ? (
          <p className="text-sm text-slate-400 p-4 rounded-2xl bg-slate-900 border border-slate-800">
            Ei aktiivisia taistelijoita vielä. Lisää vastustajia kohtaamisen rakentimesta tai pelaajia yltä.
          </p>
        ) : (
          <div className="space-y-2.5">
            {campaign.combatants.map((c) => {
              const hpPct = Math.max(0, Math.min(100, Math.round((c.hp / Math.max(1, c.maxHp)) * 100)));
              const isDown = c.hp <= 0;
              return (
                <div
                  key={c.id}
                  className={`p-4 rounded-2xl bg-slate-900 border space-y-2.5 transition ${
                    isDown
                      ? 'border-rose-500/40 opacity-75'
                      : c.isPlayer
                        ? 'border-emerald-500/25'
                        : 'border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] uppercase px-1.5 py-0.5 rounded font-medium ${
                            c.isPlayer
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {c.isPlayer ? 'Pelaaja' : isFamily ? 'Haaste' : 'Vastustaja'}
                        </span>
                        <p className="font-semibold text-sm truncate">{c.name}</p>
                        {isDown && (
                          <span className="text-[10px] text-rose-300 font-semibold">
                            {isFamily ? 'Luovutti / Lepää' : 'Poissa pelistä'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
                        <span className="flex items-center gap-1 text-emerald-300">
                          <Heart className="w-3.5 h-3.5" />
                          {c.hp} / {c.maxHp}
                        </span>
                        {c.acOrDifficulty !== undefined && (
                          <span className="flex items-center gap-1 text-sky-300">
                            <Shield className="w-3.5 h-3.5" />
                            {isDaggerheart ? 'Vaikeus' : 'AC'} {c.acOrDifficulty}
                          </span>
                        )}
                        {!isDaggerheart && c.initiative !== undefined && (
                          <span className="text-amber-300/90">Aloite {c.initiative}</span>
                        )}
                        {isDaggerheart && c.maxStress !== undefined && (
                          <span className="text-violet-300">
                            Stress {c.stress ?? 0} / {c.maxStress}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleHp(c.id, -5)}
                        className="px-2 h-8 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-bold"
                      >
                        −5
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHp(c.id, -1)}
                        className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-bold"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHp(c.id, 1)}
                        className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleHp(c.id, 5)}
                        className="px-2 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCombatant(c.id)}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                        title="Poista"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* HP-palkki */}
                  <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>

                  {/* Stress-ohjaimet (Daggerheart) */}
                  {isDaggerheart && c.maxStress !== undefined && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Stress:</span>
                      <button
                        type="button"
                        onClick={() => handleStress(c.id, -1)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-violet-300"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStress(c.id, 1)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-violet-300"
                      >
                        +1
                      </button>
                    </div>
                  )}

                  {/* Tilat (conditions) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.conditions.map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => handleToggleCondition(c.id, cond)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 hover:bg-rose-500/20 hover:border-rose-500/40"
                        title="Napauta poistaaksesi tila"
                      >
                        {cond} <X className="w-3 h-3" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCondMenuId((prev) => (prev === c.id ? null : c.id))}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300"
                    >
                      <Tag className="w-3 h-3" /> Tila
                    </button>
                  </div>

                  {condMenuId === c.id && (
                    <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {conditionPresets.map((preset) => {
                          const active = c.conditions.includes(preset);
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => handleToggleCondition(c.id, preset)}
                              className={`px-2 py-1 rounded-lg text-[11px] border ${
                                active
                                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={customCond}
                          onChange={(e) => setCustomCond(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && customCond.trim()) {
                              handleToggleCondition(c.id, customCond);
                              setCustomCond('');
                            }
                          }}
                          placeholder="Oma tila..."
                          className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customCond.trim()) {
                              handleToggleCondition(c.id, customCond);
                              setCustomCond('');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs"
                        >
                          Lisää
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
