// The rules of the room.
//
// There is no server. The person who opened the app (Free4Talk calls them the
// OWNER) runs this code in their browser. Everyone else sends them actions
// ("I guess apple") and gets the new state back.
//
// Nothing here touches the page, so the rules can be tested in plain Node.

export const ROUND_MS = 75_000;
export const REVEAL_MS = 7_000;
const MIN_ROUNDS = 4;
const MAX_ROUNDS = 12;
const MAX_GUESS_LENGTH = 60;

/** "The Apples!" -> "apples" */
function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(a|an|the|to) (?=.)/, '');
}

function withPlurals(word) {
  const forms = [word, `${word}s`, `${word}es`];
  if (word.endsWith('y')) forms.push(`${word.slice(0, -1)}ies`);
  return forms;
}

/**
 * Is this guess good enough? We are kind to learners: "apples" is fine for
 * "apple", and "trafficlight" is fine for "traffic light".
 */
export function isSameWord(guess, word) {
  const a = normalize(guess).replaceAll(' ', '');
  const b = normalize(word).replaceAll(' ', '');
  if (!a || !b) return false;
  return withPlurals(b).includes(a) || withPlurals(a).includes(b);
}

/** "traffic light" -> "_______ _____", or "t______ l____" with first letters. */
export function makeHint(word, showFirstLetters) {
  return word
    .split(' ')
    .map((part) => {
      const first = showFirstLetters ? part[0] : '_';
      return first + part.slice(1).replace(/[a-z]/gi, '_');
    })
    .join(' ');
}

/**
 * @param {object} options
 * @param {string} options.ownerId
 * @param {Record<string, string[]>} options.wordsByTopic  words for the game; must have an "all" list
 * @param {(word: string) => boolean} options.isKnownWord
 * @param {(ids: string[], message: object) => void} options.send
 * @param {() => number} [options.now]     replaced in tests
 * @param {() => number} [options.random]  replaced in tests
 */
