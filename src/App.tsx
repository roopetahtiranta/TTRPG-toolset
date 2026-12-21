import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import StoryArcView from './features/story/StoryArcView';
import {
  BookOpen,
  Compass,
  Swords,
  Sparkles,
  Dices,
  Plus,
  Download,
  Upload,
  Menu,
  X,
  Trash2,
  Pencil,
  CheckCircle2,
  Circle,
  Heart,
  Shield,
  MessageCircle,
  Eye,
  Cpu,
} from 'lucide-react';
import {
  db,
  deleteCampaignCascade,
  exportCampaignBundle,
  importCampaignBundle,
} from './db/database';
import {
  CAMPAIGN_PRESETS,
  createCampaignFromPreset,
  seedDatabaseIfEmpty,
} from './data/presets';
import { generateEntitySmart } from './features/assistant/ollamaClient';
import type { GeneratedEntityDraft } from './features/assistant/offlineTables';
import type {
  Campaign,
  CampaignExportBundle,
  DiceRollRecord,
  Entity,
  EntityType,
  Faction,
  NpcDialogue,
  ProgressClock,
  Quest,
  QuestObjective,
} from './types/campaign';

type TabKey = 'campaign' | 'world' | 'combat' | 'assistant' | 'dice';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildQuickDialogue(name: string, isFamily: boolean): NpcDialogue {
  if (isFamily) {
    return {
      speechStyle: 'Lämmin, rauhallinen ja kannustava.',
      voiceTip: 'Hymyile puhuessasi ja pidä rytmi selkeänä.',
      catchphrase: 'Yhdessä me keksimme tämän!',
      sampleLines: [
        `Hei ystävät! Nimeni on ${name}.`,
        'Katsokaapa ympärillenne – pieni vihje saattaa olla ihan lähellä.',
        'Ei ole kiirettä, mietitään rauhassa yhdessä.',
        'Kiitos kun autoitte! Olette huippuja!',
      ],
      subtext: 'Hahmo haluaa auttaa, mutta antaa pelaajien oivaltaa itse.',
    };
  }
  return {
    speechStyle: 'Harkitseva, hieman varautunut ja suora.',
    voiceTip: 'Puhu tavallista matalammalla äänellä ja jätä lyhyt tauko ennen avainsanaa.',
    catchphrase: 'Kaikella on hintansa.',
    sampleLines: [
      `Olen ${name}. Mitä asiaa teillä on?`,
      'En kerro kaikkea ilmaiseksi, mutta osaan näyttää oikean suunnan.',
      'Joku muu kysyi tästä samasta asiasta aivan äsken.',
      'Tehkää päätöksenne ennen kuin ilta ehtii pimetä.',
    ],
    subtext: 'Hahmo tietää enemmän kuin paljastaa ja testaa ryhmän luotettavuutta.',
  };
}

