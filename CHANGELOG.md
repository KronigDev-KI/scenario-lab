# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
