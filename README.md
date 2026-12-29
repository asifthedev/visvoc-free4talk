# Visvoc Words

A free app for [Free4Talk](https://www.free4talk.com) voice rooms. People in a room learn and practise English words together.

- **Words:** 3,000+ everyday English words with a picture, pronunciation, examples and a question to talk about. Anyone can show a word to everyone.
- **Guess game:** one person describes a secret word aloud and the others guess it.

It is free, with no ads, no sign-in and no tracking. It stores nothing and has no server: people's names are drawn by Free4Talk's own frame and the app never sees them.

The app is in [`visvoc-words/`](visvoc-words). It is plain HTML, CSS and JavaScript, so there is nothing to compile.

| File                                      | What it does                                             |
| ----------------------------------------- | -------------------------------------------------------- |
| `js/app.js`                               | Starts the app and switches tabs                         |
| `js/session.js`                           | Who is here and the current state of the room            |
| `js/game-host.js`                         | The rules. Runs in the browser of whoever opened the app |
| `js/free4talk.js`                         | Messages to and from Free4Talk                           |
| `js/words-view.js`, `js/game-view.js`     | The two tabs                                             |
| `js/words.js`, `js/sound.js`, `js/dom.js` | Word data, speech and page helpers                       |

There is no server: the person who opens the app keeps the game state and sends it to the others.

## Try it on your computer

```
npm start
```

Open http://localhost:3456/ for a pretend room with two people, or http://localhost:3456/?people=3 for three.

`npm test` checks the rules of the game and the files Free4Talk needs.

## Credits

Picture and font credits are in [`visvoc-words/credits.txt`](visvoc-words/credits.txt). The words and examples © Visvoc.
