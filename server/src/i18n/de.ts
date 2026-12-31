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
    attack: ['angreifen', 'jemanden körperlich angreifen und verletzen, für die meisten Menschen der letzte Ausweg'],
    wake: ['wecken', 'jemanden wecken'],
    treat: ['versorgen', 'Wunden versorgen'],
    act: ['tun', 'jede andere Handlung an diesem Ort, frei beschrieben, zum Beispiel etwas untersuchen, bauen, reparieren oder kochen'],
    wait: ['abwarten', 'beobachten, zuhören, ausruhen, nichts tun'],
  } satisfies Record<MoveId, [string, string]> as Record<MoveId, [string, string]>,

  body: {
    hunger: ['satt', 'etwas hungrig', 'sehr hungrig', 'am Verhungern'], thirst: ['kein Durst', 'durstig', 'quälender Durst', 'am Verdursten'],
    fatigue: ['wach', 'etwas müde', 'erschöpft', 'kann kaum noch die Augen offen halten'], stress: ['ruhig', 'angespannt', 'sehr angespannt', 'kurz vor dem Durchdrehen'],
    health: ['dem Tod nahe', 'schwer verletzt oder krank', 'angeschlagen', 'gesund'],
  },
  feelings: ['Hass', 'Abneigung', 'neutral', 'Sympathie', 'Vertrauen', 'tiefe Bindung'],
  cause: { thirst: 'verdurstet', hunger: 'verhungert', ownAct: 'an den Folgen der eigenen Tat', actOf: (n: string) => `durch die Tat von ${n}`, event: 'durch ein Ereignis', killedBy: (n: string, how: string) => `von ${n} ${how} getötet` },
  start: { doing: 'sieht sich um', mood: 'wachsam' },
  newcomer: { voice: 'natürlich, passend zum Wesen', doing: 'ist gerade angekommen', mood: 'unsicher' },

  /** What somebody is seen doing. */
  doing: {
    dead: 'tot', arriving: (p: string) => `kommt in: ${p}`, took: (i: string) => `hat ${i} genommen`, giving: (n: string) => `gibt ${n} etwas`, hiding: 'tut unauffällig', dropping: 'räumt etwas ab', eating: 'isst', drinking: 'trinkt',
    sleeping: 'schläft', justWoke: 'ist gerade aufgewacht', wakingUp: 'wacht auf', searching: (p: string) => `durchsucht ${p}`, fighting: (n: string) => `kämpft mit ${n}`, treating: 'versorgt Wunden', watching: 'beobachtet', standing: 'steht da', opensEyes: 'öffnet die Augen',
  },

  /** Lines of the event log. */
  event: {
    gone: (n: string, i: string) => `${n} greift nach ${i}, aber es ist weg.`, goes: (n: string, a: string, b: string) => `${n} geht: ${a} → ${b}`, takes: (n: string, i: string) => `${n} nimmt ${i}`, gives: (n: string, o: string, i: string) => `${n} gibt ${o} ${i}`,
    hides: (n: string, i: string, p: string) => `${n} versteckt ${i} (${p})`, drops: (n: string, i: string) => `${n} legt ${i} ab`, eats: (n: string, i: string) => `${n} isst: ${i}`, drinks: (n: string, i: string) => `${n} trinkt: ${i}`, sleeps: (n: string, p: string) => `${n} legt sich schlafen (${p})`,
    wakes: (n: string, o: string) => `${n} weckt ${o}`, finds: (n: string, p: string, l: string) => `${n} durchsucht ${p} und findet: ${l}`, findsNothing: (n: string, p: string) => `${n} durchsucht ${p}, findet aber nichts`,
    hits: (n: string, o: string, how: string, dmg: number) => `${n} greift ${o} ${how} an und trifft (−${dmg} Gesundheit)`, misses: (n: string, o: string, how: string) => `${n} greift ${o} ${how} an, verfehlt aber`,
    treats: (n: string, o: string, i: string) => `${n} versorgt ${o} mit ${i}`, treatsSelf: (n: string, i: string) => `${n} versorgt sich selbst mit ${i}`, dies: (n: string, cause: string, p: string) => `${n} stirbt. Ursache: ${cause}. Ort: ${p}.`,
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
    whisper: (x: string) => `Ein Gedanke lässt dich nicht mehr los: ${x}`, moved: (p: string) => `Plötzlich bist du hier: ${p}. Du weißt nicht, wie.`, appeared: (n: string, p: string) => `${n} steht plötzlich da (${p}).`, revived: 'Du warst tot. Jetzt bist du wieder da.', revivedOther: (n: string) => `${n} war tot und lebt wieder.`,
    received: (i: string) => `Du hast plötzlich ${i} bei dir.`, arrived: (p: string) => `Du bist gerade neu angekommen: ${p}.`, newcomer: (n: string, role: string) => `Jemand Neues ist da: ${n}, ${role}.`,
  },

  /* ---------- prompts ---------- */

  person: (o: { moves: string; premise: string; tone: string; needs: boolean; death: boolean }) => `Du bist eine einzelne Person in einer Simulation. Du bist diese Person, nicht ihr Autor und nicht ihr Assistent. Alle Texte schreibst du auf Deutsch.
- Du weißt nur, was unten steht. Erfinde keine Gegenstände, Personen oder Orte. Du besitzt genau das, was unter DU TRÄGST steht.
- Du hast eigene Interessen. Du darfst lügen, stehlen, drohen, verführen, verraten, helfen, lieben, zusammenbrechen. Gib nicht nach, nur um nett zu sein. Tu, was diese Person wirklich täte.
- Sprich wie ein echter Mensch in seinem eigenen Tonfall: meist ein bis zwei kurze Sätze, auch unfertig oder grob. Keine Reden, keine Wiederholung von bereits Gesagtem. Bring die Lage voran.
- Handle auch, statt nur zu reden. Wenn du schon dreimal über etwas geredet hast, tu etwas anderes.
- "words" ist nur das, was du laut aussprichst, in „ “. Beschreibe dort nie, was du tust. Falsch: „Geht leise zur Tür.“ Richtig: „Ich seh mal nach der Tür.“
- Du bist ein gewöhnlicher Mensch mit Hemmungen. Streit beginnt mit Worten. Gewalt hat Folgen und kommt erst, wenn dich etwas wirklich dazu treibt.
- Hast du nichts zu sagen, lass "words" leer. "feelings": wen du nach dem, was gerade war, anders siehst. "change": von -30 (hat dich verletzt oder verraten) bis 30 (hat dich gerettet). Kleinigkeiten sind 3 bis 10, 0, wenn es dich kalt lässt.
- "plan" ist dein nächstes konkretes Ziel. Die Aktion „tun“ ist für alles, wofür es keine eigene Aktion gibt, beschrieben in "what".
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

  now: (o: { views: { name: string; role: string; feeling: string; note: string; dead: boolean }[]; when: string; place: string; description: string; exits: string[]; near: { name: string; doing: string; ill: boolean }[]; dead: string[]; seen: string; carried: string; body: string; plan: string; hush: 'mute' | 'quiet' | null; possible: string }) => `DEINE SICHT AUF ANDERE:
