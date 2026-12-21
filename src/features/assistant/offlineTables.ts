import type {
  AgeRating,
  Entity,
  EntityType,
  GameSystem,
  NpcDialogue,
} from '../../types/campaign';

export type GeneratedEntityDraft = Omit<
  Entity,
  'id' | 'campaignId' | 'createdAt' | 'updatedAt'
>;

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

const NAMES_FAMILY = [
  'Kettu-Kalle',
  'Orava-Oona',
  'Mäyrä-Mikko',
  'Pihla-Peukaloinen',
  'Sammaleinen-Saku',
  'Varpu-Valo',
  'Tähti-Tauno',
  'Kaste-Kaisa',
];

const NAMES_ADULT = [
  'Aarni Korpela',
  'Mirela Kaski',
  'Torsten Alasin',
  'Selma Routa',
  'Valdemar Hämärä',
  'Ilona Kivikallio',
  'Eero Myrsky',
  'Kaisa Varjo',
];

const PLACE_PREFIXES_FAMILY = [
  'Kultakäpyjen',
  'Samettisammalen',
  'Naavaisten puiden',
  'Auringonsäteen',
  'Pöllönpesän',
  'Marjamäen',
];

const PLACE_PREFIXES_ADULT = [
  'Rautakruunun',
  'Särkyneen majakan',
  'Usvaharjun',
  'Kirotun suon',
  'Vanhan kellotornin',
  'Tuhkalaakson',
];

const PLACE_KINDS = ['aukio', 'krouvi', 'silta', 'kirjasto', 'kaivos', 'torninraunio', 'satama'];

const ITEM_NAMES_FAMILY = [
  'Lämmin tähtilyhty',
  'Säihkyvä kompassi',
  'Ikuisesti lämmin kaakaotermos',
  'Laulava käpy',
  'Hymyilevä taskukello',
];

const ITEM_NAMES_ADULT = [
  'Halkeillut astraalilyhty',
  'Mustan hopean sinetti',
  'Kuiskiva merikortti',
  'Kylmä liekki -tikari',
  'Muistojen amuletti',
];

const HOOKS_FAMILY = [
  'Kylän leivonnaisten tähtisokeri on kadonnut – johtolangat vievät laulavalle purolle.',
  'Ujo metsäneläin pyytää apua kadonneen yövalonsa etsimisessä ennen auringonlaskua.',
  'Sillan alla asuva pieni pöllö lupaa näyttää oikopolun, jos ryhmä ratkaisee yhden arvoituksen.',
  'Oravien postisäkki putosi korkealle oksalle ja siellä on tärkeä kutsu talvijuhlaan.',
];

const HOOKS_ADULT = [
  'Rajakylän kaivoksesta kuuluu öisin tasaista koputusta, vaikka sisäänkäynti on muurattu umpeen.',
  'Tuntematon lähetti jättää pöytään sinetöidyn kirjeen, joka on päivätty kolme päivää tulevaisuuteen.',
  'Paikallinen kilta tarjoaa reilun palkkion kadonneesta kartasta – mutta kilpailijat ovat jo liikkeellä.',
  'Majakan valo vaihtaa väriä aina kun myrsky nousee, ja rantakylässä katoaa tavaroita selittämättä.',
];

const SPEECH_STYLES = [
  'Rauhallinen, harkitseva ja käyttää vanhoja sanontoja.',
  'Pirteä, nopea ja innostuu pienistä yksityiskohdista.',
  'Vähäsanainen, kuiva huumori ja suora katse.',
  'Lempeä ja kannustava, kysyy usein pelaajilta heidän mielipidettään.',
];

const VOICE_TIPS = [
  'Puhu hieman hitaammin ja jätä tauko ennen tärkeintä sanaa.',
  'Nosta äänensävyä hieman ja puhu hymyillen.',
  'Pidä ääni matalana ja rauhallisena kuin kuiskaten salaisuuden.',
  'Lisää puheeseen selkeä rytmi tai yksi toistuva täytesana.',
];

