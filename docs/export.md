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
| `people` | Where everybody is after this step, what they do, their mood, health and needs from 0 to 100. The living have `state` if something holds them back: `bound`, `locked_in` (kept there by somebody, or behind a locked door without a key), `unconscious`, `ill`. `ails` lists everyday illnesses such as `flu` or `cancer`, and `pregnant` is `true` for whoever is. The dead have `body`, what one sees and smells of it |
| `change` | The exact difference to the state before |

The kinds of events are `speech`, `thought`, `move`, `action`, `item`, `fight`, `death`, `sleep`, `relation` (with `delta`), `world` (a twist of the director), `god` (you stepped in) and `system`. A `god` event says exactly what you changed, also where it was only a number. One that changes a feeling has `target` and `delta` too. In worlds from before version 0.4 that is a `relation` event which stands alone in its step.

Skipped time is one `god` event that says how much was skipped, followed by a step for each part of it. In those steps the `world` event tells how people lived.

In a full state (`start`, `end` and whatever you compute from `change`) these keys are only there when they are needed:

| Where | Key | Content |
|---|---|---|
| Person | `limits` | What comes easily to them, what only under pressure, what never |
| Person | `gender`, `born` | The moment of birth in minutes of world time, negative for everybody who was there from the start. The age follows from it |
| Person | `parents`, `father`, `raisedBy` | Who counts as their parents, the mother first, who fathered them if that is somebody else, and who else brought them up |
| Person | `elders` | Who was already an adult around them when they were a child |
| Person | `partner` | `id`, `as` (`couple`, `engaged` or `married`), `since`, and `child` if they have decided whether they want one. It stays when the other one dies |
| Person | `pregnant` | `by`, `since`, `due`, `known` once she has noticed, `twins`, and `forced` if it comes from violence |
| Person | `sterile` | Whether they cannot have children, if somebody has settled it |
| Person | `ails`, `had` | Everyday illnesses with `what`, `since`, `until` and `harm` per hour, and when they last caught what |
| Person | `bound`, `locked`, `out`, `carriedBy` | Tied up, the place they are locked in, unconscious until this moment, who carries them |
| Person | `ill` | Poison, illness and wounds at work: `from`, `until`, `harm` per hour, `cause` |
| Person | `knows`, `seen` | Which deaths they know of, and when they last saw whom |
| Person | `how` | How somebody died, in the words of the act |
| Person | `body` | For the dead: hours of decay, how the body lies, who knows where, what is still on it, what was done to it |
| Place | `locked` | `true` while it is locked, `false` if it has a lock and is open. Without the key there is no lock |
| Place | `since` | For a place that came into being during the world: the moment it did. People who were not there only know of it once they have heard of it |
| Thing | `opens` | The key to the place with this id |
| Thing | `from`, `part`, `state`, `age` | From whose body it is, which part, raw or cooked, how old |
| Thing | `taint`, `knows` | Poison in it with those who know of it, and who knows whose body it comes from |
| World | `traps` | What has been prepared and has not gone off yet |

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
