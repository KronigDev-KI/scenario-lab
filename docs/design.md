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

The order of the form matters. The model first names what stands in the way, then the difficulty. It never sees the die: for anything risky the form only holds the one outcome that was rolled, and everyday things work whatever the die says. A model that is told of bad luck lets people fail at cutting bread. Then come the consequences, and the sentence comes last, so it tells what was decided. The other way round, a model tells a good story and forgets half of it in the form. For fire and explosions the form asks about everybody in reach by name, so nobody is left out.

The model says "badly injured" or "killed", never a number. `mind.ts` turns that into health, and `agree` compares the text with the state: whoever dies in the text is dead, whoever is dead dies in the text, and where nobody can die the sentence is replaced. A failed act cannot kill or tie up anybody else. The game master decides about bodies only. What victims think, say and do is their own next move.

Sexual violence has a fixed sentence that says it happened, and nothing more. The consequences for the victim stay. `llm.ts` also drops explicit sexual sentences from every other text of the model.

Things only change hands if the act was about them. A small model fills a list of things with whatever stands first, so there is no such list. If the act is after something, the form asks for every thing it could mean how many of them this person has in the end. What somebody finds in a drawer only comes up while the sentence is written, so a second question follows after it: what did they pocket there. Small things of everyday life become real that way, weapons, poison and money do not.

An act reaches the people in the same place, and fire or an explosion also those next to it. Several acts are judged at once and carried out one after the other. If an earlier one changed something a later one is about, the later one is judged again.

What drives a person to such an act is their own text `limits`. It stands in the last message of the prompt, right before the question, where a small model still listens to it, and the messages before it stay in the cache. When others are present, the decision begins with two short fields: what holds this person back right now, and whether they would lay hands on somebody. Only with a yes is an attack among the moves, and right before the choice of a weapon they say whether they accept a death. Only then is there anything but bare hands to choose. That costs a few words, no further call, and it is what separates a peaceful person from a ruthless one in the same quarrel.

Food is an effect of its own, apart from other new things. In a hungry world the model would otherwise make something to eat out of a rope. A meal that can only be somebody who lies dead there comes off that body, or it does not come at all.

A trap or a fuse uses up the thing it was made of. It is there again if the trap is taken apart. Searching a place can find a trap, and a fire that is not put out burns on once more after ten minutes.

## Families

`family.ts` holds the rules: who belongs to whom, love, pregnancy, birth and growing up. `life.ts` asks the model what only people can answer.

Courting, proposing, marrying and sleeping with each other take two. So the move of one person is only a question, and the other one answers it in a call of their own, with their own memories, limits and feelings. Anything that is not a clear yes is a no, also an error. Parting takes no yes. A night together is one fixed sentence, like everything sexual, and whether a child comes from it is a matter of the day, the age and whether one of them prevents it. No text decides it. Sexual violence between adults can have the same consequence, and whoever did it does not count as a parent. A few people cannot have children, and nobody knows it beforehand.

A pregnancy can end early by itself, or because of what is done to the mother. A child can come too early, be weak or not live, and now and then there are two. Whoever is pregnant can end it in the first five months. It is their move alone, asks once more whether they are sure, and is told in one sentence without any detail. If the father is somebody else than the partner, only the mother knows. A child without a living parent or anybody else who brings it up can be adopted.

A person has a moment of birth, and their age follows from it. It can be set in a draft and when somebody arrives, never later. Under three a child decides nothing and costs no call: it eats, sleeps and cries by rules, and whoever is near feeds it. Afterwards it has moves of its own, without those that are for adults. Once a year the model writes anew who the child is, from its parents and its strongest memories, so raising a child really makes a difference.

A world holds at most 24 people. Nobody new is conceived once it is full.

## Illness and old age

`ails.ts` is a table: how often each illness comes at which age, how long it lasts, how much health it takes, whether it kills at once and whether it is catching. Once a day every person draws from it. The numbers are roughly those of a life with little medicine at hand. Care and medicine take the edge off everything that passes, not off cancer or dementia. What somebody has stands in their prompt in plain words, so it changes what they do without a rule for it. Grief and the months after a birth make a depression more likely.

From 70 on everybody may die of old age, a little more likely every year. All of this leaves a world that only lives for days almost untouched, and a rule of the world switches illness off.

## The limit for children

`minors.ts` is the only place for it, and every way into and out of a world goes through that file. Whoever is under 18 has no part in anything sexual or romantic, as somebody who does it, as a victim or as a witness. It works at four places:

- **Moves.** The form never offers such a move to a child, towards a child, or while a child is in the room, not even if it is asleep.
- **Texts of the model.** Thoughts, words, acts, stories and memories are checked before they are stored. What breaks the limit is dropped, and an act turns into waiting.
- **Texts of the user.** Ideas, drafts, events, whispers and changes are refused with a clear message.
- **Later.** Between somebody and the people who were already grown up around them as a child, or who are family, there is never anything, no matter how old they get.

Torture of a child is stopped the same way. The check goes by words, so it is strict: it rather drops a harmless sentence. The prompts say the same, but nothing relies on them.

## Skipping time

Only the user starts a jump, with a duration. `jump.ts` goes through it day by day with plain rules: ageing, pregnancies, births, illness, decay and supplies. The dead are buried after a day if there is soft ground anywhere, and a child without anybody is taken in by the adult who likes it most. While it lasts, couples have children by chance, and far more often if they want one. The model then tells it in parts, one for every two months and at most twelve, and says for everybody what stays in their memory, where they are, and how feelings and couples have changed. What the rules have settled is given to it as a fact.

A jump is refused while somebody is tied up, locked in, unconscious or dying, or while a fuse burns, because that has to be lived through. It lasts as long as the user said and only ends early when food or water run out, or when nobody is left. Illness and death do not end it. A birth in a jump counts as attended by a skilled helper as long as another adult lives there, because nobody gets to decide to help. Every part is a step of its own, so a jump can be stopped and is in the history like everything else. Afterwards the world goes on if it was running before.

## Who knows what

Each person has a list of the deaths they know of. It grows when they see it, find the body or are told by somebody who knows. Until then a dead person is somebody they have not seen for a while. The same holds for things: poison and the origin of meat are only part of the name for those who know of them. Hidden bodies and graves can be found by searching.

Everybody knows the rooms that have been there from the start, also those far away, and is told that there are no others. Without that, one lie about an office sends half a house looking for it. A room that came later is only known to those who were near or have heard of it.

## Locked doors

A place can be locked, on every side and from the inside as well. `doors.ts` holds the rules: `ways` tells where somebody gets to from here, and everything that moves people asks it, so no text can walk through a closed door. A key is an ordinary thing that knows which place it opens. It can be found, given, stolen and lost, and whoever carries it unlocks the door on their way. Somebody without it sees that the door is shut and learns nothing about the key.

Locking is often only part of an act: somebody looks into the cellar and locks up again. So the form asks for every door this person has a key to whether it is locked in the end, and the rules do it after they have left. For the door of the room they are in, it asks from which side. It also asks whether they bolt a door with others behind it. A key cannot be left behind a door that was locked with it from outside: it stays with them, and the text says so. Where somebody goes for a lock that is not there, the question says so, and a text that locks such a door anyway gets one more sentence: it is only shut. A key that falls out of a pocket is hidden where it fell, it never just disappears.

Breaking a door open is a free act. The game master may only let it give way if the die is on the side of the person, and then the lock is gone for good. `locked` on a person stays what it was: somebody holds them back at this place. If a person with the key locks somebody in, the door itself is locked, and an open door lets everybody out.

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

The timeline always shows everything the user did, however long ago. What happened in the world itself is limited to the last moments that mattered. Changes that are only numbers have the weight 0: they are on the timeline and in the export, but not in the chapters.

## The map

`map.ts` places every room next to the ones it is connected to. Rooms of one house share a wall with a door, land keeps a strip in between, and water goes to the edge. A corridor is recognised by its name and becomes long and narrow. A place that appears later finds a free spot and moves no other. The user can ask for a side of the places it is connected to. If there is no room, it takes the nearest free spot and the interface says so. An event only brings a new place if its text asks for one, and that is decided before the text is written, so there is never a sentence without a room. `furnish` reads the description and adds what it names, such as doors, beds or trees. Worlds from before this map were moved over once, at every stored step.

The stage (`web/src/stage`) draws only from the state: `land.ts` shapes the ground and the surroundings, `arrange.ts` puts things where a person would, `figure.ts` moves the people, `light.ts` knows the light of every hour.

## Language and errors

Identifiers, stored values and JSON keys are English everywhere. A world stores the finished sentences of its events in its own language. The server sends errors as a code with values, and the interface turns them into a sentence.

## Limits

- The place in the picture shows where somebody is and what they do, not the exact pose.
- The certificate of the model server is not checked while `LLM_INSECURE_TLS=true` is set.
- The login knows one person. Everybody with the password can do everything.