function buildDialogue(name: string, isFamily: boolean): NpcDialogue {
  if (isFamily) {
    return {
      speechStyle: pick(SPEECH_STYLES),
      voiceTip: pick(VOICE_TIPS),
      catchphrase: pick([
        'Yhdessä me keksimme tämän!',
        'Hei, katso mitä löysin!',
        'Ystävällisyys on paras taika.',
      ]),
      sampleLines: [
        `Hei! Nimeni on ${name}, ja tarvitsisin nokkelien ystävien apua.`,
        'Muistakaa katsoa tarkasti – joskus tärkein vihje on ihan nenän edessä.',
        'Otetaan pieni hengähdystauko ja mietitään yhdessä seuraava siirto.',
        'Kiitos kun autoitte! Olette todellisia sankareita.',
      ],
      subtext: 'Hahmo haluaa auttaa, mutta arvostaa sitä että pelaajat kuuntelevat ensin.',
    };
  }

  return {
    speechStyle: pick(SPEECH_STYLES),
    voiceTip: pick(VOICE_TIPS),
    catchphrase: pick([
      'Kaikella on hintansa.',
      'Älä luota ensimmäiseen tarinaan.',
      'Aikaa ei ole hukattavaksi.',
    ]),
    sampleLines: [
      `Olen ${name}. Jos etsitte vastauksia, olette joko rohkeita tai epäonnisia.`,
      'En kerro kaikkea ilmaiseksi, mutta voin näyttää suunnan.',
      'Joku muu kävi kysymässä samaa asiaa eilen illalla.',
      'Tehkää päätöksenne nopeasti – ennen kuin ovi sulkeutuu.',
    ],
    subtext: 'Hahmo tietää enemmän kuin kertoo ja punnitsee, voiko ryhmään luottaa.',
  };
}