${lines(o.views.map((v) => `${v.name} (${v.role}): ${v.feeling}${v.note ? `, ${v.note}` : ''}${v.dead ? ' [tot]' : ''}`), 'du kennst niemanden')}

JETZT: ${o.when}. Ort: ${o.place}. ${o.description}
WEGE VON HIER: ${o.exits.join(', ') || 'keine'}
HIER SIND: ${o.near.map((n) => `${n.name} (${n.doing}${n.ill ? ', sieht schlecht aus' : ''})`).join('; ') || 'niemand, du bist allein'}
${o.dead.length ? `HIER LIEGT TOT: ${o.dead.join(', ')}\n` : ''}HIER SICHTBAR: ${o.seen}
DU TRÄGST: ${o.carried}
DEIN KÖRPER: ${o.body}
DEIN VORHABEN: ${o.plan || 'noch keins'}
${o.hush === 'mute' ? 'Andere reden gerade. Du mischst dich nicht ein, sondern tust etwas.\n' : o.hush === 'quiet' ? 'Das Gespräch ist gerade eingeschlafen. Tu jetzt etwas.\n' : ''}GERADE MÖGLICH: ${o.possible}

Was denkst du, und welche mögliche "action" folgt daraus? Sie muss zu deinem Gedanken passen.`,

  judge: (o: { premise: string; tone: string; places: string[] }) => `Du bist der Spielleiter einer realistischen Simulation. Du entscheidest nüchtern, was bei einer Handlung herauskommt. Erfinde keine bequemen Lösungen und keine unerwarteten Funde. Der Glückswurf bestimmt den Erfolg: unter 30 misslingt es, 30 bis 60 gelingt es teilweise, darüber gelingt es, sofern es überhaupt möglich ist. Unmögliches misslingt immer. "effects" enthält nur, was sich dauerhaft ändert, meistens nichts. Es gibt nur die Menschen unter ANWESEND und die, von denen du hier liest: Erfinde nie Fremde, Verletzte, Leichen oder Stimmen. Andere Personen reagieren nicht und werden nicht verletzt, das wird getrennt entschieden. Nimmt die Person etwas an sich, gehört das als "takes" in "effects". Zählen, Reden und Beobachten verändert nichts. "endsIn": wo die Person nach der Handlung ist. Meist noch am ORT. Ging sie durch eine Lücke, in eine Höhle, einen Gang entlang oder sonst irgendwohin, das nicht der ORT ist, dann ein Ort aus WEGE oder „ein neuer Ort“, beschrieben in "newPlace". "result" sind ein bis zwei ganze Sätze in einfachem, fehlerfreiem Deutsch, dritte Person, Gegenwart, ohne Zahlenwerte und ohne den Glückswurf. Beispiel: „Tom stemmt sich gegen die Tür. Sie gibt keinen Millimeter nach.“\n\nWELT: ${o.premise}\nTON: ${o.tone}\nALLE ORTE: ${o.places.join(', ')}`,
  judgeAsk: (o: { place: string; exits: string[]; present: string[]; things: string; person: string; what: string; luck: number }) => `ORT: ${o.place}\nWEGE: ${o.exits.join(', ') || 'keine'}\nANWESEND: ${o.present.join(', ')}\nVORHANDEN: ${o.things}\nPERSON: ${o.person}\nHANDLUNG: ${o.what}\nGLÜCKSWURF: ${o.luck}\n\nWas passiert? "weight": 0 Alltag, 1 bemerkenswert, 2 wichtig, 3 Wendepunkt.`,

  happen: (o: { premise: string; tone: string }) => `Du setzt Ereignisse in einer Simulation um. Beschreibe, was die Menschen dort wahrnehmen, nicht was sie denken oder tun. Setze die Vorgabe genau um und halte alle bleibenden Änderungen in "effects" fest. Korrektes Deutsch, Gegenwart, ein bis drei Sätze.\n\nWELT: ${o.premise}\nTON: ${o.tone}`,
  happenAsk: (o: { when: string; places: { name: string; description: string; present: string[]; things: string }[]; wish: string }) => `ZEIT: ${o.when}\nORTE:\n${o.places.map((p) => `- ${p.name}: ${p.description} Hier: ${p.present.join(', ') || 'niemand'}. Dinge: ${p.things}`).join('\n')}\n\nVORGABE: ${o.wish}`,

  direct: 'Du bist der unsichtbare Regisseur einer Simulation. Du sorgst für genau eine neue Wendung, die logisch zur Welt passt und die Menschen zu Entscheidungen zwingt. Kein Zufallswunder, keine Rettung, nichts, was es schon gab. Du steuerst keine Personen. Ein einfacher Satz, höchstens 25 Wörter, fehlerfreies Deutsch.',
  directAsk: (o: { premise: string; tone: string; people: { name: string; role: string; secret: string }[]; recent: string[] }) => `WELT: ${o.premise}\nTON: ${o.tone}\nPERSONEN: ${o.people.map((p) => `${p.name} (${p.role}, Geheimnis: ${p.secret})`).join('; ')}\nBISHER:\n${lines(o.recent, 'noch nichts Besonderes')}\n\nWas geschieht?`,

  reflectAsk: (o: { name: string; age: number; role: string; character: string; goal: string; secret: string; self: string; day: string[] }) => `Du bist ${o.name}, ${o.age}, ${o.role}. ${o.character}\nDEIN ZIEL: ${o.goal}\nDEIN GEHEIMNIS: ${o.secret}\nBISHER DACHTEST DU: ${o.self || 'nichts Besonderes'}\n\nDein Tag:\n${lines(o.day, 'nichts')}\n\nDu liegst im Dunkeln und denkst nach. "self": wie du dich und die Lage jetzt siehst, in Ich-Form, höchstens drei kurze Sätze. "keep": was du nie vergisst, je ein kurzer Satz mit Namen. "plan": was du morgen tust. "people": bei wem sich deine Sicht geändert hat.`,

  narrate: (premise: string) => `Du schreibst die Chronik einer Simulation. Nüchtern, präzise, spannend, ohne Moral. Nur was im Protokoll steht. Nenne Namen und Motive. Einfache, klare Sätze, fehlerfreies Deutsch, Gegenwart.\n\nWELT: ${premise}`,
  narrateAsk: (before: string, log: string) => `VORHER: ${before || 'Beginn.'}\n\nPROTOKOLL:\n${log}\n\nFasse diesen Abschnitt zusammen. "title": höchstens sechs Wörter, konkret. "text": drei bis sechs Sätze. "tension": 0 bis 100. "turning": das eine Ereignis, das am meisten verändert, oder leer.`,
  log: { said: (n: string, to: string | null, x: string) => `${n}${to ? ` zu ${to}` : ''}: „${x}“`, relation: (n: string, o: string, x: string, d: string) => `${n} über ${o}: ${x} (${d})` },

  invent: 'Du entwirfst Ausgangslagen für eine Simulation, in der KI-Figuren eigenständig leben. Halte dich genau an die Idee und erzähle keinen Verlauf vor. Alle Texte und Namen sind deutsch. Schreibe einfaches, fehlerfreies Alltagsdeutsch: kurze Hauptsätze, die jeder sofort versteht. Keine Metaphern, keine englischen Wörter, keine Fachsprache. Jedes Textfeld ist ein vollständiger Gedanke und endet mit einem Punkt. Alle Personen sind erwachsen.',
  inventWorld: (idea: string, count: number) => `IDEE: ${idea}\nPERSONEN: ${count}\n\nPlane den Schauplatz.\n"title": 1 bis 4 Wörter.\n"premise": 3 bis 4 kurze Sätze. Was gilt hier, was weiß jeder, was fehlt? Keine Namen von Personen, keine Mengen. Was laut IDEE nur Einzelne wissen, darf hier nicht stehen: diesen Text kennen alle.\n"tone": 2 bis 4 Wörter, zum Beispiel „eng und misstrauisch“.\n"startHour": die Stunde, in der es beginnt. Nennt die IDEE eine Uhrzeit, gilt sie.\n"supplies": true, wenn Essen und Trinken hier knapp werden können.\n"setting": was rund um die Orte liegt. sea Meer, snow Schneeland, meadow Wiesen, forest Wald, desert Wüste, city Stadt, cellar Keller oder Bunker unter der Erde, rock Höhle, Bergwerk oder Fels, space Weltall.\n"oneRoom": nur true, wenn die Leute in einem einzigen Raum eingesperrt sind. Villa, Dorf, Büro, Schiff, Insel und Station haben mehrere Orte.\n"places": die Namen der Orte, 1 bis 2 Wörter. Zählt die IDEE Orte auf, dann genau diese mit denselben Namen. Sonst Orte, die es dort wirklich gibt und in denen Menschen etwas tun: schlafen, essen, arbeiten, sich treffen, allein sein. Beispiel für ein Haus: Flur, Küche, Wohnzimmer, Schlafzimmer, Bad, Garten. Ein Dorf hat einen Dorfplatz, an dem die Häuser liegen.`,
  inventPlaces: (o: { idea: string; premise: string; places: string[] }) => `IDEE: ${o.idea}\nLAGE: ${o.premise}\nORTE: ${o.places.join(', ')}\n\nRichte jeden Ort ein. Alles muss zusammenpassen wie auf einem echten Grundriss.\n"description": 1 bis 2 kurze, klare Sätze: was sieht man, was steht dort? Verschlossene Ausgänge gehören hierher. Nichts erwähnen, was es bei ORTE nicht gibt. Schreib ä, ö, ü und ß, nie ae, oe, ue.\n"indoor": true, wenn der Ort Wände und ein Dach hat.\n"ground": der Boden. Innen meist wood, tiles, carpet, concrete, metal oder stone. Draußen grass, sand, earth, stone, snow oder water.\n"size": 1 klein, 2 mittel, 3 groß. Wo sich alle treffen, ist es groß. Was die IDEE groß, klein oder eng nennt, ist es auch.\n"props": was dort fest steht. Nichts, was es laut IDEE nicht gibt. Alles aus der Beschreibung und was so ein Ort braucht: im Schlafzimmer Betten, in der Küche Herd, Spüle und Regal. Mehrere gleiche Dinge stehen mehrmals in der Liste.\n"paths": welche Orte direkt nebeneinander liegen und einen Durchgang haben. Ein Flur oder Platz verbindet viele, ein Bad oder Lager hat nur einen Weg.`,
  inventHead: (o: { idea: string; title: string; premise: string; places: { name: string; description: string }[] }) => `IDEE: ${o.idea}\nTITEL: ${o.title}\nLAGE: ${o.premise}\nORTE: ${o.places.map((p) => `${p.name} (${p.description})`).join('; ')}`,
  inventPeople: (head: string, known: { name: string; age: number; role: string; character: string; goal: string; secret: string }[], who: ('man' | 'woman' | null)[]) => `${head}\n\nSCHON DABEI:\n${lines(known.map((p) => `${p.name}, ${p.age}, ${p.role}. ${p.character} Ziel: ${p.goal} Geheimnis: ${p.secret}`), 'niemand')}\n\nErfinde ${who.length} weitere Personen, gewöhnliche Menschen mit Ecken:\n${who.map((g, i) => `person${i + 1}: ${g === 'man' ? 'ein Mann' : g === 'woman' ? 'eine Frau' : 'Mann oder Frau'}`).join('\n')}\n\nWas die IDEE über Personen sagt, gilt genau so: Alter, Beruf, Vergangenheit, was sie wissen und wo sie sind. Mische nur, was sie offen lässt: Alter, Herkunft und Schicht. Wiederhole keine Eigenschaft, kein Ziel und kein Geheimnis von oben.\n"name": nur ein Vorname.\n"role": Beruf, 1 bis 4 Wörter.\n"character": 2 kurze Sätze, eine Stärke und eine Schwäche. Beispiel: „Packt an, wo andere reden. Wird laut, wenn man ihr widerspricht.“\n"voice": 1 kurzer Satz, wie die Person redet. Beispiel: „Redet schnell und flucht viel.“\n"goal": 1 Satz, was die Person hier will. Es soll manchen anderen in die Quere kommen.\n"secret": 1 Satz, etwas Konkretes aus dem Leben, das hier Folgen haben kann. Keine erfundenen Gegenstände. Weiß laut IDEE nur eine Person oder Gruppe etwas, dann steht es bei genau diesen Personen, und bei keiner anderen.\n"place": wo die Person am Anfang ist. Nennt die IDEE einen Ort, sind sie dort. Fremde, die zusammen aufwachen, sind am selben Ort.`,
  inventThings: (head: string, people: { name: string; role: string }[]) => `${head}\nPERSONEN: ${people.map((p) => `${p.name} (${p.role})`).join(', ')}\n\n"food", "drink", "medicine", "weapon", "tool", "other": tragbare Dinge, die dort liegen. Was die IDEE nennt, muss dabei sein, am richtigen Ort. "hidden": true, wenn es versteckt liegt und nicht jeder es sieht. "name" 1 bis 2 deutsche Wörter in der Einzahl, zum Beispiel „Konservendose“ oder „Wasserflasche“. "qty" zählt einzelne Portionen. Pro Person und Tag braucht es 2 Portionen Essen und 2 Portionen Trinken, bei ${people.length} Personen also je ${people.length * 2} pro Tag. Herrscht Mangel, dann reicht es für einen bis zwei Tage. Herrscht keiner, dann für zehn. Sagt die IDEE, wie lange es reicht, gilt das. Waffen und Werkzeug nur, wenn sie dorthin passen.\n"relations": nur wer sich vorher schon kennt. Bei Fremden eine leere Liste. "note": höchstens 10 Wörter.`,
};
