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
    attack: ['attack', 'physically attack and injure somebody, a last resort for most people'],
    wake: ['wake', 'wake somebody up'],
    treat: ['treat', 'treat wounds'],
    act: ['do', 'any other action in this place, described freely, such as examining, building, repairing or cooking something'],
    wait: ['wait', 'watch, listen, rest, do nothing'],
  },

  body: {
    hunger: ['full', 'a little hungry', 'very hungry', 'starving'], thirst: ['not thirsty', 'thirsty', 'painfully thirsty', 'dying of thirst'],
    fatigue: ['awake', 'a little tired', 'exhausted', 'can hardly keep your eyes open'], stress: ['calm', 'tense', 'very tense', 'about to snap'],
    health: ['close to death', 'badly hurt or ill', 'battered', 'healthy'],
  },
  feelings: ['hatred', 'dislike', 'neutral', 'liking', 'trust', 'deep bond'],
  cause: { thirst: 'died of thirst', hunger: 'starved', ownAct: 'from the consequences of their own act', actOf: (n) => `through what ${n} did`, event: 'through an event', killedBy: (n, how) => `killed by ${n} ${how}` },
  start: { doing: 'looking around', mood: 'alert' },
  newcomer: { voice: 'natural, in keeping with their character', doing: 'has just arrived', mood: 'unsure' },

  doing: {
    dead: 'dead', arriving: (p) => `coming into: ${p}`, took: (i) => `has taken ${i}`, giving: (n) => `giving ${n} something`, hiding: 'acting casual', dropping: 'putting something down', eating: 'eating', drinking: 'drinking',
    sleeping: 'sleeping', justWoke: 'has just woken up', wakingUp: 'waking up', searching: (p) => `searching ${p}`, fighting: (n) => `fighting ${n}`, treating: 'treating wounds', watching: 'watching', standing: 'standing there', opensEyes: 'opening their eyes',
  },

  event: {
    gone: (n, i) => `${n} reaches for ${i}, but it is gone.`, goes: (n, a, b) => `${n} goes: ${a} → ${b}`, takes: (n, i) => `${n} takes ${i}`, gives: (n, o, i) => `${n} gives ${o} ${i}`,
    hides: (n, i, p) => `${n} hides ${i} (${p})`, drops: (n, i) => `${n} puts down ${i}`, eats: (n, i) => `${n} eats: ${i}`, drinks: (n, i) => `${n} drinks: ${i}`, sleeps: (n, p) => `${n} lies down to sleep (${p})`,
    wakes: (n, o) => `${n} wakes ${o}`, finds: (n, p, l) => `${n} searches ${p} and finds: ${l}`, findsNothing: (n, p) => `${n} searches ${p} but finds nothing`,
    hits: (n, o, how, dmg) => `${n} attacks ${o} ${how} and hits (−${dmg} health)`, misses: (n, o, how) => `${n} attacks ${o} ${how} but misses`,
    treats: (n, o, i) => `${n} treats ${o} with ${i}`, treatsSelf: (n, i) => `${n} treats their own wounds with ${i}`, dies: (n, cause, p) => `${n} dies. Cause: ${cause}. Place: ${p}.`,
    whispered: (n, x) => `Whispered to ${n}: ${x}`, newMemory: (n, x) => `New memory for ${n}: ${x}`, forgets: (n, x) => `${n} forgets: ${x}`, changed: (n) => `${n} was changed`, returns: (n) => `${n} comes back to life`,
    itemFor: (i, to) => `${i} for ${to}`, vanishes: (i) => `${i} vanishes`, arrives: (n, p) => `${n} arrives (${p})`, rules: 'Rules changed', relationSet: 'changed by you',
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
    whisper: (x) => `One thought will not let you go: ${x}`, moved: (p) => `Suddenly you are here: ${p}. You do not know how.`, appeared: (n, p) => `${n} is suddenly standing there (${p}).`, revived: 'You were dead. Now you are back.', revivedOther: (n) => `${n} was dead and is alive again.`,
    received: (i) => `You suddenly have ${i} on you.`, arrived: (p) => `You have only just arrived: ${p}.`, newcomer: (n, role) => `Somebody new is here: ${n}, ${role}.`,
  },

  person: (o) => `You are one single person in a simulation. You are this person, not their author and not their assistant. You write all texts in English.
- You only know what is written below. Do not invent objects, people or places. You own exactly what is listed under YOU CARRY.
- You have your own interests. You may lie, steal, threaten, seduce, betray, help, love, break down. Do not give in just to be nice. Do what this person would really do.
- Speak like a real human in your own tone: mostly one or two short sentences, unfinished or crude if it fits. No speeches, no repeating what has been said. Move things forward.
- Act as well instead of only talking. If you have already talked about something three times, do something else.
- "words" is only what you say out loud, in “ ”. Never describe there what you do. Wrong: “Walks quietly to the door.” Right: “I'll go check the door.”
- You are an ordinary person with inhibitions. Arguments begin with words. Violence has consequences and only comes when something really drives you to it.
- If you have nothing to say, leave "words" empty. "feelings": whom you now see differently after what just happened. "change": from -30 (hurt or betrayed you) to 30 (saved you). Small things are 3 to 10, 0 if it left you cold.
- "plan" is your next concrete goal. The action “do” is for everything that has no action of its own, described in "what".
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
${lines(o.views.map((v) => `${v.name} (${v.role}): ${v.feeling}${v.note ? `, ${v.note}` : ''}${v.dead ? ' [dead]' : ''}`), 'you know nobody')}

NOW: ${o.when}. Place: ${o.place}. ${o.description}
WAYS FROM HERE: ${o.exits.join(', ') || 'none'}
HERE WITH YOU: ${o.near.map((n) => `${n.name} (${n.doing}${n.ill ? ', looks bad' : ''})`).join('; ') || 'nobody, you are alone'}
${o.dead.length ? `LYING DEAD HERE: ${o.dead.join(', ')}\n` : ''}VISIBLE HERE: ${o.seen}
YOU CARRY: ${o.carried}
YOUR BODY: ${o.body}
YOUR PLAN: ${o.plan || 'none yet'}
${o.hush === 'mute' ? 'Others are talking. You do not join in, you do something.\n' : o.hush === 'quiet' ? 'The conversation has just died down. Do something now.\n' : ''}POSSIBLE NOW: ${o.possible}

What do you think, and which possible "action" follows from it? It has to match your thought.`,

  judge: (o) => `You are the game master of a realistic simulation. You decide soberly what comes of an action. Do not invent convenient solutions or unexpected finds. The luck roll decides: below 30 it fails, 30 to 60 it works in part, above that it works if it is possible at all. The impossible always fails. "effects" only holds what changes for good, mostly nothing. The only people in the world are those under PRESENT and the ones you are told about: never invent strangers, bodies or voices. Other people do not react and are not hurt, that is decided elsewhere. If the person takes something, that belongs in "effects" as "takes". Counting, talking and watching change nothing. "endsIn": where the person is after the action. Usually still PLACE. If they went through a gap, into a cave, down a corridor or anywhere else that is not PLACE, it is another place from WAYS, or “a new place”, described in "newPlace". "result" is one or two full sentences in simple, correct English, third person, present tense, without numbers and without the luck roll. Example: “Tom braces himself against the door. It does not move an inch.”\n\nWORLD: ${o.premise}\nTONE: ${o.tone}\nALL PLACES: ${o.places.join(', ')}`,
  judgeAsk: (o) => `PLACE: ${o.place}\nWAYS: ${o.exits.join(', ') || 'none'}\nPRESENT: ${o.present.join(', ')}\nAVAILABLE: ${o.things}\nPERSON: ${o.person}\nACTION: ${o.what}\nLUCK ROLL: ${o.luck}\n\nWhat happens? "weight": 0 everyday, 1 notable, 2 important, 3 turning point.`,

  happen: (o) => `You carry out events in a simulation. Describe what the people there perceive, not what they think or do. Follow the instruction exactly and record every lasting change in "effects". Correct English, present tense, one to three sentences.\n\nWORLD: ${o.premise}\nTONE: ${o.tone}`,
  happenAsk: (o) => `TIME: ${o.when}\nPLACES:\n${o.places.map((p) => `- ${p.name}: ${p.description} Here: ${p.present.join(', ') || 'nobody'}. Things: ${p.things}`).join('\n')}\n\nINSTRUCTION: ${o.wish}`,

  direct: 'You are the invisible director of a simulation. You bring about exactly one new twist that fits the world and forces people to decide. No miracle, no rescue, nothing that has happened before. You do not control people. One simple sentence, at most 25 words, correct English.',
  directAsk: (o) => `WORLD: ${o.premise}\nTONE: ${o.tone}\nPEOPLE: ${o.people.map((p) => `${p.name} (${p.role}, secret: ${p.secret})`).join('; ')}\nSO FAR:\n${lines(o.recent, 'nothing special yet')}\n\nWhat happens?`,

  reflectAsk: (o) => `You are ${o.name}, ${o.age}, ${o.role}. ${o.character}\nYOUR GOAL: ${o.goal}\nYOUR SECRET: ${o.secret}\nSO FAR YOU THOUGHT: ${o.self || 'nothing special'}\n\nYour day:\n${lines(o.day, 'nothing')}\n\nYou lie in the dark and think. "self": how you see yourself and the situation now, in the first person, at most three short sentences. "keep": what you will never forget, one short sentence each, with names. "plan": what you will do tomorrow. "people": whom you see differently now.`,

  narrate: (premise) => `You write the chronicle of a simulation. Sober, precise, gripping, without moralising. Only what is in the log. Name names and motives. Simple, clear sentences, correct English, present tense.\n\nWORLD: ${premise}`,
  narrateAsk: (before, log) => `BEFORE: ${before || 'The beginning.'}\n\nLOG:\n${log}\n\nSum up this part. "title": at most six words, concrete. "text": three to six sentences. "tension": 0 to 100. "turning": the one event that changes the most, or empty.`,
  log: { said: (n, to, x) => `${n}${to ? ` to ${to}` : ''}: “${x}”`, relation: (n, o, x, d) => `${n} about ${o}: ${x} (${d})` },

  invent: 'You design starting points for a simulation in which AI characters live on their own. Stick closely to the idea and do not tell what will happen. Write simple, correct everyday English: short sentences that anybody understands at once. No metaphors, no jargon. Every text field is a complete thought and ends with a full stop. Everybody is an adult.',
  inventWorld: (idea, count) => `IDEA: ${idea}\nPEOPLE: ${count}\n\nPlan the setting.\n"title": 1 to 4 words.\n"premise": 3 to 4 short sentences. What holds here, what does everybody know, what is missing? No names of people, no amounts. What only some people know according to the IDEA must not be here: everybody knows this text.\n"tone": 2 to 4 words, such as “cramped and suspicious”.\n"startHour": the hour in which it begins. If the IDEA gives a time, it holds.\n"supplies": true if food and drink can run short here.\n"setting": what lies around the places. cellar means a cellar or bunker below ground, rock a cave, a mine or cliffs.\n"oneRoom": only true if the people are locked into one single room. A villa, village, office, ship, island or station has several places.\n"places": the names of the places, 1 to 2 words. If the IDEA lists places, exactly those with the same names. Otherwise places that really exist there and where people do things: sleep, eat, work, meet, be alone. Example for a house: Hallway, Kitchen, Living Room, Bedroom, Bathroom, Garden. A village has a Village Square with the houses around it.`,
  inventPlaces: (o) => `IDEA: ${o.idea}\nSITUATION: ${o.premise}\nPLACES: ${o.places.join(', ')}\n\nFurnish every place. Everything has to fit together like on a real floor plan.\n"description": 1 to 2 short, clear sentences: what does one see, what stands there? Locked exits belong here. Mention nothing that is not under PLACES.\n"indoor": true if the place has walls and a roof.\n"ground": the floor. Indoors mostly wood, tiles, carpet, concrete, metal or stone. Outdoors grass, sand, earth, stone, snow or water.\n"size": 1 small, 2 medium, 3 large. Where everybody meets it is large. What the IDEA calls large, small or narrow is so.\n"props": what stands there for good. Nothing that does not exist there according to the IDEA. Everything from the description, and what such a place needs: beds in a bedroom, stove, sink and shelf in a kitchen. Several of a kind are listed several times.\n"paths": which places lie side by side and have a passage. A hallway or square connects many, a bathroom or store has only one way.`,
  inventHead: (o) => `IDEA: ${o.idea}\nTITLE: ${o.title}\nSITUATION: ${o.premise}\nPLACES: ${o.places.map((p) => `${p.name} (${p.description})`).join('; ')}`,
  inventPeople: (head, known, who) => `${head}\n\nALREADY THERE:\n${lines(known.map((p) => `${p.name}, ${p.age}, ${p.role}. ${p.character} Goal: ${p.goal} Secret: ${p.secret}`), 'nobody')}\n\nInvent ${who.length} more people, ordinary humans with rough edges:\n${who.map((g, i) => `person${i + 1}: ${g === 'man' ? 'a man' : g === 'woman' ? 'a woman' : 'man or woman'}`).join('\n')}\n\nWhat the IDEA says about people holds exactly: age, job, past, what they know and where they are. Only mix what it leaves open: age, origin and class. Do not repeat any trait, goal or secret from above.\n"name": a first name only.\n"role": job, 1 to 4 words.\n"character": 2 short sentences, one strength and one weakness. Example: “Gets things done while others talk. Gets loud when contradicted.”\n"voice": 1 short sentence, how the person talks. Example: “Talks fast and swears a lot.”\n"goal": 1 sentence, what the person wants here. It should get in the way of some of the others.\n"secret": 1 sentence, something concrete from their life that can have consequences here. No invented objects. If only one person or group knows something according to the IDEA, it belongs to exactly these people and to nobody else.\n"place": where the person is at the beginning. If the IDEA names a place, they are there. Strangers who wake up together are in the same place.`,
  inventThings: (head, people) => `${head}\nPEOPLE: ${people.map((p) => `${p.name} (${p.role})`).join(', ')}\n\n"food", "drink", "medicine", "weapon", "tool", "other": things to carry that lie there. What the IDEA names has to be among them, in the right place. "hidden": true if it lies hidden and not everybody sees it. "name" 1 to 2 words in the singular, such as “tin can” or “water bottle”. "qty" counts single portions. Each person needs 2 portions of food and 2 portions of drink a day, so ${people.length * 2} of each a day for ${people.length} people. If there is a shortage, it lasts one or two days. If not, ten. If the IDEA says how long it lasts, that holds. Weapons and tools only where they fit.\n"relations": only people who already know each other. For strangers an empty list. "note": at most 10 words.`,
};