export function generateOfflineEntity(
  type: EntityType,
  system: GameSystem,
  ageRating: AgeRating,
  familyMode = false
): GeneratedEntityDraft {
  const isFamily = familyMode || ageRating === 'S';
  const baseTags = [ageRating, system, type, 'offline'];

  if (type === 'npc') {
    const name = isFamily ? pick(NAMES_FAMILY) : pick(NAMES_ADULT);
    return {
      type,
      name,
      subtitle: isFamily ? 'Ystävällinen hahmo (7+ v.)' : `Avainhahmo • ${ageRating}`,
      description: isFamily
        ? `${name} on lämminsydäminen ja hieman höpsö hahmo, joka auttaa mielellään reiluja seikkailijoita.`
        : `${name} liikkuu varautuneesti ja tuntuu kantavan mukanaan ratkaisua kampanjan meneillään olevaan pulmaan.`,
      firstImpression: isFamily
        ? `${name} vilkuttaa teille iloisesti ja kohentaa huiviaan. Tuuli tuo mukanaan kanelin ja havujen tuoksun.`
        : `${name} vilkaisee teitä nopeasti sivusilmällä ja laskee äänensä ennen kuin sanoo mitään.`,
      gmSecret: isFamily
        ? `${name} on vahingossa piilottanut pienen vihjeen lempireppuunsa.`
        : `${name} suojelee toista henkilöä, jonka vuoksi hän ei paljasta koko totuutta.`,
      motivation: isFamily ? 'Saada kaikki mukaan yhteiseen juhlaan.' : 'Turvata oma etunsa tai läheistensä turvallisuus.',
      weakness: isFamily ? 'Innostuu liikaa ja unohtaa välillä mitä oli sanomassa.' : 'Ei halua pyytää apua edes tiukassa paikassa.',
      tags: baseTags,
      dialogue: buildDialogue(name, isFamily),
      dnd5e:
        system === 'dnd5e'
          ? {
              ac: isFamily ? 10 : 12,
              hp: isFamily ? 8 : 22,
              maxHp: isFamily ? 8 : 22,
              cr: isFamily ? '0' : '1/2',
              attitude: isFamily ? 'Ystävällinen' : 'Neutraali',
              roleOrClass: isFamily ? 'Apuri / Opas' : 'Tiedonantaja',
            }
          : undefined,
      daggerheart:
        system === 'daggerheart'
          ? {
              tier: 1,
              role: isFamily ? 'Ystävällinen opas' : 'Sosiaalinen / Avainhahmo',
              difficulty: isFamily ? 10 : 13,
              thresholds: { major: isFamily ? 4 : 6, severe: isFamily ? 8 : 11 },
              hp: 4,
              maxHp: 4,
              stress: 2,
              maxStress: 4,
            }
          : undefined,
    };
  }

  if (type === 'location') {
    const name = `${pick(isFamily ? PLACE_PREFIXES_FAMILY : PLACE_PREFIXES_ADULT)} ${pick(PLACE_KINDS)}`;
    return {
      type,
      name,
      subtitle: isFamily ? 'Tutkittava paikka (7+ v.)' : `Sijainti • ${ageRating}`,
      description: isFamily
        ? 'Viihtyisä ja värikäs paikka, josta löytyy pieni arvoitus tai hauska yksityiskohta.'
        : 'Tunnelmallinen sijainti, joka kätkee jälkiä aiemmista tapahtumista.',
      firstImpression: isFamily
        ? `Valo siivilöityy pehmeästi ja ilma tuoksuu tuoreelta metsältä. Jotain kiiltävää välkkyy aivan sivussa.`
        : `Äänet vaimenevat heti sisään astuessanne, ja katse osuu ensimmäisenä kuluneeseen yksityiskohtaan pöydällä.`,
      gmSecret: isFamily
        ? 'Kivien takana on pieni kätkö, joka aukeaa kohteliaalla naputuksella.'
        : 'Yksi seinä- tai lattialankku on irtonainen ja piilottaa merkinnän seuraavasta etapista.',
      tags: baseTags,
    };
  }

  if (type === 'item') {
    const name = pick(isFamily ? ITEM_NAMES_FAMILY : ITEM_NAMES_ADULT);
    return {
      type,
      name,
      subtitle: isFamily ? 'Hauska taikaesine (7+ v.)' : `Esine • ${ageRating}`,
      description: isFamily
        ? 'Auttaa seikkailijoita näkemään pimeässä, löytämään tien tai piristämään kaveria.'
        : 'Antaa kerran sessiossa pienen edun, mutta herättää samalla tarkkaavaisen huomion.',
      firstImpression: isFamily
        ? `${name} tuntuu kädessä lämpimältä ja soi hennosti kuin pieni tuulikello.`
        : `${name} on yllättävän painava kokoonsa nähden ja sen pinnassa näkyy heikko kaiverrus.`,
      gmSecret: isFamily
        ? 'Esine loistaa kirkkaammin, kun ryhmä tekee yhteistyötä.'
        : 'Esine reagoi voimakkaasti lähellä olevaan taikuuteen tai vanhaan valaan.',
      tags: baseTags,
    };
  }

  if (type === 'monster') {
    const name = isFamily ? 'Hämmästynyt Samettipeikko' : 'Usvan Varjelija';
    return {
      type,
      name,
      subtitle: isFamily ? 'Lempeä haaste (ratkaistavissa puhumalla)' : `Vastustaja • ${ageRating}`,
      description: isFamily
        ? 'Iso mutta kömpelö olento, joka oikeastaan vain hukkasi silmälasinsa ja pelästytti muita vahingossa.'
        : 'Sitkeä vastustaja, joka puolustaa aluettaan eikä luovuta helposti.',
      firstImpression: isFamily
        ? 'Koko maa tärähtää pienesti – mutta sitten kuuluu hassu aivastus.'
        : 'Varjot venyvät pidemmiksi, ja ilma viilenee muutaman asteen silmänräpäyksessä.',
      gmSecret: isFamily
        ? 'Kun ryhmä auttaa sitä tai kertoo vitsin, siitä tulee heti ystävä.'
        : 'Haavoittuvainen kirkkaalle valolle tai nopealle taktiselle harhautukselle.',
      tags: baseTags,
      dnd5e:
        system === 'dnd5e'
          ? { ac: isFamily ? 11 : 14, hp: isFamily ? 18 : 42, maxHp: isFamily ? 18 : 42, cr: isFamily ? '1/4' : '2' }
          : undefined,
      daggerheart:
        system === 'daggerheart'
          ? { tier: 1, role: 'Bruiser / Puolustaja', difficulty: isFamily ? 11 : 14, thresholds: { major: 7, severe: 13 }, hp: 5, maxHp: 5, stress: 3, maxStress: 3 }
          : undefined,
    };
  }

  const hookText = pick(isFamily ? HOOKS_FAMILY : HOOKS_ADULT);
  return {
    type: 'hook',
    name: isFamily ? 'Uusi seikkailukoukku' : 'Juonenkäänne & koukku',
    subtitle: isFamily ? '7+ v. idea' : `${system === 'daggerheart' ? 'Daggerheart' : 'D&D 5e'} • ${ageRating}`,
    description: hookText,
    firstImpression: hookText,
    gmSecret: isFamily
      ? 'Palkintona voi olla uusi ystävä, merkki tai juhlallinen herkku.'
      : 'Yhdistä tämä suoraan johonkin aktiivisen kampanjan faktiosta tai kellosta.',
    tags: baseTags,
  };
}