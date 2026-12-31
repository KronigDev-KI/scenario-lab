# How it works

## One step

1. `sim.ts` picks the people whose turn is due. At most six think at once, and only one per place speaks.
2. `actions.ts` lists the moves each of them can make right now and turns them into a JSON schema. A person cannot take what is not there or walk through a closed door.
3. `mind.ts` builds the prompt from what this person knows and asks the model for one move.
4. `actions.ts` carries out the move by fixed rules and tells everybody who could see or hear it.
5. A free action ("do") goes to a judge: a die roll decides how well it goes, the model describes the result and its lasting effects.
6. `db.ts` stores the step.

The clock then jumps to the next person who is due. Quiet hours cost nothing.

## Why the rules decide, not the model

The model only chooses. Food, injuries, hiding places, doors and death are plain code in `world.ts` and `actions.ts`. That keeps a world consistent over many days, and it means nobody can talk a can of food into existence.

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
