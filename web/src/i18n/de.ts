type P = Record<string, string | number>;

export const de = {
  brand: 'Szenario-Labor', language: 'Sprache der Oberfläche', overview: 'Zur Übersicht', loading: 'Welt wird geladen …', cancel: 'Abbrechen', remove: (n: string) => `${n} entfernen`,
  day: (n: number) => `Tag ${n}`, moment: (d: number, clock: string) => `Tag ${d}, ${clock}`, people: (n: number) => (n === 1 ? '1 Person' : `${n} Personen`), alive: (a: number, n: number) => (a === n ? `${n} Personen` : `${a} von ${n} leben noch`),
  model: { offline: 'Server nicht erreichbar', asleep: 'Modell startet mit der nächsten Welt', waiting: 'Modell startet, sobald die Welt lebt', speed: (n: number) => `${n} Tokens/s` },

  login: {
    welcome: 'Schön, dass du wieder da bist', first: 'Leg dein Passwort fest', firstHelp: 'Danach kommt nur noch rein, wer es kennt. Mindestens 8 Zeichen.', password: 'Passwort', repeat: 'Passwort wiederholen', enter: 'Anmelden', create: 'Festlegen und loslegen', mismatch: 'Die beiden Passwörter sind verschieden.', show: 'Passwort zeigen', hide: 'Passwort verbergen',
    elsewhere: 'Das erste Passwort lässt sich nur an dem Computer festlegen, auf dem der Server läuft.', forgot: 'Passwort vergessen? „npm run password“ im Projektordner setzt es zurück. Deine Welten bleiben.', account: 'Zugang', out: 'Abmelden', change: 'Passwort ändern', current: 'Bisheriges Passwort', next: 'Neues Passwort', save: 'Ändern', changed: 'Passwort geändert. Alle anderen Geräte sind abgemeldet.',
  },
  home: {
    title: 'Was passiert, wenn …', label: 'Dein Szenario', placeholder: 'Beschreib eine Lage, einen Ort und wer dort ist. Ein Satz genügt.', fewer: 'Weniger Personen', more: 'Mehr Personen', create: 'Welt entwerfen', creating: 'Entsteht …',
    stages: { world: 'Welt', people: 'Personen', things: 'Dinge und Beziehungen' }, worlds: 'Deine Welten', drafts: 'Entwürfe', running: 'läuft', branch: 'Abzweigung', open: (n: string) => `${n} öffnen`, export: (n: string) => `${n} exportieren`, remove: (n: string) => `${n} löschen`, removeAsk: 'Endgültig löschen?',
    ideas: [
      ['Eingesperrt', 'Zehn Fremde wachen in einem verschlossenen Raum auf. Niemand weiß, warum. Essen und Wasser reichen nicht für alle.', 10],
      ['Dorf im Winter', 'Ein abgelegenes Bergdorf im Winter. Die Straße ist zu. Jeder kennt jeden, und jeder hat etwas zu verbergen.', 10],
      ['Villa', 'Acht Singles ziehen für eine Realityshow in eine Villa am Meer. Es gibt 100.000 Euro, aber nur für ein Paar.', 8],
      ['Gestrandet', 'Ein Flugzeug ist vor einer unbewohnten Insel abgestürzt. Neun Menschen haben es an den Strand geschafft.', 9],
      ['Raumstation', 'Sechs Leute auf einer Raumstation. Der Kontakt zur Erde ist abgebrochen, und jemand hat das Funkgerät zerstört.', 6],
      ['Büro', 'Eine kleine Firma steht vor der Pleite. Heute erfahren alle, dass einer von ihnen gehen muss. Sie sollen selbst entscheiden, wer.', 7],
    ] as [string, string, number][],
  },

  editor: {
    loading: 'Entwurf wird geladen …', title: 'Titel', setting: 'Umgebung', saved: 'Gespeichert', saving: 'Speichert …', start: 'Leben lassen', starting: 'Startet …', incomplete: 'Eine Angabe fehlt oder ist ungültig',
    premise: 'Ausgangslage', tone: 'Stimmung', begins: 'Beginn', language: 'Sprache der Figuren', people: 'Personen', unnamed: 'Ohne Namen', name: 'Name', age: 'Alter', role: 'Rolle', character: 'Wesen', voice: 'So spricht die Person', goal: 'Ziel', limits: 'Hemmungen: was leichtfällt, was nur unter Druck, was nie', secret: 'Geheimnis', startsHere: 'Beginnt hier', removePerson: 'Entfernen', addPerson: 'Person hinzufügen', newPerson: 'Neu', newRole: 'unbekannt',
    places: 'Orte', placeName: 'Name des Orts', ground: 'Boden', size: 'Größe', sizes: ['Klein', 'Mittel', 'Groß'], indoor: 'Innenraum', description: 'Beschreibung', addProp: '+ Einrichtung', addPropLabel: 'Einrichtung hinzufügen', ways: 'Wege nach', addPlace: 'Ort hinzufügen', newPlace: 'Neuer Ort',
    things: 'Dinge', kind: 'Art', amount: 'Menge', place: 'Ort', hidden: 'Versteckt', addThing: 'Ding hinzufügen', newThing: 'Neues Ding',
  },
  kinds: { food: 'Essen', drink: 'Trinken', medicine: 'Medizin', weapon: 'Waffe', tool: 'Werkzeug', other: 'Anderes' },
  grounds: { concrete: 'Beton', wood: 'Holz', tiles: 'Fliesen', metal: 'Metall', carpet: 'Teppich', grass: 'Gras', sand: 'Sand', earth: 'Erde', water: 'Wasser', snow: 'Schnee', stone: 'Stein' },
  props: { bed: 'Bett', table: 'Tisch', chair: 'Stuhl', shelf: 'Regal', wardrobe: 'Schrank', crate: 'Kiste', barrel: 'Fass', lamp: 'Lampe', stove: 'Herd', sink: 'Waschbecken', toilet: 'Toilette', sofa: 'Sofa', campfire: 'Feuerstelle', tree: 'Baum', bush: 'Busch', rock: 'Fels', well: 'Brunnen', fence: 'Zaun', boat: 'Boot', tent: 'Zelt', machine: 'Maschine', computer: 'Computer', door: 'Stahltür', altar: 'Altar', bar: 'Bar', car: 'Auto', plant: 'Pflanze', rug: 'Teppich', palm: 'Palme', reeds: 'Schilf', cave: 'Höhle', wreck: 'Wrack', debris: 'Trümmer', fireplace: 'Kamin', window: 'Fenster', bench: 'Bank', pool: 'Pool', statue: 'Statue', grave: 'Grab', stairs: 'Treppe', bathtub: 'Badewanne', pier: 'Steg' },
  settings: { sea: 'Meer', snow: 'Schnee', meadow: 'Wiesen', forest: 'Wald', desert: 'Wüste', city: 'Stadt', cellar: 'Keller', rock: 'Fels', space: 'Weltall' },

  rules: {
    title: 'Regeln dieser Welt', pace: 'Tempo', paces: { detailed: 'Genau', normal: 'Normal', fast: 'Zeitraffer' }, paceHelp: { detailed: 'Jede Kleinigkeit, lange Gespräche. Ein Tag dauert sehr lange.', normal: 'Gespräche ausführlich, Ruhe wird gerafft.', fast: 'Kurze Gespräche, große Zeitsprünge. Gut für viele Tage.' },
    director: 'Regie', directors: ['Aus', 'Ab und zu', 'Oft'], directorHelp: 'Ein unsichtbarer Regisseur wirft Wendungen ein, damit es nicht einschläft.', needs: 'Hunger und Durst sind echt', death: 'Figuren können sterben',
    model: 'Eigenes Modell', modelShared: 'Gemeinsames Modell', modelHelp: 'Adresse eines eigenen Modell-Servers, etwa eines zweiten Pods. Leer heißt: Diese Welt teilt sich das Modell mit den anderen.', modelBad: 'Das ist keine vollständige Adresse. Beispiel: http://server:8080', modelSet: 'Diese Welt denkt jetzt mit ihrem eigenen Modell', modelReset: 'Diese Welt nutzt wieder das gemeinsame Modell',
    resume: 'Nach einem Neustart des Servers von selbst weiterlaufen', resumeHelp: 'Gilt nur, wenn die Welt gerade lief. Hast du sie angehalten oder das Modell beendet, bleibt sie stehen.',
  },
  god: {
    label: 'Ereignis auslösen', placeholder: 'Greif ein: Der Strom fällt aus. Ein Brief liegt vor der Tür …', send: 'Geschehen lassen', sending: 'Geschieht …', addItem: 'Etwas hinlegen', addPerson: 'Neue Person', rules: 'Regeln', itemTitle: 'Etwas in die Welt legen', put: 'Hinlegen', putDone: (n: string) => `${n} liegt jetzt dort`,
    personTitle: 'Jemand Neues kommt dazu', role: 'Beruf oder Rolle', character: 'Wesen: eine Stärke, eine Schwäche', goal: 'Was will diese Person hier?', limits: 'Hemmungen: Was täte sie nur unter Druck, was nie? (freiwillig)', letIn: 'Hereinlassen', arrived: (n: string) => `${n} ist angekommen`, soon: 'Kommt gleich. Die Figuren denken noch zu Ende.', itemName: 'Name des Gegenstands', itemPlaceholder: 'Was? z. B. Schlüssel',
  },
  lock: {
    label: 'Zugang', open: 'Offen', locked: 'Abgeschlossen', key: 'Schlüssel', none: 'Es gibt keinen Schlüssel', person: 'Schlüssel hat', place: 'Schlüssel liegt hier', hidden: 'Schlüssel ist hier versteckt', save: 'Übernehmen',
    noneHelp: 'Hinein und hinaus kommt nur, wer die Tür aufbricht.', keyStays: 'Der Schlüssel bleibt, wo er ist.', nowLocked: (n: string) => `Abgeschlossen: ${n}`, nowOpen: (n: string) => `Offen: ${n}`,
  },
  room: {
    title: 'Raum hinzufügen', locks: 'Räume abschließen', text: 'Beschreibung des neuen Raums', placeholder: 'Was für ein Raum? z. B. Ein kleiner Weinkeller mit alten Fässern', next: 'Verbunden mit', how: 'Wie kommt er in die Welt?', now: 'Entsteht jetzt', always: 'War schon immer da',
    nowHelp: 'Wer in der Nähe ist, bemerkt es und kann darauf reagieren.', alwaysHelp: 'Alle kennen den Raum und wundern sich nicht.', more: 'Genauer festlegen', free: 'Egal', roof: 'Lage', inside: 'Drinnen', outside: 'Draußen', side: 'Seite, so wie du die Karte gerade siehst', corners: ['Vorne rechts', 'Vorne links', 'Hinten links', 'Hinten rechts'],
    add: 'Raum hinzufügen', adding: 'Raum entsteht …', added: 'Der neue Raum ist da', elsewhere: 'Auf der gewünschten Seite war kein Platz. Er liegt am nächsten freien Fleck.',
  },
  run: { export: 'Ganze Welt als Datei exportieren', tabs: { feed: 'Geschehen', chronicle: 'Chronik', relations: 'Beziehungen' }, disconnected: 'Verbindung zum Server verloren. Sie wird automatisch wiederhergestellt.', retrying: 'Nächster Versuch läuft.', branchTitle: (title: string, d: number, clock: string) => `${title} · ab Tag ${d}, ${clock}`, branched: 'Neue Abzweigung. Das Original bleibt, wie es ist.' },
  stage: { noWebgl: 'Dieser Browser kann kein WebGL anzeigen. Die Simulation läuft trotzdem, rechts kannst du alles lesen.', attacks: 'greift an' },
  feed: { whispers: (n: string) => `flüstert ${n}`, to: (n: string) => `zu ${n}`, about: (n: string) => `über ${n}`, thoughts: 'Gedanken', hideSmall: 'Kleinigkeiten ausblenden', first: 'Die ersten Gedanken entstehen gerade. Das dauert ein paar Sekunden.', empty: 'Hier steht, was alle denken, sagen und tun, sobald du die Welt leben lässt.', jump: 'Zu diesem Moment springen', everywhere: 'überall', down: 'Nach unten' },
  chronicle: { empty: 'Alle paar Stunden Spielzeit entsteht hier ein Kapitel: was geschah, wie sich die Lage verändert hat und was der Wendepunkt war.', until: (clock: string) => `bis ${clock}`, turning: (x: string) => `Wendepunkt: ${x}` },
  relations: { label: 'Beziehungen aller Personen', liking: 'Zuneigung', dislike: 'Abneigung', seenBy: (n: string) => `So sieht ${n} die anderen`, strongest: 'Stärkste Gefühle', none: 'Noch hat niemand eine feste Meinung.' },
  time: { goals: { endless: 'Ohne Ende', hours: '6 Stunden', day: '1 Tag', days3: '3 Tage', days10: '10 Tage' }, replay: 'Abspielen', stop: 'Anhalten', speed: 'Geschwindigkeit der Wiedergabe', branch: 'Ab hier neu abzweigen', present: 'Zur Gegenwart', pause: 'Zeit anhalten', play: 'Leben lassen', runUntil: 'Laufen bis …', until: (d: number, clock: string) => `Bis Tag ${d}, ${clock}`, fromStart: 'Von Anfang ansehen', past: 'Rückblick', timeline: 'Zeitleiste', yours: (n: number) => (n === 1 ? 'Dein Eingriff' : `${n} Eingriffe von dir`), more: (n: number) => `und ${n} weitere, tippe auf die Markierung`, goThere: 'Zu diesem Moment springen', close: 'Schließen' },
  person: {
    back: 'Zurück zum Geschehen', asleep: 'Schläft', states: { out: 'Bewusstlos', bound: 'Gefesselt', locked: 'Eingesperrt', ill: 'Vergiftet, krank oder schwer verwundet' }, free: 'Befreien', body: 'Der Körper', carriedBy: (n: string) => `Wird getragen von ${n}`, bodyKnown: (l: string) => `Wer davon weiß: ${l}`, bodyUnknown: 'Noch weiß niemand von diesem Tod.', limitsDefault: 'Noch nichts eingetragen. Es gilt ein gewöhnlicher Mensch.', mood: (m: string) => `Stimmung: ${m}`, died: (d: number, clock: string) => `Gestorben an Tag ${d}, ${clock}`, plan: (p: string) => `Hat vor: ${p}`, whisper: (n: string) => `${n} einen Gedanken einflüstern …`, thought: 'Gedanke', whisperSend: 'Einflüstern', whispered: (n: string) => `${n} hat jetzt diesen Gedanken`,
    health: 'Gesundheit', hunger: 'Hunger', thirst: 'Durst', fatigue: 'Müdigkeit', stress: 'Anspannung', self: (n: string) => `Was ${n} inzwischen denkt`, carries: 'Bei sich', nothing: 'Nichts.', takeAway: (i: string) => `${i} wegnehmen`, hid: (l: string) => `Heimlich versteckt: ${l}`, give: 'Zustecken', views: 'Sicht auf die anderen', about: (n: string) => `Wer ${n} ist`,
    memories: 'Stärkste Erinnerungen', forget: 'Vergessen', fate: 'Schicksal', moveLabel: 'Woanders hinsetzen', isHere: (p: string) => `Ist hier: ${p}`, move: (p: string) => `Versetzen: ${p}`, kill: 'Sterben lassen', killAsk: (n: string) => `${n} wirklich sterben lassen?`, killCause: 'plötzlicher Tod', revive: 'Ins Leben zurückholen',
  },

  errors: {
    login: () => 'Bitte melde dich an', wrong_password: () => 'Das Passwort stimmt nicht', short_password: (p: P) => `Das Passwort braucht mindestens ${p.min} Zeichen`, too_many: (p: P) => `Zu viele Versuche. Bitte warte ${p.seconds} s.`, setup_elsewhere: () => 'Das geht nur an dem Computer, auf dem der Server läuft',
    internal: (p: P) => `Etwas ist schiefgegangen: ${p.detail}`, server_down: () => 'Der Server antwortet nicht. Läuft „npm start“ noch?', cut_off: () => 'Die Verbindung brach ab', bad_request: () => 'Die Anfrage war ungültig', too_large: () => 'Das ist zu groß', invalid: (p: P) => `Ungültige Angabe: ${p.detail}`, not_found: () => 'Nicht gefunden',
    places_full: () => 'Mehr als 16 Orte passen nicht in eine Welt.', no_run: () => 'Diese Welt gibt es nicht', no_draft: () => 'Diesen Entwurf gibt es nicht', no_step: () => 'Diesen Punkt gibt es nicht', no_person: () => 'Diese Person gibt es nicht', no_place: () => 'Diesen Ort gibt es nicht', no_item: () => 'Das gibt es nicht mehr', is_dead: (p: P) => `${p.name} ist tot`, still_alive: (p: P) => `${p.name} lebt noch`, duplicate: (p: P) => `„${p.name}“ gibt es schon`, age: () => 'Alle Personen müssen mindestens 18 sein',
    model_asleep: () => 'Das Modell ist aus. Die Welt wartet und lebt von selbst weiter, sobald es läuft. Soll das Labor es starten: „Zeit anhalten“ und wieder „Leben lassen“.',
    model_gone: () => 'Das Modell wurde beendet, darum steht die Welt still. „Leben lassen“ startet es wieder.', model_status: (p: P) => `Das Modell antwortet mit Fehler ${p.status}.`, model_timeout: () => 'Das Modell hat zu lange nicht geantwortet.', model_unreachable: () => 'Das Modell ist nicht erreichbar.', model_failed: () => 'Das Modell gab keine brauchbare Antwort.', answer_too_long: () => 'Eine Antwort des Modells war zu lang.',
  },
};
