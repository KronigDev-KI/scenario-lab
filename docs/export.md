# The exported world

The download button of a world saves one JSON file with everything in it: every thought, word and act, all memories, the chapters, and the exact state at any moment. Use it to analyse a world or to retell it, for example as a film. A running world can be exported too, the file then ends at the moment of the click.

The address of a model server is not in the file, because it can hold a secret.

## What is in it

| Key | Content |
|---|---|
| `format`, `version`, `lab`, `exportedAt` | `scenario-lab-world`, the version of this format, the version of the lab, the time of the export |
| `world` | Title, language, premise, tone, number of steps, first and last moment. For a branch also the world it came from |
| `chapters` | The chronicle: title, text, turning point, tension from 0 to 100, and the time it covers |
| `start`, `end` | The full state at the first and the last step: people, places with their position and size, things, rules |
| `steps` | What happened, step by step |
| `memories` | For every person everything they ever remembered, also what they have forgotten since |

Every moment is given as `t`, `day` and `clock`. `t` counts the minutes of world time since the start.

Each step stands on a line of its own:

| Key | Content |
|---|---|
| `n`, `t`, `day`, `clock` | Number and moment of the step |
| `events` | Everything that happened, with names: `kind`, `actor`, `target`, `place`, `text` and `weight` from 0 to 3 for how much it matters |
| `people` | Where everybody is after this step, what they do, their mood, health and needs from 0 to 100 |
| `change` | The exact difference to the state before |

The kinds of events are `speech`, `thought`, `move`, `action`, `item`, `fight`, `death`, `sleep`, `relation` (with `delta`), `world` (a twist of the director), `god` (you stepped in) and `system`.

`change` makes up most of the file. If you only want to read what happened, `events` and `people` are enough.

## Examples

A script of everything that was said, in Python:

```python
import json
world = json.load(open('world.json', encoding='utf-8'))
for step in world['steps']:
    for e in step['events']:
        if e['kind'] == 'speech':
            print(f"Day {e['day']}, {e['clock']} [{e['place']}] {e['actor']}: {e['text']}")
```

The exact state at any step, in JavaScript. Run it in the project folder:

```js
import { readFileSync } from 'node:fs';
import { apply } from './server/src/delta.ts';
const world = JSON.parse(readFileSync('world.json', 'utf8'));
const stateAt = (n) => world.steps.slice(0, n).reduce((state, step) => apply(state, step.change), world.start);
console.log(stateAt(20).people.map((p) => [p.name, p.plan, p.memories.length]));
```

A change is one of three things. `{ "s": value }` sets a value. `{ "o": { key: change }, "d": [key] }` changes some keys of an object and deletes others. `{ "a": { index: change }, "n": length }` changes some entries of a list and cuts it to a length. `null` means that nothing changed.
