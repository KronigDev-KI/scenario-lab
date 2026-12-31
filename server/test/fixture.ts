import type { DraftInput } from '../src/build.ts';

export const draft = (): DraftInput => ({
  language: 'de', title: 'Test', premise: 'Ein Bunker.', tone: 'eng', startMinute: 480, rules: { needs: true, death: true, director: 0, pace: 'normal', hungerFactor: 1, endDay: null },
  places: [{ name: 'Raum', description: 'kahl', indoor: true, ground: 'concrete', size: 2, props: ['table'], exits: ['Gang'], facts: [] }, { name: 'Gang', description: 'lang', indoor: true, ground: 'concrete', size: 1, props: [], exits: [], facts: [] }],
  people: ['Mara', 'Tom', 'Lea'].map((name) => ({ name, age: 30, role: 'x', character: 'x', goal: 'x', secret: 'x', voice: 'x', place: 'Raum' })),
  items: [{ name: 'Dose', kind: 'food', qty: 2, place: 'Raum', hidden: false }, { name: 'Messer', kind: 'weapon', qty: 1, place: 'Raum', hidden: true }],
  relations: [],
});
