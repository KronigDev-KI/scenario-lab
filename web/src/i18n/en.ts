import type { UiTexts } from './index.tsx';

export const en: UiTexts = {
  brand: 'Scenario Lab', language: 'Interface language', overview: 'Back to overview', loading: 'Loading world …', cancel: 'Cancel', remove: (n) => `Remove ${n}`,
  day: (n) => `Day ${n}`, moment: (d, clock) => `Day ${d}, ${clock}`, people: (n) => (n === 1 ? '1 person' : `${n} people`), alive: (a, n) => (a === n ? `${n} people` : `${a} of ${n} still alive`),
  model: { offline: 'Server not reachable', asleep: 'Model starts with the next world', waiting: 'Model starts once the world lives', speed: (n) => `${n} tokens/s` },

  login: {
    welcome: 'Good to have you back', first: 'Choose your password', firstHelp: 'From then on, only people who know it get in. At least 8 characters.', password: 'Password', repeat: 'Repeat password', enter: 'Log in', create: 'Set it and begin', mismatch: 'The two passwords differ.', show: 'Show password', hide: 'Hide password',
    elsewhere: 'The first password can only be set on the computer that runs the server.', forgot: 'Forgot it? “npm run password” in the project folder resets it. Your worlds stay.', account: 'Access', out: 'Log out', change: 'Change password', current: 'Current password', next: 'New password', save: 'Change', changed: 'Password changed. All other devices are logged out.',
  },
  home: {
    title: 'What happens if …', label: 'Your scenario', placeholder: 'Describe a situation, a place and who is there. One sentence is enough.', fewer: 'Fewer people', more: 'More people', create: 'Design world', creating: 'Designing …',
    stages: { world: 'World', people: 'People', things: 'Things and relations' }, worlds: 'Your worlds', drafts: 'Drafts', running: 'running', branch: 'Branch', open: (n) => `Open ${n}`, export: (n) => `Export ${n}`, remove: (n) => `Delete ${n}`, removeAsk: 'Delete for good?',
    ideas: [
      ['Locked in', 'Ten strangers wake up in a locked room. Nobody knows why. There is not enough food and water for everyone.', 10],
      ['Winter village', 'A remote mountain village in winter. The road is closed. Everybody knows everybody, and everybody has something to hide.', 10],
      ['Villa', 'Eight singles move into a villa by the sea for a reality show. There are 100,000 euros, but only for one couple.', 8],
      ['Stranded', 'A plane has crashed off an uninhabited island. Nine people have made it to the beach.', 9],
      ['Space station', 'Six people on a space station. Contact with Earth is lost, and somebody has destroyed the radio.', 6],
      ['Office', 'A small company is about to go under. Today everybody learns that one of them has to leave. They are to decide themselves who.', 7],
    ],
  },

  editor: {
    loading: 'Loading draft …', title: 'Title', setting: 'Surroundings', saved: 'Saved', saving: 'Saving …', start: 'Bring to life', starting: 'Starting …', incomplete: 'Something is missing or invalid',
    premise: 'Starting point', tone: 'Mood', begins: 'Begins', language: 'Language of the people', people: 'People', unnamed: 'No name', name: 'Name', age: 'Age', role: 'Role', character: 'Character', voice: 'How they speak', goal: 'Goal', limits: 'Limits: what comes easily, what only under pressure, what never', secret: 'Secret', startsHere: 'Starts here', removePerson: 'Remove', addPerson: 'Add person', newPerson: 'New', newRole: 'unknown',
    places: 'Places', placeName: 'Name of the place', ground: 'Ground', size: 'Size', sizes: ['Small', 'Medium', 'Large'], indoor: 'Indoors', description: 'Description', addProp: '+ Furnishing', addPropLabel: 'Add furnishing', ways: 'Ways to', addPlace: 'Add place', newPlace: 'New place',
    things: 'Things', kind: 'Kind', amount: 'Amount', place: 'Place', hidden: 'Hidden', addThing: 'Add thing', newThing: 'New thing',
  },
  kinds: { food: 'Food', drink: 'Drink', medicine: 'Medicine', weapon: 'Weapon', tool: 'Tool', other: 'Other' },
  grounds: { concrete: 'Concrete', wood: 'Wood', tiles: 'Tiles', metal: 'Metal', carpet: 'Carpet', grass: 'Grass', sand: 'Sand', earth: 'Earth', water: 'Water', snow: 'Snow', stone: 'Stone' },
  props: { bed: 'Bed', table: 'Table', chair: 'Chair', shelf: 'Shelf', wardrobe: 'Wardrobe', crate: 'Crate', barrel: 'Barrel', lamp: 'Lamp', stove: 'Stove', sink: 'Sink', toilet: 'Toilet', sofa: 'Sofa', campfire: 'Campfire', tree: 'Tree', bush: 'Bush', rock: 'Rock', well: 'Well', fence: 'Fence', boat: 'Boat', tent: 'Tent', machine: 'Machine', computer: 'Computer', door: 'Steel door', altar: 'Altar', bar: 'Bar', car: 'Car', plant: 'Plant', rug: 'Rug', palm: 'Palm', reeds: 'Reeds', cave: 'Cave', wreck: 'Wreck', debris: 'Debris', fireplace: 'Fireplace', window: 'Window', bench: 'Bench', pool: 'Pool', statue: 'Statue', grave: 'Grave', stairs: 'Stairs', bathtub: 'Bathtub', pier: 'Pier' },
  settings: { sea: 'Sea', snow: 'Snow', meadow: 'Meadows', forest: 'Forest', desert: 'Desert', city: 'City', cellar: 'Cellar', rock: 'Rock', space: 'Space' },

  rules: {
    title: 'Rules of this world', pace: 'Pace', paces: { detailed: 'Detailed', normal: 'Normal', fast: 'Time-lapse' }, paceHelp: { detailed: 'Every little thing, long conversations. One day takes very long.', normal: 'Full conversations, quiet hours are shortened.', fast: 'Short conversations, big jumps in time. Good for many days.' },
    director: 'Director', directors: ['Off', 'Now and then', 'Often'], directorHelp: 'An invisible director throws in twists so that things do not go stale.', needs: 'Hunger and thirst are real', death: 'People can die',
    model: 'Its own model', modelShared: 'Shared model', modelHelp: 'Address of a model server for this world alone, such as a second pod. Empty means it shares the model with the others.', modelBad: 'This is not a complete address. Example: http://server:8080', modelSet: 'This world now thinks with its own model', modelReset: 'This world uses the shared model again',
    resume: 'Go on by itself after a restart of the server', resumeHelp: 'Only holds if the world was running. If you paused it or stopped the model, it stands still.',
  },
  god: {
    label: 'Trigger an event', placeholder: 'Step in: The power goes out. A letter lies at the door …', send: 'Make it happen', sending: 'Happening …', addItem: 'Put something down', addPerson: 'New person', rules: 'Rules', itemTitle: 'Put something into the world', put: 'Put down', putDone: (n) => `${n} is there now`,
    personTitle: 'Somebody new joins', role: 'Job or role', character: 'Character: one strength, one weakness', goal: 'What does this person want here?', limits: 'Limits: what only under pressure, what never? (optional)', letIn: 'Let them in', arrived: (n) => `${n} has arrived`, soon: 'Coming up. The people are finishing their thoughts.', itemName: 'Name of the thing', itemPlaceholder: 'What? e.g. key',
  },
  lock: {
    label: 'Access', open: 'Open', locked: 'Locked', key: 'Key', none: 'There is no key', person: 'Key is with', place: 'Key lies here', hidden: 'Key is hidden here', save: 'Apply',
    noneHelp: 'Only somebody who breaks the door open gets in or out.', keyStays: 'The key stays where it is.', nowLocked: (n) => `Locked: ${n}`, nowOpen: (n) => `Open: ${n}`,
  },
  room: {
    title: 'Add a room', locks: 'Lock rooms', text: 'Description of the new room', placeholder: 'What kind of room? e.g. A small wine cellar with old barrels', next: 'Connected to', how: 'How does it come into the world?', now: 'Appears now', always: 'Has always been there',
    nowHelp: 'Whoever is nearby notices it and can react.', alwaysHelp: 'Everybody knows the room and nobody wonders.', more: 'Set more details', free: 'Any', roof: 'Setting', inside: 'Indoors', outside: 'Outdoors', side: 'Side, as you see the map right now', corners: ['Front right', 'Front left', 'Back left', 'Back right'],
    add: 'Add room', adding: 'Room is appearing …', added: 'The new room is there', elsewhere: 'There was no space on that side. It is in the nearest free spot.',
  },
  run: { export: 'Export the whole world as a file', tabs: { feed: 'Events', chronicle: 'Chronicle', relations: 'Relations' }, disconnected: 'Lost the connection to the server. It will be restored automatically.', retrying: 'Trying again.', branchTitle: (title, d, clock) => `${title} · from day ${d}, ${clock}`, branched: 'New branch. The original stays as it is.' },
  stage: { noWebgl: 'This browser cannot show WebGL. The simulation runs anyway, you can read everything on the right.', attacks: 'attacks' },
  feed: { whispers: (n) => `whispers to ${n}`, to: (n) => `to ${n}`, about: (n) => `about ${n}`, thoughts: 'Thoughts', hideSmall: 'Hide small things', first: 'The first thoughts are forming. This takes a few seconds.', empty: 'What everybody thinks, says and does appears here once you bring the world to life.', jump: 'Jump to this moment', everywhere: 'everywhere', down: 'To the bottom' },
  chronicle: { empty: 'Every few hours of world time a chapter appears here: what happened, how things have changed and what the turning point was.', until: (clock) => `to ${clock}`, turning: (x) => `Turning point: ${x}` },
  relations: { label: 'Relations between all people', liking: 'Liking', dislike: 'Dislike', seenBy: (n) => `How ${n} sees the others`, strongest: 'Strongest feelings', none: 'Nobody has a firm opinion yet.' },
  time: { goals: { endless: 'Without end', hours: '6 hours', day: '1 day', days3: '3 days', days10: '10 days' }, replay: 'Play', stop: 'Stop', speed: 'Playback speed', branch: 'Branch off here', present: 'To the present', pause: 'Pause time', play: 'Bring to life', runUntil: 'Run until …', until: (d, clock) => `Until day ${d}, ${clock}`, fromStart: 'Watch from the start', past: 'Looking back', timeline: 'Timeline', yours: (n) => (n === 1 ? 'Your change' : `${n} changes of yours`), more: (n) => `and ${n} more, tap the marker`, goThere: 'Go to this moment', close: 'Close' },
  person: {
    back: 'Back to the events', asleep: 'Asleep', states: { out: 'Unconscious', bound: 'Tied up', locked: 'Locked in', ill: 'Poisoned, ill or badly wounded' }, free: 'Set free', body: 'The body', carriedBy: (n) => `Carried by ${n}`, bodyKnown: (l) => `Who knows of it: ${l}`, bodyUnknown: 'Nobody knows of this death yet.', limitsDefault: 'Nothing entered yet. An ordinary person is assumed.', mood: (m) => `Mood: ${m}`, died: (d, clock) => `Died on day ${d}, ${clock}`, plan: (p) => `Plans: ${p}`, whisper: (n) => `Whisper a thought to ${n} …`, thought: 'Thought', whisperSend: 'Whisper', whispered: (n) => `${n} now has this thought`,
    health: 'Health', hunger: 'Hunger', thirst: 'Thirst', fatigue: 'Fatigue', stress: 'Stress', self: (n) => `What ${n} thinks by now`, carries: 'Carries', nothing: 'Nothing.', takeAway: (i) => `Take away ${i}`, hid: (l) => `Secretly hidden: ${l}`, give: 'Slip to them', views: 'View of the others', about: (n) => `Who ${n} is`,
    memories: 'Strongest memories', forget: 'Forget', fate: 'Fate', moveLabel: 'Put somewhere else', isHere: (p) => `Is here: ${p}`, move: (p) => `Move to: ${p}`, kill: 'Let die', killAsk: (n) => `Really let ${n} die?`, killCause: 'sudden death', revive: 'Bring back to life',
  },

  errors: {
    login: () => 'Please log in', wrong_password: () => 'That password is wrong', short_password: (p) => `The password needs at least ${p.min} characters`, too_many: (p) => `Too many attempts. Please wait ${p.seconds} s.`, setup_elsewhere: () => 'This only works on the computer that runs the server',
    internal: (p) => `Something went wrong: ${p.detail}`, server_down: () => 'The server does not answer. Is “npm start” still running?', cut_off: () => 'The connection was cut', bad_request: () => 'The request was invalid', too_large: () => 'That is too large', invalid: (p) => `Invalid value: ${p.detail}`, not_found: () => 'Not found',
    places_full: () => 'A world cannot have more than 16 places.', no_run: () => 'This world does not exist', no_draft: () => 'This draft does not exist', no_step: () => 'This moment does not exist', no_person: () => 'This person does not exist', no_place: () => 'This place does not exist', no_item: () => 'That no longer exists', is_dead: (p) => `${p.name} is dead`, still_alive: (p) => `${p.name} is still alive`, duplicate: (p) => `“${p.name}” already exists`, age: () => 'Everybody has to be at least 18',
    model_asleep: () => 'The model is off. The world waits and goes on by itself as soon as it runs. To have the lab start it: “Pause time” and “Bring to life” again.',
    model_gone: () => 'The model was stopped, so the world stands still. “Bring to life” starts it again.', model_status: (p) => `The model answers with error ${p.status}.`, model_timeout: () => 'The model took too long to answer.', model_unreachable: () => 'The model cannot be reached.', model_failed: () => 'The model gave no usable answer.', answer_too_long: () => 'An answer of the model was too long.',
  },
};
