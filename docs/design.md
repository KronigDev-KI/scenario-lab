# How it works

## One step

1. `sim.ts` picks the people whose turn is due. At most six think at once, and only one per place speaks.
2. `actions.ts` lists the moves each of them can make right now and turns them into a JSON schema. A person cannot take what is not there or walk through a closed door.
3. `mind.ts` builds the prompt from what this person knows and asks the model for one move.
4. `actions.ts` carries out the move by fixed rules and tells everybody who could see or hear it.
5. A free action ("do") goes to the game master: the model says how hard it is, a die roll decides how well it goes, the model then decides what it does to people, bodies, things and places, and describes exactly that. The rules make it true.
6. `db.ts` stores the step.

The clock then jumps to the next person who is due. Quiet hours cost nothing.

## Why the rules decide, not the model

The model only chooses. Food, injuries, hiding places, doors, death and decay are plain code in `world.ts`, `actions.ts` and `body.ts`. That keeps a world consistent over many days, and it means nobody can talk a can of food into existence.

## Free acts

There is no action per crime. Everything that is not a plain move is a "do", and one call to the model answers it. The answer is a form, not only a text: who was hit and how badly, who is tied up or unconscious, what was done to a body, what was taken, given, poisoned or set as a trap. The form only offers what is possible here and now, for example cutting only with a blade in reach.

The order of the form matters. The model first names the difficulty, and with it the die has already settled whether the act fails, works in part or works. Then come the consequences, and the sentence comes last, so it tells what was decided. The other way round, a model tells a good story and forgets half of it in the form. For fire and explosions the form asks about everybody in reach by name, so nobody is left out.

The model says "badly injured" or "killed", never a number. `mind.ts` turns that into health, and `agree` compares the text with the state: whoever dies in the text is dead, whoever is dead dies in the text, and where nobody can die the sentence is replaced. A failed act cannot kill or tie up anybody else. Things only change hands if the act was about them. The game master decides about bodies only. What victims think, say and do is their own next move.

Sexual violence has a fixed sentence that says it happened, and nothing more. The consequences for the victim stay. `llm.ts` also drops explicit sexual sentences from every other text of the model.

An act reaches the people in the same place, and fire or an explosion also those next to it. Several acts are judged at once and carried out one after the other. If an earlier one changed something a later one is about, the later one is judged again.

What drives a person to such an act is their own text `limits`. It stands in the last message of the prompt, right before the question, where a small model still listens to it, and the messages before it stay in the cache. When others are present, the decision begins with two short fields: what holds this person back right now, and whether they would lay hands on somebody. Only with a yes is an attack among the moves, and right before the choice of a weapon they say whether they accept a death. Only then is there anything but bare hands to choose. That costs a few words, no further call, and it is what separates a peaceful person from a ruthless one in the same quarrel.

Food is an effect of its own, apart from other new things. In a hungry world the model would otherwise make something to eat out of a rope. A meal that can only be somebody who lies dead there comes off that body, or it does not come at all.

A trap or a fuse uses up the thing it was made of. It is there again if the trap is taken apart. Searching a place can find a trap, and a fire that is not put out burns on once more after ten minutes.

## Who knows what

Each person has a list of the deaths they know of. It grows when they see it, find the body or are told by somebody who knows. Until then a dead person is somebody they have not seen for a while. The same holds for things: poison and the origin of meat are only part of the name for those who know of them. Hidden bodies and graves can be found by searching.

## The dead

`body.ts` counts hours of decay at room temperature. Heat speeds them up, cold, soil and water slow them down, frost nearly stops them, and in dry air a body dries out instead. The hours are added up piece by piece, so the result is right after any jump and any move. The stages are words in the prompts, never numbers.

A body has a fixed number of parts. What is taken becomes a thing that remembers whose it was, and is missing afterwards. Nobody is ever made to eat human flesh: the rule that lets starving people eat by themselves leaves it out, whether they know what it is or not. Bringing somebody back to life makes the body whole and removes everything that came from it.

## After a restart

`db.ts` notes for every world whether it is running and until when. A pause, a goal that was reached and a model that was stopped on purpose clear the note, a server that goes down does not. After the start every world with a note goes on.

Such a world never wakes a model by itself. A model server that is still loading is waited for. One that somebody stopped answers in a way `llm.ts` recognises, and the world says so and waits until the model is started or somebody presses the button. The first start after an update from a version without these notes goes by the clock: worlds with a step in the last 15 minutes go on.

## Memory

Each person has their own memories, with a weight. Recent ones go into the prompt word for word, older ones only if they mattered. When people sleep, the day becomes a few lasting memories, a new view of themselves and a plan. A person never sees thoughts of others or whispers meant for somebody else.

Memories belong to the world, not to the model. They are saved with every step, so neither a restart of the lab nor another model takes them away. What is lost at most is the decision that was being made at that moment.

## Speed

The prompt of a person is split into messages: identity, one message per past turn, then the present. The model server can continue from the end of any earlier message, so only the newest part is computed.

That only works as long as nobody else uses the same place in the cache. `llm.ts` therefore gives every person of every world a place on the model server and keeps two for everything else. With more people than places some share one for good. Passing places on in turn would sound fairer, but then everybody would lose their cache in every round. Whoever has not thought for ten minutes makes room.

Every model address has its own queue and its own places. A world with a model of its own neither waits for the others nor stops when their model is stopped. The address can hold a secret, so it is kept beside the world and not in its state, and it is not part of an export.

## Jumping through time

Every step is stored as a JSON patch, and every 40th step as a full state. Any moment is a full state plus at most 39 patches. A branch copies the history up to its step.

## The map

`map.ts` places every room next to the ones it is connected to. Rooms of one house share a wall with a door, land keeps a strip in between, and water goes to the edge. A corridor is recognised by its name and becomes long and narrow. A place that appears later finds a free spot and moves no other. `furnish` reads the description and adds what it names, such as doors, beds or trees. Worlds from before this map were moved over once, at every stored step.

The stage (`web/src/stage`) draws only from the state: `land.ts` shapes the ground and the surroundings, `arrange.ts` puts things where a person would, `figure.ts` moves the people, `light.ts` knows the light of every hour.

## Language and errors

Identifiers, stored values and JSON keys are English everywhere. A world stores the finished sentences of its events in its own language. The server sends errors as a code with values, and the interface turns them into a sentence.

## Limits

- The place in the picture shows where somebody is and what they do, not the exact pose.
- The certificate of the model server is not checked while `LLM_INSECURE_TLS=true` is set.
- The login knows one person. Everybody with the password can do everything.
