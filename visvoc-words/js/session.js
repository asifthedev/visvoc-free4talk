// Who is here, and what the room looks like right now.
//
// If we are the OWNER we run the game host ourselves. If not, we ask the OWNER
// for the state and send them what we do. Opened outside Free4Talk, we act as
// the owner of an empty room, so looking up words still works.

import * as free4talk from './free4talk.js';
import { createGameHost } from './game-host.js';
import { gameWords, isKnownWord } from './words.js';

const ALONE = 'alone';

/** Read this from anywhere, but only this file should change it. */
export const session = {
  me: { id: ALONE, role: 'OWNER' },
  people: [ALONE],
  ownerId: ALONE,
  isReady: false,
  isMinimized: false,
  shown: null,
  game: null,
  wrongGuess: '',
};

let host = null;
let greetedOwner = null;
let stateReceivedAt = 0;
let onChange = () => {};

/** @param {(before: { shown: object, game: object }) => void} listener called after every change */
export function startSession(listener) {
  onChange = listener;
  updateRole();

  free4talk.connect({
    onMe(me) {
      if (typeof me?.id !== 'string') return;
      session.me = me;
      updateRole();
    },
    onPeople(list) {
      if (!Array.isArray(list)) return;
      session.people = list.map((person) => person.id);
      session.ownerId = list.find((person) => person.role === 'OWNER')?.id ?? null;
      updateRole();
    },
    onDisplayMode(mode) {
      session.isMinimized = mode === 'MINIMIZED';
      changed();
    },
    onReady() {
      session.isReady = true;
      updateRole();
    },
    onMessage(from, message) {
      if (host) host.receive(from, message);
      else if (from === session.ownerId) receiveFromOwner(message);
    },
  });

  // Browsers slow timers down in hidden tabs, but the host compares real times,
  // so rounds still end when they should.
  setInterval(() => host?.tick(), 250);
}

/** Does something in the room, e.g. act({ type: 'GUESS', text: 'apple' }). */
export function act(action) {
  if (host) host.receive(session.me.id, action);
  else if (session.ownerId) free4talk.send([session.ownerId], action);
}

export const isTogether = () =>
  session.isReady && session.people.length > 1 && session.ownerId !== null;

export const isGameRunning = () => session.game !== null && session.game.phase !== 'over';

/** Time left in this round, counted from when we last heard from the owner. */
export function timeLeftMs() {
  if (!session.game) return 0;
  return Math.max(0, session.game.leftMs - (performance.now() - stateReceivedAt));
}

function changed(before = { shown: session.shown, game: session.game }) {
  onChange(before);
}

function updateRole() {
  const { me } = session;

  // ME arrives before the first participant list, so we may not be in it yet.
  if (me.id !== ALONE && !session.people.includes(me.id)) {
    session.people = [...session.people.filter((id) => id !== ALONE), me.id];
  }

  if (me.role === 'OWNER') becomeOwner();
  else followOwner();
  changed();
}

function becomeOwner() {
  session.ownerId = session.me.id;
  if (host?.ownerId !== session.me.id) {
    host = createGameHost({
      ownerId: session.me.id,
      wordsByTopic: gameWords,
      isKnownWord,
      send: sendAsHost,
    });
  }
  host.setPeople(session.people);
}

function followOwner() {
  host = null;

  if (!session.ownerId) {
    // The owner has left and Free4Talk does not pick a new one, so the game is lost.
    greetedOwner = null;
    session.game = null;
    return;
  }
  if (session.isReady && greetedOwner !== session.ownerId) {
    greetedOwner = session.ownerId;
    act({ type: 'HELLO' });
  }
}

/** The host treats the owner like anyone else, but their messages stay on this page. */
function sendAsHost(ids, message) {
  const { id: myId } = session.me;
  free4talk.send(
    ids.filter((id) => id !== myId),
    message,
  );
  if (ids.includes(myId)) receiveFromOwner(message);
}

function receiveFromOwner(message) {
  if (message?.type === 'WRONG' && typeof message.text === 'string') {
    session.wrongGuess = message.text;
    changed();
  }

  if (message?.type === 'STATE' && isValidState(message.state)) {
    const before = { shown: session.shown, game: session.game };
    session.shown = message.state.shown;
    session.game = message.state.game;
    stateReceivedAt = performance.now();
    if (session.game?.round !== before.game?.round) session.wrongGuess = '';
    changed(before);
  }
}

/** An owner on an older or changed version could send words we don't have. */
function isValidState(state) {
  if (!state || typeof state !== 'object') return false;
  const { shown, game } = state;
  if (shown && !isKnownWord(shown.word)) return false;
  if (game && (typeof game.scores !== 'object' || game.scores === null)) return false;
  if (game?.word && !isKnownWord(game.word)) return false;
  return true;
}
