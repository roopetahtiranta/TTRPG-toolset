import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Plus,
  Pencil,
  Trash2,
  BookOpen,
  Volume2,
  Copy,
  Check,
  X,
  Sparkles,
  Play,
  Square,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Campaign, StoryArc, StoryScene } from '../../types/campaign';

interface StoryArcViewProps {
  campaign: Campaign;
  onNotify?: (msg: string) => void;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const STAGE_STYLES: Record<StoryScene['stage'], string> = {
  Alku: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Käänne: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Huipennus: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Ratkaisu: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const STATUS_CYCLE: Record<StoryScene['status'], StoryScene['status']> = {
  Suunniteltu: 'Käynnissä',
  Käynnissä: 'Pelattu',
  Pelattu: 'Suunniteltu',
};

const STATUS_STYLES: Record<StoryScene['status'], string> = {
  Suunniteltu: 'bg-slate-800 text-slate-300',
  Käynnissä: 'bg-amber-500/20 text-amber-300',
  Pelattu: 'bg-emerald-500/20 text-emerald-300',
};

export default function StoryArcView({ campaign, onNotify }: StoryArcViewProps) {
  const storyArcs = useLiveQuery(
    () => db.storyArcs.where('campaignId').equals(campaign.id).toArray(),
    [campaign.id],
    []
  );

  const sessions = useLiveQuery(
    () => db.sessions.where('campaignId').equals(campaign.id).sortBy('number'),
    [campaign.id],
    []
  );

  const timeline = useLiveQuery(
    () => db.timeline.where('campaignId').equals(campaign.id).sortBy('day'),
    [campaign.id],
    []
  );

  // Tarinankaarilomake
  const [arcModalOpen, setArcModalOpen] = useState(false);
  const [editingArcId, setEditingArcId] = useState<string | null>(null);
  const [arcForm, setArcForm] = useState({
    title: '',
    kind: 'Pääjuoni' as StoryArc['kind'],
  });

  // Kohtauslomake
  const [sceneModalOpen, setSceneModalOpen] = useState(false);
  const [targetArcId, setTargetArcId] = useState<string | null>(null);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [sceneForm, setSceneForm] = useState({
    title: '',
    stage: 'Alku' as StoryScene['stage'],
    status: 'Suunniteltu' as StoryScene['status'],
    dramaticQuestion: '',
    stakes: '',
    readAloud: '',
    consequences: '',
  });

  // Ääneenluettava kohtausstudio
  const [readAloudScene, setReadAloudScene] = useState<StoryScene | null>(null);
  const [largeText, setLargeText] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // "Edellisessä jaksossa..." -kooste
  const [recapOpen, setRecapOpen] = useState(false);
  const [copiedRecap, setCopiedRecap] = useState(false);

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  // Automaattinen kooste
  const recapText = useMemo(() => {
    const isFamily = Boolean(campaign.familyMode || campaign.ageRating === 'S');
    const latestSession = sessions.length > 0 ? sessions[sessions.length - 1] : null;
    const playedScenes = storyArcs.flatMap((arc) =>
      arc.scenes
        .filter((s) => s.status === 'Pelattu' || s.status === 'Käynnissä')
        .map((s) => `${s.title} (${s.status.toLowerCase()})`)
    );
    const recentEvents = timeline.slice(-3).map((t) => `Päivä ${t.day}: ${t.title}`);

    const lines: string[] = [
      isFamily
        ? `Edellisessä seikkailussa (${campaign.name}):`
        : `Edellisessä jaksossa – ${campaign.name} (Päivä ${campaign.currentDay}):`,
      '',
    ];

    if (latestSession) {
      lines.push(`Sessio ${latestSession.number} (${latestSession.title}): ${latestSession.summary}`);
      if (latestSession.nextTimeNotes) {
        lines.push(`Muistettavaa tästä eteenpäin: ${latestSession.nextTimeNotes}`);
      }
      lines.push('');
    }

    if (playedScenes.length > 0) {
      lines.push(`Tärkeimmät kohtaukset: ${playedScenes.join(' • ')}.`);
      lines.push('');
    }

    if (recentEvents.length > 0) {
      lines.push(`Aikajanan viimeisimmät tapahtumat: ${recentEvents.join(' | ')}.`);
      lines.push('');
    }

    lines.push(
      isFamily
        ? 'Nyt on aika jatkaa yhdessä – mitä sankarimme tekevät seuraavaksi?'
        : 'Pöytä on katettu. Miten ryhmä etenee tästä?'
    );

    return lines.join('\n').trim();
  }, [campaign, sessions, storyArcs, timeline]);

  const handleCopyRecap = async () => {
    try {
      await navigator.clipboard.writeText(recapText);
      setCopiedRecap(true);
      notify('Kooste kopioitu leikepöydälle!');
      window.setTimeout(() => setCopiedRecap(false), 2000);
    } catch {
      notify('Kopiointi ei onnistunut tässä selaimessa.');
    }
  };

  // Web Speech API (TTS)
  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleSpeak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('Selaimesi ei tue ääneenlukua.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fi-FI';
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const closeReadAloud = () => {
    stopSpeaking();
    setReadAloudScene(null);
  };

  // Tarinankaari CRUD
  const openNewArc = () => {
    setEditingArcId(null);
    setArcForm({ title: '', kind: 'Pääjuoni' });
    setArcModalOpen(true);
  };

  const openEditArc = (arc: StoryArc) => {
    setEditingArcId(arc.id);
    setArcForm({ title: arc.title, kind: arc.kind });
    setArcModalOpen(true);
  };

  const handleSaveArc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arcForm.title.trim()) return;
    if (editingArcId) {
      await db.storyArcs.update(editingArcId, {
        title: arcForm.title.trim(),
        kind: arcForm.kind,
      });
      notify('Tarinankaari päivitetty!');
    } else {
      await db.storyArcs.add({
        id: makeId('arc'),
        campaignId: campaign.id,
        title: arcForm.title.trim(),
        kind: arcForm.kind,
        scenes: [],
      });
      notify('Uusi tarinankaari luotu!');
    }
    setArcModalOpen(false);
  };

  const handleDeleteArc = async (id: string) => {
    await db.storyArcs.delete(id);
    notify('Tarinankaari poistettu.');
  };

  // Kohtaus CRUD
  const openNewScene = (arcId: string) => {
    setTargetArcId(arcId);
    setEditingSceneId(null);
    setSceneForm({
      title: '',
      stage: 'Alku',
      status: 'Suunniteltu',
      dramaticQuestion: '',
      stakes: '',
      readAloud: '',
      consequences: '',
    });
    setSceneModalOpen(true);
  };

  const openEditScene = (arcId: string, scene: StoryScene) => {
    setTargetArcId(arcId);
    setEditingSceneId(scene.id);
    setSceneForm({
      title: scene.title,
      stage: scene.stage,
      status: scene.status,
      dramaticQuestion: scene.dramaticQuestion,
      stakes: scene.stakes,
      readAloud: scene.readAloud || '',
      consequences: scene.consequences || '',
    });
    setSceneModalOpen(true);
  };

  const handleSaveScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetArcId || !sceneForm.title.trim()) return;
    const arc = await db.storyArcs.get(targetArcId);
    if (!arc) return;

