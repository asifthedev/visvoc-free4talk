// The "Words" tab: search and topics on one side, the open word on the other.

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
import { act, isGameRunning, isTogether, session } from './session.js';
import { findWord, randomWord, searchWords, topics, wordsInTopic } from './words.js';

const MAX_ROWS = 60;
const NARROW_SCREEN = '(max-width: 759px)';

let openedWord = null;

export const getOpenedWord = () => openedWord;

export function setupWordsView() {
  openedWord = randomWord();

  const search = byId('search');
  const topic = byId('topic');
  topic.append(...topicOptions(topics.map((t) => t.id)));

  search.addEventListener('input', drawList);
  topic.addEventListener('change', () => {
    search.value = '';
    byId('list').scrollTop = 0;
    drawList();
  });
}

export function openWord(word) {
  openedWord = word;
  drawWordsView();
}

export function drawWordsView() {
  drawCard();
  drawList();
}

function drawCard() {
  const entry = findWord(openedWord);
  const together = isTogether();
  const isShared = together && session.shown?.word === openedWord;
  const sharedBy = isShared ? session.shown.by : null;
  const busy = isGameRunning();

  drawIfChanged(byId('card'), [openedWord, sharedBy, together, busy], () => [
    isShared && sharedNote(sharedBy),
    el(
      'div',
      { class: 'word' },
      picture(entry, 88),
      el(
        'div',
        {},
        el('h2', {}, entry.word),
        el(
          'p',
          { class: 'meta' },
          el('span', { class: 'ipa' }, entry.ipa),
          ` ${entry.partOfSpeech}`,
        ),
      ),
      listenButton(entry.word),
    ),
    el('p', { class: 'phrase' }, entry.phrase),
    el(
      'ul',
      { class: 'examples' },
      entry.examples.map((example) => el('li', {}, exampleText(example))),
    ),
    el(
      'div',
      { class: 'talk' },
      icon('talk'),
      el('div', {}, el('strong', {}, 'Talk about it'), el('p', {}, questionFor(entry))),
    ),
    el('div', { class: 'actions' }, cardButtons(together && !isShared, busy)),
  ]);
}

function cardButtons(canShow, busy) {
  const another = el(
    'button',
    { class: canShow ? 'ghost' : 'primary', onclick: openAnotherWord },
    'Another word',
    icon('next'),
  );
  if (!canShow) return [another];

  const show = el(
    'button',
    {
      class: 'primary',
      disabled: busy, // a shared word would pull people out of the game
      onclick: () => act({ type: 'SHOW', word: openedWord }),
    },
    'Show to everyone',
  );
  return [show, another];
}

function sharedNote(sharedBy) {
  const dot = el('i', { class: 'dot' });
  if (sharedBy === session.me.id) {
    return el('p', { class: 'shared' }, dot, 'Everyone can see this word');
  }
  const who = session.people.includes(sharedBy)
    ? personName(sharedBy, session.me.id, { size: 13, color: '#5942d9' })
    : 'someone who left';
  return el('p', { class: 'shared' }, dot, 'Shown to everyone by ', who);
}

/**
 * Each topic has a few questions. Choosing by word length looks odd, but it
 * gives everyone in the room the same question without having to send it.
 */
function questionFor(entry) {
  const questions = entry.topic.talk;
  return questions[entry.word.length % questions.length];
}

function openAnotherWord() {
  openWord(randomWord(byId('topic').value, openedWord));
}

function drawList() {
  const query = byId('search').value.trim();
  const topicId = byId('topic').value;

  drawIfChanged(byId('list'), [query, topicId, openedWord], () => {
    const found = query ? searchWords(query) : wordsInTopic(topicId);
    if (found.length === 0) {
      return el(
        'li',
        { class: 'none' },
        `No word matches “${query}”. Check the spelling or try a shorter word.`,
      );
    }
    // A single topic is short enough to show in full.
    const isWholeTopic = !query && topicId !== 'all';
    return (isWholeTopic ? found : found.slice(0, MAX_ROWS)).map(listRow);
  });
}

function listRow(entry) {
  const button = el(
    'button',
    {
      class: 'row',
      'aria-current': entry.word === openedWord ? 'true' : null,
      onclick() {
        openWord(entry.word);
        // On a phone the card is above the list, so bring it into view.
        if (matchMedia(NARROW_SCREEN).matches) {
          byId('card').scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      },
    },
    picture(entry, 34),
    el('span', {}, entry.word),
    el('small', {}, entry.partOfSpeech),
  );
  return el('li', {}, button);
}
