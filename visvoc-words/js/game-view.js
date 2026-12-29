// The "Guess game" tab: the start screen, the rounds and the final scores.

import {
  byId,
  drawIfChanged,
  el,
  exampleText,
  icon,
  listenButton,
  personName,
  picture,
  topicOptions,
} from './dom.js';
import { createNameFrame } from './free4talk.js';
import { act, isGameRunning, isTogether, session, timeLeftMs } from './session.js';
import { findWord, gameWords, topicName } from './words.js';

const BIG_NAME = { size: 16, weight: 700, color: '#5942d9', width: 150, align: 'center' };
const LAST_SECONDS_MS = 10_000;

export function drawGameView() {
  const box = byId('game');
  const { game, people } = session;

  if (!isGameRunning()) {
    drawIfChanged(box, ['start', game, isTogether()], () => startScreen(game));
    return;
  }

  // The hint and the clock are left out of this list on purpose. They change
  // during a round, and redrawing would wipe the guess someone is typing.
  const { phase, round, speaker, word, scores, result } = game;
  drawIfChanged(box, [phase, round, speaker, word, scores, result, people], () => [
    el('div', { class: 'card play' }, roundHeader(game), roundBody(game)),
    el('aside', {}, scoreList(scores, speaker), endGameButton(game)),
  ]);

  updateHint(game.hint);
  updateWrongGuess();
  updateClock();
}

/** Called several times a second, so it only touches what the clock shows. */
export function updateClock() {
  if (!isGameRunning()) return;
  const left = timeLeftMs();
  const seconds = `${Math.ceil(left / 1000)}s`;

  const clock = byId('clock');
  if (clock) {
    clock.textContent = seconds;
    clock.classList.toggle('late', session.game.phase === 'play' && left < LAST_SECONDS_MS);
    byId('time-bar').style.width = `${(left / session.game.totalMs) * 100}%`;
  }

  const miniClock = byId('mini-clock');
  if (miniClock) miniClock.textContent = seconds;
}

// --- Before and after a game ---

function startScreen(lastGame) {
  const canStart = isTogether();
  const topic = el(
    'select',
    { 'aria-label': 'Topic for the game' },
    topicOptions(Object.keys(gameWords), lastGame?.topic),
  );

  return el(
    'div',
    { class: 'card lobby' },
    lastGame ? finalScores(lastGame) : howToPlay(),
    el('label', { class: 'field' }, 'Topic', topic),
    el(
      'button',
      {
        class: 'primary',
        disabled: !canStart,
        onclick: () => act({ type: 'START', topic: topic.value }),
      },
      lastGame ? 'Play again' : 'Start the game',
      icon('next'),
    ),
    !canStart &&
      el(
        'p',
        { class: 'note' },
        'At least two people need this app open. Ask someone in the room to join it.',
      ),
  );
}

function howToPlay() {
  return [
    el('h2', {}, 'Describe it, guess it'),
    el(
      'ol',
      { class: 'steps' },
      el('li', {}, 'One person sees a secret word.'),
      el('li', {}, 'They describe it aloud without saying it.'),
      el('li', {}, 'The first right guess wins a point for both of them.'),
    ),
  ];
}

function finalScores(game) {
  return [el('h2', {}, 'Final scores'), scoreList(game.scores, null, true)];
}

// --- During a round ---

function roundHeader(game) {
  return [
    el(
      'div',
      { class: 'bar' },
      el('span', {}, `Round ${game.round} of ${game.rounds}`),
      el('span', { class: 'muted' }, topicName(game.topic)),
      el('strong', { id: 'clock' }),
    ),
    el('div', { class: 'track' }, el('i', { id: 'time-bar' })),
  ];
}

function roundBody(game) {
  if (game.phase === 'reveal') return revealScreen(game);
  if (game.speaker === session.me.id) return speakerScreen(game);
  return guesserScreen(game);
}

