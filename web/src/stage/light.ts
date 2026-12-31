/** The light of a world at any hour. The stage, the interface and the timeline all take it from here. */
import { settingOf } from '../../../server/src/map.ts';
import type { World } from '../../../server/src/world.ts';

export type Mood = 'dawn' | 'day' | 'dusk' | 'night';
export const moodAt = (hour: number): Mood => (hour < 5.25 || hour >= 21.25 ? 'night' : hour < 8.5 ? 'dawn' : hour < 17.75 ? 'day' : 'dusk');
export const hourOf = (w: Pick<World, 'startMinute'>, t: number) => ((w.startMinute + t) % 1440) / 60;
/** There is no daylight in space. */
export const moodOf = (w: World): Mood => (settingOf(w) === 'space' ? 'night' : moodAt(hourOf(w, w.t)));
/** Same values as --bg in styles.css, so the stage has no visible edge. */
export const BACKDROP: Record<Mood, string> = { dawn: '#f2ddd3', day: '#dce7ec', dusk: '#45304d', night: '#0f182c' };

/** hour, sun, strength, sky, strength, sky in the timeline */
export const HOURS: [number, string, number, string, number, string][] = [
  [0, '#8ea6ff', 1.1, '#5a6fb0', 1.1, '#121c38'], [4.5, '#93a8f5', 1.1, '#6476b0', 1.15, '#22305a'], [6, '#ffb08a', 2, '#a99fc4', 1.4, '#d98f86'], [7.5, '#ffcfa0', 2.9, '#c3cbe0', 1.5, '#f3c6a4'], [10, '#fff0d8', 3.5, '#cfe0ee', 1.7, '#a9d3e4'],
  [15, '#fff0d6', 3.5, '#cbdeee', 1.65, '#9ccbe0'], [17.5, '#ffd29a', 3, '#c8cbe0', 1.5, '#e9c193'], [19.5, '#ff9563', 2.3, '#a58fbe', 1.35, '#c9666a'], [21, '#a99ae8', 1.2, '#6e6eae', 1.2, '#4a3a6c'], [22.5, '#8ea6ff', 1.1, '#5a6fb0', 1.1, '#17223f'], [24, '#8ea6ff', 1.1, '#5a6fb0', 1.1, '#121c38'],
];
