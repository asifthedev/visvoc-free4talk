/*
 * Builds visvoc-words/data, the icon and the font from the Visvoc project.
 *   node scripts/build.mjs [path to dicdoc]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.resolve(process.argv[2] ?? path.join(root, '../dicdoc'));
const out = path.join(root, 'visvoc-words');
const sharp = createRequire(path.join(src, 'package.json'))('sharp');

// Not in the app at all / shown as words but never given out in the game.
const LEAVE_OUT = new Set(['breast', 'bra', 'simp', 'sanitary pad', 'underwear', 'sexy']);
const NOT_IN_GAME = new Set([
  'pregnant',
  'stupid',
  'ugly',
  'fat',
  'kill',
  'die',
  'dead',
  'death',
  'blood',
  'toilet',
  'bottom',
  'thin',
  'skinny',
  'lighter',
  'gun',
  'wine',
  'beer',
  'alcohol',
  'cigarette',
  'god',
  'religion',
  'pray',
  'war',
  'murder',
  'thief',
  'weapon',
]);

const list = fs.readFileSync(path.join(src, 'src/lib/word-list.ts'), 'utf8');
const topics = [...list.matchAll(/\[\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)",?\s*\]/g)].map(
  ([, id, name, words]) => ({
    id,
    name,
    words: words
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean),
  }),
);

const pack = new Map();
const base = path.join(src, 'data/pack/base');
for (const file of fs
  .readdirSync(base)
  .filter((f) => f.endsWith('.tsv'))
  .sort()) {
  for (const line of fs.readFileSync(path.join(base, file), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const c = line.split(' | ').map((s) => s.trim());
    if (c.length !== 8) throw new Error(`${file}: ${line}`);
    if (!pack.has(c[0].toLowerCase())) pack.set(c[0].toLowerCase(), c);
  }
}

const talk = JSON.parse(fs.readFileSync(path.join(root, 'scripts/talk.json'), 'utf8'));
const iconsOut = path.join(out, 'data/icons');
fs.mkdirSync(iconsOut, { recursive: true });

const seen = new Set();
const missing = [];
let total = 0,
  game = 0,
  pictures = 0;
const data = topics.map(({ id, name, words }) => {
  if (!talk[id]?.length) throw new Error(`No talk questions for ${id}`);
  const icons = JSON.parse(fs.readFileSync(path.join(src, `public/word-icons/${id}.json`), 'utf8'));
  const lower = new Map(Object.entries(icons).map(([w, svg]) => [w.toLowerCase(), svg]));
  const kept = {};
  const rows = [];
  for (const word of words) {
    const key = word.toLowerCase();
    if (seen.has(key) || LEAVE_OUT.has(key)) continue;
    seen.add(key);
    const c = pack.get(key);
    if (!c) {
      missing.push(word);
      continue;
    }
    const [w, pos, ipa, visual, , cue, ex1, ex2] = c;
    const svg = lower.get(key);
    if (svg) {
      kept[w] = svg;
      pictures++;
    }
    // Words a person can describe aloud: something you can picture, up to two words long.
    const playable =
      svg &&
      visual === 'p' &&
      /^[a-z][a-z' -]{2,}$/.test(w) &&
      w.split(' ').length < 3 &&
      !NOT_IN_GAME.has(key)
        ? 1
        : 0;
    game += playable;
    total++;
    rows.push([w, pos, ipa, cue, ex1, ex2, playable]);
  }
  fs.writeFileSync(path.join(iconsOut, `${id}.json`), JSON.stringify(kept));
  return { id, name, talk: talk[id], words: rows };
});
fs.writeFileSync(path.join(out, 'data/words.json'), JSON.stringify(data));

const logo = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 84 84"><defs><radialGradient id="t" cx="0.5" cy="0.72" r="0.8"><stop offset="0" stop-color="#4A1C9C"/><stop offset="0.5" stop-color="#6A2FD0"/><stop offset="1" stop-color="#8A5AF0"/></radialGradient></defs><rect width="84" height="84" rx="23" fill="url(#t)"/><path d="M24.5 31 42 59 59.5 31" fill="none" stroke="#fff" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
await sharp(Buffer.from(logo(48)), { density: 288 })
  .resize(48, 48)
  .png()
  .toFile(path.join(out, 'icon.png'));

const css = fs.readFileSync(path.join(src, 'src/lib/server/card-font.ts'), 'utf8');
[...css.matchAll(/base64,([A-Za-z0-9+/=]+)/g)].forEach((m, i) =>
  fs.writeFileSync(
    path.join(out, `assets/jakarta-${i ? 'latin' : 'latin-ext'}.woff2`),
    Buffer.from(m[1], 'base64'),
  ),
);

fs.writeFileSync(
  path.join(out, 'credits.txt'),
  fs.readFileSync(path.join(src, 'public/word-icons/credits.txt'), 'utf8').trimEnd() +
    '\n\nPlus Jakarta Sans\nCopyright 2020 The Plus Jakarta Sans Project Authors (https://github.com/tokotype/PlusJakartaSans)\nSIL Open Font License 1.1, https://openfontlicense.org\n',
);

console.log({ topics: data.length, total, game, pictures, missing });
