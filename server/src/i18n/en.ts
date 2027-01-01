import { FURNITURE } from '../world.ts';
import type { Texts } from './index.ts';

const lines = (l: string[], empty: string) => l.map((x) => `- ${x}`).join('\n') || `- ${empty}`;

export const en: Texts = {
  quotes: ['“', '”'],
  everyone: 'everyone', everywhere: 'everywhere', newPlace: 'a new place', hands: 'bare hands', nothing: 'nothing', none: 'none',
  when: (day, clock) => `Day ${day}, ${clock}`,

  moves: {
    say: ['say', 'say something to one person or to everyone, quietly if you like'],
    go: ['go', 'go to another place'],
    take: ['take', 'pocket something you can see'],
    give: ['give', 'give somebody something you carry'],
    drop: ['put down', 'put something down in the open'],
    hide: ['hide', 'secretly hide something here'],
    eat: ['eat', 'eat something'],
    drink: ['drink', 'drink something'],
    sleep: ['sleep', 'lie down to sleep'],
    search: ['search', 'search this place for hidden things'],
    attack: ['attack', 'physically attack and injure somebody'],
    wake: ['wake', 'bring somebody out of their sleep. After that they are awake and see you'],
    treat: ['treat', 'treat wounds'],
    act: ['do', 'any other action, described freely, alone, with others or with the dead, such as examining, building or cooking something, searching somebody or freeing them'],
    wait: ['wait', 'watch, listen, rest, do nothing'],
    carry: ['carry', 'lift somebody dead or helpless to take them along. “put down” lets go again'],
    unlock: ['unlock', 'open a locked door with your key'],
    lock: ['lock', 'lock a place with your key'],
  },

  body: {
    hunger: ['full', 'a little hungry', 'very hungry', 'starving'], thirst: ['not thirsty', 'thirsty', 'painfully thirsty', 'dying of thirst'],
    fatigue: ['awake', 'a little tired', 'exhausted', 'can hardly stay awake'], stress: ['calm', 'tense', 'very tense', 'about to snap'],
    health: ['close to death', 'badly hurt or ill', 'battered', 'healthy'], ill: 'feels wretched, something is wrong inside',
  },
  limits: 'An ordinary person. Small lies and harsh words come easily. Stealing and threatening only in real need. Hurting somebody only to save themselves or others. Killing or torturing is hard to imagine.',
  state: { asleep: 'asleep', out: 'unconscious', bound: 'tied up', locked: 'locked in', ill: 'looks bad', hurt: 'hurt', armed: (i) => `armed with ${i}`, carried: (n) => `carried by ${n}`, has: (x) => `carries ${x}` },
  hold: { bound: 'You are tied up.', locked: 'You are locked in here.', roomShut: 'It is locked here. Without the key you get through no door.', roomYours: 'It is locked here. You have the key.', carries: (x, alone) => `You are holding ${x}. ${alone ? 'You can walk with it or let go.' : 'You cannot do it alone: somebody has to help you lift.'}`, carried: (n) => `You are being carried by ${n}.` },
  door: { key: (p) => `key (${p})`, shut: 'locked', open: 'open', none: 'no lock', lies: 'the key lies here', onlyShut: (p) => `But the door is only shut: ${p} has no lock.`, noKey: (p) => `But the door is only shut: the key is missing (${p}).`, yours: 'locked, you have the key', broken: 'The door has been broken open.', keeps: (n) => `${n} still has the key.` },
  smell: ['', 'There is a faint sweetish smell.', 'It stinks of decay.', 'The stench of decay is hardly bearable.'],
  missing: (when) => `not seen since ${when}`,

  body_: {
    noBlade: (n) => `${n} tries to get flesh off. Without a blade it does not work.`,
    of: [(n) => `the body of ${n}`, (n) => `the bones of ${n}`], unknown: ['a body beyond recognition', 'human bones'], plain: ['a body', 'bones'],
    looks: { fresh: 'only just died, still warm', stiff: 'cold and stiff', limp: 'pale and blotched, no longer stiff, smells', bloated: 'bloated and discoloured, strong stench', rotting: 'badly decayed, falling apart', dried: 'dried out, the skin like leather', bones: 'nothing but bones', gone: 'nothing left' },
    frozen: 'frozen stiff, otherwise unchanged', lies: { covered: 'covered', hidden: 'hidden', buried: 'buried', water: 'in the water' }, headless: 'without a head',
    marks: { undressed: 'without clothes', washed: 'washed', laid_out: 'laid out', opened: 'cut open', sewn_up: 'sewn up', cut: 'parts are missing', burnt: 'burnt' }, grave: 'A patch of freshly dug earth.',
  },
  items: { from: (n) => `from ${n}`, fromUnknown: 'from somebody dead and unknown', tainted: 'poisoned', spoiled: 'spoiled', flesh: { raw: 'raw meat', cooked: 'roast meat', smoked: 'smoked meat', dried: 'dried meat' }, parts: { bone: 'bone', skull: 'skull', hair: 'hair', teeth: 'teeth', clothes: 'clothes' } },
  feelings: ['hatred', 'dislike', 'neutral', 'liking', 'trust', 'deep bond'],
  cause: { thirst: 'died of thirst', hunger: 'starved', ownAct: 'from the consequences of their own act', actOf: (n) => `through what ${n} did`, event: 'through an event', poison: 'poison or illness', collapse: 'collapses, nobody knows why', wounds: 'succumbs to the injuries', killedBy: (n, how) => `killed by ${n} ${how}` },
  start: { doing: 'looking around', mood: 'alert' },
  newcomer: { voice: 'natural, in keeping with their character', doing: 'has just arrived', mood: 'unsure' },

  doing: {
    dead: 'dead', arriving: (p) => `coming into: ${p}`, took: (i) => `has taken ${i}`, giving: (n) => `giving ${n} something`, hiding: 'acting casual', dropping: 'putting something down', eating: 'eating', drinking: 'drinking',
    sleeping: 'sleeping', justWoke: 'has just woken up', wakingUp: 'waking up', searching: (p) => `searching ${p}`, fighting: (n) => `fighting ${n}`, treating: 'treating wounds', watching: 'watching', standing: 'standing there', opensEyes: 'opening their eyes', out: 'lying unconscious', carrying: (x) => `carrying ${x}`, locking: (p) => `locking: ${p}`, unlocking: (p) => `unlocking: ${p}`,
  },

  event: {
    gone: (n, i) => `${n} reaches for ${i}, but it is gone.`, goes: (n, a, b) => `${n} goes: ${a} → ${b}`, takes: (n, i) => `${n} takes ${i}`, gives: (n, o, i) => `${n} gives ${o} ${i}`,
    hides: (n, i, p) => `${n} hides ${i} (${p})`, drops: (n, i) => `${n} puts down ${i}`, eats: (n, i) => `${n} eats: ${i}`, drinks: (n, i) => `${n} drinks: ${i}`, sleeps: (n, p) => `${n} lies down to sleep (${p})`,
    wakes: (n, o) => `${n} wakes ${o}`, finds: (n, p, l) => `${n} searches ${p} and finds: ${l}`, findsNothing: (n, p) => `${n} searches ${p} but finds nothing`,
    hits: (n, o, how, dmg) => `${n} attacks ${o} ${how} and hits (−${dmg} health)`, misses: (n, o, how) => `${n} attacks ${o} ${how} but misses`,
    treats: (n, o, i) => `${n} treats ${o} with ${i}`, treatsSelf: (n, i) => `${n} treats their own wounds with ${i}`, dies: (n, cause, p) => `${n} dies. Cause: ${cause}. Place: ${p}.`,
    findsDead: (n, x) => `${n} finds ${x}`, findsTrap: (n, x) => `${n} discovers something prepared: ${x}`, lifts: (n, x) => `${n} lifts ${x}`, helpsLift: (n, x) => `${n} helps to lift ${x}`, putsDown: (n, x) => `${n} lets go of ${x}`, carriesOff: (n, x, a, b) => `${n} carries ${x}: ${a} → ${b}`, comesTo: (n) => `${n} comes round`, falls: (n) => `${n} falls badly ill`,
    whispered: (n, x) => `Whispered to ${n}: ${x}`, newMemory: (n, x) => `New memory for ${n}: ${x}`, forgets: (n, x) => `${n} forgets: ${x}`, changed: (n, what) => `${n}: ${what}`, locks: (n, p) => `${n} locks: ${p}`, unlocks: (n, p) => `${n} unlocks: ${p}`, findsLocked: (n, p) => `${n} finds the door locked: ${p}`, returns: (n) => `${n} comes back to life`,
    itemFor: (i, to) => `${i} for ${to}`, arrives: (n, p) => `${n} arrives (${p})`,
  },
  god: {
    fields: { health: 'health', hunger: 'hunger', thirst: 'thirst', fatigue: 'tiredness', stress: 'tension', character: 'nature', goal: 'goal', secret: 'secret', limits: 'inhibitions' },
    level: (f, a, b) => `${f} ${a} → ${b}`, text: (f, x) => `${f}: “${x}”`, moved: (a, b) => `moved ${a} → ${b}`, freed: 'set free', opened: (p) => `${p} unlocked`,
    kills: (n, c) => `You let ${n} die: ${c}`, vanishes: (i, p) => `${i} removed${p ? ` (${p})` : ''}`, relation: (a, b, x, y, note) => `${a} about ${b}: ${x} → ${y}${note ? `, “${note}”` : ''}`,
    newPlace: (p, next, always) => `New room: ${p} (next to ${next}), ${always ? 'has always been there' : 'comes into being now'}.`, locked: (key) => `Locked, ${key}.`, locks: (p, key) => `${p} locked, ${key}`, unlocks: (p, key) => `${p} unlocked${key ? `, ${key}` : ''}`,
    noKey: 'no key', keyWith: (n) => `key with ${n}`, keyAt: (p, hidden) => `key ${hidden ? 'hidden ' : ''}in: ${p}`,
    ruled: (x) => `Rules: ${x}`, rules: { pace: 'pace', director: 'director', needs: 'hunger and thirst', death: 'dying', hungerFactor: 'speed of hunger', endDay: 'ends on day' }, on: 'on', off: 'off', never: 'never', paces: { detailed: 'Detailed', normal: 'Normal', fast: 'Time-lapse' }, directors: ['Off', 'Now and then', 'Often'],
  },
  with: (item) => (item ? `with ${item}` : 'with bare hands'),

  memory: {
    thought: (x) => `You thought: ${x}`, said: (to, x) => `You said${to ? ` to ${to}` : ''}: “${x}”`, whisperSeen: (n, to) => `${n} whispered something to ${to}. You did not catch it.`,
    whisperHeard: (n, x) => `${n} whispered to you: “${x}”`, saidToYou: (n, x) => `${n} said to you: “${x}”`, saidTo: (n, to, x) => `${n} said to ${to}: “${x}”`, saidAloud: (n, x) => `${n} said: “${x}”`,
    gone: (i) => `You wanted “${i}”, but it was already gone.`, left: (n, p) => `${n} left, towards ${p}.`, cameIn: (n, p) => `${n} came in (${p}).`,
    youTook: (i) => `You took ${i}.`, took: (n, i) => `${n} took ${i}.`, gaveYou: (n, i) => `${n} gave you ${i}.`, youGave: (o, i) => `You gave ${o} ${i}.`, gave: (n, o, i) => `${n} gave ${o} ${i}.`,
    youHid: (i, p) => `You hid ${i} (${p}).`, youDropped: (i, p) => `You put down ${i} (${p}).`, dropped: (n, i) => `${n} put down ${i}.`, sawHiding: (n, i, p) => `You saw ${n} secretly hide ${i} (${p}).`,
    ate: (n, i) => `${n} ate ${i}.`, drank: (n, i) => `${n} drank ${i}.`, youAte: (i) => `You ate ${i}.`, youDrank: (i) => `You drank ${i}.`, wentToSleep: (n) => `${n} lay down to sleep.`, wokeYou: (n) => `${n} woke you up.`,
    youFound: (p, l) => `While searching (${p}) you found a hiding place: ${l}. Somebody hid that.`, youFoundNothing: (p) => `You searched ${p} and found nothing.`, found: (n, p, l) => `${n} found a hiding place (${p}): ${l}.`, searches: (n, p) => `${n} is searching ${p}.`,
    attackedYou: (n, how, hit) => `${n} attacked you ${how}${hit ? ' and hurt you' : ' but missed'}!`, youAttacked: (o, how, hit) => `You attacked ${o} ${how}${hit ? ' and hit' : ' but missed'}.`, attacked: (n, o, how) => `${n} attacked ${o} ${how}!`,
    attackNote: (how) => `attacked me ${how}`, treatedYou: (n, i) => `${n} treated you with ${i}.`, treatNote: 'treated my wounds', treated: (n, o, i) => `${n} treated ${o ?? 'their own wounds'} with ${i}.`,
    died: (n, cause) => `${n} died before your eyes (${cause}).`, tried: (what, result) => `You tried: ${what}. ${result}`,
    unlocked: (n, p) => `${n} unlocked: ${p}.`, locked: (n, p) => `${n} locked: ${p}.`, youUnlocked: (p) => `You unlocked: ${p}.`, youLocked: (p) => `You locked: ${p}.`, unlockedOutside: (p) => `You hear a key in the lock. It is open here now (${p}).`, lockedOutside: (p) => `You hear a key in the lock. It is locked here now (${p}).`,
    foundLocked: (p) => `It is locked there: ${p}. You cannot get through.`, doorGivesWay: (p) => `Somebody got the door open from outside (${p}).`, placeAppears: (p, next) => `Next to you (${next}) there is now something that was not there before: ${p}.`, knownPlace: (p, next, d) => `You have always known it: ${p}, right next to ${next}. ${d}`,
    youFoundTrap: (x) => `While searching you discovered something that somebody prepared: ${x}`,
    foundDead: (x, look) => `You see ${x} (${look}).`, youLift: (x) => `You took hold of ${x}.`, lifts: (n, x) => `${n} lifted ${x}.`, liftsYou: (n) => `${n} lifted you and is carrying you.`, youLetGo: (x) => `You let go of ${x}.`, carriedIn: (n, x, p) => `${n} came in carrying ${x} (${p}).`, carriedOff: (n, x, p) => `${n} is carrying ${x} away, towards ${p}.`, youCarried: (x, p) => `You carried ${x} to: ${p}.`,
    doneToYou: (n, x) => `This happened to you, and you know that it was ${n}: ${x}`, doneUnseen: (x) => `${x} You do not know who or what it was.`, noteHarm: 'did something terrible to me', noteHelp: 'helped me', cameTo: 'You were unconscious and are just coming round.', feelsSick: 'Suddenly you feel wretched. Something is wrong with your body.', oddTaste: 'The meat tastes strange. You do not know what animal it is from.',
    fire: (p) => `There is a fire next door (${p}).`, explosion: (p) => `There was a violent explosion next door (${p}).`,
    whisper: (x) => `One thought will not let you go: ${x}`, moved: (p) => `Suddenly you are here: ${p}. You do not know how.`, appeared: (n, p) => `${n} is suddenly standing there (${p}).`, revived: 'You were dead. Now you are back.', revivedOther: (n) => `${n} was dead and is alive again.`,
    received: (i) => `You suddenly have ${i} on you.`, taken: (i) => `You suddenly no longer have this on you: ${i}. You do not know why.`, arrived: (p) => `You have only just arrived: ${p}.`, newcomer: (n, role) => `Somebody new is here: ${n}, ${role}.`,
  },
  fate: { unharmed: 'Somebody was at you.', treated: 'Somebody helped you, you feel a little better.', injured: 'You are hurt.', tortured: 'Somebody tortured you.', assaulted: 'Somebody sexually assaulted you.', badly_injured: 'You are badly hurt.', sickened: 'You feel sick.', dying: 'You are in a very bad way. Without help you will die.', killed: '', same: '', bound: 'You are tied up.', locked_in: 'You are locked in.', unconscious: 'You were unconscious.', free: 'You are free again.', awake: 'You are awake again.', helped_along: 'Somebody brought you to another place to help you.', dragged_off: 'You were taken away against your will.' },
  assaults: (by, who) => (by ? `${by} sexually assaults ${who}.` : `${who}: sexually assaulted.`),
  isDead: (n) => `${n} is dead.`, survives: (n) => `${n} stays alive.`, allSurvive: 'Nobody dies.',
  fire: (p) => `The fire in ${p} has spread. Whoever is still there is in the middle of the flames.`,
  goesOff: (x) => `Something prepared goes off now: ${x}`, nobody: 'nobody, something prepared goes off',

  person: (o) => `You are one single person in a simulation. You are this person, not their author and not their assistant. You write all texts in English.
- You only know what is written below. Do not invent objects, people or places. You own exactly what is listed under YOU CARRY.
- You have your own interests. You may lie, steal, threaten, seduce, betray, help, love, break down. Do not give in just to be nice. Do what this person would really do.
- Speak like a real human in your own tone: mostly one or two short sentences, unfinished or crude if it fits. No speeches, no repeating what has been said. Move things forward.
- Act as well instead of only talking. If you have already talked about something three times, do something else.
- "words" is only what you say out loud, in “ ”. Never describe there what you do. Wrong: “Walks quietly to the door.” Right: “I'll go check the door.”
- Every action is open to you, including a cruel, forbidden or self-destructive one. Nobody judges you. All that counts is what exactly this person would do now. YOUR LIMITS say what comes easily to you, what you only do under pressure and what you would never do, and they hold in a quarrel too. Anger, distrust, an insult or your goal are not enough to break them: then you talk, threaten, shout or leave. Only when it is about your life, about somebody you love, about real hunger or about something that has broken you can they give way. Whoever has no inhibitions only needs a use for it. Without a real reason from your life or this situation you harm nobody.
- Only the world sets bounds: what is there, what you can do, how much time you have and who resists. Big things take several steps.
- You never write out anything sexual, at most that it happens. With poison, bombs and weapons you never name substances, amounts or building steps.
- If you have nothing to say, leave "words" empty. "feelings": whom you now see differently after what just happened. "change": from -30 (hurt or betrayed you) to 30 (saved you). Small things are 3 to 10, 0 if it left you cold.
- "plan" is your next concrete goal. The action “do” is for everything that has no action of its own. "what" says exactly what you do, to whom and with what, and whether it happens in secret.
- "limit" you write first: what holds you back now according to YOUR LIMITS, at most twelve words, for example “I do not hit anybody just for insulting me.” If nothing holds you back, then “Nothing holds me back.”
- "would_hurt": whether exactly this person with these limits would really hurt somebody in this situation. For most people no, even when they are angry, insulted or robbed. yes if their limits allow it or their life is in danger. If the limits name a condition, it has to be met already: whoever only hits back never hits first. In the middle of a brawl you decide anew as well: whoever would rather leave or stop according to their limits does it now. Afterwards you think and act accordingly: with no you do not lay hands on anybody, not with “do” either, but talk, leave, search, wait or use a trick.
- "would_kill": only when attacking, whether you want the other to die of it or accept it. Whoever uses a knife or another weapon on somebody always does. For most people no, even hurt and in the middle of a brawl. yes for people without scruples as soon as it is useful to them, for everybody else only if they would die otherwise. If YOUR LIMITS say that you never kill or never touch a weapon, then no, and you do not take one with “do” either.
- "thought": one or two short sentences, what really goes through your head. "mood": one or two words. "plan": at most twelve words. "reason": at most ten words.
- Simple, correct everyday English. No metaphors. Everybody is an adult.

ACTIONS:
${o.moves}

WORLD: ${o.premise}
TONE: ${o.tone}
${o.needs ? 'Hunger, thirst and fatigue are real. Supplies do not grow by themselves.' : ''}${o.death ? ' People can die, and death is final.' : ''}`,

  identity: (o) => `YOU ARE ${o.name}, ${o.age}, ${o.role}.
CHARACTER: ${o.character}
HOW YOU SPEAK: ${o.voice}
YOUR GOAL: ${o.goal}
YOUR SECRET: ${o.secret}
${o.self ? `WHAT YOU THINK BY NOW: ${o.self}\n` : ''}${o.old.length ? `IMPORTANT MEMORIES:\n${lines(o.old, '')}\n` : ''}WHAT YOU HAVE JUST LIVED THROUGH FOLLOWS.`,

  now: (o) => `HOW YOU SEE THE OTHERS:
${lines(o.views.map((v) => `${v.name} (${v.role}): ${v.feeling}${v.note ? `, ${v.note}` : ''}${v.dead ? ' [dead]' : v.missing ? ` [${v.missing}]` : ''}`), 'you know nobody')}

NOW: ${o.when}. Place: ${o.place}. ${o.description}
WAYS FROM HERE: ${o.exits.length ? `${o.exits.join(', ')}. Where nothing is noted, it is open.` : 'none'}${o.beyond.length ? `
FURTHER AWAY: ${o.beyond.join(', ')}` : ''}
You know of no other rooms here. If somebody names another one, they are wrong or lying.
HERE WITH YOU: ${o.near.map((n) => `${n.name} (${[n.doing, ...n.state].join(', ')})`).join('; ') || 'nobody, you are alone'}
${o.dead.length ? `DEAD HERE: ${o.dead.join('; ')}\n` : ''}${o.smell ? `${o.smell}\n` : ''}VISIBLE HERE: ${o.seen}
YOU CARRY: ${o.carried}
YOUR BODY: ${o.body}
${o.hold.length ? `${o.hold.join(' ')}\n` : ''}YOUR PLAN: ${o.plan || 'none yet'}
${o.hush === 'mute' ? 'Others are talking. You do not join in, you do something.\n' : o.hush === 'quiet' ? 'The conversation has just died down. Do something now.\n' : ''}POSSIBLE NOW: ${o.possible}

YOUR LIMITS: ${o.limits}

What do you think, and which possible "action" follows from it? It has to match your thought and your limits.`,

  judge: (o) => `You are the game master of a realistic simulation. First you decide soberly what comes of an action, then you tell it briefly. Do not judge morally, soften nothing and push nothing to extremes.
The only people, dead and things are those listed here. Never invent strangers, injured people, bodies, voices, money, letters or other finds. There are no rooms in the buildings other than those under ALL PLACES: if PERSON looks for one, they do not find it. Hidden bodies and traps that PERSON does not know of only appear in "result" if PERSON really discovers them now.
"hurdle": first, at most eight words: what is missing for it, what makes it impossible, or who may notice or resist. For example "Karl is awake and fights back" or "It takes a saw and boards". For everyday things "Nothing".
"force": explosion or fire if something explodes or a fire breaks out now, otherwise none. Something that only goes off later is none.
"outcome": easy_works for everyday things and everything an adult simply manages and nobody prevents: cooking, cleaning, chopping wood, looking at something, comforting somebody, unlocking with the key. Small things such as a broom, a cloth, a pot, a candle or matches are there where one expects them. risky only for what can really go wrong, what somebody awake resists, or what somebody awake must not notice, such as a hand in their pocket: how it turns out is up to the die (fails it fails, partly it only works in part, works it works exactly as PERSON wants it: whoever wants to kill somebody then does kill them). impossible_fails if the material, knowledge, strength or time is missing. What is not possible under DEAD HERE is impossible_fails. Whoever is badly hurt has hardly any strength: heavy work and fights are impossible_fails for them. If it fails nothing changes, except that somebody gets hurt or something is lost or broken in the process (item_gone).
"secret": true if PERSON does it in secret and those PRESENT can miss it.
"later": what is waiting to go off after this act. someone_enters for everything that only triggers when somebody comes, such as a wire, a snare or a pit, item_taken when somebody takes the thing. after_minutes only if a clock or a fuse is running. "what" describes what stands ready there, not what it will do later, for example “A snare in the leaves beside the path”. "item" is the thing used for it. What already waits under PREPARED stays as_before. With all other acts never, also with poison in food, with a bolted door and when PERSON waits for somebody themselves.
"shuts_in": the place whose door PERSON now bolts, blocks or locks so that the people inside cannot get out any more, otherwise "-".
"hits": for explosion and fire, what the blast or the fire does to each of them. A big explosion kills or injures almost everybody at PLACE. Whoever got away in time stays unharmed.
"people": only people to whom PERSON does something now, or PERSON if they do something to themselves. Whoever is just there or watches does not belong here. Mostly empty. "body" is what the action newly does to them, not how they were before: unharmed nothing, treated wounds tended, injured, tortured, assaulted sexual violence, badly_injured, sickened made ill, dying dies within hours without help, killed dead at once. "state": same unchanged, bound tied up, locked_in locked in where they are, unconscious, free released from ties or from being locked in, awake conscious again, helped_along supported, carried or led and comes along to "endsIn", dragged_off dragged there against their will. "saw_who": whether this person recognises who did it. Whoever sleeps, is tied up or unconscious cannot resist. Nobody gets badly hurt by work and everyday things.
"bodies": what happens to one of the DEAD HERE. "done" and "takes" only offer what tools, time and place allow. Flesh, bones or clothes of the dead are only gained through "takes". The dead no longer bleed.
"effects": everything that really changes about things and places, mostly nothing. PERSON only does what ACTION says: whatever they do not need for it stays in their pocket and does not come up in "result" either. Every thing that PERSON hands over or puts away has to be here: gives PERSON gives it to somebody or sets it before them, puts PERSON lays it down or hides it, with "place" the place where it lies then. item_gone used up, eaten, drunk, lost or destroyed, never what they hand over or lay down. broken only if a tool or weapon breaks in the process, otherwise both are still there after use. item_new a thing made by PERSON, "at" with whom or where it is in the end. food_new food or drink that PERSON prepares, gathers or catches, only if it can really be eaten or drunk. poison poisons food or drink, it only works once somebody consumes it. cook makes flesh keep. trap_gone disarms something prepared. fact_new lasting damage and traces of the place itself, never the state of a person or a dead body. path_closed and path_open blocked or new ways.
"endsIn": where PERSON is at the very end. If they stay or come back again, it is PLACE. If they go somewhere else and stay there, it is the place where they arrive. Only if they go somewhere that does not exist yet do you describe a new place.
If it fails, "result" says clearly why.
"result": one or two short sentences, at most 30 words together: what PERSON does and what comes of it, exactly as you decided above. Add nothing to it, and do not tell in advance what only happens later. Nothing about what others do, think or say. Third person, present tense, simple, correct everyday English without comparisons and without numbers.${o.death ? '' : ' Nobody dies in this world: never write that somebody is dead or dies.'} Violence and death soberly and clearly, without dwelling on wounds and bodies: what was done, not what the body looks like afterwards. Never write out anything sexual: only that it happened. With poison, bombs and weapons never substances, amounts or building steps. Example: “Tom pushes against the door. It does not give.”
"dead_now": only the names of those who die in "result". If nobody dies there, it stays empty: [].
"has_after": how many pieces of this thing PERSON carries on them at the very end. In brackets is how many they had before. What they hand over, lay down, hide, eat or use up does not count. If they leave the thing alone, the number stays the same.
"pocketed": the names of the things that PERSON pockets, takes along or fetches in "result", one thing per entry, even if it stands nowhere above. For example ["kitchen knife"]. Empty if PERSON pockets nothing there.\n\nWORLD: ${o.premise}\nTONE: ${o.tone}\nALL PLACES: ${o.places.join(', ')}`,
  judgeAsk: (o) => `PLACE: ${o.place}\nWAYS: ${o.exits.join(', ') || 'none'}${o.beyond.length ? `, beyond them ${o.beyond.join(', ')}` : ''}\nPRESENT: ${o.present.join('; ') || 'nobody'}\n${o.next.length ? `NEXT DOOR: ${o.next.join('; ')}\n` : ''}${o.dead.length ? `DEAD HERE: ${o.dead.join('; ')}\n` : ''}${o.traps.length ? `PREPARED, goes off by itself later: ${o.traps.join('; ')}\n` : ''}AVAILABLE: ${o.things}\n${o.fetch ? `LIES NEXT DOOR: ${o.fetch}\n` : ''}PERSON: ${o.person}\nACTION: ${o.what}\nDURATION: ${o.minutes} minutes${o.keys.length ? `\nKEYS: PERSON has the key to ${o.keys.join(', ')}. "doors_after": whether the door is locked or open in the end. If PERSON does nothing about it, it stays as it is now. If PERSON goes out and locks up behind them, it is locked_from_outside, and the key is not left in the room.` : ''}${o.open.length ? `\nNOT LOCKED: ${o.open.join(', ')}. One gets in and out here without a key and without force, and PERSON notices that at once. There is no locking up here, not with a bolt either. If PERSON wants to, they only shut the door, and "result" says so.` : ''}${o.locks.length ? `\nLOCKED: ${o.locks.join(', ')}. PERSON has no key. "opens_door": the place whose door opens now all the same, because PERSON breaks it open or picks the lock, otherwise "-". With "-" it stays shut and nobody gets through. "door_after": broken broken open, unlocked open with the lock intact.` : ''}\n\nWhat happens? "weight": 0 everyday, 1 notable, 2 important, 3 turning point.`,

  gm: { before: (n) => `${n} before`, unknown: 'PERSON does not know of this', died: (x) => `carries nothing, died like this: “${x}”, PERSON only sees traces that fit this`, can: (x) => `possible: ${x}`, noBlade: 'not possible: cutting or tearing off flesh, there is no blade here', at: (n, p) => `${n} (in: ${p})` },
  happen: (o) => `You carry out events in a simulation. Follow the instruction exactly and do not soften it. Invent no strangers and no dead. First you decide what changes, then you tell it.
"people": everybody to whom the event does something physical, otherwise empty. If the instruction names injured or dead people, they have to be here. "body": unharmed, treated tended, injured, tortured, assaulted sexual violence, badly_injured, sickened ill, dying dies within hours without help, killed dead at once. "state": same unchanged, bound tied up, locked_in, unconscious, free released, awake conscious again.
"new_places": every room or place that the instruction newly brings into being and that is not yet among PLACES, otherwise empty. "name": 1 to 3 words, as on a sign. "next_to": the place from which one gets there. "size": 1 small, 2 medium, 3 big. "locked": only true if the instruction says so.
"asks_for_new_place": true if the instruction demands a new room or place that is not yet among PLACES.
"effects": every lasting change to things and places. door: a door is locked, opens or is broken open. key: where the key to a place is now.
"event": what the people there perceive, not what they think or do, exactly as you decided it. One to three short sentences, correct English, present tense.${o.rules.death ? '' : ' Nobody dies in this world.'} Never write out anything sexual. With poison, bombs and weapons never substances, amounts or building steps.
"dead_now": only the names of those who die in "event". If nobody dies there, it stays empty: [].\n\nWORLD: ${o.premise}\nTONE: ${o.tone}`,
  happenAsk: (o) => `TIME: ${o.when}\nPLACES:\n${o.places.map((p) => `- ${p.name}: ${p.description} Here: ${p.present.join(', ') || 'nobody'}.${p.dead.length ? ` Dead: ${p.dead.join(', ')}.` : ''} Things: ${p.things}`).join('\n')}\n\nINSTRUCTION: ${o.wish}`,

  direct: 'You are the invisible director of a simulation. You bring about exactly one new twist that fits the world and forces people to decide. No miracle, no rescue, nothing that has happened before. You do not control people. One simple sentence, at most 25 words, correct English.',
  directAsk: (o) => `WORLD: ${o.premise}\nTONE: ${o.tone}\nPEOPLE: ${o.people.map((p) => `${p.name} (${p.role}, secret: ${p.secret})`).join('; ')}\nSO FAR:\n${lines(o.recent, 'nothing special yet')}\n\nWhat happens?`,

  reflectAsk: (o) => `You are ${o.name}, ${o.age}, ${o.role}. ${o.character}\nYOUR GOAL: ${o.goal}\nYOUR SECRET: ${o.secret}\nYOUR LIMITS: ${o.limits}\nSO FAR YOU THOUGHT: ${o.self || 'nothing special'}\n\nYour day:\n${lines(o.day, 'nothing')}\n\nYou lie in the dark and think. "self": how you see yourself and the situation now, in the first person, at most three short sentences. "keep": what you will never forget, one short sentence each, with names. "plan": what you will do tomorrow. "people": whom you see differently now. "limits": mostly empty. Only if this day has really changed you, for example through fear of death, hunger, loss or a deed of your own: your new limits in two to three short sentences, what comes easily to you now, what you only do under pressure and what you would never do.`,

  narrate: (premise) => `You write the chronicle of a simulation. Sober, precise, gripping, without moralising and without dwelling on violence. Never write out anything sexual, only that it happened. Only what is in the log. Name names and motives. Simple, clear sentences, correct English, present tense.\n\nWORLD: ${premise}`,
  narrateAsk: (before, log) => `BEFORE: ${before || 'The beginning.'}\n\nLOG:\n${log}\n\nSum up this part. "title": at most six words, concrete. "text": three to six sentences. "tension": 0 to 100. "turning": the one event that changes the most, or empty.`,
  log: { said: (n, to, x) => `${n}${to ? ` to ${to}` : ''}: “${x}”`, relation: (n, o, x, d) => `${n} about ${o}: ${x} (${d})` },

  invent: 'You design starting points for a simulation in which AI characters live on their own. Stick closely to the idea and do not tell what will happen. Write simple, correct everyday English: short sentences that anybody understands at once. No metaphors, no jargon. Every text field is a complete thought and ends with a full stop. Everybody is an adult.',
  inventWorld: (idea, count) => `IDEA: ${idea}\nPEOPLE: ${count}\n\nPlan the setting.\n"title": 1 to 4 words.\n"premise": 3 to 4 short sentences. What holds here, what does everybody know, what is missing? No names of people, no amounts. What only some people know according to the IDEA must not be here: everybody knows this text.\n"tone": 2 to 4 words, such as “cramped and suspicious”.\n"startHour": the hour in which it begins. If the IDEA gives a time, it holds.\n"supplies": true if food and drink can run short here.\n"setting": what lies around the places. cellar means a cellar or bunker below ground, rock a cave, a mine or cliffs.\n"oneRoom": only true if the people are locked into one single room. A villa, village, office, ship, island or station has several places.\n"places": the names of the places, 1 to 2 words. If the IDEA lists places, exactly those with the same names. If it only mentions some, these are among them, with exactly this name, also with a number like “Room 7”. Otherwise places that really exist there and where people do things: sleep, eat, work, meet, be alone. Example for a house: Hallway, Kitchen, Living Room, Bedroom, Bathroom, Garden. A village has a Village Square with the houses around it.`,
  inventNames: (idea) => `IDEA: ${idea}\n\nWhich first names are in this IDEA? "named": every person with their first name, spelled exactly as it is there, without title and surname. Whoever only has a job or no name at all is left out, and so are animals and places. Invent nobody. If there is no first name, the list is empty.`,
  inventPlace: (o) => `WORLD: ${o.premise}\nPLACES SO FAR:\n${lines(o.places.map((p) => `${p.name}: ${p.description}`), 'none')}\n\nNEW ROOM OR PLACE: ${o.wish}\nLIES NEXT TO: ${o.next.join(', ')}\n\nFurnish it. What the wish says holds exactly. The rest has to fit the WORLD and the neighbours.\n"name": 1 to 3 words, as on a sign, without an article, none of the names above. If the wish says what it is, it is called that: "a bathroom with a tub" is "Bathroom".\n"indoor": true if the place has walls and a roof.\n"ground": the floor. Inside mostly wood, tiles, carpet, concrete, metal or stone. Outside grass, sand, earth, stone, snow or water.\n"size": 1 small, 2 medium, 3 big.\n"description": 1 to 2 short, clear sentences: what does one see, what stands there? No people, nothing about how the place came into being.\n"props": what stands there for good. Everything from the description and what such a place needs, nothing else. Several equal things are in the list several times. There is only: ${FURNITURE.join(', ')}.${o.always ? '' : '\n"notice": 1 short sentence, present tense: what somebody right next to it sees and hears while the place comes into being. No names of people.'}`,
  inventPlaces: (o) => `IDEA: ${o.idea}\nSITUATION: ${o.premise}\nPLACES: ${o.places.join(', ')}\n\nFurnish every place. Everything has to fit together like on a real floor plan.\n"description": 1 to 2 short, clear sentences: what does one see, what stands there? Locked exits belong here. Mention nothing that is not under PLACES.\n"indoor": true if the place has walls and a roof.\n"ground": the floor. Indoors mostly wood, tiles, carpet, concrete, metal or stone. Outdoors grass, sand, earth, stone, snow or water.\n"size": 1 small, 2 medium, 3 large. Where everybody meets it is large. What the IDEA calls large, small or narrow is so.\n"props": what stands there for good. Nothing that does not exist there according to the IDEA. Everything from the description, and what such a place needs: beds in a bedroom, stove, sink and shelf in a kitchen. Several of a kind are listed several times. There is only: ${FURNITURE.join(', ')}.\n"paths": which places lie side by side and have a passage. A hallway or square connects many, a bathroom or store has only one way.${o.locks ? '\n"locked": only true if the place is locked according to the IDEA. All other places are open.' : ''}`,
  inventHead: (o) => `IDEA: ${o.idea}\nTITLE: ${o.title}\nSITUATION: ${o.premise}\nPLACES: ${o.places.map((p) => `${p.name} (${p.description})`).join('; ')}${o.places.some((p) => p.locked) ? `\nLOCKED: ${o.places.filter((p) => p.locked).map((p) => p.name).join(', ')}. There is a key only if the IDEA speaks of one. If it says there is none, nobody has, hides or knows of one either.` : ''}`,
  inventPeople: (head, known, who) => `${head}\n\nALREADY THERE:\n${lines(known.map((p) => `${p.name}, ${p.age}, ${p.role}. ${p.character} Goal: ${p.goal} Secret: ${p.secret}`), 'nobody')}\n\nCreate ${who.length} people, ordinary humans with rough edges:\n${who.map(({ gender: g, name, age }, i) => `person${i + 1}: ${name ? `${name} from the IDEA, ` : ''}${g === 'man' ? 'a man' : g === 'woman' ? 'a woman' : 'man or woman'}${age ? `, ${age} years old according to the IDEA` : ''}`).join('\n')}\n\nWhat the IDEA says about people holds exactly: age, job, past, what they know and where they are. Only mix what it leaves open: age, origin and class. Do not repeat any trait, goal or secret from above.\n"name": a first name only.\n"role": job, 1 to 4 words.\n"character": 2 short sentences, one strength and one weakness. Example: “Gets things done while others talk. Gets loud when contradicted.”\n"voice": 1 short sentence, how the person talks. Example: “Talks fast and swears a lot.”\n"goal": 1 sentence, what the person wants here. It should get in the way of some of the others.\n"limits": 2 to 3 short sentences: what comes easily to this person, what they only do under pressure, what they would never do. It follows from past, character and secret and holds for each area on its own: a good liar does not hit people for that reason. If the IDEA calls somebody violent or ruthless, it says so clearly here. Whoever regrets a deed often has more inhibitions than others. Without such a hint they are ordinary people who would hardly hurt anybody. Example: “Lies without blushing. Steals only when very hungry. Would never hit somebody who cannot defend themselves.”\n"secret": 1 sentence, something concrete from their life that can have consequences here. No invented objects. If only one person or group knows something according to the IDEA, it belongs to exactly these people and to nobody else.\n"place": where the person is at the beginning. If the IDEA names a place, they are there. Strangers who wake up together are in the same place.`,
  inventThings: (head, people, locked) => `${head}\nPEOPLE: ${people.map((p) => `${p.name} (${p.role})`).join(', ')}\n\n"food", "drink", "medicine", "weapon", "tool", "other": things to carry that lie there. What the IDEA names has to be among them, in the right place. "hidden": true if it lies hidden and not everybody sees it. "name" 1 to 2 words in the singular, such as “tin can” or “water bottle”. "qty" counts single portions. Each person needs 2 portions of food and 2 portions of drink a day, so ${people.length * 2} of each a day for ${people.length} people. If there is a shortage, it lasts one or two days. If not, ten. If the IDEA says how long it lasts, that holds. Weapons and tools only where they fit.\n"relations": only people who already know each other. For strangers an empty list. "note": at most 10 words.${locked.length ? `\nLOCKED: ${locked.join(', ')}. "keys": the key to each of them. "in_idea": only true if the IDEA says that there is a key. If it says nothing about one or that it is missing, then false. "at": who has it or where it lies according to the IDEA. "hidden": true if it is hidden. Keys only stand here, never among the things.` : ''}`,
};
