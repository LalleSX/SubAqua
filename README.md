# SubAqua

A single-player, instrument-only submarine game at [risgaard.xyz](https://risgaard.xyz/). The three missions use fictional signals, exposure rules and accelerated travel. All play runs in the browser. The browser stores best times locally and reloads start a new voyage.

## First watch

Select an amber contact and match the tall peaks in its signal to the profiles below. Tap the waypoint flag to plot a route or turn the helm to steer directly. Open Comms to tune intercepted signals. The field manual explains the controls and the pause menu includes mission selection and fullscreen mode.

| Keys | Action |
| --- | --- |
| A / D | Turn |
| W / S | Change speed |
| Up / Down | Rise or dive |
| 1 / 2 / 3 | Sonar, map or communications |
| Space / R | Ping or toggle silent running |
| M / ? / Esc | Sound, manual or pause |

## Local development

Use Node.js 24 or 26 and npm. Run `npm ci`, then `npm run dev`.

- `npm test` runs the simulation tests.
- `npm run playtest` uses headless Chromium against the running game. Set `CHROMIUM` to change the executable from `/usr/bin/chromium` or `URL` to change the target from `http://127.0.0.1:5173/`.
- `node tests/views.mjs` writes screenshots for visual review to `/tmp/subaqua-*.png`.
- `npm run build` type-checks and produces a static site in `dist/`. Use `npm run preview` to serve that build locally. The build includes fonts, SVGs and license notices. Publish static assets before switching the root index.

## Code

- `src/simulation.ts` owns the mission definitions, contact tracks, movement and win conditions.
- `src/scope.ts` draws both the rotating sonar and chart with shared coordinates and generated seafloor texture.
- `src/audio.ts` synthesizes the engine, tones and UI sounds through Web Audio.
- `src/main.ts` coordinates simulation steps, input, dialogs and the instrument readings. The panel markup and styles live in `src/ui.ts` and `src/style.css`.
