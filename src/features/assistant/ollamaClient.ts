import type { Campaign, EntityType, Faction } from '../../types/campaign';
import {
  generateOfflineEntity,
  type GeneratedEntityDraft,
} from './offlineTables';

export interface GenerateOptions {
  type: EntityType;
  campaign: Campaign;
  factions: Faction[];
  promptHint?: string;
  useOllama?: boolean;
  ollamaUrl?: string;
  model?: string;
}

export interface GenerateResult {
  source: 'ollama' | 'offline';
  draft: GeneratedEntityDraft;
  notice?: string;
}

const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
const DEFAULT_MODEL = 'llama3.2';

function buildFinnishPrompt(
  type: EntityType,
  campaign: Campaign,
  factions: Faction[],
  promptHint?: string
): string {
  const factionNames = factions.map((f) => f.name).join(', ') || 'Ei määritelty';
  const systemName = campaign.system === 'daggerheart' ? 'Daggerheart' : 'D&D 5e';
  const familyRule =
    campaign.familyMode || campaign.ageRating === 'S'
      ? 'TÄRKEÄ: Kampanja on noin 7-vuotiaille perheystävällinen (S-ikäraja). Ei pelottavia, raakoja tai väkivaltaisia elementtejä. Suosi auttamista, huumoria ja lempeitä arvoituksia.'
      : `Noudata ikärajaa ${campaign.ageRating}.`;

  return [
    'Olet suomenkielinen TTRPG-pelinjohtajan apuri. Vastaa AINOASTAAN validina JSON-objektina ilman markdown-koodiaitoja.',
    `Kampanja: "${campaign.name}" (${systemName}, teema: ${campaign.theme}).`,
    `Ryhmät/faktiot: ${factionNames}.`,
    familyRule,
    `Luo tyyppi: "${type}".`,
    promptHint ? `Käyttäjän lisätoive: ${promptHint}` : '',
    'JSON-kentät: { "name": string, "subtitle": string, "description": string, "firstImpression": string, "gmSecret": string, "motivation": string, "weakness": string }',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function generateEntitySmart(
  options: GenerateOptions
): Promise<GenerateResult> {
  const {
    type,
    campaign,
    factions,
    promptHint,
    useOllama = false,
    ollamaUrl = DEFAULT_OLLAMA_URL,
    model = DEFAULT_MODEL,
  } = options;

  if (!useOllama) {
    return {
      source: 'offline',
      draft: generateOfflineEntity(type, campaign.system, campaign.ageRating, campaign.familyMode),
    };
  }

  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);

    const response = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        prompt: buildFinnishPrompt(type, campaign, factions, promptHint),
        format: 'json',
        stream: false,
      }),
    });

    window.clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as { response?: string };
    const parsed = JSON.parse(data.response || '{}') as Partial<GeneratedEntityDraft>;

    if (!parsed.name || !parsed.description) {
      throw new Error('Puutteellinen JSON-vastaus');
    }

    return {
      source: 'ollama',
      draft: {
        type,
        name: parsed.name,
        subtitle:
          parsed.subtitle ||
          `${campaign.system === 'daggerheart' ? 'Daggerheart' : 'D&D 5e'} • ${campaign.ageRating}`,
        description: parsed.description,
        firstImpression: parsed.firstImpression || parsed.description,
        gmSecret: parsed.gmSecret || '',
        motivation: parsed.motivation || '',
        weakness: parsed.weakness || '',
        tags: [campaign.ageRating, campaign.system, type, 'ollama'],
      },
    };
  } catch {
    return {
      source: 'offline',
      draft: generateOfflineEntity(type, campaign.system, campaign.ageRating, campaign.familyMode),
      notice: 'Ollamaan ei saatu yhteyttä – käytettiin offline-taulukoita.',
    };
  }
}