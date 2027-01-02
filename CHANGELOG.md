# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.7.0] - 2027-01-02

### Added

- Doors open and close with a click, on the door in the picture or on the name of a room. A locked door opens at once, and with an open one you choose which of its rooms you lock.
- Changing the language of the people in a draft translates everything that is written in it, names of places and things included.

### Changed

- A new world speaks the language its idea is written in, whatever the interface is set to. Texts and room names that the model writes in another language all the same are translated before you see the draft.
- People see who is a man and who is a woman and how old everybody is, and they have their goal in front of them with every decision.
- Searching asks where: here or next door, and for some hours not again where nothing was found. Whoever looks next door walks there.
- An event for people who want, think or feel something, such as "everybody who wants to protect Lena", is checked against what each of them really wants.

### Fixed

- What the idea says people want is what they want. "All the men want to kill her" becomes the goal of every one of them, with limits that do not rule it out. Before, everybody thought up a goal of their own, and some protected her.
- A new world no longer makes another deed out of the one in the idea.
- Somebody the idea introduces by name, such as "a young woman called Lena", is always there under that name. Before, the model overlooked it now and then, and everybody looked for somebody who did not exist.
- "The only door is locked" locks the way out and no longer every single room. Only rooms the idea itself calls locked are.
- A whispered thought becomes the person's own will. "He wants to leave" was taken for a thought about somebody else. Now it comes before limits, goal and plan until it is done or a day has passed. It also leaves no time for searching or waiting for hours.
- Whoever is after somebody who is not in the room goes to look for them. Before, they attacked whoever happened to be there. They also know where they last saw them, and that they have just walked to somebody.
- Whoever means to kill uses the weapon they carry, and no longer their bare hands.
- What others want to do to somebody no longer becomes that person's own goal.
- People no longer repeat the same thoughts, sentences and searches for hours. What somebody has just said or thought is not said again and wakes nobody, and they are told that they are going round in circles.
- The text and the picture agree on where somebody is. Nobody is told to be in a room that is locked for them, whoever goes into another room and stays is there, and whoever looks in and comes back walks there and back.

## [0.6.1] - 2027-01-02

### Fixed

- The fixed limit under 18 also holds for texts that only say who is a couple, such as "is married to" or "his wife". The structure never allowed it, but an idea or a description could say so.
- Who belongs to whom in a new world follows the idea more closely. It was asked together with food, tools and relations, and the model mixed people up: it took a mother-in-law for the mother of both, which made a couple siblings and dropped the marriage, or paired somebody with the wrong person. Now it is a short question of its own, and two are only a couple if that holds for both.
- Ideas that only say "in love", "married", "brothers" or "his wife" count as speaking of a family too.
- The things and relations of a new world know its families.
- Skipped time is told as a stretch of time and not as one moment, and a birth from before is not told a second time. Births, deaths and bad illnesses always reach the story, colds no longer crowd them out.

## [0.6.0] - 2027-01-01

### Added

- Families and children. An idea such as "Anna (34) and Tom are married and have a daughter Lena (6)" gives exactly these people, and in the draft you set age, gender, parents, partner and pregnancy yourself.
- People fall in love, become a couple, get engaged, marry, part and divorce. Whatever takes two is a question to the other one, who decides for themselves, and no answer is a no.
- Couples can have children. A pregnancy takes nine months, shows, and ends with a birth. The parents name the child. As in life it can also go differently: miscarriages, stillbirths, children who come too early, twins, hard births, people who cannot have children, and children with another father than everybody thinks. Whoever is pregnant can end it.
- A child that has nobody left can be adopted.
- Illness comes by itself, more often with age: colds, flu, stomach bugs, pneumonia, broken bones, heart attacks, strokes, cancer, dementia, depression, and what somebody is born with. Some are catching, some pass, some kill, and care helps against many. You can give and take every illness, and switch the whole thing off in the rules.
- People grow old and die of old age.
- Children grow up. Babies are looked after by plain rules, from three on a child decides for itself. Every birthday shapes who it is, from its parents and from what it has lived through, and with 18 it is an adult.
- Parents and others raise children: comfort, praise, teach, play, set limits. The child remembers it.
- Skip time: under *Step in* you say how long, from one hour to 60 years. Nobody decides anything on their own meanwhile. The rules take care of births, birthdays, illness, deaths and supplies day by day, the dead are buried, and the model tells in parts how people lived. You can stop it at any moment. Time never jumps by itself.
- Children are small on the stage, babies lie, and a pregnancy can be seen. A person shows their family, and the relations list all families.
- After a year the clock says "Year 2, day 5".

### Changed

- Not everybody has to be an adult any more. In return there is a fixed limit that no setting, text or model answer switches off: nobody under 18 has a part in anything sexual or romantic, be it as somebody who does it, as a victim or as a witness, and nobody tortures a child. Texts that ask for it are refused.
- An age under 18 in the idea is kept and no longer raised to 18.
- Skipped time takes little room on the timeline.

