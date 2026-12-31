/** The whole interface takes on the light of the world on screen. */
import { useLayoutEffect } from 'react';
import { BACKDROP, type Mood, moodAt } from './stage/light.ts';

export const localMood = () => { const d = new Date(); return moodAt(d.getHours() + d.getMinutes() / 60); };
export function useMood(mood: Mood | null) {
  useLayoutEffect(() => {
    if (!mood) return;
    const root = document.documentElement; root.dataset.mood = mood;
    // The first light is simply there. Only later changes fade.
    setTimeout(() => { root.dataset.settled = ''; }, 100);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', BACKDROP[mood]);
  }, [mood]);
}
