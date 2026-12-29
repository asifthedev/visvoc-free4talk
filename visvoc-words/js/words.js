// The word list and its pictures. The data is made by scripts/build.mjs.

const MIN_WORDS_FOR_GAME = 12;

export let topics = [];
export let allWords = [];

/** Topic id -> words that can be described aloud. "all" has every one of them. */
export const gameWords = { all: [] };

const wordsByName = new Map();
const pictureSets = new Map();

export async function loadWords() {
  const response = await fetch('./data/words.json');
  if (!response.ok) throw new Error(`words.json: ${response.status}`);
  topics = await response.json();

  for (const topic of topics) {
    const playable = [];

    // Rows are plain arrays to keep the file small.
    for (const [word, partOfSpeech, ipa, phrase, example1, example2, isPlayable] of topic.words) {
      const examples = [example1, example2].filter((example) => example && example !== '-');
      wordsByName.set(word, { word, partOfSpeech, ipa, phrase, examples, topic });
      if (isPlayable) playable.push(word);
    }

    gameWords.all.push(...playable);
    // A topic with only a few words would repeat itself within one game.
    if (playable.length >= MIN_WORDS_FOR_GAME) gameWords[topic.id] = playable;
  }

  allWords = [...wordsByName.values()];
}

export const findWord = (word) => wordsByName.get(word);
export const isKnownWord = (word) => wordsByName.has(word);
export const topicName = (id) => topics.find((topic) => topic.id === id)?.name ?? 'All topics';

export function wordsInTopic(topicId) {
  if (topicId === 'all') return allWords;
  return allWords.filter((entry) => entry.topic.id === topicId);
}

/** Words that start with the text come first, then words that only contain it. */
export function searchWords(text) {
  const query = text.toLowerCase();
  const matches = allWords.filter((entry) => entry.word.toLowerCase().includes(query));
  const startsWithQuery = (entry) => entry.word.toLowerCase().startsWith(query);
  return [
    ...matches.filter(startsWithQuery),
    ...matches.filter((entry) => !startsWithQuery(entry)),
  ];
}

export function randomWord(topicId = 'all', except = null) {
  const choices = wordsInTopic(topicId).filter((entry) => entry.word !== except);
  return choices[Math.floor(Math.random() * choices.length)].word;
}

/** The SVG for a word, or undefined. Pictures are loaded one topic at a time. */
export async function loadPicture(entry) {
  const id = entry.topic.id;
  if (!pictureSets.has(id)) pictureSets.set(id, fetchPictures(id));
  const pictures = await pictureSets.get(id);
  return pictures[entry.word];
}

async function fetchPictures(topicId) {
  try {
    const response = await fetch(`./data/icons/${topicId}.json`);
    if (!response.ok) throw new Error(`${topicId}: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn('Could not load pictures', error);
    pictureSets.delete(topicId); // try again next time
    return {};
  }
}
