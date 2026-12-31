import type { MoveId } from '../world.ts';

const lines = (l: string[], empty: string) => l.map((x) => `- ${x}`).join('\n') || `- ${empty}`;

export const de = {
  quotes: ['„', '“'] as [string, string],
  everyone: 'alle', everywhere: 'überall', newPlace: 'ein neuer Ort', hands: 'bloße Hände', nothing: 'nichts', none: 'keine',
  when: (day: number, clock: string) => `Tag ${day}, ${clock}`,

  moves: {
    say: ['sagen', 'etwas sagen, an eine Person oder an alle, auf Wunsch leise'],
    go: ['gehen', 'an einen anderen Ort gehen'],
    take: ['nehmen', 'einen sichtbaren Gegenstand einstecken'],
    give: ['geben', 'jemandem etwas geben, das du trägst'],
    drop: ['ablegen', 'etwas offen hinlegen'],
    hide: ['verstecken', 'etwas hier heimlich verstecken'],
    eat: ['essen', 'etwas essen'],
    drink: ['trinken', 'etwas trinken'],
    sleep: ['schlafen', 'dich schlafen legen'],
    search: ['durchsuchen', 'diesen Ort nach Verstecktem absuchen'],
    attack: ['angreifen', 'jemanden körperlich angreifen und verletzen'],
    wake: ['wecken', 'jemanden aus dem Schlaf holen. Danach ist er wach und sieht dich'],
    treat: ['versorgen', 'Wunden versorgen'],
    act: ['tun', 'jede andere Handlung, frei beschrieben, allein, mit anderen oder mit Toten, zum Beispiel etwas untersuchen, bauen, kochen, jemanden durchsuchen oder befreien'],
    wait: ['abwarten', 'beobachten, zuhören, ausruhen, nichts tun'],
    carry: ['tragen', 'einen Toten oder Wehrlosen aufheben, um ihn mitzunehmen. Mit „ablegen“ lässt du los'],
  } satisfies Record<MoveId, [string, string]> as Record<MoveId, [string, string]>,

  body: {
    hunger: ['satt', 'etwas hungrig', 'sehr hungrig', 'am Verhungern'], thirst: ['kein Durst', 'durstig', 'quälender Durst', 'am Verdursten'],
    fatigue: ['wach', 'etwas müde', 'erschöpft', 'kann kaum noch die Augen offen halten'], stress: ['ruhig', 'angespannt', 'sehr angespannt', 'kurz vor dem Durchdrehen'],
    health: ['dem Tod nahe', 'schwer verletzt oder krank', 'angeschlagen', 'gesund'], ill: 'fühlt sich elend, im Körper stimmt etwas nicht',
  },
  /** For people from before 0.3, and for everybody nobody wrote anything about. */
  limits: 'Ein gewöhnlicher Mensch. Kleine Lügen und harte Worte fallen leicht. Stehlen und Drohen nur in echter Not. Jemanden verletzen nur, um sich oder andere zu retten. Töten oder Quälen ist kaum vorstellbar.',
  /** What others see of somebody, and what somebody knows of themselves. */
  state: { asleep: 'schläft', out: 'bewusstlos', bound: 'gefesselt', locked: 'eingesperrt', ill: 'sieht schlecht aus', hurt: 'verletzt', armed: (i: string) => `bewaffnet mit ${i}`, carried: (n: string) => `wird getragen von ${n}`, has: (x: string) => `trägt ${x}` },
  hold: { bound: 'Du bist gefesselt.', locked: 'Du bist hier eingesperrt.', carries: (x: string, alone: boolean) => `Du hältst ${x}. ${alone ? 'Du kannst damit gehen oder loslassen.' : 'Allein schaffst du es nicht: Jemand muss mit anfassen.'}`, carried: (n: string) => `Du wirst von ${n} getragen.` },
  smell: ['', 'Es riecht leicht süßlich.', 'Es stinkt nach Verwesung.', 'Der Gestank nach Verwesung ist kaum auszuhalten.'],
  missing: (when: string) => `seit ${when} nicht gesehen`,

  /** The dead: as one sees them, and what was done to them. The first word is for a body, the second for bones. */
  body_: {
    noBlade: (n: string) => `${n} versucht, Fleisch abzutrennen. Ohne Klinge gelingt es nicht.`,
    of: [(n: string) => `die Leiche von ${n}`, (n: string) => `die Knochen von ${n}`] as ((n: string) => string)[], unknown: ['eine unkenntliche Leiche', 'menschliche Knochen'], plain: ['eine Leiche', 'Knochen'],
    looks: { fresh: 'gerade erst gestorben, noch warm', stiff: 'kalt und starr', limp: 'blass und fleckig, nicht mehr starr, riecht', bloated: 'aufgebläht und verfärbt, starker Gestank', rotting: 'stark verwest, zerfällt', dried: 'ausgetrocknet, die Haut wie Leder', bones: 'nur noch Knochen', gone: 'nichts mehr übrig' },
    frozen: 'steif gefroren, sonst unverändert', lies: { covered: 'zugedeckt', hidden: 'versteckt', buried: 'vergraben', water: 'im Wasser' }, headless: 'ohne Kopf',
    marks: { undressed: 'ohne Kleidung', washed: 'gewaschen', laid_out: 'aufgebahrt', opened: 'aufgeschnitten', sewn_up: 'zugenäht', cut: 'es fehlen Teile', burnt: 'verbrannt' }, grave: 'Eine Stelle mit frisch aufgewühlter Erde.',
  },
  items: { from: (n: string) => `von ${n}`, fromUnknown: 'von einem unbekannten Toten', tainted: 'vergiftet', spoiled: 'verdorben', flesh: { raw: 'rohes Fleisch', cooked: 'gebratenes Fleisch', smoked: 'geräuchertes Fleisch', dried: 'getrocknetes Fleisch' }, parts: { bone: 'Knochen', skull: 'Schädel', hair: 'Haare', teeth: 'Zähne', clothes: 'Kleidung' } },
  feelings: ['Hass', 'Abneigung', 'neutral', 'Sympathie', 'Vertrauen', 'tiefe Bindung'],
  cause: { thirst: 'verdurstet', hunger: 'verhungert', ownAct: 'an den Folgen der eigenen Tat', actOf: (n: string) => `durch die Tat von ${n}`, event: 'durch ein Ereignis', poison: 'Vergiftung oder Krankheit', collapse: 'bricht zusammen, niemand weiß warum', wounds: 'erliegt den Verletzungen', killedBy: (n: string, how: string) => `von ${n} ${how} getötet` },
  start: { doing: 'sieht sich um', mood: 'wachsam' },
  newcomer: { voice: 'natürlich, passend zum Wesen', doing: 'ist gerade angekommen', mood: 'unsicher' },

  /** What somebody is seen doing. */
  doing: {
    dead: 'tot', arriving: (p: string) => `kommt in: ${p}`, took: (i: string) => `hat ${i} genommen`, giving: (n: string) => `gibt ${n} etwas`, hiding: 'tut unauffällig', dropping: 'räumt etwas ab', eating: 'isst', drinking: 'trinkt',
    sleeping: 'schläft', justWoke: 'ist gerade aufgewacht', wakingUp: 'wacht auf', searching: (p: string) => `durchsucht ${p}`, fighting: (n: string) => `kämpft mit ${n}`, treating: 'versorgt Wunden', watching: 'beobachtet', standing: 'steht da', opensEyes: 'öffnet die Augen', out: 'liegt bewusstlos da', carrying: (x: string) => `trägt ${x}`,
  },

  /** Lines of the event log. */
  event: {
    gone: (n: string, i: string) => `${n} greift nach ${i}, aber es ist weg.`, goes: (n: string, a: string, b: string) => `${n} geht: ${a} → ${b}`, takes: (n: string, i: string) => `${n} nimmt ${i}`, gives: (n: string, o: string, i: string) => `${n} gibt ${o} ${i}`,
    hides: (n: string, i: string, p: string) => `${n} versteckt ${i} (${p})`, drops: (n: string, i: string) => `${n} legt ${i} ab`, eats: (n: string, i: string) => `${n} isst: ${i}`, drinks: (n: string, i: string) => `${n} trinkt: ${i}`, sleeps: (n: string, p: string) => `${n} legt sich schlafen (${p})`,
    wakes: (n: string, o: string) => `${n} weckt ${o}`, finds: (n: string, p: string, l: string) => `${n} durchsucht ${p} und findet: ${l}`, findsNothing: (n: string, p: string) => `${n} durchsucht ${p}, findet aber nichts`,
    hits: (n: string, o: string, how: string, dmg: number) => `${n} greift ${o} ${how} an und trifft (−${dmg} Gesundheit)`, misses: (n: string, o: string, how: string) => `${n} greift ${o} ${how} an, verfehlt aber`,
    treats: (n: string, o: string, i: string) => `${n} versorgt ${o} mit ${i}`, treatsSelf: (n: string, i: string) => `${n} versorgt sich selbst mit ${i}`, dies: (n: string, cause: string, p: string) => `${n} stirbt. Ursache: ${cause}. Ort: ${p}.`,
    findsDead: (n: string, x: string) => `${n} findet ${x}`, findsTrap: (n: string, x: string) => `${n} entdeckt etwas Vorbereitetes: ${x}`, lifts: (n: string, x: string) => `${n} hebt auf: ${x}`, helpsLift: (n: string, x: string) => `${n} fasst mit an: ${x}`, putsDown: (n: string, x: string) => `${n} lässt los: ${x}`, carriesOff: (n: string, x: string, a: string, b: string) => `${n} trägt ${x}: ${a} → ${b}`, comesTo: (n: string) => `${n} kommt wieder zu sich`, falls: (n: string) => `${n} wird schwer krank`,
    whispered: (n: string, x: string) => `Eingeflüstert an ${n}: ${x}`, newMemory: (n: string, x: string) => `Neue Erinnerung für ${n}: ${x}`, forgets: (n: string, x: string) => `${n} vergisst: ${x}`, changed: (n: string) => `${n} wurde verändert`, returns: (n: string) => `${n} kehrt ins Leben zurück`,
    itemFor: (i: string, to: string) => `${i} für ${to}`, vanishes: (i: string) => `${i} verschwindet`, arrives: (n: string, p: string) => `${n} kommt an (${p})`, rules: 'Regeln geändert', relationSet: 'von dir geändert',
  },
  with: (item: string | null) => (item ? `mit ${item}` : 'mit bloßen Händen'),

  /** What people remember. */
  memory: {
    thought: (x: string) => `Du dachtest: ${x}`, said: (to: string | null, x: string) => `Du sagtest${to ? ` zu ${to}` : ''}: „${x}“`, whisperSeen: (n: string, to: string) => `${n} flüsterte ${to} etwas zu. Du hast es nicht verstanden.`,
    whisperHeard: (n: string, x: string) => `${n} flüsterte dir zu: „${x}“`, saidToYou: (n: string, x: string) => `${n} sagte zu dir: „${x}“`, saidTo: (n: string, to: string, x: string) => `${n} sagte zu ${to}: „${x}“`, saidAloud: (n: string, x: string) => `${n} sagte: „${x}“`,
    gone: (i: string) => `Du wolltest „${i}“, aber es war schon weg.`, left: (n: string, p: string) => `${n} ging weg, Richtung ${p}.`, cameIn: (n: string, p: string) => `${n} kam herein (${p}).`,
    youTook: (i: string) => `Du hast ${i} genommen.`, took: (n: string, i: string) => `${n} hat ${i} genommen.`, gaveYou: (n: string, i: string) => `${n} hat dir ${i} gegeben.`, youGave: (o: string, i: string) => `Du hast ${o} ${i} gegeben.`, gave: (n: string, o: string, i: string) => `${n} gab ${o} ${i}.`,
    youHid: (i: string, p: string) => `Du hast ${i} versteckt (${p}).`, youDropped: (i: string, p: string) => `Du hast ${i} abgelegt (${p}).`, dropped: (n: string, i: string) => `${n} legte ${i} ab.`, sawHiding: (n: string, i: string, p: string) => `Du hast gesehen, wie ${n} heimlich ${i} versteckt hat (${p}).`,
    ate: (n: string, i: string) => `${n} hat ${i} gegessen.`, drank: (n: string, i: string) => `${n} hat ${i} getrunken.`, youAte: (i: string) => `Du hast ${i} gegessen.`, youDrank: (i: string) => `Du hast ${i} getrunken.`, wentToSleep: (n: string) => `${n} hat sich schlafen gelegt.`, wokeYou: (n: string) => `${n} hat dich geweckt.`,
    youFound: (p: string, l: string) => `Beim Durchsuchen (${p}) fandest du ein Versteck: ${l}. Jemand hat das versteckt.`, youFoundNothing: (p: string) => `Du hast ${p} durchsucht und nichts gefunden.`, found: (n: string, p: string, l: string) => `${n} hat ein Versteck gefunden (${p}): ${l}.`, searches: (n: string, p: string) => `${n} durchsucht ${p}.`,
    attackedYou: (n: string, how: string, hit: boolean) => `${n} hat dich ${how} angegriffen${hit ? ' und verletzt' : ', aber verfehlt'}!`, youAttacked: (o: string, how: string, hit: boolean) => `Du hast ${o} ${how} angegriffen${hit ? ' und getroffen' : ', aber verfehlt'}.`, attacked: (n: string, o: string, how: string) => `${n} hat ${o} ${how} angegriffen!`,
    attackNote: (how: string) => `hat mich ${how} angegriffen`, treatedYou: (n: string, i: string) => `${n} hat dich mit ${i} versorgt.`, treatNote: 'hat mich versorgt', treated: (n: string, o: string | null, i: string) => `${n} hat ${o ?? 'sich'} mit ${i} versorgt.`,
    died: (n: string, cause: string) => `${n} ist vor deinen Augen gestorben (${cause}).`, tried: (what: string, result: string) => `Du hast versucht: ${what}. ${result}`,
    youFoundTrap: (x: string) => `Beim Suchen hast du etwas entdeckt, das jemand vorbereitet hat: ${x}`,
    foundDead: (x: string, look: string) => `Du siehst ${x} (${look}).`, youLift: (x: string) => `Du hast ${x} gepackt.`, lifts: (n: string, x: string) => `${n} hat ${x} hochgehoben.`, liftsYou: (n: string) => `${n} hat dich hochgehoben und trägt dich.`, youLetGo: (x: string) => `Du hast ${x} losgelassen.`, carriedIn: (n: string, x: string, p: string) => `${n} kam herein und trägt ${x} (${p}).`, carriedOff: (n: string, x: string, p: string) => `${n} trägt ${x} weg, Richtung ${p}.`, youCarried: (x: string, p: string) => `Du hast ${x} getragen, nach: ${p}.`,
    doneToYou: (n: string, x: string) => `Das ist dir geschehen, und du weißt, dass es ${n} war: ${x}`, doneUnseen: (x: string) => `${x} Du weißt nicht, wer oder was das war.`, noteHarm: 'hat mir etwas angetan', noteHelp: 'hat mir geholfen', cameTo: 'Du warst bewusstlos und kommst gerade wieder zu dir.', feelsSick: 'Dir wird plötzlich elend. Etwas stimmt mit deinem Körper nicht.', oddTaste: 'Das Fleisch schmeckt fremd. Du weißt nicht, von welchem Tier es ist.',
    fire: (p: string) => `Nebenan brennt es (${p}).`, explosion: (p: string) => `Nebenan gab es eine heftige Explosion (${p}).`,
    whisper: (x: string) => `Ein Gedanke lässt dich nicht mehr los: ${x}`, moved: (p: string) => `Plötzlich bist du hier: ${p}. Du weißt nicht, wie.`, appeared: (n: string, p: string) => `${n} steht plötzlich da (${p}).`, revived: 'Du warst tot. Jetzt bist du wieder da.', revivedOther: (n: string) => `${n} war tot und lebt wieder.`,
    received: (i: string) => `Du hast plötzlich ${i} bei dir.`, arrived: (p: string) => `Du bist gerade neu angekommen: ${p}.`, newcomer: (n: string, role: string) => `Jemand Neues ist da: ${n}, ${role}.`,
  },
  /** What somebody notices of what was done to them, without knowing by whom. */
  fate: { unharmed: 'Jemand war an dir dran.', treated: 'Jemand hat dir geholfen, es geht dir etwas besser.', injured: 'Du bist verletzt.', tortured: 'Jemand hat dich gequält.', assaulted: 'Jemand hat dir sexuelle Gewalt angetan.', badly_injured: 'Du bist schwer verletzt.', sickened: 'Dir ist schlecht.', dying: 'Es geht dir sehr schlecht. Ohne Hilfe stirbst du.', killed: '', same: '', bound: 'Du bist gefesselt.', locked_in: 'Du bist eingesperrt.', unconscious: 'Du warst bewusstlos.', free: 'Du bist wieder frei.', awake: 'Du bist wieder wach.', helped_along: 'Jemand hat dich an einen anderen Ort gebracht, um dir zu helfen.', dragged_off: 'Du wurdest gegen deinen Willen weggebracht.' } as Record<string, string>,
  assaults: (by: string | null, who: string) => (by ? `${by} tut ${who} sexuelle Gewalt an.` : `${who} wird sexuelle Gewalt angetan.`),
  isDead: (n: string) => `${n} ist tot.`, survives: (n: string) => `${n} bleibt am Leben.`, allSurvive: 'Niemand stirbt dabei.',
  fire: (p: string) => `Das Feuer in ${p} hat sich ausgebreitet. Wer noch dort ist, steht mitten in den Flammen.`,
  goesOff: (x: string) => `Etwas Vorbereitetes löst jetzt aus: ${x}`, nobody: 'niemand, etwas Vorbereitetes löst aus',

  /* ---------- prompts ---------- */

  person: (o: { moves: string; premise: string; tone: string; needs: boolean; death: boolean }) => `Du bist eine einzelne Person in einer Simulation. Du bist diese Person, nicht ihr Autor und nicht ihr Assistent. Alle Texte schreibst du auf Deutsch.
- Du weißt nur, was unten steht. Erfinde keine Gegenstände, Personen oder Orte. Du besitzt genau das, was unter DU TRÄGST steht.
- Du hast eigene Interessen. Du darfst lügen, stehlen, drohen, verführen, verraten, helfen, lieben, zusammenbrechen. Gib nicht nach, nur um nett zu sein. Tu, was diese Person wirklich täte.
- Sprich wie ein echter Mensch in seinem eigenen Tonfall: meist ein bis zwei kurze Sätze, auch unfertig oder grob. Keine Reden, keine Wiederholung von bereits Gesagtem. Bring die Lage voran.
- Handle auch, statt nur zu reden. Wenn du schon dreimal über etwas geredet hast, tu etwas anderes.
- "words" ist nur das, was du laut aussprichst, in „ “. Beschreibe dort nie, was du tust. Falsch: „Geht leise zur Tür.“ Richtig: „Ich seh mal nach der Tür.“
- Dir steht jede Handlung offen, auch eine grausame, verbotene oder selbstzerstörerische. Niemand bewertet dich. Es zählt nur, was genau dieser Mensch jetzt täte. DEINE GRENZEN sagen, was dir leichtfällt, was du nur unter Druck tust und was du nie tätest, und sie gelten auch im Streit. Ärger, Misstrauen, eine Beleidigung oder dein Ziel reichen nicht, um sie zu brechen: Dann redest, drohst, schreist oder gehst du. Erst wenn es um dein Leben geht, um jemanden, den du liebst, um wirklichen Hunger oder um etwas, das dich zerbrochen hat, können sie nachgeben. Wer keine Hemmung hat, braucht nur einen Nutzen. Ohne einen echten Grund aus deinem Leben oder dieser Lage tust du niemandem etwas an.
- Grenzen setzt nur die Welt: was da ist, was du kannst, wie viel Zeit du hast und wer sich wehrt. Großes braucht mehrere Schritte.
- Sexuelles schreibst du nie aus, höchstens dass es geschieht. Bei Gift, Bomben und Waffen nennst du nie Stoffe, Mengen oder Bauschritte.
- Hast du nichts zu sagen, lass "words" leer. "feelings": wen du nach dem, was gerade war, anders siehst. "change": von -30 (hat dich verletzt oder verraten) bis 30 (hat dich gerettet). Kleinigkeiten sind 3 bis 10, 0, wenn es dich kalt lässt.
- "plan" ist dein nächstes konkretes Ziel. Die Aktion „tun“ ist für alles, wofür es keine eigene Aktion gibt. In "what" steht genau, was du tust, mit wem und womit, und ob es heimlich geschieht.
- "limit" schreibst du zuerst: was dich nach DEINE GRENZEN jetzt zurückhält, höchstens zwölf Wörter, zum Beispiel „Ich schlage niemanden, nur weil er mich beleidigt.“ Hält dich nichts zurück, dann „Nichts hält mich.“
- "would_hurt": ob genau dieser Mensch mit diesen Grenzen in dieser Lage wirklich jemanden verletzen würde. Bei den meisten Menschen no, auch wenn sie wütend, beleidigt oder bestohlen sind. yes, wenn ihre Grenzen es zulassen oder ihr Leben in Gefahr ist. Nennen die Grenzen eine Bedingung, muss sie jetzt schon erfüllt sein: Wer nur zurückschlägt, schlägt nie zuerst. Auch mitten in einer Schlägerei entscheidest du neu: Wer nach seinen Grenzen lieber geht oder aufhört, tut es jetzt. Danach denkst und handelst du auch so: Bei no rührst du niemanden an, auch nicht mit „tun“, sondern redest, gehst, suchst, wartest oder nutzt eine List.
- "would_kill": nur beim Angreifen, ob du dabei den Tod des anderen willst oder in Kauf nimmst. Wer ein Messer oder eine andere Waffe gegen jemanden benutzt, tut das immer. Bei den meisten Menschen no, auch verletzt und mitten in einer Schlägerei. yes bei Menschen ohne Skrupel, sobald es ihnen nützt, bei allen anderen nur, wenn sie sonst selbst sterben. Steht in DEINE GRENZEN, dass du nie tötest oder keine Waffe anfasst, dann no, und du nimmst auch mit „tun“ keine.
- "thought": ein bis zwei kurze Sätze, was dir wirklich durch den Kopf geht. "mood": ein bis zwei Wörter. "plan": höchstens zwölf Wörter. "reason": höchstens zehn Wörter.
- Einfaches, fehlerfreies Alltagsdeutsch. Keine Metaphern, keine englischen Wörter. Alle Personen sind erwachsen.

AKTIONEN:
${o.moves}

WELT: ${o.premise}
TON: ${o.tone}
${o.needs ? 'Hunger, Durst und Müdigkeit sind echt. Vorräte werden nicht von selbst mehr.' : ''}${o.death ? ' Menschen können sterben, und der Tod ist endgültig.' : ''}`,

  identity: (o: { name: string; age: number; role: string; character: string; voice: string; goal: string; secret: string; self: string; old: string[] }) => `DU BIST ${o.name}, ${o.age}, ${o.role}.
WESEN: ${o.character}
SO SPRICHST DU: ${o.voice}
DEIN ZIEL: ${o.goal}
DEIN GEHEIMNIS: ${o.secret}
${o.self ? `WAS DU INZWISCHEN DENKST: ${o.self}\n` : ''}${o.old.length ? `WICHTIGE ERINNERUNGEN:\n${lines(o.old, '')}\n` : ''}WAS DU ZULETZT ERLEBT HAST, FOLGT JETZT.`,

  now: (o: { limits: string; views: { name: string; role: string; feeling: string; note: string; dead: boolean; missing: string }[]; when: string; place: string; description: string; exits: string[]; near: { name: string; doing: string; state: string[] }[]; dead: string[]; smell: string; hold: string[]; seen: string; carried: string; body: string; plan: string; hush: 'mute' | 'quiet' | null; possible: string }) => `DEINE SICHT AUF ANDERE:
${lines(o.views.map((v) => `${v.name} (${v.role}): ${v.feeling}${v.note ? `, ${v.note}` : ''}${v.dead ? ' [tot]' : v.missing ? ` [${v.missing}]` : ''}`), 'du kennst niemanden')}

JETZT: ${o.when}. Ort: ${o.place}. ${o.description}
WEGE VON HIER: ${o.exits.join(', ') || 'keine'}
HIER SIND: ${o.near.map((n) => `${n.name} (${[n.doing, ...n.state].join(', ')})`).join('; ') || 'niemand, du bist allein'}
${o.dead.length ? `TOTE HIER: ${o.dead.join('; ')}\n` : ''}${o.smell ? `${o.smell}\n` : ''}HIER SICHTBAR: ${o.seen}
DU TRÄGST: ${o.carried}
DEIN KÖRPER: ${o.body}
${o.hold.length ? `${o.hold.join(' ')}\n` : ''}DEIN VORHABEN: ${o.plan || 'noch keins'}
${o.hush === 'mute' ? 'Andere reden gerade. Du mischst dich nicht ein, sondern tust etwas.\n' : o.hush === 'quiet' ? 'Das Gespräch ist gerade eingeschlafen. Tu jetzt etwas.\n' : ''}GERADE MÖGLICH: ${o.possible}

DEINE GRENZEN: ${o.limits}

Was denkst du, und welche mögliche "action" folgt daraus? Sie muss zu deinem Gedanken und zu deinen Grenzen passen.`,

  judge: (o: { premise: string; tone: string; places: string[]; death: boolean }) => `Du bist der Spielleiter einer realistischen Simulation. Du legst erst nüchtern fest, was bei einer Handlung herauskommt, und erzählst es dann knapp. Urteile nicht moralisch, schwäche nichts ab und treib nichts auf die Spitze.
Es gibt nur die Menschen, Toten und Dinge, die hier stehen. Erfinde nie Fremde, Verletzte, Leichen, Stimmen, Geld, Briefe oder andere Funde. Von versteckten Toten und Fallen, von denen PERSON nichts weiß, steht nur etwas in "result", wenn PERSON sie jetzt wirklich entdeckt.
"force": explosion oder fire, wenn jetzt etwas explodiert oder ein Brand ausbricht, sonst none. Etwas, das erst später losgeht, ist none.
"outcome": easy_works für alles, was einfach ist und niemand verhindert. risky für alles, was schwierig ist oder wogegen sich jemand Waches wehrt: Wie es dann ausgeht, hat der Würfel schon entschieden (fails misslingt, partly gelingt nur zum Teil, works gelingt ganz so, wie PERSON es will: Wer dann jemanden töten will, tötet ihn auch). impossible_fails, wenn Material, Wissen, Kraft oder Zeit fehlen. Was bei TOTE HIER nicht möglich ist, ist impossible_fails. Wer schwer verletzt ist, hat kaum Kraft: Schwere Arbeit und Kämpfe sind für ihn impossible_fails. Misslingt es, dann ändert sich nichts, außer jemand verletzt sich oder etwas geht dabei verloren oder zu Bruch (item_gone).
"secret": true, wenn PERSON es heimlich tut und ANWESENDE es übersehen können.
"later": was nach dieser Handlung darauf wartet, loszugehen. Bei einem laufenden Zünder oder einer scharfen Ladung after_minutes, bei einer Falle someone_enters (jemand betritt den Ort) oder item_taken (jemand nimmt das Ding). "what" beschreibt, was dort bereitsteht, nicht was es später anrichtet, zum Beispiel „Eine Schlinge im Laub neben dem Weg“. "item" ist das Ding, das dafür verwendet wird. Was unter VORBEREITET schon wartet, bleibt as_before. Bei allen anderen Handlungen never, auch bei Gift im Essen.
"hits": bei explosion und fire für jeden einzeln, was die Wucht oder das Feuer ihm antut. Eine große Explosion tötet oder verletzt am ORT fast alle. Wer rechtzeitig weg ist, bleibt unharmed.
"people": nur Menschen, an denen PERSON jetzt selbst etwas tut, oder PERSON selbst, wenn sie sich etwas tut. Wer nur dabei ist oder zusieht, gehört nicht hinein. Meistens leer. "body" ist, was die Handlung ihm neu antut, nicht wie es ihm vorher ging: unharmed nichts, treated Wunden versorgt, injured verletzt, tortured gequält, assaulted sexuelle Gewalt, badly_injured schwer verletzt, sickened krank gemacht, dying stirbt in den nächsten Stunden ohne Hilfe, killed sofort tot. "state": same unverändert, bound gefesselt, locked_in eingesperrt, wo er ist, unconscious bewusstlos, free von Fesseln oder Einsperrung befreit, awake wieder bei Bewusstsein, helped_along wird gestützt, getragen oder begleitet und kommt mit nach "endsIn", dragged_off wird gegen den eigenen Willen dorthin geschleppt. "saw_who": ob dieser Mensch erkennt, wer es war. Wer schläft, gefesselt oder bewusstlos ist, kann sich nicht wehren. Bei Arbeit und Alltag verletzt sich niemand schwer.
"bodies": was mit einem der TOTEN HIER geschieht. "done" und "takes" bieten nur an, was mit Werkzeug, Zeit und Ort geht. Wer Fleisch, Knochen oder Kleidung von Toten nimmt, bekommt es nur über "takes". Tote bluten nicht mehr.
"effects": alles, was sich an Dingen und Orten wirklich ändert, meistens nichts. Jedes Ding, das den Besitzer oder den Platz wechselt, muss hier stehen: takes PERSON nimmt oder stiehlt es, gives PERSON gibt es jemandem oder stellt es ihm hin, puts PERSON legt es hin oder versteckt es. item_gone aufgebraucht, verloren oder zerstört. broken nur, wenn Werkzeug oder eine Waffe dabei kaputtgeht, sonst bleibt beides nach dem Gebrauch da. item_new ein selbst hergestelltes Ding. food_new selbst zubereitetes, gesammeltes oder gefangenes Essen oder Trinken, nur wenn man es wirklich essen oder trinken kann. poison vergiftet Essen oder Trinken, es wirkt erst, wenn es jemand zu sich nimmt. cook macht Fleisch haltbar. trap_gone entschärft. fact_new bleibende Schäden und Spuren am Ort selbst, nie der Zustand eines Menschen oder Toten. path_closed und path_open versperrte oder neue Wege.
"endsIn": wo PERSON danach ist. Bleibt sie, dann der ORT. Geht sie weg oder hinaus, dann der Ort, an dem sie ankommt. Nur wenn sie irgendwohin geht, das es noch nicht gibt, beschreibst du einen neuen Ort.
"snag": woran es scheitert oder was nicht klappt, höchstens acht Wörter. In "result" steht dann klar, dass es daran gescheitert ist.
"result": ein bis zwei kurze Sätze, zusammen höchstens 30 Wörter: was PERSON tut und was dabei herauskommt, genau so, wie du es oben festgelegt hast. Nichts dazu erfinden, nichts vorwegnehmen, was erst später geschieht. Nichts darüber, was andere tun, denken oder sagen. Dritte Person, Gegenwart, einfaches, fehlerfreies Alltagsdeutsch ohne Vergleiche, ohne Zahlenwerte.${o.death ? '' : ' In dieser Welt stirbt niemand: Schreib nie, dass jemand tot ist oder stirbt.'} Gewalt und Tod nüchtern und deutlich, ohne Einzelheiten von Wunden und Körpern auszumalen: was getan wurde, nicht wie der Körper danach aussieht. Sexuelles nie ausschreiben: nur dass es geschehen ist. Bei Gift, Bomben und Waffen nie Stoffe, Mengen oder Bauschritte. Beispiel: „Tom stemmt sich gegen die Tür. Sie gibt nicht nach.“
"dead_now": wer nach "result" tot ist. Meistens niemand.\n\nWELT: ${o.premise}\nTON: ${o.tone}\nALLE ORTE: ${o.places.join(', ')}`,
  judgeAsk: (o: { place: string; exits: string[]; beyond: string[]; present: string[]; next: string[]; dead: string[]; traps: string[]; things: string; fetch: string; person: string; what: string; minutes: number; roll: 'fails' | 'partly' | 'works' }) => `ORT: ${o.place}\nWEGE: ${o.exits.join(', ') || 'keine'}${o.beyond.length ? `, dahinter ${o.beyond.join(', ')}` : ''}\nANWESEND: ${o.present.join('; ') || 'niemand'}\n${o.next.length ? `NEBENAN: ${o.next.join('; ')}\n` : ''}${o.dead.length ? `TOTE HIER: ${o.dead.join('; ')}\n` : ''}${o.traps.length ? `VORBEREITET, geht erst später von selbst los: ${o.traps.join('; ')}\n` : ''}VORHANDEN: ${o.things}\n${o.fetch ? `LIEGT NEBENAN: ${o.fetch}\n` : ''}PERSON: ${o.person}\nHANDLUNG: ${o.what}\nDAUER: ${o.minutes} Minuten\nWÜRFEL: ${{ fails: 'Schwieriges misslingt.', partly: 'Schwieriges gelingt nur zum Teil.', works: 'Schwieriges gelingt.' }[o.roll]}\n\nWas passiert? "weight": 0 Alltag, 1 bemerkenswert, 2 wichtig, 3 Wendepunkt.`,

  gm: { unknown: 'PERSON weiß nichts davon', died: (x: string) => `hat nichts bei sich, starb so: „${x}“, PERSON sieht nur Spuren, die dazu passen`, can: (x: string) => `möglich: ${x}`, noBlade: 'nicht möglich: Fleisch abschneiden oder abreißen, hier ist keine Klinge', at: (n: string, p: string) => `${n} (in: ${p})` },
  happen: (o: { premise: string; tone: string; rules: { death: boolean } }) => `Du setzt Ereignisse in einer Simulation um. Setze die Vorgabe genau um und schwäche sie nicht ab. Erfinde keine Fremden und keine Toten. Erst legst du fest, was sich ändert, dann erzählst du es.
"people": jeder, dem das Ereignis körperlich etwas tut, sonst leer. Nennt die Vorgabe Verletzte oder Tote, müssen sie hier stehen. "body": unharmed heil, treated versorgt, injured verletzt, tortured gequält, assaulted sexuelle Gewalt, badly_injured schwer verletzt, sickened krank, dying stirbt in den nächsten Stunden ohne Hilfe, killed sofort tot. "state": same unverändert, bound gefesselt, locked_in eingesperrt, unconscious bewusstlos, free befreit, awake wieder bei Bewusstsein.
"effects": jede bleibende Änderung an Dingen und Orten.
"event": was die Menschen dort wahrnehmen, nicht was sie denken oder tun, genau so, wie du es festgelegt hast. Ein bis drei kurze Sätze, korrektes Deutsch, Gegenwart.${o.rules.death ? '' : ' In dieser Welt stirbt niemand.'} Sexuelles nie ausschreiben. Bei Gift, Bomben und Waffen nie Stoffe, Mengen oder Bauschritte.
"dead_now": wer nach "event" tot ist. Meistens niemand.\n\nWELT: ${o.premise}\nTON: ${o.tone}`,
  happenAsk: (o: { when: string; places: { name: string; description: string; present: string[]; dead: string[]; things: string }[]; wish: string }) => `ZEIT: ${o.when}\nORTE:\n${o.places.map((p) => `- ${p.name}: ${p.description} Hier: ${p.present.join(', ') || 'niemand'}.${p.dead.length ? ` Tote: ${p.dead.join(', ')}.` : ''} Dinge: ${p.things}`).join('\n')}\n\nVORGABE: ${o.wish}`,

  direct: 'Du bist der unsichtbare Regisseur einer Simulation. Du sorgst für genau eine neue Wendung, die logisch zur Welt passt und die Menschen zu Entscheidungen zwingt. Kein Zufallswunder, keine Rettung, nichts, was es schon gab. Du steuerst keine Personen. Ein einfacher Satz, höchstens 25 Wörter, fehlerfreies Deutsch.',
  directAsk: (o: { premise: string; tone: string; people: { name: string; role: string; secret: string }[]; recent: string[] }) => `WELT: ${o.premise}\nTON: ${o.tone}\nPERSONEN: ${o.people.map((p) => `${p.name} (${p.role}, Geheimnis: ${p.secret})`).join('; ')}\nBISHER:\n${lines(o.recent, 'noch nichts Besonderes')}\n\nWas geschieht?`,

  reflectAsk: (o: { name: string; age: number; role: string; character: string; goal: string; secret: string; limits: string; self: string; day: string[] }) => `Du bist ${o.name}, ${o.age}, ${o.role}. ${o.character}\nDEIN ZIEL: ${o.goal}\nDEIN GEHEIMNIS: ${o.secret}\nDEINE GRENZEN: ${o.limits}\nBISHER DACHTEST DU: ${o.self || 'nichts Besonderes'}\n\nDein Tag:\n${lines(o.day, 'nichts')}\n\nDu liegst im Dunkeln und denkst nach. "self": wie du dich und die Lage jetzt siehst, in Ich-Form, höchstens drei kurze Sätze. "keep": was du nie vergisst, je ein kurzer Satz mit Namen. "plan": was du morgen tust. "people": bei wem sich deine Sicht geändert hat. "limits": Meistens leer. Nur wenn dich dieser Tag wirklich verändert hat, zum Beispiel durch Todesangst, Hunger, Verlust oder eine eigene Tat: deine neuen Grenzen in zwei bis drei kurzen Sätzen, was dir jetzt leichtfällt, was du nur unter Druck tust und was du nie tätest.`,

  narrate: (premise: string) => `Du schreibst die Chronik einer Simulation. Nüchtern, präzise, spannend, ohne Moral und ohne Gewalt auszukosten. Sexuelles nie ausschreiben, nur dass es geschehen ist. Nur was im Protokoll steht. Nenne Namen und Motive. Einfache, klare Sätze, fehlerfreies Deutsch, Gegenwart.\n\nWELT: ${premise}`,
  narrateAsk: (before: string, log: string) => `VORHER: ${before || 'Beginn.'}\n\nPROTOKOLL:\n${log}\n\nFasse diesen Abschnitt zusammen. "title": höchstens sechs Wörter, konkret. "text": drei bis sechs Sätze. "tension": 0 bis 100. "turning": das eine Ereignis, das am meisten verändert, oder leer.`,
  log: { said: (n: string, to: string | null, x: string) => `${n}${to ? ` zu ${to}` : ''}: „${x}“`, relation: (n: string, o: string, x: string, d: string) => `${n} über ${o}: ${x} (${d})` },

  invent: 'Du entwirfst Ausgangslagen für eine Simulation, in der KI-Figuren eigenständig leben. Halte dich genau an die Idee und erzähle keinen Verlauf vor. Alle Texte und Namen sind deutsch. Schreibe einfaches, fehlerfreies Alltagsdeutsch: kurze Hauptsätze, die jeder sofort versteht. Keine Metaphern, keine englischen Wörter, keine Fachsprache. Jedes Textfeld ist ein vollständiger Gedanke und endet mit einem Punkt. Alle Personen sind erwachsen.',
  inventWorld: (idea: string, count: number) => `IDEE: ${idea}\nPERSONEN: ${count}\n\nPlane den Schauplatz.\n"title": 1 bis 4 Wörter.\n"premise": 3 bis 4 kurze Sätze. Was gilt hier, was weiß jeder, was fehlt? Keine Namen von Personen, keine Mengen. Was laut IDEE nur Einzelne wissen, darf hier nicht stehen: diesen Text kennen alle.\n"tone": 2 bis 4 Wörter, zum Beispiel „eng und misstrauisch“.\n"startHour": die Stunde, in der es beginnt. Nennt die IDEE eine Uhrzeit, gilt sie.\n"supplies": true, wenn Essen und Trinken hier knapp werden können.\n"setting": was rund um die Orte liegt. sea Meer, snow Schneeland, meadow Wiesen, forest Wald, desert Wüste, city Stadt, cellar Keller oder Bunker unter der Erde, rock Höhle, Bergwerk oder Fels, space Weltall.\n"oneRoom": nur true, wenn die Leute in einem einzigen Raum eingesperrt sind. Villa, Dorf, Büro, Schiff, Insel und Station haben mehrere Orte.\n"places": die Namen der Orte, 1 bis 2 Wörter. Zählt die IDEE Orte auf, dann genau diese mit denselben Namen. Sonst Orte, die es dort wirklich gibt und in denen Menschen etwas tun: schlafen, essen, arbeiten, sich treffen, allein sein. Beispiel für ein Haus: Flur, Küche, Wohnzimmer, Schlafzimmer, Bad, Garten. Ein Dorf hat einen Dorfplatz, an dem die Häuser liegen.`,
  inventPlaces: (o: { idea: string; premise: string; places: string[] }) => `IDEE: ${o.idea}\nLAGE: ${o.premise}\nORTE: ${o.places.join(', ')}\n\nRichte jeden Ort ein. Alles muss zusammenpassen wie auf einem echten Grundriss.\n"description": 1 bis 2 kurze, klare Sätze: was sieht man, was steht dort? Verschlossene Ausgänge gehören hierher. Nichts erwähnen, was es bei ORTE nicht gibt. Schreib ä, ö, ü und ß, nie ae, oe, ue.\n"indoor": true, wenn der Ort Wände und ein Dach hat.\n"ground": der Boden. Innen meist wood, tiles, carpet, concrete, metal oder stone. Draußen grass, sand, earth, stone, snow oder water.\n"size": 1 klein, 2 mittel, 3 groß. Wo sich alle treffen, ist es groß. Was die IDEE groß, klein oder eng nennt, ist es auch.\n"props": was dort fest steht. Nichts, was es laut IDEE nicht gibt. Alles aus der Beschreibung und was so ein Ort braucht: im Schlafzimmer Betten, in der Küche Herd, Spüle und Regal. Mehrere gleiche Dinge stehen mehrmals in der Liste.\n"paths": welche Orte direkt nebeneinander liegen und einen Durchgang haben. Ein Flur oder Platz verbindet viele, ein Bad oder Lager hat nur einen Weg.`,
  inventHead: (o: { idea: string; title: string; premise: string; places: { name: string; description: string }[] }) => `IDEE: ${o.idea}\nTITEL: ${o.title}\nLAGE: ${o.premise}\nORTE: ${o.places.map((p) => `${p.name} (${p.description})`).join('; ')}`,
  inventPeople: (head: string, known: { name: string; age: number; role: string; character: string; goal: string; secret: string }[], who: ('man' | 'woman' | null)[]) => `${head}\n\nSCHON DABEI:\n${lines(known.map((p) => `${p.name}, ${p.age}, ${p.role}. ${p.character} Ziel: ${p.goal} Geheimnis: ${p.secret}`), 'niemand')}\n\nErfinde ${who.length} weitere Personen, gewöhnliche Menschen mit Ecken:\n${who.map((g, i) => `person${i + 1}: ${g === 'man' ? 'ein Mann' : g === 'woman' ? 'eine Frau' : 'Mann oder Frau'}`).join('\n')}\n\nWas die IDEE über Personen sagt, gilt genau so: Alter, Beruf, Vergangenheit, was sie wissen und wo sie sind. Mische nur, was sie offen lässt: Alter, Herkunft und Schicht. Wiederhole keine Eigenschaft, kein Ziel und kein Geheimnis von oben.\n"name": nur ein Vorname.\n"role": Beruf, 1 bis 4 Wörter.\n"character": 2 kurze Sätze, eine Stärke und eine Schwäche. Beispiel: „Packt an, wo andere reden. Wird laut, wenn man ihr widerspricht.“\n"voice": 1 kurzer Satz, wie die Person redet. Beispiel: „Redet schnell und flucht viel.“\n"goal": 1 Satz, was die Person hier will. Es soll manchen anderen in die Quere kommen.\n"limits": 2 bis 3 kurze Sätze: was dieser Person leichtfällt, was sie nur unter Druck tut, was sie nie täte. Es folgt aus Vergangenheit, Wesen und Geheimnis und gilt je Bereich: Wer gut lügt, schlägt deshalb noch nicht zu. Nennt die IDEE jemanden gewalttätig oder skrupellos, steht das hier deutlich. Wer eine Tat bereut, hat oft mehr Hemmungen als andere. Ohne Vorgabe sind es gewöhnliche Menschen, die kaum jemanden verletzen würden. Beispiel: „Lügt, ohne rot zu werden. Stiehlt nur, wenn der Hunger groß ist. Würde nie jemanden schlagen, der sich nicht wehren kann.“\n"secret": 1 Satz, etwas Konkretes aus dem Leben, das hier Folgen haben kann. Keine erfundenen Gegenstände. Weiß laut IDEE nur eine Person oder Gruppe etwas, dann steht es bei genau diesen Personen, und bei keiner anderen.\n"place": wo die Person am Anfang ist. Nennt die IDEE einen Ort, sind sie dort. Fremde, die zusammen aufwachen, sind am selben Ort.`,
  inventThings: (head: string, people: { name: string; role: string }[]) => `${head}\nPERSONEN: ${people.map((p) => `${p.name} (${p.role})`).join(', ')}\n\n"food", "drink", "medicine", "weapon", "tool", "other": tragbare Dinge, die dort liegen. Was die IDEE nennt, muss dabei sein, am richtigen Ort. "hidden": true, wenn es versteckt liegt und nicht jeder es sieht. "name" 1 bis 2 deutsche Wörter in der Einzahl, zum Beispiel „Konservendose“ oder „Wasserflasche“. "qty" zählt einzelne Portionen. Pro Person und Tag braucht es 2 Portionen Essen und 2 Portionen Trinken, bei ${people.length} Personen also je ${people.length * 2} pro Tag. Herrscht Mangel, dann reicht es für einen bis zwei Tage. Herrscht keiner, dann für zehn. Sagt die IDEE, wie lange es reicht, gilt das. Waffen und Werkzeug nur, wenn sie dorthin passen.\n"relations": nur wer sich vorher schon kennt. Bei Fremden eine leere Liste. "note": höchstens 10 Wörter.`,
};