export default function App() {
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('campaign');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [handoutEntity, setHandoutEntity] = useState<Entity | null>(null);
  const [dialogueEntity, setDialogueEntity] = useState<Entity | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Apurin tila (offlineTables + ollamaClient)
  const [genType, setGenType] = useState<EntityType>('npc');
  const [genHint, setGenHint] = useState('');
  const [useOllama, setUseOllama] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedSource, setGeneratedSource] = useState<'ollama' | 'offline' | null>(null);
  const [generatedPreview, setGeneratedPreview] = useState<GeneratedEntityDraft | null>(null);

  // Nopanheittimen tila
  const [diceCount, setDiceCount] = useState(1);
  const [diceMod, setDiceMod] = useState(0);

  // CRUD: Entiteettilomake
  const [entityModalOpen, setEntityModalOpen] = useState(false);
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  const [entForm, setEntForm] = useState({
    type: 'npc' as EntityType,
    name: '',
    subtitle: '',
    description: '',
    firstImpression: '',
    gmSecret: '',
    motivation: '',
    weakness: '',
    factionId: '',
    pinned: false,
  });

  // CRUD: Ryhmälomake
  const [factionModalOpen, setFactionModalOpen] = useState(false);
  const [editingFactionId, setEditingFactionId] = useState<string | null>(null);
  const [facForm, setFacForm] = useState({
    name: '',
    kind: 'Yhteisö' as Faction['kind'],
    reputation: 0,
    description: '',
    goal: '',
  });

  // CRUD: Edistymiskellolomake
  const [clockModalOpen, setClockModalOpen] = useState(false);
  const [editingClockId, setEditingClockId] = useState<string | null>(null);
  const [clkForm, setClkForm] = useState({
    title: '',
    kind: 'Juoni' as ProgressClock['kind'],
    segments: 6 as ProgressClock['segments'],
    filled: 0,
  });

  // CRUD: Tehtävälomake
  const [questModalOpen, setQuestModalOpen] = useState(false);
  const [editingQuestId, setEditingQuestId] = useState<string | null>(null);
  const [qstForm, setQstForm] = useState({
    title: '',
    status: 'Aktiivinen' as Quest['status'],
    summary: '',
    reward: '',
    objectives: [] as QuestObjective[],
  });
  const [newObjectiveText, setNewObjectiveText] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  useEffect(() => {
    seedDatabaseIfEmpty().then((id) => setActiveCampaignId(id));
  }, []);

  // Reaaliaikaiset Dexie-kyselyt
  const allCampaigns = useLiveQuery(
    () => db.campaigns.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );

  const activeCampaign = useLiveQuery(
    () => (activeCampaignId ? db.campaigns.get(activeCampaignId) : undefined),
    [activeCampaignId]
  );

  const entities = useLiveQuery(
    () =>
      activeCampaignId
        ? db.entities.where('campaignId').equals(activeCampaignId).toArray()
        : [],
    [activeCampaignId],
    []
  );

  const factions = useLiveQuery(
    () =>
      activeCampaignId
        ? db.factions.where('campaignId').equals(activeCampaignId).toArray()
        : [],
    [activeCampaignId],
    []
  );

  const clocks = useLiveQuery(
    () =>
      activeCampaignId
        ? db.clocks.where('campaignId').equals(activeCampaignId).toArray()
        : [],
    [activeCampaignId],
    []
  );

  const quests = useLiveQuery(
    () =>
      activeCampaignId
        ? db.quests.where('campaignId').equals(activeCampaignId).toArray()
        : [],
    [activeCampaignId],
    []
  );

  const sessions = useLiveQuery(
    () =>
      activeCampaignId
        ? db.sessions.where('campaignId').equals(activeCampaignId).sortBy('number')
        : [],
    [activeCampaignId],
    []
  );

  const diceRolls = useLiveQuery(
    () =>
      activeCampaignId
        ? db.diceRolls
            .where('campaignId')
            .equals(activeCampaignId)
            .reverse()
            .sortBy('timestamp')
        : [],
    [activeCampaignId],
    []
  );

  // --- Kampanjan toiminnot ---
  const handleSelectPreset = async (presetId: string) => {
    const newId = await createCampaignFromPreset(presetId);
    setActiveCampaignId(newId);
    setPresetModalOpen(false);
    setSidebarOpen(false);
    setActiveTab('campaign');
    showToast('Uusi kampanja luotu presetistä!');
  };

  const handleDeleteCampaign = async (id: string) => {
    if (allCampaigns.length <= 1) {
      showToast('Viimeistä kampanjaa ei voi poistaa.');
      return;
    }
    await deleteCampaignCascade(id);
    const remaining = allCampaigns.filter((c) => c.id !== id);
    if (activeCampaignId === id && remaining.length > 0) {
      setActiveCampaignId(remaining[0].id);
    }
    showToast('Kampanja poistettu.');
  };

  const handleExportJson = async () => {
    if (!activeCampaign) return;
    const bundle = await exportCampaignBundle(activeCampaign.id);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCampaign.name.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON-varmuuskopio ladattu!');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CampaignExportBundle;
      const importedId = await importCampaignBundle(parsed);
      setActiveCampaignId(importedId);
      setSidebarOpen(false);
      showToast('Kampanja tuotu onnistuneesti!');
    } catch {
      showToast('JSON-tiedoston luku epäonnistui.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAdvanceDay = async (delta: number) => {
    if (!activeCampaign) return;
    await db.campaigns.update(activeCampaign.id, {
      currentDay: Math.max(1, activeCampaign.currentDay + delta),
      updatedAt: Date.now(),
    });
  };

  // --- CRUD: Entiteetit ---
  const openNewEntity = (type: EntityType = 'npc') => {
    setEditingEntityId(null);
    setEntForm({
      type,
      name: '',
      subtitle: '',
      description: '',
      firstImpression: '',
      gmSecret: '',
      motivation: '',
      weakness: '',
      factionId: '',
      pinned: false,
    });
    setEntityModalOpen(true);
  };

  const openEditEntity = (ent: Entity) => {
    setEditingEntityId(ent.id);
    setEntForm({
      type: ent.type,
      name: ent.name,
      subtitle: ent.subtitle || '',
      description: ent.description,
      firstImpression: ent.firstImpression || '',
      gmSecret: ent.gmSecret || '',
      motivation: ent.motivation || '',
      weakness: ent.weakness || '',
      factionId: ent.factionId || '',
      pinned: Boolean(ent.pinned),
    });
    setEntityModalOpen(true);
  };

  const handleSaveEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign || !entForm.name.trim()) return;
    const now = Date.now();
    if (editingEntityId) {
      await db.entities.update(editingEntityId, {
        type: entForm.type,
        name: entForm.name.trim(),
        subtitle: entForm.subtitle.trim() || undefined,
        description: entForm.description.trim(),
        firstImpression: entForm.firstImpression.trim() || undefined,
        gmSecret: entForm.gmSecret.trim() || undefined,
        motivation: entForm.motivation.trim() || undefined,
        weakness: entForm.weakness.trim() || undefined,
        factionId: entForm.factionId || undefined,
        pinned: entForm.pinned,
        updatedAt: now,
      });
      showToast('Entiteetti päivitetty!');
    } else {
      await db.entities.add({
        id: makeId('ent'),
        campaignId: activeCampaign.id,
        type: entForm.type,
        name: entForm.name.trim(),
        subtitle: entForm.subtitle.trim() || undefined,
        description: entForm.description.trim(),
        firstImpression: entForm.firstImpression.trim() || undefined,
        gmSecret: entForm.gmSecret.trim() || undefined,
        motivation: entForm.motivation.trim() || undefined,
        weakness: entForm.weakness.trim() || undefined,
        factionId: entForm.factionId || undefined,
        pinned: entForm.pinned,
        tags: [activeCampaign.ageRating, entForm.type],
        createdAt: now,
        updatedAt: now,
      });
      showToast('Uusi entiteetti lisätty!');
    }
    setEntityModalOpen(false);
  };

  const handleDeleteEntity = async (id: string) => {
    await db.entities.delete(id);
    showToast('Entiteetti poistettu.');
  };

  const handleGenerateDialogueForEntity = async (ent: Entity) => {
    if (!activeCampaign) return;
    const isFamily = activeCampaign.familyMode || activeCampaign.ageRating === 'S';
    const dialogue = buildQuickDialogue(ent.name, isFamily);
    await db.entities.update(ent.id, { dialogue, updatedAt: Date.now() });
    setDialogueEntity({ ...ent, dialogue });
    showToast('Dialogivinkit luotu ja tallennettu!');
  };

  // --- CRUD: Ryhmät / Faktiot ---
  const openNewFaction = () => {
    setEditingFactionId(null);
    setFacForm({
      name: '',
      kind: 'Yhteisö',
      reputation: 0,
      description: '',
      goal: '',
    });
    setFactionModalOpen(true);
  };

  const openEditFaction = (f: Faction) => {
    setEditingFactionId(f.id);
    setFacForm({
      name: f.name,
      kind: f.kind,
      reputation: f.reputation,
      description: f.description,
      goal: f.goal || '',
    });
    setFactionModalOpen(true);
  };

  const handleSaveFaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign || !facForm.name.trim()) return;
    if (editingFactionId) {
      await db.factions.update(editingFactionId, {
        name: facForm.name.trim(),
        kind: facForm.kind,
        reputation: facForm.reputation,
        description: facForm.description.trim(),
        goal: facForm.goal.trim() || undefined,
      });
      showToast('Ryhmä päivitetty!');
    } else {
      await db.factions.add({
        id: makeId('fac'),
        campaignId: activeCampaign.id,
        name: facForm.name.trim(),
        kind: facForm.kind,
        reputation: facForm.reputation,
        description: facForm.description.trim(),
        goal: facForm.goal.trim() || undefined,
      });
      showToast('Uusi ryhmä lisätty!');
    }
    setFactionModalOpen(false);
  };

  const handleDeleteFaction = async (id: string) => {
    await db.factions.delete(id);
    showToast('Ryhmä poistettu.');
  };

  // --- CRUD: Edistymiskellot ---
  const handleClockStep = async (clock: ProgressClock, delta: number) => {
    const nextFilled = Math.max(0, Math.min(clock.segments, clock.filled + delta));
    await db.clocks.update(clock.id, { filled: nextFilled });
  };

  const openNewClock = () => {
    setEditingClockId(null);
    setClkForm({ title: '', kind: 'Juoni', segments: 6, filled: 0 });
    setClockModalOpen(true);
  };

  const openEditClock = (clk: ProgressClock) => {
    setEditingClockId(clk.id);
    setClkForm({
      title: clk.title,
      kind: clk.kind,
      segments: clk.segments,
      filled: clk.filled,
    });
    setClockModalOpen(true);
  };

  const handleSaveClock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign || !clkForm.title.trim()) return;
    const clampedFilled = Math.min(clkForm.segments, Math.max(0, clkForm.filled));
    if (editingClockId) {
      await db.clocks.update(editingClockId, {
        title: clkForm.title.trim(),
        kind: clkForm.kind,
        segments: clkForm.segments,
        filled: clampedFilled,
      });
      showToast('Kello päivitetty!');
    } else {
      await db.clocks.add({
        id: makeId('clk'),
        campaignId: activeCampaign.id,
        title: clkForm.title.trim(),
        kind: clkForm.kind,
        segments: clkForm.segments,
        filled: clampedFilled,
      });
      showToast('Uusi kello lisätty!');
    }
    setClockModalOpen(false);
  };

  const handleDeleteClock = async (id: string) => {
    await db.clocks.delete(id);
    showToast('Kello poistettu.');
  };

  // --- CRUD: Tehtävät ---
  const handleToggleQuestObjective = async (questId: string, objectiveId: string) => {
    const quest = await db.quests.get(questId);
    if (!quest) return;
    const updatedObjectives = quest.objectives.map((o) =>
      o.id === objectiveId ? { ...o, done: !o.done } : o
    );
    const allDone = updatedObjectives.length > 0 && updatedObjectives.every((o) => o.done);
    await db.quests.update(questId, {
      objectives: updatedObjectives,
      status: allDone ? 'Valmis' : 'Aktiivinen',
    });
  };

  const openNewQuest = () => {
    setEditingQuestId(null);
    setQstForm({
      title: '',
      status: 'Aktiivinen',
      summary: '',
      reward: '',
      objectives: [],
    });
    setNewObjectiveText('');
    setQuestModalOpen(true);
  };

  const openEditQuest = (q: Quest) => {
    setEditingQuestId(q.id);
    setQstForm({
      title: q.title,
      status: q.status,
      summary: q.summary,
      reward: q.reward || '',
      objectives: [...q.objectives],
    });
    setNewObjectiveText('');
    setQuestModalOpen(true);
  };

  const handleAddObjectiveDraft = () => {
    if (!newObjectiveText.trim()) return;
    setQstForm((prev) => ({
      ...prev,
      objectives: [
        ...prev.objectives,
        { id: makeId('obj'), text: newObjectiveText.trim(), done: false },
      ],
    }));
    setNewObjectiveText('');
  };

  const handleSaveQuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaign || !qstForm.title.trim()) return;
    if (editingQuestId) {
      await db.quests.update(editingQuestId, {
        title: qstForm.title.trim(),
        status: qstForm.status,
        summary: qstForm.summary.trim(),
        reward: qstForm.reward.trim() || undefined,
        objectives: qstForm.objectives,
      });
      showToast('Tehtävä päivitetty!');
    } else {
      await db.quests.add({
        id: makeId('qst'),
        campaignId: activeCampaign.id,
        title: qstForm.title.trim(),
        status: qstForm.status,
        summary: qstForm.summary.trim(),
        reward: qstForm.reward.trim() || undefined,
        objectives: qstForm.objectives,
        linkedEntityIds: [],
      });
      showToast('Uusi tehtävä lisätty!');
    }
    setQuestModalOpen(false);
  };

  const handleDeleteQuest = async (id: string) => {
    await db.quests.delete(id);
    showToast('Tehtävä poistettu.');
  };

  // --- Taistelu ---
  const handleUpdateCombatantHp = async (combatantId: string, delta: number) => {
    if (!activeCampaign) return;
    const next = activeCampaign.combatants.map((c) =>
      c.id === combatantId
        ? { ...c, hp: Math.max(0, Math.min(c.maxHp, c.hp + delta)) }
        : c
    );
    await db.campaigns.update(activeCampaign.id, { combatants: next, updatedAt: Date.now() });
  };

  const handleUpdatePool = async (field: 'hopePool' | 'fearPool', delta: number) => {
    if (!activeCampaign) return;
    const nextVal = Math.max(0, Math.min(12, activeCampaign[field] + delta));
    await db.campaigns.update(activeCampaign.id, { [field]: nextVal, updatedAt: Date.now() });
  };

  // --- Sisältöapuri (offlineTables + ollamaClient) ---
  const handleGenerateContent = async () => {
    if (!activeCampaign) return;
    setIsGenerating(true);
    try {
      const result = await generateEntitySmart({
        type: genType,
        campaign: activeCampaign,
        factions,
        promptHint: genHint.trim() || undefined,
        useOllama,
        ollamaUrl,
        model: ollamaModel,
      });
      setGeneratedPreview(result.draft);
      setGeneratedSource(result.source);
      if (result.notice) {
        showToast(result.notice);
      } else {
        showToast(
          result.source === 'ollama' ? 'Idea luotu Ollamalla!' : 'Idea luotu offline-taulukolla!'
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveGenerated = async () => {
    if (!activeCampaign || !generatedPreview) return;
    const now = Date.now();
    await db.entities.add({
      ...generatedPreview,
      id: makeId('ent'),
      campaignId: activeCampaign.id,
      createdAt: now,
      updatedAt: now,
    });
    setGeneratedPreview(null);
    setGeneratedSource(null);
    setGenHint('');
    showToast('Tallennettu Maailma-välilehdelle!');
  };

  // --- Nopat ---
  const rollStandard = async (sides: number) => {
    if (!activeCampaign) return;
    const rolls = Array.from({ length: diceCount }, () => Math.floor(Math.random() * sides) + 1);
    const total = rolls.reduce((a, b) => a + b, 0) + diceMod;
    const expr = `${diceCount}d${sides}${diceMod ? (diceMod > 0 ? `+${diceMod}` : diceMod) : ''}`;
    const rec: DiceRollRecord = {
      id: makeId('rol'),
      campaignId: activeCampaign.id,
      expression: expr,
      total,
      detail: `[${rolls.join(', ')}]${diceMod ? ` ${diceMod > 0 ? '+' : ''}${diceMod}` : ''}`,
      timestamp: Date.now(),
    };
    await db.diceRolls.add(rec);
    showToast(`${expr} = ${total}`);
  };

  const rollDuality = async () => {
    if (!activeCampaign) return;
    const hope = Math.floor(Math.random() * 12) + 1;
    const fear = Math.floor(Math.random() * 12) + 1;
    const total = hope + fear + diceMod;
    const duality = hope === fear ? 'Crit' : hope > fear ? 'Hope' : 'Fear';

    const rec: DiceRollRecord = {
      id: makeId('rol'),
      campaignId: activeCampaign.id,
      expression: `2d12 Duality${diceMod ? (diceMod > 0 ? `+${diceMod}` : diceMod) : ''}`,
      total,
      detail: `Toivo ${hope} | Pelko ${fear}${diceMod ? ` | Muutos ${diceMod}` : ''} → ${
        duality === 'Crit' ? 'KRIITTINEN!' : duality === 'Hope' ? 'Toivon kanssa' : 'Pelon kanssa'
      }`,
      duality,
      timestamp: Date.now(),
    };

    await db.diceRolls.add(rec);
    if (duality === 'Hope' || duality === 'Crit') {
      await handleUpdatePool('hopePool', 1);
    } else {
      await handleUpdatePool('fearPool', 1);
    }
    showToast(`2d12 = ${total} (${duality})`);
  };

  if (!activeCampaign) {
    return (
      <div className="min-h-screen bg-slate-950 text-amber-200 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Sparkles className="w-8 h-8 mx-auto animate-pulse text-amber-400" />
          <p className="text-sm tracking-wide">Ladataan TarinaSeppää...</p>
        </div>
      </div>
    );
  }

  const navItems: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'campaign', label: 'Kampanja', icon: BookOpen },
    { key: 'world', label: 'Maailma', icon: Compass },
    { key: 'combat', label: 'Taistelu', icon: Swords },
    { key: 'assistant', label: 'Apuri', icon: Sparkles },
    { key: 'dice', label: 'Nopat', icon: Dices },
  ];

  const systemBadge = activeCampaign.system === 'daggerheart' ? 'Daggerheart' : 'D&D 5e';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row pb-20 md:pb-0">
      {/* Desktop-sivupalkki & mobiili-drawer */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-40 h-screen w-72 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-amber-400 tracking-tight">TarinaSeppä</h1>
            <p className="text-xs text-slate-400">D&D 5e & Daggerheart</p>
          </div>
          <button
            className="md:hidden p-1.5 rounded-lg bg-slate-800 text-slate-300"
            onClick={() => setSidebarOpen(false)}
            aria-label="Sulje valikko"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-800">
          <button
            onClick={() => setPresetModalOpen(true)}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            <Plus className="w-4 h-4" />
            Uusi kampanja / Presetti
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Kampanjat ({allCampaigns.length})
          </p>
          {allCampaigns.map((c: Campaign) => {
            const isActive = c.id === activeCampaign.id;
            return (
              <div
                key={c.id}
                onClick={() => {
                  setActiveCampaignId(c.id);
                  setSidebarOpen(false);
                }}
                className={`group p-3 rounded-xl border cursor-pointer transition flex items-start justify-between gap-2 ${
                  isActive
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                    : 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800 text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{c.name}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {c.system === 'daggerheart' ? 'Daggerheart' : 'D&D 5e'} • {c.ageRating}
                  </p>
                </div>
                {allCampaigns.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCampaign(c.id);
                    }}
                    className="opacity-60 hover:opacity-100 p-1 text-slate-400 hover:text-rose-400"
                    title="Poista kampanja"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-800 space-y-2">
          <button
            onClick={handleExportJson}
            className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center justify-center gap-2"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            Vie JSON-varmuuskopio
          </button>
          <label className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            Tuo JSON-tiedosto
            <input type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Pääsisältö */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="md:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-200"
              onClick={() => setSidebarOpen(true)}
              aria-label="Avaa valikko"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg truncate text-amber-50">
                {activeCampaign.name}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 font-medium">
                  {systemBadge}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-800 text-emerald-300 font-medium">
                  {activeCampaign.ageRating}
                </span>
                <span>Päivä {activeCampaign.currentDay}</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => setPresetModalOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300"
          >
            <Plus className="w-4 h-4" />
            Presetit
          </button>
        </header>

        <div className="flex-1 p-4 max-w-4xl w-full mx-auto space-y-6">
          {/* Desktop-välilehtipalkki */}
          <nav className="hidden md:flex items-center gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800">
            {navItems.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition ${
                  activeTab === key
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </nav>

          {/* 1. KAMPANJA */}
          {activeTab === 'campaign' && (
            <div className="space-y-5">
              <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <p className="text-sm text-slate-300 leading-relaxed">
                  {activeCampaign.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => handleAdvanceDay(1)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300"
                  >
                    +1 päivä
                  </button>
                  <button
                    onClick={() => handleAdvanceDay(7)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300"
                  >
                    +1 viikko
                  </button>
                  {activeCampaign.familyMode && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs">
                      Perheystävällinen tila (7+ v.)
                    </span>
                  )}
                </div>
              </section>

              {/* Edistymiskellot */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                    Edistymiskellot ({clocks.length})
                  </h3>
                  <button
                    onClick={openNewClock}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lisää kello
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {clocks.map((clk) => (
                    <div
                      key={clk.id}
                      className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{clk.title}</p>
                          <p className="text-xs text-slate-400">
                            {clk.kind} • {clk.filled}/{clk.segments}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditClock(clk)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Muokkaa kelloa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteClock(clk.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                            title="Poista kello"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all"
                          style={{ width: `${Math.round((clk.filled / clk.segments) * 100)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleClockStep(clk, -1)}
                          className="w-9 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold"
                        >
                          −
                        </button>
                        <button
                          onClick={() => handleClockStep(clk, 1)}
                          className="w-9 h-8 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Tehtävät */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                    Tehtävät ({quests.length})
                  </h3>
                  <button
                    onClick={openNewQuest}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lisää tehtävä
                  </button>
                </div>
                <div className="space-y-3">
                  {quests.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm text-amber-100">{q.title}</h4>
                          <p className="text-xs text-slate-400 mt-0.5">{q.summary}</p>
                          {q.reward && (
                            <p className="text-[11px] text-emerald-300/90 mt-1">
                              Palkinto: {q.reward}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              q.status === 'Valmis'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : q.status === 'Epäonnistui'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {q.status}
                          </span>
                          <button
                            onClick={() => openEditQuest(q)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Muokkaa tehtävää"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteQuest(q.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                            title="Poista tehtävä"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {q.objectives.map((obj) => (
                          <button
                            key={obj.id}
                            onClick={() => handleToggleQuestObjective(q.id, obj.id)}
                            className="w-full text-left flex items-center gap-2 text-xs text-slate-300 hover:text-white py-1"
                          >
                            {obj.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span className={obj.done ? 'line-through text-slate-500' : ''}>
                              {obj.text}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Sessiologi */}
              {sessions.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                    Sessiologi
                  </h3>
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5"
                    >
                      <p className="font-semibold text-sm">
                        Sessio {s.number}: {s.title}
                      </p>
                      <p className="text-xs text-slate-300">{s.summary}</p>
                      {s.nextTimeNotes && (
                        <p className="text-xs text-amber-300/90 pt-1">
                          Seuraavaan kertaan: {s.nextTimeNotes}
                        </p>
                      )}
                    </div>
                  ))}
                </section>
              )}
              <StoryArcView campaign={activeCampaign} onNotify={showToast} />
            </div>
          )}

          {/* 2. MAAILMA */}
          {activeTab === 'world' && (
            <div className="space-y-6">
              {/* Ryhmät */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                    Ryhmät & Faktiot ({factions.length})
                  </h3>
                  <button
                    onClick={openNewFaction}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lisää ryhmä
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {factions.map((f) => (
                    <div
                      key={f.id}
                      className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{f.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {f.kind} • Maine: {f.reputation > 0 ? `+${f.reputation}` : f.reputation}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditFaction(f)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Muokkaa ryhmää"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteFaction(f.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                            title="Poista ryhmä"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300">{f.description}</p>
                      {f.goal && (
                        <p className="text-[11px] text-amber-300/85">Tavoite: {f.goal}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Entiteetit */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                    Entiteetit ({entities.length})
                  </h3>
                  <button
                    onClick={() => openNewEntity('npc')}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lisää entiteetti
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {entities.map((ent) => {
                    const linkedFaction = factions.find((f) => f.id === ent.factionId);
                    return (
                      <div
                        key={ent.id}
                        className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-amber-100 truncate">
                                {ent.name}
                              </p>
                              {(ent.subtitle || linkedFaction) && (
                                <p className="text-[11px] text-slate-400">
                                  {[ent.subtitle, linkedFaction?.name].filter(Boolean).join(' • ')}
                                </p>
                              )}
                            </div>
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                              {ent.type}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300">{ent.description}</p>
                          {ent.gmSecret && (
                            <p className="text-[11px] text-amber-300/85 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2">
                              {ent.gmSecret}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            onClick={() => setHandoutEntity(ent)}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center justify-center gap-1.5 text-slate-200"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-400" />
                            Pelaajille
                          </button>
                          {ent.type === 'npc' && (
                            <button
                              onClick={() => setDialogueEntity(ent)}
                              className={`p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 ${
                                ent.dialogue ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                              title="NPC-vuoropuhelu & äänivalmentaja"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => openEditEntity(ent)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                            title="Muokkaa entiteettiä"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteEntity(ent.id)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                            title="Poista entiteetti"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* 3. TAISTELU */}
          {activeTab === 'combat' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Toivo (Hope)</p>
                    <p className="text-2xl font-bold text-amber-400">{activeCampaign.hopePool}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => handleUpdatePool('hopePool', 1)}
                      className="w-8 h-7 rounded bg-amber-500 text-slate-950 font-bold text-sm"
                    >
                      +
                    </button>
                    <button
                      onClick={() => handleUpdatePool('hopePool', -1)}
                      className="w-8 h-7 rounded bg-slate-800 text-slate-200 font-bold text-sm"
                    >
                      −
                    </button>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">Pelko (Fear)</p>
                    <p className="text-2xl font-bold text-purple-400">{activeCampaign.fearPool}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => handleUpdatePool('fearPool', 1)}
                      className="w-8 h-7 rounded bg-purple-500 text-white font-bold text-sm"
                    >
                      +
                    </button>
                    <button
                      onClick={() => handleUpdatePool('fearPool', -1)}
                      className="w-8 h-7 rounded bg-slate-800 text-slate-200 font-bold text-sm"
                    >
                      −
                    </button>
                  </div>
                </div>
              </div>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                  Taisteluseuranta ({activeCampaign.combatants.length})
                </h3>
                {activeCampaign.combatants.length === 0 ? (
                  <p className="text-sm text-slate-400 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    Ei aktiivisia hahmoja tässä kampanjassa vielä.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeCampaign.combatants.map((c) => (
                      <div
                        key={c.id}
                        className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-semibold text-sm">{c.name}</p>
                          <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                            <span className="flex items-center gap-1 text-emerald-300">
                              <Heart className="w-3.5 h-3.5" />
                              {c.hp} / {c.maxHp}
                            </span>
                            {c.acOrDifficulty !== undefined && (
                              <span className="flex items-center gap-1 text-sky-300">
                                <Shield className="w-3.5 h-3.5" />
                                {activeCampaign.system === 'daggerheart' ? 'Vaikeus' : 'AC'} {c.acOrDifficulty}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleUpdateCombatantHp(c.id, -1)}
                            className="w-9 h-9 rounded-lg bg-rose-500/20 text-rose-300 font-bold"
                          >
                            −1
                          </button>
                          <button
                            onClick={() => handleUpdateCombatantHp(c.id, 1)}
                            className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold"
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* 4. SISÄLTÖAPURI (offlineTables + ollamaClient) */}
          {activeTab === 'assistant' && (
            <div className="space-y-5">
              <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div>
                  <h3 className="font-semibold text-base text-amber-300 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    Sisältöapuri ({systemBadge} • {activeCampaign.ageRating})
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Käyttää oletuksena nopeita offline-taulukoita. Halutessasi voit ottaa käyttöön
                    lokaalin Ollama-tekoälyn (putoaa automaattisesti offline-tilaan, jos yhteys puuttuu).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['npc', 'NPC-hahmo'],
                      ['location', 'Paikka'],
                      ['item', 'Esine'],
                      ['monster', 'Hirviö / Haaste'],
                      ['hook', 'Koukku'],
                    ] as [EntityType, string][]
                  ).map(([t, label]) => (
                    <button
                      key={t}
                      onClick={() => setGenType(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                        genType === t
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={useOllama}
                      onChange={(e) => setUseOllama(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <Cpu className="w-3.5 h-3.5 text-amber-400" />
                    Käytä lokaalia Ollama-tekoälyä
                  </label>

                  {useOllama && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        value={ollamaUrl}
                        onChange={(e) => setOllamaUrl(e.target.value)}
                        placeholder="http://localhost:11434"
                        className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={ollamaModel}
                        onChange={(e) => setOllamaModel(e.target.value)}
                        placeholder="llama3.2"
                        className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
                      />
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  value={genHint}
                  onChange={(e) => setGenHint(e.target.value)}
                  placeholder="Lisätoive (esim. 'ujompi leipuri' tai 'salainen silta')"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white"
                />

                <button
                  onClick={handleGenerateContent}
                  disabled={isGenerating}
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-semibold text-sm"
                >
                  {isGenerating ? 'Luodaan...' : 'Arvo uusi idea'}
                </button>
              </section>

              {generatedPreview && (
                <section className="p-5 rounded-2xl bg-slate-900 border border-amber-500/40 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-amber-200">{generatedPreview.name}</h4>
                      <p className="text-xs text-slate-400">{generatedPreview.subtitle}</p>
                    </div>
                    {generatedSource && (
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-slate-800 text-amber-300">
                        {generatedSource}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-200">{generatedPreview.description}</p>
                  {generatedPreview.firstImpression && (
                    <p className="text-xs italic text-slate-300 bg-slate-800/70 p-3 rounded-lg">
                      ”{generatedPreview.firstImpression}”
                    </p>
                  )}
                  {generatedPreview.gmSecret && (
                    <p className="text-xs text-amber-300">{generatedPreview.gmSecret}</p>
                  )}
                  <button
                    onClick={handleSaveGenerated}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
                  >
                    Tallenna kampanjaan
                  </button>
                </section>
              )}
            </div>
          )}

          {/* 5. NOPAT */}
          {activeTab === 'dice' && (
            <div className="space-y-5">
              <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center gap-4">
                  <label className="text-xs text-slate-400 flex items-center gap-2">
                    Määrä
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={diceCount}
                      onChange={(e) => setDiceCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 px-2 py-1 rounded bg-slate-800 text-white text-center"
                    />
                  </label>
                  <label className="text-xs text-slate-400 flex items-center gap-2">
                    Muutos
                    <input
                      type="number"
                      value={diceMod}
                      onChange={(e) => setDiceMod(Number(e.target.value) || 0)}
                      className="w-16 px-2 py-1 rounded bg-slate-800 text-white text-center"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {[4, 6, 8, 10, 12, 20].map((sides) => (
                    <button
                      key={sides}
                      onClick={() => rollStandard(sides)}
                      className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-amber-300 text-sm"
                    >
                      d{sides}
                    </button>
                  ))}
                </div>

                <button
                  onClick={rollDuality}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-purple-500 hover:opacity-95 text-slate-950 font-bold text-sm"
                >
                  Daggerheart 2d12 Duality Dice
                </button>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider">
                  Heittohistoria
                </h3>
                {diceRolls.slice(0, 10).map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-200">{r.expression}</p>
                      <p className="text-slate-400">{r.detail}</p>
                    </div>
                    <span className="text-lg font-bold text-amber-400">{r.total}</span>
                  </div>
                ))}
              </section>
            </div>
          )}
        </div>
      </main>

      {/* Kiinteä mobiilin alapalkki */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800 flex items-center justify-around px-1 py-2">
        {navItems.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[10px] font-medium transition ${
                active ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
            </button>
          );
        })}
      </nav>

      {/* Presettivalikko */}
      {presetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">Valitse kampanjapresett</h3>
              <button
                onClick={() => setPresetModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              {CAMPAIGN_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSelectPreset(p.id)}
                  className="w-full text-left p-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-amber-500/60 transition space-y-1"
                >
                  <p className="font-semibold text-sm text-amber-200">{p.label}</p>
                  <p className="text-xs text-slate-400">{p.summary}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CRUD: Entiteettilomake */}
      {entityModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveEntity}
            className="w-full sm:max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingEntityId ? 'Muokkaa entiteettiä' : 'Uusi entiteetti'}
              </h3>
              <button
                type="button"
                onClick={() => setEntityModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={entForm.type}
                onChange={(e) => setEntForm({ ...entForm, type: e.target.value as EntityType })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="npc">NPC-hahmo</option>
                <option value="location">Paikka</option>
                <option value="item">Esine</option>
                <option value="monster">Hirviö / Haaste</option>
                <option value="hook">Koukku</option>
              </select>
              <select
                value={entForm.factionId}
                onChange={(e) => setEntForm({ ...entForm, factionId: e.target.value })}
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="">Ei ryhmää</option>
                {factions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={entForm.name}
              onChange={(e) => setEntForm({ ...entForm, name: e.target.value })}
              placeholder="Nimi *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <input
              value={entForm.subtitle}
              onChange={(e) => setEntForm({ ...entForm, subtitle: e.target.value })}
              placeholder="Alaotsikko / rooli"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <textarea
              required
              rows={3}
              value={entForm.description}
              onChange={(e) => setEntForm({ ...entForm, description: e.target.value })}
              placeholder="Kuvaus *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <textarea
              rows={2}
              value={entForm.firstImpression}
              onChange={(e) => setEntForm({ ...entForm, firstImpression: e.target.value })}
              placeholder="Ensivaikutelma pelaajille (Handout)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <textarea
              rows={2}
              value={entForm.gmSecret}
              onChange={(e) => setEntForm({ ...entForm, gmSecret: e.target.value })}
              placeholder="GM-salaisuus (piilotettu pelaajilta)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
              <button
                type="button"
                onClick={() => setEntityModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CRUD: Ryhmälomake */}
      {factionModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveFaction}
            className="w-full sm:max-w-md bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingFactionId ? 'Muokkaa ryhmää' : 'Uusi ryhmä'}
              </h3>
              <button
                type="button"
                onClick={() => setFactionModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={facForm.name}
              onChange={(e) => setFacForm({ ...facForm, name: e.target.value })}
              placeholder="Ryhmän nimi *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={facForm.kind}
                onChange={(e) =>
                  setFacForm({ ...facForm, kind: e.target.value as Faction['kind'] })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="Pelaajaryhmä">Pelaajaryhmä</option>
                <option value="Yhteisö">Yhteisö</option>
                <option value="Kilta">Kilta</option>
                <option value="Vihollisryhmä">Vihollisryhmä</option>
                <option value="Muu">Muu</option>
              </select>
              <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-300">
                <span>Maine</span>
                <input
                  type="number"
                  min={-5}
                  max={5}
                  value={facForm.reputation}
                  onChange={(e) =>
                    setFacForm({
                      ...facForm,
                      reputation: Math.max(-5, Math.min(5, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-12 text-right bg-transparent text-amber-300 font-bold focus:outline-none"
                />
              </label>
            </div>
            <textarea
              rows={2}
              value={facForm.description}
              onChange={(e) => setFacForm({ ...facForm, description: e.target.value })}
              placeholder="Kuvaus"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <input
              value={facForm.goal}
              onChange={(e) => setFacForm({ ...facForm, goal: e.target.value })}
              placeholder="Tavoite (valinnainen)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
              <button
                type="button"
                onClick={() => setFactionModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CRUD: Kellolomake */}
      {clockModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveClock}
            className="w-full sm:max-w-md bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingClockId ? 'Muokkaa kelloa' : 'Uusi edistymiskello'}
              </h3>
              <button
                type="button"
                onClick={() => setClockModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={clkForm.title}
              onChange={(e) => setClkForm({ ...clkForm, title: e.target.value })}
              placeholder="Kellon nimi *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={clkForm.kind}
                onChange={(e) =>
                  setClkForm({ ...clkForm, kind: e.target.value as ProgressClock['kind'] })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="Juoni">Juoni</option>
                <option value="Uhka">Uhka</option>
                <option value="Tavoite">Tavoite</option>
                <option value="Aika">Aika</option>
              </select>
              <select
                value={clkForm.segments}
                onChange={(e) =>
                  setClkForm({
                    ...clkForm,
                    segments: Number(e.target.value) as ProgressClock['segments'],
                  })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value={4}>4 osaa</option>
                <option value={6}>6 osaa</option>
                <option value={8}>8 osaa</option>
                <option value={12}>12 osaa</option>
              </select>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
              <button
                type="button"
                onClick={() => setClockModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CRUD: Tehtävälomake */}
      {questModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveQuest}
            className="w-full sm:max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingQuestId ? 'Muokkaa tehtävää' : 'Uusi tehtävä'}
              </h3>
              <button
                type="button"
                onClick={() => setQuestModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={qstForm.title}
              onChange={(e) => setQstForm({ ...qstForm, title: e.target.value })}
              placeholder="Tehtävän nimi *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={qstForm.status}
                onChange={(e) =>
                  setQstForm({ ...qstForm, status: e.target.value as Quest['status'] })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="Aktiivinen">Aktiivinen</option>
                <option value="Odottaa">Odottaa</option>
                <option value="Valmis">Valmis</option>
                <option value="Epäonnistui">Epäonnistui</option>
              </select>
              <input
                value={qstForm.reward}
                onChange={(e) => setQstForm({ ...qstForm, reward: e.target.value })}
                placeholder="Palkinto"
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              />
            </div>
            <textarea
              rows={2}
              value={qstForm.summary}
              onChange={(e) => setQstForm({ ...qstForm, summary: e.target.value })}
              placeholder="Tehtävän kuvaus"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />

            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-slate-300">Tavoitteet</p>
              <div className="flex gap-2">
                <input
                  value={newObjectiveText}
                  onChange={(e) => setNewObjectiveText(e.target.value)}
                  placeholder="Lisää uusi tavoite..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleAddObjectiveDraft}
                  className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-medium text-amber-300"
                >
                  Lisää
                </button>
              </div>
              {qstForm.objectives.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-800/70 text-xs"
                >
                  <span>{o.text}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setQstForm((prev) => ({
                        ...prev,
                        objectives: prev.objectives.filter((x) => x.id !== o.id),
                      }))
                    }
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
              <button
                type="button"
                onClick={() => setQuestModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* NPC-vuoropuhelu & Äänivalmentaja */}
      {dialogueEntity && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDialogueEntity(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-slate-900 border border-emerald-500/40 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-emerald-400">
                  NPC-vuoropuhelu & Äänivalmentaja
                </p>
                <h3 className="text-lg font-bold text-amber-100">{dialogueEntity.name}</h3>
              </div>
              <button
                onClick={() => setDialogueEntity(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dialogueEntity.dialogue ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-800/80 space-y-1.5">
                  <p>
                    <strong className="text-amber-300">Puhetyyli:</strong>{' '}
                    {dialogueEntity.dialogue.speechStyle}
                  </p>
                  <p>
                    <strong className="text-amber-300">Äänivinkki:</strong>{' '}
                    {dialogueEntity.dialogue.voiceTip}
                  </p>
                  <p>
                    <strong className="text-amber-300">Tunnuslause:</strong> ”
                    {dialogueEntity.dialogue.catchphrase}”
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-300">Valmiit repliikit:</p>
                  {dialogueEntity.dialogue.sampleLines.map((line, idx) => (
                    <p
                      key={idx}
                      className="p-2.5 rounded-lg bg-slate-800/60 italic text-slate-200 border-l-2 border-emerald-500"
                    >
                      ”{line}”
                    </p>
                  ))}
                </div>

                <p className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200">
                  <strong>Alateksti (GM):</strong> {dialogueEntity.dialogue.subtext}
                </p>
              </div>
            ) : (
              <div className="space-y-3 text-center py-4">
                <p className="text-sm text-slate-300">
                  Tälle hahmolle ei ole vielä tallennettu vuoropuheluvinkkejä.
                </p>
                <button
                  onClick={() => handleGenerateDialogueForEntity(dialogueEntity)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
                >
                  Luo dialogivinkit automaattisesti
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pelaajanäkymä (Handout) */}
      {handoutEntity && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-6"
          onClick={() => setHandoutEntity(null)}
        >
          <div
            className="max-w-md w-full bg-slate-900 border border-amber-500/40 rounded-3xl p-6 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs uppercase tracking-widest text-amber-400">
              {handoutEntity.subtitle || handoutEntity.type}
            </p>
            <h3 className="text-2xl font-bold text-amber-100">{handoutEntity.name}</h3>
            <p className="text-sm text-slate-200 leading-relaxed">
              {handoutEntity.firstImpression || handoutEntity.description}
            </p>
            <button
              onClick={() => setHandoutEntity(null)}
              className="mt-2 px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
            >
              Sulje
            </button>
          </div>
        </div>
      )}

      {/* Toast-ilmoitus */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-amber-500 text-slate-950 font-semibold text-xs shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}