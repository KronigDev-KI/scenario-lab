# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
