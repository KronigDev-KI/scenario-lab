/** A small village that stands on the stage while there is no world to show. It is only a picture and is never stored. */
import { build, type DraftInput } from '../../server/src/build.ts';

const place = (name: string, indoor: boolean, ground: DraftInput['places'][number]['ground'], size: number, props: DraftInput['places'][number]['props'], exits: string[] = []) => ({ name, description: '', indoor, ground, size, props, exits, facts: [] });
export function showcase(startMinute: number) {
  const places = [place('square', false, 'snow', 3, ['well', 'campfire', 'bench', 'tree', 'tree'], ['inn', 'house', 'pond', 'chapel']), place('inn', true, 'wood', 2, ['fireplace', 'table', 'chair', 'chair', 'chair', 'bar', 'rug', 'lamp', 'window'], ['kitchen']), place('kitchen', true, 'tiles', 1, ['stove', 'sink', 'shelf', 'barrel', 'crate']), place('house', true, 'wood', 1, ['bed', 'bed', 'lamp', 'wardrobe', 'window']), place('chapel', true, 'stone', 1, ['altar', 'bench', 'bench', 'window']), place('pond', false, 'water', 2, ['pier', 'reeds', 'tree'])];
  const people = ['square', 'square', 'square', 'inn', 'inn', 'kitchen', 'house', 'chapel', 'pond'].map((at, i) => ({ name: `P${i}`, age: [34, 61, 27, 45, 38, 52, 29, 70, 23][i]!, role: '', character: '', goal: '', secret: '', voice: '', place: at }));
  return build({ language: 'en', title: 'x', premise: 'winter village', tone: '', startMinute, setting: 'snow', rules: { needs: false, death: false, director: 0, pace: 'normal', hungerFactor: 1, endDay: null }, places, people, items: [{ name: 'a', kind: 'food', qty: 8, place: 'kitchen', hidden: false }], relations: [] }, 1);
}
