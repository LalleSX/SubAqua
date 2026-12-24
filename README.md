# SubAqua

Pilot **Kestrel 07** from a shallow coral channel down into the Midnight Rift. Follow the moving schools, swim under a stone arch, visit a sunken research ship and listen to the music hidden in eight survey sites. There is no timer, oxygen meter or penalty for exploring off course.

## Start a dive

SubAqua is a desktop game. Run `release/SubAqua-1.0.0.AppImage`, or `npm start` from the source (see [Build from source](#build-from-source)). It opens in fullscreen without browser controls, plays sound straight away and grabs the mouse while you dive.

It also runs in a browser: open `build/SubAqua.html` in one with WebGL 2 and hardware acceleration. This portable edition contains the game, typefaces, icon and third-party notices. It works offline and needs no server.

1. Hold **W** to follow the sand channel toward Coral Arch. Stop when **Scan Coral Arch** appears and press **F**. A scan samples the water when you press the button. The echo returns a moment later.
2. Press **M** to select a site and set a course. Tap the gold diamond or press **G** to turn toward it. You control the engines. A straight bearing can cross a rock or ruin, so change depth or steer around obstacles.
3. Use sonar within **15 m** of a site to record a photograph and a journal entry. Sites 01–08 each add three notes. The same pulse identifies animals and schools within **28 m**. The sonar ring recharges in three seconds.
4. Open **J** to replay the phrases, track an unknown species or observe a recorded animal within **44 m**. After surveying sites 01–08, listen for a returning call. Finding its source unlocks a hull finish in the pause menu.

To find a recorded animal again, select it in the field log and choose **Track again**. Follow the moving diamond. When **Observe** appears, release the helm and press **G**, use **LB** or tap the prompt. Steer to leave the camera. Your previous course resumes when you start observing.

Try **N** in Lantern Grove. At night the kelp lights stand out against the moonlit surface and the sub leaves a trail of luminous plankton. You can keep exploring after completing the log.

Keep holding **Rise** (**E**, right trigger or the up button on touchscreens) at the surface to peek above the waves. The camera lifts while Kestrel stays submerged. Steer to look around, try **N** for moonlight or press **P** to take a photo. Release Rise to return to your underwater view.

The chase camera moves closer in tight spaces. If rock or the surface blocks its view, it temporarily switches to the cockpit and returns when there is room. Press **C** to stay in the cockpit by choice.

## Dive to RMS Titanic

Open the chart with **M**, select **09 · Titanic** northwest of the reef and choose **Set course**. Press **G** to face the descent line and approach near the surface. When the depth scale appears, release forward thrust and hold **Q** to descend. The cable has a numbered marker every 100 m.

The bow lies at **3,800 m**. Allow about **12 minutes 40 seconds** for the descent, or **6 minutes 20 seconds** with **Shift** held. Face north to see the bow and press **F** to survey it. This dive is optional. You can resume partway down or use **Return to reef** in the pause menu to go back with your discoveries.

In this playtest build, **Teleport to wreck** on the Titanic chart takes you straight to the bow. You still need to scan it. **Set course** keeps the full dive, with a low rumble and creaking hull as the pressure rises.

### Map the wreck

After scanning the bow, rise to **3,795 m**. Face the cargo hatch with **G**, move over it and stop when the marker says **Dive**. Hold **Q** to descend to **3,809 m**, then level out with **R**. Ping within **4 m** of each room to record a photograph and a field note.

From the forward hold, head north to the Grand Staircase. Pass under the clock into the dining saloon, continue through the boiler room and cross the gap to the engine room. You can scan in any order. Aqua marks on the sonar and chart show deck openings and side exits. Switch to the cockpit with **C** for a closer look. The layout and distance between the two sections are adapted for exploration.

Open **Wreck log** on the Titanic chart or in the field log. Select a numbered room to see its clue or review its photograph and note. You can resume a partial survey by setting a course for Titanic again. Mapping all five rooms unlocks the **Liner** hull in the pause menu. The rooms count separately from the nine sites and the eight-part song.

## Controls

| Action | Keyboard or mouse | Standard gamepad |
| --- | --- | --- |
| Thrust and reverse | W / S or ↑ / ↓ | Left stick up / down |
| Turn | A / D or ← / → | Left stick left / right |
| Aim and pitch | Drag the water, or I / K for pitch | Right stick |
| Dive / rise | Q / E | Left / right trigger |
| Boost | Hold Shift | Hold RB |
| Face waypoint / observe a tracked animal | G or click the diamond | LB |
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

In the **desktop app** the game grabs the mouse pointer once you click the water or start moving, whether it is in fullscreen or a window: moving the mouse aims the sub without holding a button, and right mouse still orbits. Opening any menu hands the pointer back, and resuming grabs it again. Switching to another window pauses the dive. **F11** or **Alt+Enter** switch between fullscreen and a window, and the choice is remembered. **Ctrl+Q** or **Quit game** in the pause menu saves and exits.

In a browser the pointer is only grabbed in **fullscreen** (pause menu). In Chromium browsers Esc pauses instead of leaving fullscreen; hold Esc to leave.

On **touchscreens**, steer with the left stick and push past its rim to boost. Drag open water to aim. The right arrows control depth, and the round sonar button sends a ping. Tap the gold diamond to face it. The pause menu includes lights, camera, night mode, graphics and hull finishes.

## Photographs and saves

**P** saves a photo at the current rendering resolution without the interface or cockpit frame. The desktop app puts it in `Pictures/SubAqua` (your XDG pictures folder) without asking; a browser downloads it. To keep only the scenery in the shot, switch to pilot view with **C** first. Each new site also gets a smaller JPEG on the dive chart. Select the surveyed pin and open its image to save a copy or replace it with the current view while still in range.

The game saves your position, discoveries, photographs, settings and dive statistics locally. The desktop app keeps them, along with the window size and fullscreen choice, in `$XDG_CONFIG_HOME/SubAqua` (usually `~/.config/SubAqua`), wherever the app itself is installed. In a browser, moving the standalone file, using another browser or changing a server's address can give you a different save. With storage blocked, the expedition can still run for the current session.

**Return to reef** takes you back to the starting channel with your progress intact. **Reset expedition** asks for confirmation before clearing the expedition, photographs and unlocks. Graphics, sound, lighting and ordinary hull choices are retained.

## Build from source

Use a recent Node.js release with native TypeScript type stripping for the tests, such as Node 24, and npm.

```sh
npm ci
npm start          # build, then play in the desktop app
npm run desktop    # desktop app on the Vite dev server, with hot reload
npm run package    # release/SubAqua-1.0.0.AppImage and release/linux-unpacked/
```

Electron downloads its runtime the first time it runs. In `npm run desktop`, **Ctrl+Shift+I** opens the developer tools. The AppImage needs FUSE 2 (`fuse2` on Arch); otherwise run `release/linux-unpacked/subaqua`. The app shell is in `electron/`: `main.mjs` opens the window and serves `build/` from a fixed `app://` origin, and `preload.cjs` gives the game its only desktop functions (fullscreen, quit and photo notices).

To work on the browser version instead, run `npm run dev` and open the local address printed by Vite. To create both the portable edition and a web build, run

```sh
npm run build
npm run preview
```

For static hosting, serve the contents of `build/` together, with `index.html` as the entry point. For offline use, only `build/SubAqua.html` is needed. The game uses Three.js, procedural models, custom water and lighting shaders, and Web Audio. Fonts and pressure sounds are bundled locally. Dependency notices are also in `build/THIRD-PARTY-NOTICES.txt`.

If motion is choppy, lower **Graphics** in the pause menu. Software WebGL rendering is substantially slower. With reduced motion enabled, the opening scene holds still until you interact, light changes are immediate and the final wildlife camera stays manual.

## Checks

`npm test` runs the simulation tests without a browser. Browser checks use Playwright with its installed Chromium or `/usr/bin/chromium`. Set `CHROMIUM` to choose another Chromium executable. Tests use software rendering when no display is available or when `SOFTWARE=1` is set.

| Command | Coverage |
| --- | --- |
| `npm run test:ui` | Keyboard, mouse, fullscreen pointer grab, simulated multi-touch and gamepad, responsive menus, wildlife tracking, audio, storage, graphics recovery, a Titanic dive, all five wreck records and the Liner unlock |
| `npm run test:render` | Day and night at 22 viewpoints, checking surface peeks, steep descents, wreck interiors, WebGL errors and invalid colour values on HDR targets |
| `npm run test:offline` | Standalone file with networking disabled, sonar, photo downloads, replacement and reloading a save. Run the build first. |
| `npm run playtest` | A real-time voyage using the helm, chart and sonar. It visits sites 01–08, records all nine species and checks the final reward. |
| `npm run check` | All of the above, including the production build |
| `npm run test:desktop` | The Electron app with a temporary profile: pointer grab, pause menu, fullscreen toggle, photo saving and quitting. Run the build first. It needs a display, opens a window and briefly grabs the mouse. Set `SUBAQUA_APP=release/linux-unpacked/subaqua` to check the packaged app. |

Screenshots go to `test-results/`. For a visual review of chosen habitats, run `node tests/scenes.mjs reef-review lagoon wreck bloom`. Set `NIGHT=1` to see them under moonlight. Only the development server with `?inspect` exposes the inspection interface used by the tests.
