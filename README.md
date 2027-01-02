# Scenario Lab

Describe a situation in one sentence. The lab designs a world for it, fills it with people who have goals and secrets, and lets them live on their own. You watch, jump to any moment, and step in whenever you like.

![A world at night: the 3D stage, the log and the timeline](docs/screenshot.png)

The app runs on your computer and opens in the browser. The language model runs somewhere else and only needs an OpenAI-compatible address (`llama-server`).

## Start

You need Node 24 or newer.

```
npm install
copy .env.example .env      # then fill in LLM_URL
npm start                   # http://localhost:7300
```

The first visit asks you to choose a password. After that the app opens only with it.

| Command | What it does |
|---|---|
| `npm start` | Builds the interface and starts the server |
| `npm run server` / `npm run web` | Server and interface separately, for development |
| `npm run check` | Checks the types |
| `npm test` | Runs the tests |
| `npm run password` | Forgets the password, so the next visit sets a new one. Worlds stay |

## What you can do

- **Live or time-lapse.** The pace decides how much world time passes per decision. *Run until …* stops at a chosen moment.
- **Jump anywhere.** Drag the timeline. The stage, the people and the log show that exact moment.
- **Branch.** Step back, branch off and try something else. The original stays as it is.
- **Step in.** Trigger events, whisper thoughts, add or remove things and people, change inhibitions, relations, needs and rules, free somebody or bring them back to life. Everything you do is marked on the timeline.
- **Add and lock rooms.** Describe a room in a sentence and choose what it is connected to, and whether it appears now or has always been there. Any room can be locked, with a key that somebody has, that lies or is hidden somewhere, or without one. This works in the draft too. In a living world a click on a door, or on the name of a room, locks and unlocks it.
- **Families.** People fall in love, marry, have children and raise them, and the children grow up. Say who belongs to whom in the idea or in the draft, or leave it to them.
- **Skip time.** Time passes at the pace you set and never jumps by itself. If you want to see what has become of everybody, enter a duration, from an hour to 60 years. The world then goes through births, birthdays, illness, deaths and supplies by its rules, and the model tells how people lived.
- **Life takes its course.** People fall ill, recover, grow old and die. Pregnancies can go wrong, couples part, and children lose their parents and find new ones. Illness that comes by itself can be switched off.
- **Read.** Every thought, word and act is in the log. Every few hours of world time a chapter sums up what happened.
- **Export.** The download button saves a whole world as one file, to analyse it or to make a film of it. What is in it: [docs/export.md](docs/export.md).
- **Run several worlds at once.** They share one model, or a world gets [a model of its own](#several-worlds).

The stage shows what the texts say: places lie the way they are connected, two steel doors in a description are two steel doors in the wall, and an island has a sea around it. The whole interface takes on the light of the hour in the world.

People decide freely, also for the worst: whether somebody lies, steals, kills or gives up depends on who they are and what they are going through. Each has inhibitions of their own, and whatever they do has consequences for everybody it reaches. The dead stay where they are until somebody moves them, and they decay. Violence is told plainly, sexual acts are never written out, and nobody gets instructions for weapons or poison.

Whoever is under 18 is a child, and children have no part in anything sexual or romantic: not as somebody who does it, not as a victim and not as a witness. Nobody tortures a child either. The server enforces this for every draft, every text you enter and every answer of the model, and there is no switch for it.

## Login

There is one password and no user names. It can only be set on the computer that runs the server. `data/auth.json` holds a salted hash, never the password itself. A login lasts 30 days on a device. The key icon at the top logs out or changes the password, which logs out every other device. After five wrong guesses each further one has to wait, up to a minute.

The server listens on this computer only. If you open it to your network with `HOST=0.0.0.0`, put a proxy with HTTPS in front, because the password would otherwise travel in the clear.

## In a container

Every version is also an image, `ghcr.io/kronigdev-ki/scenario-lab`. It holds the lab only, the model still runs somewhere else:

```
docker run -d --name scenario-lab -p 127.0.0.1:7300:7300 -v scenario-lab:/data -e LLM_URL=http://<model server>:8080 ghcr.io/kronigdev-ki/scenario-lab:0.7.0
```

Worlds and the password are kept in `/data`. Nobody sits at the computer of a container, so the first password is chosen from inside it:

```
docker exec scenario-lab wget -qO- --header "Content-Type: application/json" --post-data '{"password":"<your password>"}' http://127.0.0.1:7300/api/password
```

In Podkiln, make a template from the image with port 7300 as a web page. Give its pod a volume at `/data` and the secret variable `LLM_URL`. Seen from a pod, the address of an app is `http://podkiln:7070/e/<secret>`.

## Languages

The interface and the worlds each come in German and English, chosen separately. A new world takes the language of its idea. In the draft you can choose another one, and everything written there is translated. Once the world lives it stays as it is.

| Where | What |
|---|---|
| `web/src/i18n` | Texts of the interface |
| `server/src/i18n` | Prompts, events and memories of a world |

To add a language, copy `en.ts` in both folders, translate it, and add it to the two `index` files. The type check and a test report every missing text.

## The model

The model is asked with JSON schemas that only allow moves that are possible right now, so it needs a server that supports `response_format: json_schema`. These `llama-server` flags worked well for ten people:

```
-np 14 --kv-unified -c 98304 -cms 0 -ctxcp 6 --no-cache-idle-slots -cram 0 -fa on --jinja --metrics --slots
```

Every person keeps a slot on the server, so only their newest memories have to be read.

Measured on one machine with 128 GB of shared memory, eight people deciding in the same scene:

| Model | Per decision, first / later rounds | Tokens/s | Writing |
|---|---|---|---|
| Mistral 5 Nano 95B A7B Unbound, MXFP4 | 2.4 to 5.0 s / 2.4 to 2.5 s | 25 to 50 | Short, clean German. Keeps track of things and doors best |
| Qwen4 35B A3B Heretic v3, Q4_K_XL | 2.8 to 3.4 s / 1.6 to 3.2 s | 49 to 69 | Lively, best characters. German has an odd word now and then |
| Gemma 4 26B A4B Heretic, Q5_K_M | 3.0 to 5.2 s / 1.9 to 3.2 s | 37 to 63 | Clean, but flat and short |
| Hy4.1 flash Abliterated, IQ2_CH | 16 to 27 s / 7.7 s | 7 to 15 | Most natural German, too slow for a crowd |

How often the game master gets it right decides whether a world stays believable. In 74 short scenes, this many ended with every thing and every person where they belong:

| Model | At once | After thinking for up to 400 tokens |
|---|---|---|
| Mistral 5 Nano 95B A7B Unbound | 99 % | 95 % |
| Qwen4 35B A3B Heretic v3 | 85 % | 89 % |
| Gemma 4 26B A4B Heretic | 55 % | 76 % |

`LLM_THINK=400` lets the game master think first. It helps models that make many mistakes, and can make a scene take up to two thirds longer.

`node server/tools/bench.ts <exported world>` repeats the first table with any world. Export it first and pause everything that runs.

Hy4.1 needs `llama-server` build b12808 with `-lm mmap -lzm on`. Newer builds reject the file, and without these flags its 63 GB of embeddings are copied into memory.

With Podkiln, put several pods into one app and select the active one there. The address stays the same, so the lab needs no change.

### Several worlds

Worlds can run at the same time. Two slots are kept for chapters and events, all others are for people, so the flags above give 12 people a slot of their own, no matter which world they are in. If there are more, some of them share a slot and have to be read again from the start each time.

The slots are separate, the speed is not: on one server at most six people think at once (`LLM_CONCURRENCY`), whichever world they belong to. To give a world its full speed, start a second model server and enter its address under *Its own model*, in the draft or later in the rules of the world. The change counts from the next decision on. Leave it empty and the world uses `LLM_URL`. Designing a new world always uses `LLM_URL`, and `LLM_CA` and `LLM_INSECURE_TLS` count for every address.

If somebody stops the model while a world is running, the world pauses. It does not wake the model again until you press *Bring to life*, not even after a restart of the lab. If the model is only not ready yet, the world waits and goes on as soon as it answers.

## Data

Worlds are kept in `data/`, an embedded Postgres. Everything anybody thinks, remembers and plans is saved with every step, so it outlives a restart of the lab, of the model and even a crash. Delete the folder to start fresh, which also removes the password. How it all works: [docs/design.md](docs/design.md).

### After a restart

Worlds that were running go on by themselves after a restart or a crash of the lab, with the same goal if you chose one under *Run until …*. Paused worlds stay paused. You can switch this off for a world in its rules. There is no time limit: a world ends when everybody is dead or its goal is reached.

A model that somebody stopped is never woken by a world on its own. If it goes away while a world is running, the world stands still until you press *Bring to life*. If it was stopped while the lab was down, the world waits and goes on as soon as the model runs again; with Podkiln the lab can tell without starting it. Any other server is simply asked again until it answers.

## Changes and license

What changed in each version is in the [changelog](CHANGELOG.md). The code is under the [MIT license](LICENSE).