## [0.5.0] - 2027-01-01

### Added

- The game master can think for a moment before it decides what comes of an act. `LLM_THINK` sets how many tokens it may use, and 0, the default, is off. It needs longer then, and models that make many mistakes make fewer.
- Models without a switch for thinking, such as Mistral 5 Nano, answer at once as well.
- An age in the idea holds, just like a name. "Karl, 52" is 52, and "a 70-year-old doctor" is there even if nobody has a name. Nobody is under 18.

### Changed

- The game master says how many pieces of a thing somebody has on them at the very end, once the text is written. Where they came from and what is left there follows from that.
- What somebody makes for another person is theirs, and what they make for everybody stands in the room.

### Fixed

- Every piece of a thing is counted once. Whoever eats one sausage and gives away the other has none left, whoever pockets three of six bottles and hides the others has done both, and what was handed over does not come back out of the other pocket.
- Nobody fetches more than they said. "One loaf each" is one each, and whoever only hands out what they have takes nothing from next door.
- Whoever fetches bread from the kitchen takes it there and not out of the pocket of somebody who stands beside them.
- "I lay all my food on the table" moves all of it, also what the text leaves out.
- A meal may be named after what went into it, and "Bücher" are the same thing as "Buch".
- Whoever hides a rope under the carpet has not set a trap.
- Names in the idea are not overlooked any more, and "Dr. Anna Berger" is called Anna and not "Dr.".

## [0.4.0] - 2027-01-01

### Added

- Add a room to a living world: describe it in a sentence or two, and the model gives it a name, a floor, a size and furniture. What you set yourself stays. You choose what it is connected to, on which side it appears, and whether it comes into being now or has always been there.
- Rooms can be locked, with a key or without. The key is a real thing with a person, at a place or hidden there. Set it in the draft, for a new room, or later for any room of a world. An idea such as "The cellar is locked, Karl has the key" is understood as well, and a key the idea does not speak of is not invented.
- Without the key nobody gets through a locked door. People can unlock and lock doors, look for the key, steal it, or try to break the door open. If they manage to, the room is open from then on.
- A locked room shows a lock at its name and a closed door on the stage.

### Changed

- Everything you do is on the timeline, also feelings, rules, deaths and single numbers, and it stays there however long the world lives. Your changes have a shape and a colour of their own, apart from the twists of the director.
- The timeline says what exactly you changed, for example "Hunger 25 → 70". Several changes at one moment are listed together, and a click keeps the list open. Worlds from before show what can still be told from their events.
- An event text that asks for a new room always leads to a real place. At the limit of 16 places there is a clear message.
- Sliders wait for the last key press, so one change is one marker.
- People know the rooms of their world. They no longer set out for an office that does not exist because somebody spoke of one, and of a new room they know once they have seen it or heard of it.
- The game master first says what stands in the way of an act, then how hard it is, and it no longer knows the die. Everyday things simply work, and bad luck only counts where something can go wrong.
- New rooms get furniture that fits them, and there is a bathtub now.
- People notice when something they had is suddenly gone because you took it from them, and when something new is in their pocket.

### Fixed

- People an idea names are in the world under their names, and so are rooms with a number such as "Room 7". Umlauts that the model writes in a broken way are repaired.
- What somebody takes along or puts away in the text of an act is really with them or lies there afterwards, in the number the text says. Only things the act is about change hands, so nobody empties a pocket in passing, and what somebody only fetches is not used up.
- Somebody can carry a thing to another room and hide it there, or lock a door two rooms away, in one go.
- Whoever has the key and locks or unlocks a door in the course of a free act has really done so. Locking up and then hiding the key works as well.
- Nobody picks a lock that does not exist, and a door without a lock cannot be locked. A lock that somebody smashes is broken, even if the door was open.
- A key that lies in sight works like one in the pocket. A stolen key is with the thief, and a theft that fails leaves it where it was.
- Whoever bolts a door really holds everybody behind it.
- A key that slips out of a pocket lies there and can be found again. Until now it was gone for good.
- A tripwire or a snare waits for somebody to come and no longer goes off by itself after a while. A bolted door or somebody who lies in wait is no trap, and a fuse runs exactly as long as the text says.
- A text no longer foretells that somebody will die in the next hours. Whether they do is decided when the time comes.
- Looking at a body no longer counts as cutting it open.

## [0.3.0] - 2026-12-31

### Added

