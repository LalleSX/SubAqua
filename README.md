# SubAqua

Pilot **Kestrel 07** from a shallow coral channel down into the Midnight Rift. Follow the moving schools, swim under a stone arch, visit a sunken research ship and listen to the music hidden in eight survey sites. There is no timer, oxygen meter or penalty for exploring off course.

## Start a dive

Open `build/SubAqua.html` in a browser with WebGL 2 and hardware acceleration. This portable edition contains the game, typefaces, icon and third-party notices. It works offline and needs no server. If you have the source only, build it first using the commands below.

1. Hold **W** to follow the sand channel toward Coral Arch. Stop when **Scan Coral Arch** appears and press **F**. A scan samples the water when you press the button. The echo returns a moment later.
2. Press **M** to select a site and set a course. Tap the gold diamond or press **G** to turn toward it. You control the engines. A straight bearing can cross a rock or ruin, so change depth or steer around obstacles.
3. Use sonar within **15 m** of a site to record a photograph, a journal entry and three notes. The same pulse identifies animals and schools within **28 m**. The sonar ring recharges in three seconds.
4. Open **J** to replay the phrases, track an unknown species or observe a recorded animal within **44 m**. Steer to leave the observation camera. After eight site surveys, listen for a returning call. Finding its source unlocks a hull finish in the pause menu.

Try **N** in Lantern Grove. At night the kelp lights stand out against the moonlit surface and the sub leaves a trail of luminous plankton. You can keep exploring after completing the log.

The chase camera moves closer in tight spaces. If rock or the surface blocks its view, it temporarily switches to the cockpit and returns when there is room. Press **C** to stay in the cockpit by choice.

## Controls

| Action | Keyboard or mouse | Standard gamepad |
| --- | --- | --- |
| Thrust and reverse | W / S or ↑ / ↓ | Left stick up / down |
| Turn | A / D or ← / → | Left stick left / right |
| Aim and pitch | Drag the water, or I / K for pitch | Right stick |
| Dive / rise | Q / E | Left / right trigger |
| Boost | Hold Shift | Hold RB |
| Face waypoint | G or click the diamond | LB |
| Level out | R | B |
| Sonar | F or click the radar | A |
| Pilot / chase view | C | Y |
| Headlights | L | X |
| Dive chart / field log | M / J | D-pad left / right |
| Day / night | N | D-pad down |
| Hide or restore instruments | H | D-pad up |
| Pause and settings | Esc | Menu |
| Controls | / | Select |
| Orbit / zoom | Hold right mouse and drag / scroll | |
| Save a clean PNG | P | Pause → Save photo |
| Sound | V | Pause → Sound |

Use the **D-pad** to move between menu controls, **A** to select or change graphics quality and **B** to close. The bumpers step through all choices. Gamepad support uses the browser's standard mapping. Some browsers require a click or keypress before they play audio.

On **touchscreens**, steer with the left stick and push past its rim to boost. Drag open water to aim. The right arrows control depth, and the round sonar button sends a ping. Tap the gold diamond to face it. The pause menu includes lights, camera, night mode, graphics and hull finishes.

## Photographs and saves

**P** downloads a photo at the current rendering resolution without the interface or cockpit frame. To keep only the scenery in the shot, switch to pilot view with **C** first. Each new site also gets a smaller JPEG on the dive chart. Select the surveyed pin and open its image to save a copy or replace it with the current view while still in range.

The browser saves your position, discoveries, photographs, settings and dive statistics locally. Moving the standalone file, using another browser or changing a server's address can give you a different save. With storage blocked, the expedition can still run for the current session.

**Return to reef** takes you back to the starting channel with your progress intact. **Reset expedition** asks for confirmation before clearing the expedition, photographs and unlocks. Graphics, sound, lighting and ordinary hull choices are retained.

## Build from source

Use a recent Node.js release with native TypeScript type stripping for the tests, such as Node 24, and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To create both the portable edition and a web build, run

```sh
npm run build
npm run preview
```

For static hosting, serve the contents of `build/` together, with `index.html` as the entry point. For offline use, only `build/SubAqua.html` is needed. The game uses Three.js, procedural models, custom water and lighting shaders, and synthesized Web Audio. Fonts are bundled locally. Dependency notices are also in `build/THIRD-PARTY-NOTICES.txt`.

If motion is choppy, lower **Graphics** in the pause menu. Software WebGL rendering is substantially slower. With reduced motion enabled, the opening scene holds still until you interact, light changes are immediate and the final wildlife camera stays manual.

## Checks

`npm test` runs the simulation tests without a browser. Browser checks use Playwright with its installed Chromium or `/usr/bin/chromium`. Set `CHROMIUM` to choose another Chromium executable. Tests use software rendering when no display is available or when `SOFTWARE=1` is set.

| Command | Coverage |
| --- | --- |
| `npm run test:ui` | Keyboard, mouse, simulated multi-touch and gamepad, responsive menus, audio, storage and graphics recovery |
| `npm run test:render` | Day and night at thirteen viewpoints, checking steep descents, WebGL errors and invalid colour values on HDR targets |
| `npm run test:offline` | Standalone file with networking disabled, sonar, photo downloads, replacement and reloading a save. Run the build first. |
| `npm run playtest` | A real-time voyage using the helm, chart and sonar. It visits all eight sites, records all nine species and checks the final reward. |
| `npm run check` | All of the above, including the production build |

Screenshots go to `test-results/`. For a visual review of chosen habitats, run `node tests/scenes.mjs reef-review lagoon wreck bloom`. Set `NIGHT=1` to see them under moonlight. Only the development server with `?inspect` exposes the inspection interface used by the tests.
