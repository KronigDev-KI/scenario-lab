/** The plain rules that read a text: places, locks, repetition, language. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fated } from '../src/wishes.ts';
import { echoes, enters, faithful, forbids, languageOf, lockable, mine, namedIn, wishesIn } from '../src/words.ts';

const ROOMS = ['Hauptraum', 'Lagerraum', 'Enger Gang', 'Abstellraum'];

test('a text says where somebody goes, and whether they come back', () => {
  const go = (s: string, l = ROOMS) => enters(s, l).map((x) => `${x.name}${x.back ? ' <' : ''}`);
  assert.deepEqual(go('Karl geht allein in den Lagerraum und durchsucht ihn nach einem Schlüssel. Er findet keinen.'), ['Lagerraum']);
  assert.deepEqual(go('Tobias geht in den engen Gang und sucht nach einem anderen Ausgang. Er findet keinen und kehrt zurück.'), ['Enger Gang <']);
  assert.deepEqual(go('Tobias sucht allein im engen Gang nach einem zweiten Ausgang, findet aber keinen.'), ['Enger Gang']);
  assert.deepEqual(go('Mara durchsucht den Abstellraum.'), ['Abstellraum']); assert.deepEqual(go('Mara geht in den Gang.'), ['Enger Gang']);
  assert.deepEqual(go('He goes into the small storage and comes back.', ['Main Room', 'Storage', 'Small Storage']), ['Small Storage <']);
  for (const s of ['Karl horcht an der Tür zum Lagerraum.', 'Karl geht zur Tür und wirft den Beutel in den Lagerraum.', 'Karl will in den Lagerraum, aber die Tür ist zu.', 'Karl geht nicht in den Lagerraum.', 'Karl blickt in den Lagerraum.', 'Karl geht im Kreis.']) assert.deepEqual(go(s), [], s);
  assert.deepEqual(namedIn('from the small storage', ['Storage', 'Small Storage']), ['Small Storage']);
});

test('a locked way out locks no room, a room the idea calls locked is', () => {
  for (const s of ['Die einzige Tür ist fest verschlossen. Es gibt nur einen großen Hauptraum, einen Lagerraum, einen engen Gang und einen kleinen Abstellraum. Alle sitzen im Hauptraum.', 'Alle sitzen im Hauptraum, die einzige Tür ist verschlossen.', 'Die Tür vom Hauptraum nach draußen ist abgeschlossen.', 'Alle Türen sind verriegelt.', 'Der Ausgang ist abgeschlossen und niemand hat einen Schlüssel.', 'The only door is locked.']) assert.deepEqual(lockable(s, ROOMS), [], s);
  for (const [s, l] of [['Der Lagerraum ist abgeschlossen, den Schlüssel hat einer der Männer. Für den Abstellraum gibt es keinen Schlüssel.', ['Lagerraum', 'Abstellraum']], ['Es gibt einen Lagerraum. Er ist abgeschlossen.', ['Lagerraum']], ['Die Tür zum Lagerraum ist verschlossen.', ['Lagerraum']], ['Der Lagerraum, den niemand kennt, ist verschlossen.', ['Lagerraum']], ['Der enge Gang ist versperrt.', ['Enger Gang']], ['Alle Räume sind abgeschlossen.', ROOMS], ['Ein Raum ist abgeschlossen, keiner weiß warum.', ROOMS]] as const) assert.deepEqual(lockable(s, ROOMS), l, s);
});

test('saying the same again is noticed, a short answer may come twice', () => {
  for (const [a, b] of [['Bleib bei mir, Mara. Ich suche weiter nach dem Schlüssel.', 'Bleib bei mir, Mara. Ich suche weiter nach dem Schlüssel.'], ['Der Schlüssel fehlt noch. Ich suche allein weiter, ohne Mara zu stören.', 'Der Schlüssel fehlt noch. Mara bleibt geschützt. Ich suche allein weiter.'], ['Ich höre kurz zu.', 'Ich höre kurz zu!']] as const) assert.ok(echoes(a, b), a);
  for (const [a, b] of [['Ja.', 'Ja.'], ['Ich gehe jetzt in den Keller.', 'Ich suche im Lagerraum nach dem Schlüssel.'], ['Gib mir das Messer.', 'Gib mir die Flasche.'], ['Tom, wo warst du heute Nacht?', 'Lea, was hast du in der Tasche?']] as const) assert.ok(!echoes(a, b), a);
});

test('a thought about somebody becomes their own', () => {
  const karl = { name: 'Karl', gender: 'man' as const };
  assert.equal(mine('er will mara töten', karl, 'de'), 'Ich will mara töten'); assert.equal(mine('karl will hier SOFORT weg', karl, 'de'), 'Ich will hier SOFORT weg'); assert.equal(mine('He wants to leave.', karl, 'en'), 'I want to leave.');
  for (const s of ['sie will Karl töten', 'Mara will gehen', 'Ich will gehen.', 'Im Lagerraum liegt ein Schlüssel.', 'Karl hat Hunger']) assert.equal(mine(s, karl, 'de'), s);
});

test('an idea says who wants what', () => {
  const all = ([['Lena', 'woman'], ['Stefan', 'man'], ['Ben', 'man'], ['Karl', 'man']] as const).map(([name, gender]) => ({ name, gender, age: 30 })), who = (s: string) => Object.fromEntries(Object.entries(wishesIn(s, all).of).map(([n, o]) => [n, o.deeds.join()]));
  const men = { Stefan: 'kill', Ben: 'kill', Karl: 'kill' };
  for (const s of ['Alle Männer wollen sie töten, und keiner möchte sie schützen.', 'alle männer wollen die frau töten', 'Die drei Männer hassen sie und wollen sie töten.', 'Stefan, Ben und Karl wollen Lena töten.', 'Jeder Mann will sie umbringen.', 'All the men want to kill her.']) assert.deepEqual(who(s), men, s);
  assert.deepEqual(who('Alle Männer außer Karl und Ben wollen sie töten.'), { Stefan: 'kill' }); assert.deepEqual(who('Die Männer wollen Lena töten, aber Karl will sie retten.'), { Stefan: 'kill', Ben: 'kill', Karl: '' }); assert.deepEqual(who('Alle Männer wollen sie töten. Nur Karl will fliehen.'), { Stefan: 'kill', Ben: 'kill', Karl: '' });
  // Nobody is given a wish on a guess.
  for (const s of ['Karl weiß, dass Ben fliehen will.', 'Zwei Männer wollen fliehen.', 'Drei Männer, die alle Lena töten wollen.']) { assert.deepEqual(who(s), {}, s); assert.equal(wishesIn(s, all).said.length, 1); } assert.deepEqual(wishesIn('Ich will eine ruhige Welt. Ein Dorf am Meer.', all).said, []); assert.deepEqual(who('Stefan und Ben wollen niemanden töten.'), { Stefan: '', Ben: '' });
  assert.equal(faithful('Es ist kalt. Alle wollen sie quälen und ihr wehtun.', 'Alle wollen sie töten und ihr wehtun.'), 'Es ist kalt. Alle wollen sie töten und ihr wehtun.'); assert.equal(faithful('Ein Mann wurde getötet.', 'Ein Dorf am Meer.'), 'Ein Mann wurde getötet.'); assert.ok(forbids('Würde nie jemanden töten.', ['kill']) && !forbids('Tötet ohne Zögern.', ['kill']));
});

test('what others do to somebody is not their goal', () => {
  for (const s of ['Wird von den fünf Männern getötet, weil keiner von ihnen sie schützen will.', 'Soll getötet werden.', 'Is killed by the five men.']) assert.ok(fated(s, ['kill']), s);
  for (const s of ['Will nicht getötet werden.', 'Will fliehen, bevor sie getötet wird.', 'Will Lena töten.', 'Wants to leave before she is killed.', 'Wird reich.', 'Will, dass die Männer getötet werden.']) assert.ok(!fated(s, ['kill']), s);
});

test('a text gives its language away', () => {
  for (const s of ['Stays calm in a tight space. Dislikes being watched.', 'Wants to search the small rooms for another exit.', 'Main Room', 'Narrow Hall', 'Small Storage', 'Storage', 'Water bottle']) assert.equal(languageOf(s), 'en', s);
  for (const s of ['Bleibt ruhig, wenn es eng wird.', 'Will die kleinen Räume nach einem Ausgang absuchen.', 'Hauptraum', 'Enger Gang', 'Küche', 'Wasserflasche', 'In der Not hilft er jedem.']) assert.equal(languageOf(s), 'de', s);
  for (const s of ['Koch', 'Tom', 'x', '', 'Bar']) assert.equal(languageOf(s), null, s);
});
