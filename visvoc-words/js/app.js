// Starts the app and decides which tab is on screen.

import { byId, drawIfChanged, el, picture } from './dom.js';
import { drawGameView, updateClock } from './game-view.js';
import { isGameRunning, session, startSession } from './session.js';
import { setMuted } from './sound.js';
import { findWord, loadWords } from './words.js';
import { drawWordsView, getOpenedWord, openWord, setupWordsView } from './words-view.js';

const TABS = ['words', 'game'];
let currentTab = 'words';

function selectTab(tab) {
  currentTab = tab;
  draw();
}

function draw() {
  const { isMinimized, isReady, me, ownerId, people } = session;

  document.body.classList.toggle('mini', isMinimized);
  byId('mini').hidden = !isMinimized;

  for (const tab of TABS) {
    byId(tab).hidden = isMinimized || tab !== currentTab;
    byId(`tab-${tab}`).setAttribute('aria-selected', String(tab === currentTab));
  }

  byId('count').hidden = !isReady;
  byId('count').textContent = people.length === 1 ? 'Just you' : `${people.length} here`;

  const ownerHasLeft = isReady && me.role !== 'OWNER' && !ownerId;
  byId('notice').hidden = !ownerHasLeft;
  byId('notice').textContent = ownerHasLeft
    ? 'The person who opened this app has left, so words are no longer shared. You can still look up words.'
    : '';

  if (isMinimized) drawMini();
  else if (currentTab === 'words') drawWordsView();
  else drawGameView();
}

/** Free4Talk's small floating window: only the word, or the hint, fits. */
function drawMini() {
  const game = isGameRunning() ? session.game : null;
  const word = game ? game.word : getOpenedWord();

  drawIfChanged(byId('mini'), [game?.phase, game?.hint, word], () => {
    const entry = word && findWord(word);
    let caption = entry?.phrase;
    if (game?.phase === 'reveal') caption = 'The word was';
    else if (game) caption = word ? 'Describe this word' : 'Guess the word';

    return [
      entry && picture(entry, 36),
      el('div', {}, el('strong', {}, word ?? game.hint), el('small', {}, caption)),
      game && el('b', { id: 'mini-clock' }),
    ];
  });
  updateClock();
}

function onSessionChange(before) {
  const { shown, game, isMinimized } = session;
  setMuted(isMinimized);

  const hasNewWord = shown && shown.at !== before.shown?.at;
  if (hasNewWord) {
    openWord(shown.word);
    if (!game) currentTab = 'words';
  }

  // Bring everyone along when a game starts, but let them look around after that.
  const wasRunning = before.game && before.game.phase !== 'over';
  if (isGameRunning() && !wasRunning) currentTab = 'game';

  draw();
}

function setupTabs() {
  for (const tab of TABS) byId(`tab-${tab}`).addEventListener('click', () => selectTab(tab));

  byId('tabs').addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    selectTab(currentTab === 'words' ? 'game' : 'words');
    byId(`tab-${currentTab}`).focus();
  });
}

async function start() {
  try {
    await loadWords();
  } catch (error) {
    console.error(error);
    byId('card').textContent = 'The words could not be loaded. Close the app and open it again.';
    return;
  }

  setupTabs();
  setupWordsView();
  startSession(onSessionChange);
  setInterval(updateClock, 250);
}

start();
