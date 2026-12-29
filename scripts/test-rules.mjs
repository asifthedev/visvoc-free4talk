// Checks the rules of the game, and that the app keeps to what Free4Talk asks for.
// Run with: npm test

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createGameHost,
  isSameWord,
  makeHint,
  ROUND_MS,
  REVEAL_MS,
} from '../visvoc-words/js/game-host.js';

let clock = 0;
let sent = [];
const lastFor = (id) =>
  sent.filter((m) => m.to.includes(id) && m.data.type === 'STATE').at(-1)?.data.state;
function room(ids = ['a', 'b', 'c']) {
  clock = 0;
  sent = [];
  const h = createGameHost({
    ownerId: 'a',
    now: () => clock,
    random: () => 0,
    isKnownWord: (w) => ['apple', 'seat'].includes(w),
    wordsByTopic: { all: ['apple', 'traffic light', 'bus'], fruits: ['apple'] },
    send: (to, data) => sent.push({ to, data: structuredClone(data) }),
  });
  h.setPeople(ids);
  return h;
}

// Matching
for (const [g, w] of [
  ['Apples', 'apple'],
  ['an apple!', 'apple'],
  ['traffic lights', 'traffic light'],
  ['trafficlight', 'traffic light'],
  ['berry', 'berries'],
  ['T shirt', 't-shirt'],
  ['box', 'boxes'],
])
  assert(isSameWord(g, w), `${g} = ${w}`);
for (const [g, w] of [
  ['', 'apple'],
  ['a', 'apple'],
  ['pineapple', 'apple'],
  ['the', 'bus'],
  ['busy', 'bus'],
])
  assert(!isSameWord(g, w), `${g} != ${w}`);
assert.equal(makeHint('traffic light', false), '_______ _____');
assert.equal(makeHint('traffic light', true), 't______ l____');

// Showing a word: only a listed word, from someone in the room.
let h = room();
h.receive('b', { type: 'SHOW', word: '<b>x</b>' });
h.receive('z', { type: 'SHOW', word: 'apple' });
h.receive('b', null);
h.receive('b', { type: 'constructor' });
assert.equal(h.stateFor('a').shown, null);
h.receive('b', { type: 'SHOW', word: 'apple' });
assert.equal(lastFor('c').shown.by, 'b');

// The word is never sent to the people guessing.
h = room();
sent = [];
h.receive('b', { type: 'START', topic: 'constructor' });
assert.equal(lastFor('b').game.word, 'apple');
for (const m of sent)
  if (!m.to.includes('b') || m.to.length > 1) assert(!JSON.stringify(m.data).includes('apple'));
h.receive('b', { type: 'GUESS', text: 'apple' });
assert.equal(h.stateFor('a').game.phase, 'play', 'the speaker cannot guess');
h.receive('c', { type: 'GUESS', text: 'pear' });
assert.equal(sent.at(-1).data.type, 'WRONG');
h.receive('a', { type: 'GOT', id: 'c' });
assert.equal(h.stateFor('a').game.phase, 'play', 'only the speaker gives points');
h.receive('a', { type: 'GUESS', text: 'Apple' });
assert.deepEqual(lastFor('c').game.scores, { a: 1, b: 1, c: 0 });
h.receive('c', { type: 'GUESS', text: 'apple' });
assert.deepEqual(h.stateFor('a').game.scores, { a: 1, b: 1, c: 0 }, 'one winner a round');
h.receive('c', { type: 'SHOW', word: 'seat' });
assert.equal(h.stateFor('a').shown, null, 'no interruptions during a game');

// Reveal, next speaker, hint, time up.
clock += REVEAL_MS;
h.tick();
assert.equal(h.stateFor('a').game.speaker, 'a');
assert.equal(h.stateFor('b').game.hint, '_______ _____');
clock += ROUND_MS / 2;
h.tick();
assert.equal(lastFor('b').game.hint, 't______ l____');
clock += ROUND_MS / 2;
h.tick();
assert.equal(h.stateFor('b').game.result.how, 'time');
clock += REVEAL_MS;
h.tick();
assert.equal(h.stateFor('a').game.speaker, 'c');

// Leaving and joining mid-game.
h.receive('c', { type: 'GOT', id: 'a' });
clock += REVEAL_MS;
h.tick();
h.setPeople(['a', 'c', 'd']); // the speaker (b) leaves, d joins
assert.equal(h.stateFor('a').game.result.how, 'left');
assert.equal(h.stateFor('a').game.startedBy, 'a');
assert(lastFor('d').game, 'a new person gets the game');
let guard = 0;
while (h.stateFor('a').game.phase !== 'over' && guard++ < 50) {
  clock += ROUND_MS;
  h.tick();
}
assert.equal(h.stateFor('a').game.round, 6);
h.receive('c', { type: 'START', topic: 'fruits' });
assert.equal(h.stateFor('a').game.phase, 'play');
h.receive('c', { type: 'SKIP' });
assert.equal(h.stateFor('c').game.word, 'apple', 'a used-up topic starts again');
h.setPeople(['a']);
assert.equal(h.stateFor('a').game.phase, 'over');
h.receive('a', { type: 'START' });
assert.equal(h.stateFor('a').game.phase, 'over', 'a game needs two people');

// Files Free4Talk asks for, and nothing it forbids.
const app = new URL('../visvoc-words/', import.meta.url);
const png = fs.readFileSync(new URL('icon.png', app));
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [48, 48]);
const code = ['index.html', ...fs.readdirSync(new URL('js/', app)).map((f) => `js/${f}`)]
  .map((f) => fs.readFileSync(new URL(f, app), 'utf8'))
  .join('\n');
assert(
  !/localStorage|sessionStorage|document\.cookie|innerHTML|analytics|razorpay|pricing|sign in/i.test(
    code,
  ),
);
const words = JSON.parse(fs.readFileSync(new URL('data/words.json', app)));
assert(words.flatMap((t) => t.words).length > 3000);
for (const t of words) {
  assert(t.talk.length);
  const pics = JSON.parse(fs.readFileSync(new URL(`data/icons/${t.id}.json`, app)));
  for (const w of t.words) if (w[6]) assert(pics[w[0]], `${w[0]} has a picture`);
}
console.log('All checks passed');
