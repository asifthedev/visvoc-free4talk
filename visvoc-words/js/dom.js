// Small helpers for building the page without a framework.

import { createNameFrame } from './free4talk.js';
import { say, canSpeak } from './sound.js';
import { loadPicture, topics } from './words.js';

export const byId = (id) => document.getElementById(id);

/**
 * el('button', { class: 'primary', onclick: save }, 'Save')
 *
 * Text is always added as text and never as HTML, so nothing sent by another
 * person can run on the page. Empty children are skipped, which lets us write
 * `isOwner && el(...)`.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }

  node.append(...children.flat().filter((child) => child || child === 0));
  return node;
}

const lastDrawn = new WeakMap();

/**
 * Rebuilds a part of the page, but only if the data it depends on has changed.
 *
 * This matters because names are iframes: rebuilding them for no reason makes
 * them reload and flicker. It also keeps a half-typed guess from being lost.
 */
export function drawIfChanged(node, data, build) {
  const key = JSON.stringify(data);
  if (lastDrawn.get(node) === key) return;
  lastDrawn.set(node, key);
  node.replaceChildren(...[build()].flat().filter(Boolean));
}

// Lucide icons (see credits.txt)
const ICON_PATHS = {
  sound: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  talk: 'M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z',
  next: 'M5 12h14M13 6l6 6-6 6',
};

export function icon(name) {
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', ICON_PATHS[name]);
  svg.append(path);
  return svg;
}

/** The word's picture. Shows its first letter if there isn't one. */
export function picture(entry, size) {
  const box = el('span', { class: 'pic', style: `width:${size}px;height:${size}px` });

  loadPicture(entry).then((svg) => {
    if (!svg) {
      box.textContent = entry.word[0].toUpperCase();
      return;
    }
    const src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    box.append(el('img', { src, alt: '', width: size, height: size }));
  });

  return box;
}

export function listenButton(word) {
  if (!canSpeak) return null;
  return el(
    'button',
    {
      class: 'round',
      title: 'Listen',
      'aria-label': `Listen to ${word}`,
      onclick: () => say(word),
    },
    icon('sound'),
  );
}

/** Examples mark the word with stars, "Take a *seat*.", and we show it in bold. */
export function exampleText(text) {
  return text.split('*').map((part, i) => (i % 2 === 1 ? el('b', {}, part) : part));
}

export function personName(id, myId, style) {
  return id === myId ? el('span', { class: 'you' }, 'You') : createNameFrame(id, style);
}

export function topicOptions(topicIds, selectedId) {
  return [
    el('option', { value: 'all' }, 'All topics'),
    ...topics
      .filter((topic) => topicIds.includes(topic.id))
      .map((topic) =>
        el('option', { value: topic.id, selected: topic.id === selectedId }, topic.name),
      ),
  ];
}
