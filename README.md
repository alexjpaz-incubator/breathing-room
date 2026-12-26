# Breathing Room

Box breathing with your own music and background video. Breathe in, hold, breathe out, hold: each for the
same count, while a dot goes around the box.

![The box mid-breath, and the settings](docs/preview.png)

- **Start** begins a session and **Stop** ends it. A session is a whole number of rounds, so it ends after a
  breath out, and the screen stays on while it runs.
- **Settings** has the rest:
  - **Breath:** seconds for each side (2 to 10), how long (1, 3, 5 or 10 min, or until you stop), a chime
    and a buzz at each step.
  - **Music:** a soft hum, rain or waves made by the app, a sound file from your phone, or a link straight to
    a sound file.
  - **Background:** plain, two slow scenes, a video or picture from your phone, a link straight to a video
    file, or a YouTube link. The video's own sound can play, and the picture can be darkened so the words
    stay readable.

Nothing is sent anywhere. Settings are kept in the browser's local storage and picked files in its
IndexedDB. A YouTube link loads YouTube's player, which talks to YouTube.

## Run it

```bash
npm install
npm test
python3 -m http.server 8000 -d public
```

Then open http://localhost:8000. There is no build step.

| Path | What |
|---|---|
| `public/breath.js` | the timing, the dot's path, settings and links. No page; this is what the tests cover |
| `public/app.js` | the page: the box, the sheet, sound (Web Audio) and the background |
| `public/sw.js` | keeps the app's files so it opens offline |

To add a built-in sound: a function in `SOUNDS` in `app.js` and its chip in the `music` list. To add a scene:
a `#backdrop[data-scene="…"]` rule in `style.css` and its chip in the `backdrop-pick` list; both names also
go in `readSettings` in `breath.js`.

## Deploy

A merge to `main` tests and deploys it ([how](https://github.com/alexjpaz-incubator/.github)). A push to a
`claude/…` or `preview/…` branch puts that branch at its own address without touching the live app.
