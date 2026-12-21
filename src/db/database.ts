import Dexie, { type Table } from 'dexie';
import type {
  Campaign,
  CampaignExportBundle,
  DiceRollRecord,
  Entity,
  Faction,
  ProgressClock,
  Quest,
  Relationship,
  SessionLog,
  StoryArc,
  TimelineEvent,
} from '../types/campaign';

export class TarinaSeppaDB extends Dexie {
  campaigns!: Table<Campaign, string>;
  entities!: Table<Entity, string>;
  factions!: Table<Faction, string>;
  relationships!: Table<Relationship, string>;
  clocks!: Table<ProgressClock, string>;
  timeline!: Table<TimelineEvent, string>;
  quests!: Table<Quest, string>;
  storyArcs!: Table<StoryArc, string>;
  sessions!: Table<SessionLog, string>;
  diceRolls!: Table<DiceRollRecord, string>;

  constructor() {
    super('TarinaSeppaDB');

    // Versio 1: indeksit nopeita hakuja varten (campaignId on pääsuodatin kaikissa)
    this.version(1).stores({
      campaigns: 'id, system, ageRating, updatedAt',
      entities: 'id, campaignId, type, factionId, pinned, *tags, updatedAt',
      factions: 'id, campaignId, kind, reputation',
      relationships: 'id, campaignId, sourceId, targetId, kind',
      clocks: 'id, campaignId, kind',
      timeline: 'id, campaignId, day, kind',
      quests: 'id, campaignId, status',
      storyArcs: 'id, campaignId, kind',
      sessions: 'id, campaignId, number, createdAt',
      diceRolls: 'id, campaignId, timestamp',
    });
  }
}

export const db = new TarinaSeppaDB();

/**
 * Poistaa kampanjan ja kaiken siihen liittyvän datan yhdessä transaktiossa.
 */
export async function deleteCampaignCascade(campaignId: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.campaigns,
      db.entities,
      db.factions,
      db.relationships,
      db.clocks,
      db.timeline,
      db.quests,
      db.storyArcs,
      db.sessions,
      db.diceRolls,
    ],
    async () => {
      await Promise.all([
        db.campaigns.delete(campaignId),
        db.entities.where('campaignId').equals(campaignId).delete(),
        db.factions.where('campaignId').equals(campaignId).delete(),
        db.relationships.where('campaignId').equals(campaignId).delete(),
        db.clocks.where('campaignId').equals(campaignId).delete(),
        db.timeline.where('campaignId').equals(campaignId).delete(),
        db.quests.where('campaignId').equals(campaignId).delete(),
        db.storyArcs.where('campaignId').equals(campaignId).delete(),
        db.sessions.where('campaignId').equals(campaignId).delete(),
        db.diceRolls.where('campaignId').equals(campaignId).delete(),
      ]);
    }
  );
}

/**
 * Vie yhden kampanjan täydellisenä JSON-varmuuskopiona.
 */
export async function exportCampaignBundle(campaignId: string): Promise<CampaignExportBundle> {
  const campaign = await db.campaigns.get(campaignId);
  if (!campaign) {
    throw new Error(`Kampanjaa ID:llä ${campaignId} ei löytynyt.`);
  }

  const [entities, factions, relationships, clocks, timeline, quests, storyArcs, sessions] =
    await Promise.all([
      db.entities.where('campaignId').equals(campaignId).toArray(),
      db.factions.where('campaignId').equals(campaignId).toArray(),
      db.relationships.where('campaignId').equals(campaignId).toArray(),
      db.clocks.where('campaignId').equals(campaignId).toArray(),
      db.timeline.where('campaignId').equals(campaignId).toArray(),
      db.quests.where('campaignId').equals(campaignId).toArray(),
      db.storyArcs.where('campaignId').equals(campaignId).toArray(),
      db.sessions.where('campaignId').equals(campaignId).toArray(),
    ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    campaign,
    entities,
    factions,
    relationships,
    clocks,
    timeline,
    quests,
    storyArcs,
    sessions,
  };
}

/**
 * Tuo kampanjan JSON-varmuuskopiosta. Ylikirjoittaa saman ID:n tietueet turvallisesti.
 */
export async function importCampaignBundle(bundle: CampaignExportBundle): Promise<string> {
  const { campaign } = bundle;
  const now = Date.now();

  await db.transaction(
    'rw',
    [
      db.campaigns,
      db.entities,
      db.factions,
      db.relationships,
      db.clocks,
      db.timeline,
      db.quests,
      db.storyArcs,
      db.sessions,
    ],
    async () => {
      await db.campaigns.put({ ...campaign, updatedAt: now });
      if (bundle.entities?.length) await db.entities.bulkPut(bundle.entities);
      if (bundle.factions?.length) await db.factions.bulkPut(bundle.factions);
      if (bundle.relationships?.length) await db.relationships.bulkPut(bundle.relationships);
      if (bundle.clocks?.length) await db.clocks.bulkPut(bundle.clocks);
      if (bundle.timeline?.length) await db.timeline.bulkPut(bundle.timeline);
      if (bundle.quests?.length) await db.quests.bulkPut(bundle.quests);
      if (bundle.storyArcs?.length) await db.storyArcs.bulkPut(bundle.storyArcs);
      if (bundle.sessions?.length) await db.sessions.bulkPut(bundle.sessions);
    }
  );

  return campaign.id;
}