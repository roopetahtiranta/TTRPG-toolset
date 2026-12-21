export type GameSystem = 'dnd5e' | 'daggerheart';
export type AgeRating = 'S' | 'K12' | 'K16' | 'K18';
export type EntityType = 'npc' | 'location' | 'item' | 'hook' | 'monster';

export interface Dnd5eStats {
  cr?: string;
  ac?: number;
  hp?: number;
  maxHp?: number;
  roleOrClass?: string;
  alignment?: string;
  attitude?: 'Ystävällinen' | 'Neutraali' | 'Varautunut' | 'Vihamielinen';
  conditions?: string[];
}

export interface DaggerheartStats {
  tier?: 1 | 2 | 3 | 4;
  role?: string;
  difficulty?: number;
  thresholds?: { major: number; severe: number };
  hp?: number;
  maxHp?: number;
  stress?: number;
  maxStress?: number;
  hopeToken?: number;
  fearToken?: number;
}

export interface NpcDialogue {
  speechStyle: string;
  voiceTip: string;
  catchphrase: string;
  sampleLines: string[];
  subtext: string;
}

export interface Entity {
  id: string;
  campaignId: string;
  type: EntityType;
  name: string;
  subtitle?: string;
  description: string;
  firstImpression?: string; // Ääneenluettava kuvaus pelaajille
  gmSecret?: string;        // Piilotettu pelaajanäkymästä
  motivation?: string;
  weakness?: string;
  factionId?: string;
  pinned?: boolean;
  tags: string[];
  imageUrl?: string;        // Tuki lokaaleille kuville (data URL / blob URL)
  dnd5e?: Dnd5eStats;
  daggerheart?: DaggerheartStats;
  dialogue?: NpcDialogue;
  createdAt: number;
  updatedAt: number;
}

export interface Faction {
  id: string;
  campaignId: string;
  name: string;
  kind: 'Pelaajaryhmä' | 'Kilta' | 'Vihollisryhmä' | 'Yhteisö' | 'Muu';
  reputation: number; // -5 ... +5
  description: string;
  goal?: string;
  color?: string;
}

export interface Relationship {
  id: string;
  campaignId: string;
  sourceId: string; // Entity tai Faction ID
  targetId: string;
  kind: 'Liittolainen' | 'Vihollinen' | 'Sijaitsee' | 'Omistaa' | 'Salaisuus';
  label?: string;
}

export interface ProgressClock {
  id: string;
  campaignId: string;
  title: string;
  segments: 4 | 6 | 8 | 12;
  filled: number;
  kind: 'Uhka' | 'Juoni' | 'Tavoite' | 'Aika';
}

export interface TimelineEvent {
  id: string;
  campaignId: string;
  day: number;
  title: string;
  description: string;
  kind: 'Historia' | 'Sessio' | 'Juonikäänne' | 'Määräaika';
}

export interface QuestObjective {
  id: string;
  text: string;
  done: boolean;
}

export interface Quest {
  id: string;
  campaignId: string;
  title: string;
  status: 'Aktiivinen' | 'Valmis' | 'Epäonnistui' | 'Odottaa';
  summary: string;
  reward?: string;
  objectives: QuestObjective[];
  linkedEntityIds: string[];
}

export interface StoryScene {
  id: string;
  title: string;
  stage: 'Alku' | 'Käänne' | 'Huipennus' | 'Ratkaisu';
  status: 'Suunniteltu' | 'Käynnissä' | 'Pelattu';
  dramaticQuestion: string;
  stakes: string;
  readAloud?: string;
  consequences?: string;
}

export interface StoryArc {
  id: string;
  campaignId: string;
  title: string;
  kind: 'Pääjuoni' | 'Sivujuoni' | 'Hahmokaari';
  scenes: StoryScene[];
}

export interface SessionLog {
  id: string;
  campaignId: string;
  number: number;
  title: string;
  inGameDay?: number;
  summary: string;
  nextTimeNotes: string;
  createdAt: number;
}

export interface HexTile {
  key: string; // esim. "2,3"
  q: number;
  r: number;
  terrain: 'Metsä' | 'Vuori' | 'Pelto' | 'Vesi' | 'Kaupunki' | 'Suo' | 'Aavikko' | 'Luola';
  revealed: boolean;
  label?: string;
  gmNotes?: string;
  linkedEntityId?: string;
}

export interface Combatant {
  id: string;
  name: string;
  isPlayer: boolean;
  initiative?: number;
  hp: number;
  maxHp: number;
  acOrDifficulty?: number;
  stress?: number;
  maxStress?: number;
  conditions: string[];
  linkedEntityId?: string;
}

export interface PartyInventory {
  gp: number;
  sp: number;
  cp: number;
  items: { id: string; name: string; qty: number; note?: string }[];
}

export interface DiceRollRecord {
  id: string;
  campaignId: string;
  expression: string;
  total: number;
  detail: string;
  duality?: 'Hope' | 'Fear' | 'Crit';
  timestamp: number;
}

export interface Campaign {
  id: string;
  name: string;
  system: GameSystem;
  ageRating: AgeRating;
  theme: string;
  description: string;
  currentDay: number;
  hopePool: number; // Daggerheart
  fearPool: number; // Daggerheart
  familyMode?: boolean; // 7+ perheystävällinen tila
  combatants: Combatant[];
  round: number;
  hexMap: HexTile[];
  inventory: PartyInventory;
  createdAt: number;
  updatedAt: number;
}

export interface CampaignExportBundle {
  version: number;
  exportedAt: string;
  campaign: Campaign;
  entities: Entity[];
  factions: Faction[];
  relationships: Relationship[];
  clocks: ProgressClock[];
  timeline: TimelineEvent[];
  quests: Quest[];
  storyArcs: StoryArc[];
  sessions: SessionLog[];
}