    const nextScene: StoryScene = {
      id: editingSceneId ?? makeId('scn'),
      title: sceneForm.title.trim(),
      stage: sceneForm.stage,
      status: sceneForm.status,
      dramaticQuestion: sceneForm.dramaticQuestion.trim(),
      stakes: sceneForm.stakes.trim(),
      readAloud: sceneForm.readAloud.trim() || undefined,
      consequences: sceneForm.consequences.trim() || undefined,
    };

    const nextScenes = editingSceneId
      ? arc.scenes.map((s) => (s.id === editingSceneId ? nextScene : s))
      : [...arc.scenes, nextScene];

    await db.storyArcs.update(targetArcId, { scenes: nextScenes });
    setSceneModalOpen(false);
    notify(editingSceneId ? 'Kohtaus päivitetty!' : 'Uusi kohtaus lisätty!');
  };

  const handleCycleSceneStatus = async (arc: StoryArc, sceneId: string) => {
    const nextScenes = arc.scenes.map((s) =>
      s.id === sceneId ? { ...s, status: STATUS_CYCLE[s.status] } : s
    );
    await db.storyArcs.update(arc.id, { scenes: nextScenes });
  };

  const handleDeleteScene = async (arc: StoryArc, sceneId: string) => {
    const nextScenes = arc.scenes.filter((s) => s.id !== sceneId);
    await db.storyArcs.update(arc.id, { scenes: nextScenes });
    notify('Kohtaus poistettu.');
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-amber-300 uppercase tracking-wider flex items-center gap-2">
          <BookOpen className="w-4 h-4" />
          Tarinankaaret ({storyArcs.length})
        </h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setRecapOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-emerald-300 flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Edellisessä jaksossa
          </button>
          <button
            onClick={openNewArc}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Uusi kaari
          </button>
        </div>
      </div>

      {storyArcs.length === 0 ? (
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-2">
          <p className="text-sm text-slate-300">Ei vielä tarinankaaria tässä kampanjassa.</p>
          <button
            onClick={openNewArc}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-300"
          >
            Luo ensimmäinen pääjuoni
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {storyArcs.map((arc) => (
            <div
              key={arc.id}
              className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-base text-amber-100">{arc.title}</h4>
                  <p className="text-xs text-slate-400">
                    {arc.kind} • {arc.scenes.length} kohtausta
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openNewScene(arc.id)}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 flex items-center gap-1"
                    title="Lisää kohtaus"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Kohtaus
                  </button>
                  <button
                    onClick={() => openEditArc(arc)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="Muokkaa kaarta"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteArc(arc.id)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                    title="Poista kaari"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {arc.scenes.length === 0 ? (
                <p className="text-xs text-slate-500 italic">
                  Lisää ensimmäinen kohtaus yläreunan napista.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {arc.scenes.map((scene, idx) => (
                    <div
                      key={scene.id}
                      className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <p className="font-semibold text-sm text-slate-100">{scene.title}</p>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${STAGE_STYLES[scene.stage]}`}
                            >
                              {scene.stage}
                            </span>
                          </div>
                          {scene.dramaticQuestion && (
                            <p className="text-xs text-slate-300">
                              <strong className="text-amber-300/90">Kysymys:</strong>{' '}
                              {scene.dramaticQuestion}
                            </p>
                          )}
                          {scene.stakes && (
                            <p className="text-xs text-slate-400">
                              <strong className="text-slate-300">Panos:</strong> {scene.stakes}
                            </p>
                          )}
                        </div>

                        <button
                          onClick={() => handleCycleSceneStatus(arc, scene.id)}
                          className={`text-[11px] px-2.5 py-1 rounded-full font-medium transition ${STATUS_STYLES[scene.status]}`}
                          title="Napauta vaihtaaksesi tilaa"
                        >
                          {scene.status}
                        </button>
                      </div>

                      {scene.consequences && (
                        <p className="text-[11px] text-emerald-300/85 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2">
                          <strong>Seuraukset:</strong> {scene.consequences}
                        </p>
                      )}

                      <div className="flex items-center gap-1.5 pt-1">
                        {scene.readAloud && (
                          <button
                            onClick={() => setReadAloudScene(scene)}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            Ääneenluettava studio
                          </button>
                        )}
                        <button
                          onClick={() => openEditScene(arc.id, scene)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                          title="Muokkaa kohtausta"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteScene(arc, scene.id)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                          title="Poista kohtaus"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modaali: Tarinankaari */}
      {arcModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveArc}
            className="w-full sm:max-w-md bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingArcId ? 'Muokkaa tarinankaarta' : 'Uusi tarinankaari'}
              </h3>
              <button
                type="button"
                onClick={() => setArcModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={arcForm.title}
              onChange={(e) => setArcForm({ ...arcForm, title: e.target.value })}
              placeholder="Tarinankaaren nimi *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <select
              value={arcForm.kind}
              onChange={(e) =>
                setArcForm({ ...arcForm, kind: e.target.value as StoryArc['kind'] })
              }
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            >
              <option value="Pääjuoni">Pääjuoni</option>
              <option value="Sivujuoni">Sivujuoni</option>
              <option value="Hahmokaari">Hahmokaari</option>
            </select>
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Tallenna
              </button>
              <button
                type="button"
                onClick={() => setArcModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modaali: Kohtaus */}
      {sceneModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveScene}
            className="w-full sm:max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-amber-300">
                {editingSceneId ? 'Muokkaa kohtausta' : 'Uusi kohtaus'}
              </h3>
              <button
                type="button"
                onClick={() => setSceneModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={sceneForm.title}
              onChange={(e) => setSceneForm({ ...sceneForm, title: e.target.value })}
              placeholder="Kohtauksen otsikko *"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={sceneForm.stage}
                onChange={(e) =>
                  setSceneForm({ ...sceneForm, stage: e.target.value as StoryScene['stage'] })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="Alku">Alku</option>
                <option value="Käänne">Käänne</option>
                <option value="Huipennus">Huipennus</option>
                <option value="Ratkaisu">Ratkaisu</option>
              </select>
              <select
                value={sceneForm.status}
                onChange={(e) =>
                  setSceneForm({ ...sceneForm, status: e.target.value as StoryScene['status'] })
                }
                className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
              >
                <option value="Suunniteltu">Suunniteltu</option>
                <option value="Käynnissä">Käynnissä</option>
                <option value="Pelattu">Pelattu</option>
              </select>
            </div>
            <input
              value={sceneForm.dramaticQuestion}
              onChange={(e) => setSceneForm({ ...sceneForm, dramaticQuestion: e.target.value })}
              placeholder="Dramaattinen kysymys (mitä ratkaistaan?)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <input
              value={sceneForm.stakes}
              onChange={(e) => setSceneForm({ ...sceneForm, stakes: e.target.value })}
              placeholder="Panos (mitä tapahtuu jos epäonnistuu?)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <textarea
              rows={3}
              value={sceneForm.readAloud}
              onChange={(e) => setSceneForm({ ...sceneForm, readAloud: e.target.value })}
              placeholder="Ääneenluettava kuvaus pelaajille..."
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            />
            <textarea
              rows={2}
              value={sceneForm.consequences}
              onChange={(e) => setSceneForm({ ...sceneForm, consequences: e.target.value })}
              placeholder="Seuraukset ja palkkiot (GM)"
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
                onClick={() => setSceneModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-sm"
              >
                Peruuta
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ääneenluettava kohtausstudio */}
      {readAloudScene && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-4 sm:p-8"
          onClick={closeReadAloud}
        >
          <div
            className="max-w-2xl w-full bg-slate-900 border border-amber-500/40 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-amber-400">
                  Ääneenluettava kohtaus • {readAloudScene.stage}
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-amber-100 mt-1">
                  {readAloudScene.title}
                </h3>
              </div>
              <button
                onClick={closeReadAloud}
                className="p-2 rounded-xl bg-slate-800 text-slate-300"
                aria-label="Sulje"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p
              className={`text-slate-100 leading-relaxed whitespace-pre-line font-serif ${
                largeText ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
              }`}
            >
              {readAloudScene.readAloud}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() =>
                  isSpeaking
                    ? stopSpeaking()
                    : handleSpeak(readAloudScene.readAloud || readAloudScene.title)
                }
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5"
              >
                {isSpeaking ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    Pysäytä luku
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Lue ääneen
                  </>
                )}
              </button>
              <button
                onClick={() => setLargeText((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                {largeText ? 'Normaali teksti' : 'Iso teksti'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edellisessä jaksossa -koostegeneraattori */}
      {recapOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setRecapOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg bg-slate-900 border border-emerald-500/40 rounded-t-3xl sm:rounded-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-emerald-400">
                  Koostegeneraattori
                </p>
                <h3 className="text-lg font-bold text-amber-100">Edellisessä jaksossa…</h3>
              </div>
              <button
                onClick={() => setRecapOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-200 leading-relaxed bg-slate-800/70 border border-slate-700 rounded-xl p-4">
              {recapText}
            </pre>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleCopyRecap}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-1.5"
              >
                {copiedRecap ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedRecap ? 'Kopioitu!' : 'Kopioi kooste'}
              </button>
              <button
                onClick={() => (isSpeaking ? stopSpeaking() : handleSpeak(recapText))}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium text-sm flex items-center gap-1.5"
              >
                {isSpeaking ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                Lue
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}