- Every person has inhibitions of their own: what comes easily to them, what they only do under pressure and what they would never do. They follow from the past, the nature and the secret of the person, can be edited in the draft, in the person panel and for newcomers, and can shift for good when somebody thinks back before sleeping.
- Free acts have real consequences for others. The game master decides who is hurt, killed, poisoned, tied up, locked in or knocked out, and what happens to the dead, things and places. An explosion can hit everybody in a place and in the ones next to it.
- Secret and delayed acts: poison works when somebody eats or drinks it, a trap when it is triggered, a fuse when its time is up. A search can find a trap, and a fire burns on until it is put out.
- People can be tied up, locked in, unconscious or ill. They can do less then, and there are ways out: freeing oneself, being freed, waking up.
- The dead stay part of the world. Bodies decay by fixed rules that know time, warmth, cold, soil, water and dry air, and in the end bones are left. They can be examined, searched, washed, laid out, covered, hidden, carried, buried, dug up, burnt, put in water and cut up.
- What is taken from a body becomes a thing with an origin, and it is missing from the body afterwards. Only those who know where meat comes from see it in its name.
- People only know of a death they saw, found or were told of. They notice when somebody has been missing for long.
- Worlds that were running go on by themselves after the server was restarted or crashed, with the same goal. This can be switched off in the rules of a world. Worlds that are running during the update to this version go on too.
- The stage shows the freshly dead, decay, bones, covered and buried bodies, bonds, and bodies that are being carried. The person panel shows the state and the place of a body, and what holds back the living.
- The export holds the state of every body, and who is tied up, locked in, unconscious or ill.

### Changed

- The prompts no longer call everybody "an ordinary person with inhibitions", and an attack is no longer described as a last resort. Every act is open to everybody, and what counts is what this person would do now. Most people stay ordinary people.
- The game master decides what an act does before it writes the sentence about it, and the die alone decides whether it works. Text and state agree: whoever dies in the text is dead, where nobody can die no text says so, and things only change hands if the act was about them. Nobody dies in passing: an everyday act harms nobody, and nobody dies of their own act unless they mean to or it goes wrong.
- Before each move among others, a person first weighs what holds them back. An attack is only among the moves of somebody who would lay hands on others right now, and a weapon only among those of somebody who accepts that the other dies.
- Sexual violence is told in one plain sentence and nothing more. Its consequences stay.
- Two acts at the same moment are judged one after the other if they touch the same people or things.
- A model that does not answer is waited for as long as it takes. Until now a world stopped after a few minutes.
- A model that somebody stopped on purpose is not woken by any world that was running at that time, not even after a restart. The world says so and waits.

### Fixed

- Somebody who took their own life in the text could be alive afterwards.
- Everybody who knew a person knew of their death at once, however far away they were.

## [0.2.0] - 2026-12-31

### Added

- Export: a whole world as one JSON file, with every thought, word and act, all memories, the chapters and the exact state at every step. The button is in the world and in the list of worlds, and it works while a world is running. The format is described in `docs/export.md`.
- A world can have a model of its own. Enter the address of a second model server in the draft or in the rules of the world. Without one it uses the shared model as before.

### Changed

- The status at the top of a world shows the model of that world.
- Stopping the server ends all worlds at once and does not wait for a chapter in the making. The chapter is written after the next start.
- `server/tools/bench.ts` reads an exported world. Since there is a login, it could no longer fetch one from the server.

### Fixed

- Several worlds at the same time no longer push each other's people out of the cache of the model. Every person of every world keeps a place of their own there, as long as there are enough.
- An event can be triggered in a paused world. It always failed after the first pause.
- Pausing a world or stopping the server no longer waits for a model that is still starting or busy with another world.
- The panel above the event field scrolls when there is little room. On a phone its upper part was cut off.

## [0.1.2] - 2026-12-31

### Added

- "Cellar" as a surrounding: rooms dug into soil. Until now a cellar ended up as "Rock".

### Changed

- A number of people in the text, such as "five men and a young woman", sets the number of people on the home page. It can still be changed by hand.
- Corridors are long and narrow and reach every room they lead to. Small storage rooms are smaller than other rooms. This applies to drafts and new worlds, worlds that already live keep their map.

### Fixed

- Five men and one woman in the text are five men and one woman in the world. The model was told to mix genders whatever the idea said.
- What the idea says about places, sizes, the hour, where people start, their past and the things lying around is now passed on as binding. What only some people know no longer belongs in the situation that everybody knows, but in the secrets of those people.
- The name of a place stands on its own floor from every side. It used to stick to one edge, so after turning the map it named the wrong room or disappeared.

## [0.1.1] - 2026-12-31

### Added

- A container image of every version on `ghcr.io/kronigdev-ki/scenario-lab`, for Docker and for a pod in Podkiln.

## [0.1.0] - 2026-12-31

First public version.

### Added

- Worlds from one sentence: situation, surroundings, places, people with goals and secrets, relations and things.
- A simulation in which every person decides for themselves, with needs, memories, feelings, fights, sleep and death.
- Live view and time-lapse, a timeline to jump to any moment, and branches from any moment.
- Interventions: events, whispered thoughts, things, people, relations, needs and rules.
- A log of every thought, word and act, and a chronicle in chapters.
- A 3D stage with eight surroundings and light that follows the hour. The interface takes on the same light.
- A login with one password.
- German and English, separately for the interface and for each world.