function speakerScreen(game) {
  const entry = findWord(game.word);
  const others = session.people.filter((id) => id !== session.me.id);

  return [
    el('p', { class: 'lead' }, 'Describe this word. Don’t say it!'),
    el(
      'div',
      { class: 'secret' },
      picture(entry, 96),
      el('h2', {}, entry.word),
      el('p', {}, entry.phrase),
    ),
    el('p', { class: 'ask' }, 'Who said it first?'),
    el(
      'div',
      { class: 'who' },
      others.map((id, index) =>
        el(
          'button',
          {
            class: 'ghost',
            // We never learn the name, so a number is the best label we can give.
            'aria-label': `Person ${index + 1} said it first`,
            onclick: () => act({ type: 'GOT', id }),
          },
          createNameFrame(id, { width: 110, align: 'center' }),
        ),
      ),
    ),
    el(
      'button',
      { class: 'text', onclick: () => act({ type: 'SKIP' }) },
      'Too hard? Get another word',
    ),
  ];
}

function guesserScreen(game) {
  return [
    el('p', { class: 'lead' }, createNameFrame(game.speaker, BIG_NAME), 'is describing a word'),
    el('p', { class: 'blank', id: 'hint' }),
    guessForm(),
    el('p', { class: 'wrong', id: 'wrong', role: 'status' }),
  ];
}

function guessForm() {
  const input = el('input', {
    id: 'guess',
    type: 'text',
    placeholder: 'Type your guess',
    'aria-label': 'Your guess',
    autocomplete: 'off',
    autocapitalize: 'off',
    maxlength: '60',
  });

  function submit(event) {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    input.focus();
    act({ type: 'GUESS', text });
  }

  return el(
    'form',
    { class: 'guess', onsubmit: submit },
    input,
    el('button', { class: 'primary' }, 'Guess'),
  );
}

function revealScreen(game) {
  const entry = findWord(game.word);
  const canContinue = [game.speaker, game.startedBy].includes(session.me.id);
  const isLastRound = game.round >= game.rounds;

  return [
    revealTitle(game.result),
    el(
      'div',
      { class: 'secret' },
      picture(entry, 96),
      el('h2', {}, entry.word),
      el('p', {}, exampleText(entry.examples[0])),
      listenButton(entry.word),
    ),
    canContinue &&
      el(
        'button',
        { class: 'ghost', onclick: () => act({ type: 'NEXT' }) },
        isLastRound ? 'See the scores' : 'Next round',
        icon('next'),
      ),
  ];
}

function revealTitle(result) {
  if (result?.by) {
    const winner = personName(result.by, session.me.id, BIG_NAME);
    return el('p', { class: 'lead' }, winner, ' got it! The word was');
  }
  const reason = result?.how === 'left' ? 'The person describing has left.' : 'Time is up.';
  return el('p', { class: 'lead' }, `${reason} The word was`);
}

function scoreList(scores, speakerId, isFinal = false) {
  const nameStyle = isFinal ? { size: 15, width: 180 } : { size: 13, width: 96 };
  const highestFirst = Object.entries(scores).sort(([, a], [, b]) => b - a);

  return el(
    'ol',
    { class: isFinal ? 'scores final' : 'scores', 'aria-label': 'Scores' },
    highestFirst.map(([id, score]) =>
      el(
        'li',
        { class: id === speakerId ? 'speaking' : null },
        personName(id, session.me.id, nameStyle),
        el('b', {}, String(score)),
      ),
    ),
  );
}

function endGameButton(game) {
  const canEnd = [game.startedBy, session.ownerId].includes(session.me.id);
  if (!canEnd) return null;
  return el('button', { class: 'text', onclick: () => act({ type: 'STOP' }) }, 'End the game');
}

function updateHint(hint) {
  const node = byId('hint');
  if (!node || !hint) return;
  node.textContent = hint;

  // "_ _ _" means nothing in a screen reader, so say it in words.
  const letters = hint.replaceAll(' ', '').length;
  const start = hint[0] === '_' ? '' : `, starts with ${hint[0]}`;
  node.setAttribute('aria-label', `${letters} letters${start}`);
}

function updateWrongGuess() {
  const node = byId('wrong');
  if (!node) return;
  node.textContent = session.wrongGuess
    ? `“${session.wrongGuess}” is not it. Try again!`
    : 'Say it aloud or type it.';
}
