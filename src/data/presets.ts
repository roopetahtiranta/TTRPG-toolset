import { db } from '../db/database';
import type {
  Campaign,
  Entity,
  Faction,
  HexTile,
  ProgressClock,
  Quest,
  Relationship,
  SessionLog,
  StoryArc,
  TimelineEvent,
} from '../types/campaign';

export interface CampaignPreset {
  id: string;
  label: string;
  summary: string;
  campaign: Omit<Campaign, 'id' | 'createdAt' | 'updatedAt'>;
  factions: (Omit<Faction, 'id' | 'campaignId'> & { key: string })[];
  entities: (Omit<Entity, 'id' | 'campaignId' | 'factionId' | 'createdAt' | 'updatedAt'> & {
    key: string;
    factionKey?: string;
  })[];
  relationships: {
    sourceKey: string;
    targetKey: string;
    kind: Relationship['kind'];
    label?: string;
  }[];
  clocks: Omit<ProgressClock, 'id' | 'campaignId'>[];
  timeline: Omit<TimelineEvent, 'id' | 'campaignId'>[];
  quests: (Omit<Quest, 'id' | 'campaignId' | 'linkedEntityIds'> & {
    linkedEntityKeys?: string[];
  })[];
  storyArcs: Omit<StoryArc, 'id' | 'campaignId'>[];
  sessions: Omit<SessionLog, 'id' | 'campaignId' | 'createdAt'>[];
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function createStarterHexMap(): HexTile[] {
  const tiles: HexTile[] = [];
  const terrainMap: Record<string, { terrain: HexTile['terrain']; label?: string; revealed?: boolean }> = {
    '1,1': { terrain: 'Kaupunki', label: 'Samettilaakso', revealed: true },
    '2,1': { terrain: 'Metsä', label: 'Lyhtypuun aukio', revealed: true },
    '3,1': { terrain: 'Metsä', label: 'Nokkelien Oravien oksisto', revealed: true },
    '2,2': { terrain: 'Vesi', label: 'Naavainen silta', revealed: true },
    '3,2': { terrain: 'Pelto', label: 'Kultapellot', revealed: false },
    '4,2': { terrain: 'Metsä', label: 'Hämyniemi', revealed: false },
    '1,2': { terrain: 'Vuori', label: 'Usvakalliot', revealed: false },
  };

  for (let r = 0; r < 5; r++) {
    for (let q = 0; q < 6; q++) {
      const key = `${q},${r}`;
      const preset = terrainMap[key];
      tiles.push({
        key,
        q,
        r,
        terrain: preset?.terrain ?? (q + r > 6 ? 'Vuori' : 'Metsä'),
        revealed: preset?.revealed ?? false,
        label: preset?.label,
        gmNotes: key === '2,2' ? 'Pieni arvoitus sillan suojelijalle ennen ylitystä.' : '',
      });
    }
  }
  return tiles;
}

export const CAMPAIGN_PRESETS: CampaignPreset[] = [
  // =========================================================================
  // 1. OLETUSKAMPANJA: Kultakäpyjen kadonnut lyhty (7+ v., S, perheystävällinen)
  // =========================================================================
  {
    id: 'preset_kultakapy',
    label: 'Kultakäpyjen kadonnut lyhty (7+ v.)',
    summary: 'Lämmin, peloton ja nokkeluuteen perustuva metsäseikkailu perheille ja uusille pelaajille.',
    campaign: {
      name: 'Kultakäpyjen kadonnut lyhty',
      system: 'dnd5e',
      ageRating: 'S',
      familyMode: true,
      theme: 'Satumetsä, auttaminen ja arvoitukset',
      description:
        'Samettilaakson talvijuhla lähestyy, mutta Lyhtypuun lämpimät Kultakävyt ovat kadonneet! Tassupartion tehtävänä on ratkaista lempeitä arvoituksia, auttaa metsän asukkaita ja tuoda valo takaisin ennen illan hämärtymistä.',
      currentDay: 1,
      hopePool: 2,
      fearPool: 0,
      round: 1,
      hexMap: createStarterHexMap(),
      inventory: {
        gp: 15,
        sp: 20,
        cp: 30,
        items: [
          { id: 'inv_1', name: 'Lämmin kaakaotermos', qty: 1, note: 'Antaa hyvän mielen ja +1 rohkeuteen!' },
          { id: 'inv_2', name: 'Kultalankakerä', qty: 1, note: 'Hohtaa heikosti pimeässä' },
          { id: 'inv_3', name: 'Siili-Sohvin mustikkapiirakka', qty: 3, note: 'Palauttaa voimia' },
        ],
      },
      combatants: [
        {
          id: 'comb_p1',
          name: 'Tassupartio (Pelaaja 1)',
          isPlayer: true,
          initiative: 15,
          hp: 16,
          maxHp: 16,
          acOrDifficulty: 13,
          conditions: [],
        },
        {
          id: 'comb_p2',
          name: 'Tassupartio (Pelaaja 2)',
          isPlayer: true,
          initiative: 12,
          hp: 14,
          maxHp: 14,
          acOrDifficulty: 12,
          conditions: [],
        },
      ],
    },
    factions: [
      {
        key: 'fac_tassu',
        name: 'Tassupartio',
        kind: 'Pelaajaryhmä',
        reputation: 3,
        description: 'Rohkeita ja ystävällisiä pikku seikkailijoita, jotka pitävät huolta Samettilaakson asukkaista.',
        goal: 'Löytää kadonneet Kultakävyt ennen talvijuhlan alkua.',
        color: '#f59e0b',
      },
      {
        key: 'fac_sametti',
        name: 'Samettilaakson metsäläiset',
        kind: 'Yhteisö',
        reputation: 2,
        description: 'Laakson ystävälliset siilit, pöllöt, jänikset ja mäyrät, jotka valmistelevat vuoden suurinta juhlaa.',
        goal: 'Saada Lyhtypuu loistamaan juhlaillaksi.',
        color: '#10b981',
      },
      {
        key: 'fac_oravat',
        name: 'Nokkelat Oravat',
        kind: 'Kilta',
        reputation: 1,
        description: 'Nopealiikkeisiä puunlatvojen viestinviejiä ja aarteiden etsijöitä.',
        goal: 'Kerätä ja vaihtaa kiiltäviä käpyjä ja pähkinöitä.',
        color: '#f97316',
      },
      {
        key: 'fac_hamyhiiret',
        name: 'Hämmästyneet Hämyhiiret',
        kind: 'Muu',
        reputation: 0,
        description: 'Ujoja pikku hiiriä Hämyniemestä. He lainasivat Kultakäpyjä, koska luulivat niiden olevan vain tavallisia yövaloja!',
        goal: 'Pitää yöllä pimeässä turvallinen ja lämmin olo.',
        color: '#8b5cf6',
      },
    ],
    entities: [
      {
        key: 'ent_oiva',
        type: 'npc',
        name: 'Pöllö-Oiva',
        subtitle: 'Lyhtypuun viisas vartija',
        factionKey: 'fac_sametti',
        pinned: true,
        description: 'Pehmeähöyheninen vanha pöllö, jolla on suuret messinkiset silmälasit ja taskukello.',
        firstImpression: 'Oiva räpyttelee silmiään okson päältä, kohentaa silmälasejaan ja kutsuu teidät lähemmäs lempeällä huhuilulla.',
        gmSecret: 'Oiva näki pienen häntän vilahtavan kohti Naavaista siltaa, muttei halua säikäyttää hiiriä.',
        motivation: 'Haluaa, että talvijuhla on lämmin ja iloinen kaikille metsän asukkaille.',
        weakness: 'Nukahtaa helposti, jos juttelee liian pitkään historiasta.',
        tags: ['7+', 'opas', 'viisas', 'pöllö'],
        dnd5e: {
          ac: 11,
          hp: 10,
          maxHp: 10,
          roleOrClass: 'Neuvonantaja',
          alignment: 'Hyvä',
          attitude: 'Ystävällinen',
        },
        dialogue: {
          speechStyle: 'Rauhallinen, lempeä ja hieman lorutteleva.',
          voiceTip: 'Puhu hieman hitaammin ja lisää väliin pieni ”huhuu”.',
          catchphrase: 'Huhuu, rohkea sydän näkee pimeässäkin!',
          sampleLines: [
            'Kultakävyt eivät katoa itsestään. Joku tarvitsi valoa ehkä vielä enemmän kuin me.',
            'Jos menette Naavaiselle sillalle, muistakaa laulaa hiljaa – sillan sammal tykkää sävelistä!',
            'Ottakaa lämmintä kaakaota mukaan. Hyvä olo auttaa miettimään nokkelammin.',
            'Kysykää ensin kauniisti, ennen kuin arvaatte!',
          ],
          subtext: 'Oiva uskoo, että ystävällisyys ratkaisee tämän pulman paremmin kuin kiire.',
        },
      },
      {
        key: 'ent_sohvi',
        type: 'npc',
        name: 'Siili-Sohvi',
        subtitle: 'Samettilaakson pääleipuri',
        factionKey: 'fac_sametti',
        pinned: false,
        description: 'Touhukas siili valkoisessa kokinhatussa, jonka esiliina tuoksuu aina kanelilta ja mustikalta.',
        firstImpression: 'Sohvi pyyhkii jauhoja nenänpäästään ja heiluttaa puukauhaa iloisesti.',
        gmSecret: 'Hän tarvitsee vielä kolme makeaa puolukkaa juhlapullien kuorrutteeseen.',
        motivation: 'Leipoa niin herkullisia pullia, että kukaan ei jää nälkäiseksi.',
        weakness: 'Hätääntyy hieman, jos keittiössä on kiire.',
        tags: ['7+', 'leipuri', 'ystävällinen'],
        dnd5e: {
          ac: 10,
          hp: 8,
          maxHp: 8,
          roleOrClass: 'Leipuri',
          attitude: 'Ystävällinen',
        },
        dialogue: {
          speechStyle: 'Pirteä, touhukas ja täynnä herkkusanoja.',
          voiceTip: 'Korkea, iloinen ja reipas puhetempo.',
          catchphrase: 'Yksi lämmin pulla pelastaa monta päivää!',
          sampleLines: [
            'Voi sentään, uuni on kuuma ja kuorrute puolivälissä!',
            'Maistakaapa tätä pikkupullaa – siinä on ripaus tähtisokeria!',
            'Jos näette Hämyhiiriä, sanokaa että kutsun heidätkin juhlapöytään.',
          ],
          subtext: 'Sohvi välittää jokaisesta laakson asukkaasta.',
        },
      },
      {
        key: 'ent_kipina',
        type: 'npc',
        name: 'Kettu-Kipinä',
        subtitle: 'Polkujen utelias vauhtihirmu',
        factionKey: 'fac_oravat',
        pinned: false,
        description: 'Nuori, hauska kettu sinisessä kaulaliinassa, joka tuntee jokaisen oikopolun.',
        firstImpression: 'Kipinä kurkistaa kannon takaa, heiluttaa häntäänsä ja virnistää ystävällisesti.',
        gmSecret: 'Kipinä lainasi yhden Kultakävyn tutkiakseen, hohtaako se myös päivällä.',
        motivation: 'Haluaisi olla osa jännittävää seikkailua ja auttaa muita.',
        weakness: 'Hieman kärsimätön, mutta pyytää heti anteeksi.',
        tags: ['7+', 'kettu', 'vihje'],
        dnd5e: {
          ac: 12,
          hp: 9,
          maxHp: 9,
          roleOrClass: 'Tiedustelija',
          attitude: 'Neutraali',
        },
      },
      {
        key: 'ent_lyhtypuu',
        type: 'location',
        name: 'Samettilaakson Lyhtypuu',
        subtitle: 'Kylän sydän ja juhlapaikka',
        factionKey: 'fac_sametti',
        pinned: true,
        description: 'Valtava, ikivanha hopeakoivu, jonka oksilla riippuu pieniä lasisia lyhtyjä ja Kultakäpyjä.',
        firstImpression: 'Puu kohoaa lämpimästi tuoksuvan aukion keskellä, mutta sen ylemmät oksat ovat tänään tavallista hämärämmät.',
        gmSecret: 'Puun juuresta lähtee heikko kultainen pölyvana suoraan kohti Naavaista siltaa.',
        tags: ['7+', 'paikka', 'aloitus'],
      },
      {
        key: 'ent_silta',
        type: 'location',
        name: 'Naavainen silta',
        subtitle: 'Laulava kivisilta puron yli',
        pinned: false,
        description: 'Pieni, sammalpeitteinen kivisilta, jonka yli kulkiessa puro kuulostaa soittavan ksylofonia.',
        firstImpression: 'Sillan kaiteilla kasvaa pehmeää vihreää sammalta, ja vedessä välkkyy pieniä kultaisia heijastuksia.',
        gmSecret: 'Sillan ylittäminen onnistuu helposti, jos sanoo kohteliaasti ”Kiitos, puro!” tai laulaa lyhyen pätkän.',
        tags: ['7+', 'arvoitus', 'paikka'],
      },
      {
        key: 'ent_kultakapy',
        type: 'item',
        name: 'Kultakäpy',
        subtitle: 'Lämmintä valoa hohtava taikaesine',
        pinned: true,
        description: 'Kämmeneen mahtuva käpy, joka hohtaa pehmeää hunajankeltaista valoa eikä koskaan kuumene liikaa.',
        firstImpression: 'Käpy tuntuu lämpimältä kuin auringonpaiste ja soi hennosti kuin tuulikello, kun sitä ravistaa.',
        gmSecret: 'Kun kaikki kolme käpyä ovat yhdessä, Lyhtypuu herää loistoonsa ja soittaa talvijuhlan sävelmän.',
        tags: ['7+', 'esine', 'tavoite'],
      },
    ],
    relationships: [
      { sourceKey: 'ent_oiva', targetKey: 'ent_lyhtypuu', kind: 'Sijaitsee', label: 'Vartioi puuta' },
      { sourceKey: 'ent_oiva', targetKey: 'ent_sohvi', kind: 'Liittolainen', label: 'Ystäviä' },
      { sourceKey: 'ent_kipina', targetKey: 'ent_kultakapy', kind: 'Salaisuus', label: 'Lainasi yhtä käpyä' },
      { sourceKey: 'ent_silta', targetKey: 'ent_lyhtypuu', kind: 'Sijaitsee', label: 'Polku johtaa sillalle' },
    ],
    clocks: [
      { title: 'Talvijuhlan alku', segments: 6, filled: 1, kind: 'Aika' },
      { title: 'Lyhtypuun valo', segments: 6, filled: 1, kind: 'Tavoite' },
    ],
    timeline: [
      {
        day: 1,
        title: 'Talvijuhlan aamu',
        description: 'Pöllö-Oiva huomaa, että kolme Kultakäpyä on poissa Lyhtypuun oksilta, ja kutsuu Tassupartion apuun.',
        kind: 'Sessio',
      },
    ],
    quests: [
      {
        title: 'Löydä kadonneet Kultakävyt',
        status: 'Aktiivinen',
        summary: 'Etsi kolme kadonnutta Kultakäpyä ja tuo ne takaisin Samettilaakson Lyhtypuuhun.',
        reward: 'Talvijuhlan sankari-pinssi & lämmintä kaakaota',
        linkedEntityKeys: ['ent_oiva', 'ent_kultakapy', 'ent_lyhtypuu'],
        objectives: [
          { id: 'q1_o1', text: 'Juttele Pöllö-Oivan kanssa Lyhtypuulla', done: false },
          { id: 'q1_o2', text: 'Tutki Naavaisen sillan arvoitus', done: false },
          { id: 'q1_o3', text: 'Sovi Hämyhiirten kanssa valon jakamisesta', done: false },
          { id: 'q1_o4', text: 'Palauta Kultakävyt juhlaan', done: false },
        ],
      },
      {
        title: 'Auta Siili-Sohvia leipomaan juhlapullia',
        status: 'Aktiivinen',
        summary: 'Kerää muutama makea puolukka tai auta keittiössä ennen juhlan alkua.',
        reward: 'Lämmin mustikkapiirakka koko ryhmälle',
        linkedEntityKeys: ['ent_sohvi'],
        objectives: [
          { id: 'q2_o1', text: 'Maista testipullaa ja kysy mitä puuttuu', done: false },
          { id: 'q2_o2', text: 'Vie marjakori Sohvin keittiöön', done: false },
        ],
      },
    ],
    storyArcs: [
      {
        title: 'Kultakäpyjen arvoitus',
        kind: 'Pääjuoni',
        scenes: [
          {
            id: 'sc_1',
            title: 'Himmeä Lyhtypuu',
            stage: 'Alku',
            status: 'Käynnissä',
            dramaticQuestion: 'Mistä ensimmäinen johtolanka löytyy?',
            stakes: 'Talvijuhlan valot saattavat myöhästyä.',
            readAloud:
              'Talvipäivän aurinko paistaa pehmeästi Samettilaaksoon. Keskellä aukiota seisoo suuri Lyhtypuu, mutta sen oksilta puuttuu kolme kultaisesti hohtavaa käpyä. Tuuli tuoksuu havulta ja kanelilta, ja Pöllö-Oiva heiluttaa teille siipeään.',
            consequences: 'Pelaajat löytävät heikon kultaisen pölyvanan ja saavat mukaansa kaakaotermoksen.',
          },
          {
            id: 'sc_2',
            title: 'Naavaisen sillan laulu',
            stage: 'Käänne',
            status: 'Suunniteltu',
            dramaticQuestion: 'Miten Tassupartio ylittää laulavan sillan ja auttaa Kettu-Kipinäistä?',
            stakes: 'Ystävällisyys ja nokkeluus auttavat löytämään tien Hämyniemeen.',
            readAloud:
              'Puro solisee iloisesti Naavaisen sillan alla. Jokainen vesipisara kuulostaa pieneltä kellolta. Sillan toisella puolella vilkkuu sininen kaulaliina – Kettu-Kipinä taitaa tietää jotain!',
            consequences: 'Pelaajat saavat yhden Kultakävyn ja oppivat, että Hämyhiiret pelkäävät pimeää.',
          },
          {
            id: 'sc_3',
            title: 'Hämyniemen lyhtykarnevaalit',
            stage: 'Huipennus',
            status: 'Suunniteltu',
            dramaticQuestion: 'Miten valo riittää sekä Samettilaaksoon että pienille Hämyhiirille?',
            stakes: 'Uusi ystävyys ja vuoden iloisin talvijuhla.',
            readAloud:
              'Suuren kannon kolosta pilkistää pehmeä kultainen hehku. Kaksi ujoa hiirtä pitää kiinni Kultakävyistä ja kurkistaa teitä suurilla, ystävällisillä silmillä.',
            consequences: 'Hämyhiiret kutsutaan mukaan juhlaan, ja kaikki tanssivat Lyhtypuun alla.',
          },
        ],
      },
    ],
    sessions: [
      {
        number: 0,
        title: 'Pieni sankarikokous',
        inGameDay: 1,
        summary: 'Jokainen pelaaja keksii hahmolleen yhden superhyvän taidon (esim. nopea juoksu, tarkka nenä tai hauska vitsi) ja lempeän nimen.',
        nextTimeNotes: 'Aloita suoraan Lyhtypuun alta Pöllö-Oivan huhuilulla.',
      },
    ],
  },

  // =========================================================================
  // 2. D&D 5e -PRESETTI: Rautakruunun kadonnut kaivos (K12)
  // =========================================================================
  {
    id: 'preset_rautakruunu',
    label: 'Rautakruunun kadonnut kaivos (D&D 5e, K12)',
    summary: 'Perinteinen seikkailu rajaseudun kaivoskylässä, kadonneita työmiehiä ja muinainen salaisuus.',
    campaign: {
      name: 'Rautakruunun kadonnut kaivos',
      system: 'dnd5e',
      ageRating: 'K12',
      familyMode: false,
      theme: 'Klassinen fantasia, tutkimusmatkailu ja salaisuudet',
      description: 'Pohjoisen rajakylän kaivoksesta katkesi yhteys kolme päivää sitten. Kylän vanhin palkkaa ryhmän selvittämään, mitä syvyyksissä tapahtui.',
      currentDay: 1,
      hopePool: 0,
      fearPool: 0,
      round: 1,
      hexMap: createStarterHexMap(),
      inventory: { gp: 50, sp: 30, cp: 0, items: [{ id: 'inv_r1', name: 'Köysi (15 m)', qty: 1 }, { id: 'inv_r2', name: 'Soihtu', qty: 4 }] },
      combatants: [],
    },
    factions: [
      { key: 'fac_seppakilta', name: 'Rautakruunun seppäkilta', kind: 'Kilta', reputation: 1, description: 'Pitävät kaivoksen ja kylän talouden pystyssä.', color: '#64748b' },
    ],
    entities: [
      {
        key: 'ent_torsten',
        type: 'npc',
        name: 'Torsten Alasin',
        subtitle: 'Kaivosmestari',
        factionKey: 'fac_seppakilta',
        pinned: true,
        description: 'Vankkarakenteinen kääpiö, jonka parta on täynnä nokitahroja.',
        firstImpression: 'Torsten lyö nyrkillään karttapöytään ja vilkaisee huolestuneena kohti kaivoksen suuaukkoa.',
        gmSecret: 'Hän tietää, että vanha salakäytävä alimmalle tasolle avattiin viime viikolla.',
        tags: ['kääpiö', 'kaivos', 'tehtävänantaja'],
        dnd5e: { ac: 14, hp: 28, maxHp: 28, cr: '1/2', roleOrClass: 'Kaivosmestari', attitude: 'Ystävällinen' },
      },
    ],
    relationships: [],
    clocks: [{ title: 'Kaivoksen sortuma', segments: 6, filled: 1, kind: 'Uhka' }],
    timeline: [{ day: 1, title: 'Saapuminen Rautakruunuun', description: 'Ryhmä saapuu rajakylään sateisena iltapäivänä.', kind: 'Sessio' }],
    quests: [
      {
        title: 'Selvitä kaivoksen hiljaisuus',
        status: 'Aktiivinen',
        summary: 'Mene alas ensimmäiselle tasolle ja tuo kadonneet työmiehet takaisin.',
        reward: '150 kultarahaa ja alennuksia sepän pajassa',
        linkedEntityKeys: ['ent_torsten'],
        objectives: [
          { id: 'rq1', text: 'Tapaa Torsten Alasin', done: false },
          { id: 'rq2', text: 'Tutki kaivoksen suuaukko', done: false },
        ],
      },
    ],
    storyArcs: [],
    sessions: [],
  },

  // =========================================================================
  // 3. DAGGERHEART-PRESETTI: Särkyneen Majakan Kuiskaus (K16)
  // =========================================================================
  {
    id: 'preset_majakka',
    label: 'Särkyneen Majakan Kuiskaus (Daggerheart, K16)',
    summary: 'Myrskyisen rannikon mysteeri, jossa Toivo ja Pelko ohjaavat jokaista ratkaisua.',
    campaign: {
      name: 'Särkyneen Majakan Kuiskaus',
      system: 'daggerheart',
      ageRating: 'K16',
      familyMode: false,
      theme: 'Rannikkomysteeri, sumu ja vanhat valat',
      description: 'Kun vanhan majakan valo sammui, mereltä alkoi kuulua tunnistamattomia kellojen ääniä. Jokainen saarelle jäänyt kantaa omaa salaisuuttaan.',
      currentDay: 1,
      hopePool: 2,
      fearPool: 1,
      round: 1,
      hexMap: createStarterHexMap(),
      inventory: { gp: 20, sp: 10, cp: 0, items: [{ id: 'inv_m1', name: 'Myrskylyhty', qty: 1 }] },
      combatants: [],
    },
    factions: [
      { key: 'fac_vartijat', name: 'Valonvartijat', kind: 'Yhteisö', reputation: 0, description: 'Rannikon perheitä, jotka ovat ylläpitäneet majakkaa sukupolvien ajan.', color: '#0ea5e9' },
    ],
    entities: [
      {
        key: 'ent_mirela',
        type: 'npc',
        name: 'Mirela Kaski',
        subtitle: 'Entinen majakanvartija',
        factionKey: 'fac_vartijat',
        pinned: true,
        description: 'Vähäsanainen nainen merisuolan haalistamassa sadetakissa.',
        firstImpression: 'Mirela katsoo horisonttiin eikä käänny, vaikka astutte hänen viereensä.',
        gmSecret: 'Hän sammutti majakan tarkoituksella estääkseen vieraan laivan rantautumisen.',
        tags: ['daggerheart', 'mysteeri', 'rannikko'],
        daggerheart: { tier: 1, role: 'Sosiaalinen / Avainhahmo', difficulty: 13, thresholds: { major: 6, severe: 11 }, hp: 4, maxHp: 4, stress: 2, maxStress: 4 },
      },
    ],
    relationships: [],
    clocks: [{ title: 'Myrsky saapuu', segments: 4, filled: 1, kind: 'Uhka' }],
    timeline: [{ day: 1, title: 'Majakka pimenee', description: 'Viimeinen liekki sammuu ilman näkyvää syytä.', kind: 'Juonikäänne' }],
    quests: [
      {
        title: 'Sytytä majakka uudelleen',
        status: 'Aktiivinen',
        summary: 'Selvitä miksi Mirela sammutti valon ja mitä sumussa odottaa.',
        linkedEntityKeys: ['ent_mirela'],
        objectives: [
          { id: 'mq1', text: 'Puhu Mirelan kanssa rannassa', done: false },
          { id: 'mq2', text: 'Tutki majakan ylin kerros', done: false },
        ],
      },
    ],
    storyArcs: [],
    sessions: [],
  },
];

/**
 * Luo presettipohjasta täysin uuden kampanjan uniikeilla ID:illä ja tallentaa sen Dexieen.
 */
export async function createCampaignFromPreset(presetId: string): Promise<string> {
  const preset = CAMPAIGN_PRESETS.find((p) => p.id === presetId) ?? CAMPAIGN_PRESETS[0];
  const now = Date.now();
  const campaignId = createId('cmp');

  const campaign: Campaign = {
    ...preset.campaign,
    id: campaignId,
    createdAt: now,
    updatedAt: now,
    hexMap: preset.campaign.hexMap.map((t) => ({ ...t })),
    combatants: preset.campaign.combatants.map((c) => ({ ...c, id: createId('cmb') })),
    inventory: {
      ...preset.campaign.inventory,
      items: preset.campaign.inventory.items.map((item) => ({ ...item, id: createId('itm') })),
    },
  };

  const factionKeyToId = new Map<string, string>();
  const factions: Faction[] = preset.factions.map((f) => {
    const id = createId('fac');
    factionKeyToId.set(f.key, id);
    const { key: _key, ...rest } = f;
    return { ...rest, id, campaignId };
  });

  const entityKeyToId = new Map<string, string>();
  const entities: Entity[] = preset.entities.map((e) => {
    const id = createId('ent');
    entityKeyToId.set(e.key, id);
    const { key: _key, factionKey, ...rest } = e;
    return {
      ...rest,
      id,
      campaignId,
      factionId: factionKey ? factionKeyToId.get(factionKey) : undefined,
      createdAt: now,
      updatedAt: now,
    };
  });

  const relationships: Relationship[] = preset.relationships
    .map((r): Relationship | null => {
      const sourceId = entityKeyToId.get(r.sourceKey) ?? factionKeyToId.get(r.sourceKey);
      const targetId = entityKeyToId.get(r.targetKey) ?? factionKeyToId.get(r.targetKey);
      if (!sourceId || !targetId) return null;
      return {
        id: createId('rel'),
        campaignId,
        sourceId,
        targetId,
        kind: r.kind,
        label: r.label,
      };
    })
    .filter((r): r is Relationship => r !== null);

  const clocks: ProgressClock[] = preset.clocks.map((c) => ({
    ...c,
    id: createId('clk'),
    campaignId,
  }));

  const timeline: TimelineEvent[] = preset.timeline.map((t) => ({
    ...t,
    id: createId('tl'),
    campaignId,
  }));

  const quests: Quest[] = preset.quests.map((q) => {
    const { linkedEntityKeys = [], ...rest } = q;
    return {
      ...rest,
      id: createId('qst'),
      campaignId,
      linkedEntityIds: linkedEntityKeys
        .map((k) => entityKeyToId.get(k))
        .filter((id): id is string => Boolean(id)),
      objectives: rest.objectives.map((o) => ({ ...o, id: createId('obj') })),
    };
  });

  const storyArcs: StoryArc[] = preset.storyArcs.map((arc) => ({
    ...arc,
    id: createId('arc'),
    campaignId,
    scenes: arc.scenes.map((s) => ({ ...s, id: createId('scn') })),
  }));

  const sessions: SessionLog[] = preset.sessions.map((s) => ({
    ...s,
    id: createId('ses'),
    campaignId,
    createdAt: now,
  }));

  await db.transaction(
    'rw',
    [
      db.campaigns,
      db.factions,
      db.entities,
      db.relationships,
      db.clocks,
      db.timeline,
      db.quests,
      db.storyArcs,
      db.sessions,
    ],
    async () => {
      await db.campaigns.add(campaign);
      if (factions.length) await db.factions.bulkAdd(factions);
      if (entities.length) await db.entities.bulkAdd(entities);
      if (relationships.length) await db.relationships.bulkAdd(relationships);
      if (clocks.length) await db.clocks.bulkAdd(clocks);
      if (timeline.length) await db.timeline.bulkAdd(timeline);
      if (quests.length) await db.quests.bulkAdd(quests);
      if (storyArcs.length) await db.storyArcs.bulkAdd(storyArcs);
      if (sessions.length) await db.sessions.bulkAdd(sessions);
    }
  );

  return campaignId;
}

/**
 * Siemenfunktio: alustaa Dexie-tietokannan oletuskampanjalla ("Kultakäpyjen kadonnut lyhty"),
 * jos yhtään kampanjaa ei vielä ole. Palauttaa aktiiviseksi sopivan kampanja-ID:n.
 */
export async function seedDatabaseIfEmpty(): Promise<string> {
  const existing = await db.campaigns.orderBy('updatedAt').reverse().first();
  if (existing) {
    return existing.id;
  }
  return createCampaignFromPreset('preset_kultakapy');
}