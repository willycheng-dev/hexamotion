# HEXAMOTION · Six-axis motion lab

Raise a wave and watch six actuators keep a camera nearly level in your browser.

<a href="https://willycheng-dev.github.io/hexamotion/?scene=marine&amp;lang=en"><img src="docs/screenshots/play-en.png" alt="Play wave compensation" width="362"></a>

[![Wave compensation with synchronized ship and platform angles](docs/screenshots/wave-v8.gif)](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en)

[繁體中文](README.zh-TW.md) · [English manual](docs/system-manual.en.md) · [PDF](public/docs/stewart-playground-manual.en.pdf) · [V9 design notes](docs/v9/05-implementation-summary.md) · [V8 quality report](AAA_QUALITY_REPORT.md) · [MIT license](LICENSE)

I built a miniature Stewart platform at university. Nine years later, I worked with AI to turn it into 13 interactive simulations. Bank the plane and the deck follows. Rock the boat and the deck tries to stay level.

[Read the inverse kinematics](lib/kinematics.ts) · [Discuss an experiment](https://github.com/willycheng-dev/hexamotion/discussions) · [Download V8](https://github.com/willycheng-dev/hexamotion/releases/tag/v8) · [Mirror](https://hexamotion-studio.ywcheng.chatgpt.site/?scene=marine&lang=en)

## Try three moves

1. **Make a wave.** Open Wave Compensation. Drag up on the ocean and sweep sideways to change direction. Watch the hull and deck tilt readings. Open Measure → Attitude on the platform to see both angles against level.
2. **Move closer.** Choose Inspect to enlarge the machine. Tap the equipment on the deck to follow it, drag to orbit, then tap it again to pull back. The small ocean view still takes commands.
3. **Catch a turn.** Switch to Driving motion and steer on the road. Open Director, select the most recent 15 seconds and drag the in and out points around a bend. Play it at half speed. Export a still or a video in landscape, portrait or square format.

On a phone, hold a tool icon and slide across the row to read the labels. Lift to dismiss. On a desktop, press `M`, `V` or `C` to turn the platform toolbar into measurement, view or capture controls. `Esc` brings the tools back.

Looking for a control? Open a screenshot in the in-app manual. Tap the screen icon or press `D` to compare the same step on a phone and a desktop. Swipe to browse and double-tap or pinch to zoom.

| Flight cockpit | Driving motion |
| --- | --- |
| ![Aircraft banking and the rig responding](docs/screenshots/flight-cockpit.jpg) | ![Cornering and platform roll](docs/screenshots/racing.jpg) |

The adapted Ferrari 458 model in the driving view is by [vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [changes and credits](public/worlds/driving/credits.txt).

## Thirteen scenarios, three workspaces

![Scene library with a playable clip and readings from the same run](docs/screenshots/library-en.jpg)

Swipe the large preview to change scenes. Scrub the orange playhead to inspect a reading. The eye previews a scene and the title opens it live. Each scene has four camera angles, two gesture demonstrations and sound synthesized from activity in the simulation. Drag with the left mouse button for one finger or the right button for two. In the Two fingers lesson either button works.

**Change angle and conditions in one gesture.** Open Camera & effects in Driving motion. Hold the bottom row and slide through Dry, Rain, Dusk and Night. Slide up to a camera tile and release. Release outside the menu to cancel. There are 116 angle and effect combinations across 13 scenes.

**Look closer at the physics.** Choose Stress on the shake table to see crossed braces alternate between tension and compression. Switch to Gimbal and Trajectories in Image stabilization to compare raw and corrected image motion. In Balance, open Readings to follow the estimated center of pressure over five seconds. Chapters 3 and 18 of the manual cover these teaching models and their limits.

| In Scenarios | What to look for |
| --- | --- |
| Flight, driving, railway, motion cinema | Compare bank, braking and the sense of motion from a seat. |
| Wave compensation, earthquake, vibration sweep, balance | Change the disturbance. Compare the base, deck and test object. |
| Telescope, spacecraft docking, stabilization, machining, fiber coupling | Center a star, line up a ring or find the coupling peak with a fine two-finger drag. |

In **Playground**, drag a ball from the tray. Try a glass marble and a wooden ball on the same drawn curve. In the fourth maze, brake before the moving gates and time your exit. Review your path in slow motion or save a scorecard.

In **Engineering**, inspect a leg, freeze the scope, pinch to zoom and use two cursors to measure the delay between target and response. Compare five controllers with the same initial conditions. Save samples as CSV or keep a recording as JSON for replay. Playground and Engineering share the same platform state.

On mobile, rotate the phone to switch between stacked and side-by-side views. Direct gestures and Precision controls share the same inputs. Use the red emergency stop to interrupt motion. Download recordings before leaving, refreshing or switching languages. Video formats and sharing depend on browser support.

## Run V9

Use Node.js 22.13 or later. Node 24 with pnpm 11 is the repository's CI combination. Interactive rendering needs WebGL 2 and WebAssembly.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:4186/ for English. Run `pnpm dev --mode zh` for Traditional Chinese. For both languages and local downloads, run `pnpm build` and `pnpm start`. Open http://127.0.0.1:4187/?scene=marine&lang=en and stop the server with Ctrl+C.

On Windows, a package containing `dist/index.html` can also be launched with `Start HEXAMOTION.cmd`. Use `Stop HEXAMOTION.cmd` when finished. The server listens on the local computer only.

### Development checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm docs:check
pnpm build
pnpm test:local
pnpm test:interface
```

After changing behavior, update both [manual sources](docs/) and `docs/manual-meta.json`. Run `pnpm docs:build` with Python 3.10+, ReportLab and suitable fonts before verifying the documentation. Chapter 27 explains font and interpreter selection. For a repository subpath, build with `node scripts/build-bilingual.mjs /hexamotion/`. The [visual acceptance guide](visual-qa/README.md) covers browser setup, recording, responsive layouts and evidence review.

## Model and limits

Inverse kinematics converts a requested pose into six target lengths. Rapier steps rigid bodies, contacts and joints at 240 Hz. The mounts allow each cylinder to swing and constrain axial twist. Three.js renders the mechanism and the scenario from shared state. Adaptive graphics quality leaves the physics step unchanged.

In one repeatable sea test, 45% direction and 75% swell gave 3.373° RMS hull tilt and 0.348° deck tilt. See Chapter 26 for the inputs and assumptions. This is an educational simulation. The scaled motion, estimated loads and simplified structures cannot certify physical equipment.

The [interface](app/), [simulation](lib/) and [tests](tests/) are included. Project code and documentation use the [MIT license](LICENSE). Third-party packages, [scenes](public/worlds/), [Earth textures](public/worlds/docking/credits.txt) and [studio lighting](public/stage/credits.txt) retain their own licenses.