export function createGameHost(options) {
  const { ownerId, wordsByTopic, isKnownWord, send } = options;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;

  let people = [];
  let shown = null; // the word everyone is looking at: { word, by, at }
  let game = null;

  const lastActionAt = new Map();

  /** Stops one person flooding the room by hammering a button. */
  function isTooSoon(id, action, waitMs) {
    const key = `${action}:${id}`;
    const previous = lastActionAt.get(key) ?? -Infinity;
    if (now() - previous < waitMs) return true;
    lastActionAt.set(key, now());
    return false;
  }

  const isPlaying = () => game?.phase === 'play';
  const isGameRunning = () => game !== null && game.phase !== 'over';

  // --- Telling people what is going on ---

  /** The room as one person is allowed to see it. */
  function stateFor(id) {
    if (!game) return { shown, game: null };

    const canSeeWord = !isPlaying() || id === game.speaker;

    return {
      shown,
      game: {
        phase: game.phase,
        topic: game.topic,
        round: game.round,
        rounds: game.rounds,
        speaker: game.speaker,
        startedBy: game.startedBy,
        // Clocks differ between computers, so send time left and not an end time.
        leftMs: Math.max(0, game.endsAt - now()),
        totalMs: isPlaying() ? ROUND_MS : REVEAL_MS,
        scores: Object.fromEntries(people.map((p) => [p, game.scores[p] ?? 0])),
        word: canSeeWord ? game.word : null,
        hint: isPlaying() ? makeHint(game.word, game.showFirstLetters) : null,
        result: game.result,
      },
    };
  }

  function sendState(ids) {
    if (ids.length > 0) send(ids, { type: 'STATE', state: stateFor(ids[0]) });
  }

  function sendStateToAll() {
    // The speaker gets a message of their own because it has the secret word in it.
    const speaker = isPlaying() ? game.speaker : null;
    sendState(people.filter((id) => id !== speaker));
    sendState(people.filter((id) => id === speaker));
  }

  // --- Running a game ---

  function pickWord() {
    const words = wordsByTopic[game.topic];
    let choices = words.filter((word) => !game.usedWords.has(word));

    if (choices.length === 0) {
      // Every word in this topic has been played. Start over.
      game.usedWords.clear();
      choices = words;
    }

    game.word = choices[Math.floor(random() * choices.length)];
    game.usedWords.add(game.word);
    game.showFirstLetters = false;
  }

  function startNextRound() {
    if (people.length < 2 || game.round >= game.rounds) {
      endGame();
      return;
    }

    // Take the next person from the front of the queue and put them at the back.
    game.speaker = game.queue.shift();
    game.queue.push(game.speaker);

    game.round += 1;
    game.phase = 'play';
    game.result = null;
    game.endsAt = now() + ROUND_MS;
    pickWord();
  }

  /** @param {'guess' | 'said' | 'time' | 'left'} reason */
  function endRound(reason, winner = null) {
    if (winner) {
      // The speaker scores too, so it pays to describe the word well.
      for (const id of [winner, game.speaker]) {
        game.scores[id] = (game.scores[id] ?? 0) + 1;
      }
    }
    game.result = { how: reason, by: winner };
    game.phase = 'reveal';
    game.endsAt = now() + REVEAL_MS;
  }

  function endGame() {
    game.phase = 'over';
    game.endsAt = now();
  }

  // --- What people can do ---
  // These come from other browsers, so check everything before using it.

  const actions = {
    // Sent by someone who has just joined and has nothing on screen yet.
    HELLO(id) {
      sendState([id]);
    },

    SHOW(id, { word }) {
      if (isGameRunning() || !isKnownWord(word)) return;
      if (isTooSoon(id, 'SHOW', 1000)) return;

      game = null;
      shown = { word, by: id, at: now() };
      sendStateToAll();
    },

    START(id, { topic }) {
      if (isGameRunning() || people.length < 2) return;

      game = {
        topic: Object.hasOwn(wordsByTopic, topic) ? topic : 'all',
        startedBy: id,
        queue: [id, ...people.filter((p) => p !== id)], // whoever starts goes first
        scores: {},
        usedWords: game?.usedWords ?? new Set(), // no repeats when playing again
        round: 0,
        rounds: Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, people.length * 2)),
      };
      startNextRound();
      sendStateToAll();
    },

    GUESS(id, { text }) {
      if (!isPlaying() || id === game.speaker || typeof text !== 'string') return;
      if (isTooSoon(id, 'GUESS', 300)) return;

      const guess = text.slice(0, MAX_GUESS_LENGTH);
      if (!isSameWord(guess, game.word)) {
        send([id], { type: 'WRONG', text: guess });
        return;
      }
      endRound('guess', id);
      sendStateToAll();
    },

    // Most people just shout the answer, so the speaker can say who was first.
    GOT(id, { id: winner }) {
      if (!isPlaying() || id !== game.speaker) return;
      if (winner === id || !people.includes(winner)) return;

      endRound('said', winner);
      sendStateToAll();
    },

    SKIP(id) {
      if (!isPlaying() || id !== game.speaker) return;
      if (isTooSoon(id, 'SKIP', 700)) return;

      pickWord();
      sendStateToAll();
    },

    NEXT(id) {
      if (game?.phase !== 'reveal') return;
      if (id !== game.speaker && id !== game.startedBy) return;

      startNextRound();
      sendStateToAll();
    },

    STOP(id) {
      if (!isGameRunning()) return;
      if (id !== game.startedBy && id !== ownerId) return;

      endGame();
      sendStateToAll();
    },
  };

  return {
    ownerId,
    stateFor,

    /** Handles an action from someone in the room, the owner included. */
    receive(id, message) {
      if (!people.includes(id)) return;
      if (!message || typeof message !== 'object') return;
      if (!Object.hasOwn(actions, message.type)) return;
      actions[message.type](id, message);
    },

    /** Call this whenever somebody opens or closes the app. */
    setPeople(ids) {
      const joined = ids.filter((id) => !people.includes(id));
      const left = people.filter((id) => !ids.includes(id));
      if (joined.length === 0 && left.length === 0) return;

      people = [...ids];

      if (isGameRunning()) {
        const stillHere = game.queue.filter((id) => people.includes(id));
        game.queue = [...stillHere, ...joined];

        if (left.includes(game.startedBy)) game.startedBy = ownerId;

        if (people.length < 2) endGame();
        else if (isPlaying() && left.includes(game.speaker)) endRound('left');
      }
      sendStateToAll();
    },

    /** Moves the clock along. Call it a few times a second. */
    tick() {
      if (!isGameRunning()) return;
      const left = game.endsAt - now();

      if (left <= 0) {
        if (isPlaying()) endRound('time');
        else startNextRound();
        sendStateToAll();
        return;
      }

      // Half the time has gone and nobody has it: help them with the first letters.
      if (isPlaying() && !game.showFirstLetters && left <= ROUND_MS / 2) {
        game.showFirstLetters = true;
        sendStateToAll();
      }
    },
  };
}
