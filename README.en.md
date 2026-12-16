# HEXAMOTION

[Browse 13 scenes](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=en) · [Wave demo](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en) · [Gesture guide](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=help&lang=en) · [繁體中文](README.zh-TW.md) · [MIT license](LICENSE)

HEXAMOTION is a browser-based simulator of a six-axis Stewart platform. Six extendable legs tilt, lift, or steady a deck. The application and the mechanism run side by side, so you can see how the legs respond as you change the inputs.

**Try it first:** Open the wave demo in a WebGL-capable browser, then drag in the ocean view to change the swell. Watch the ship roll and compare it with the stabilized platform. No account or installation is needed. The simulator opens in English by default. Use the language button to switch between English and Traditional Chinese in one click. Switching keeps the selected scene but reloads the browser session. If the code is blocked or WebGL 2 is unavailable, the page still shows a simulator capture with links to the source and verification results.

[![Marine compensation: the ship rolls in the ocean view while the six-actuator platform stays closer to level](docs/screenshots/marine-compensation.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=marine&intro=en&lang=en)

*Marine compensation: compare the vessel tilt with the residual platform tilt. Click the screenshot to try it.*

**Run from source** (Node.js 24 and pnpm 11 recommended):

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open http://localhost:4186/. Development defaults to English. Run `pnpm dev --mode zh` for Traditional Chinese. To try switching languages with one click locally, build the site and serve `dist` with `pnpm start`.

## Take it for a spin

| Scene | Try this |
| --- | --- |
| [Flight cockpit](https://willycheng-dev.github.io/hexamotion/?scene=flight&lang=en) | Drag sideways to bank or pull down to raise the nose. Compare the aircraft and deck angles. |
| [Racing](https://willycheng-dev.github.io/hexamotion/?scene=driving&lang=en) | Steer across the track, push up to accelerate, and pull down to brake. |
| [Marine compensation](https://willycheng-dev.github.io/hexamotion/?scene=marine&lang=en) | Increase the swell and compare how far the vessel and the compensated deck tilt. |
| [Earthquake testing](https://willycheng-dev.github.io/hexamotion/?scene=seismic&lang=en) | Increase the excitation and watch the building sway relative to its foundation. |

| Flight | Racing |
| --- | --- |
| [![Airliner banking alongside the tilted Stewart platform](docs/screenshots/flight-cockpit.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=flight&lang=en) | [![Race car on a circuit alongside the active Stewart platform](docs/screenshots/racing.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=driving&lang=en) |

*Racing screenshot: the adapted Ferrari 458 model is by [vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). See [asset credits](public/worlds/driving/credits.txt) for changes.*

The other nine scenarios cover telescope alignment, spacecraft docking, tilting trains, motion cinema, camera stabilization, balance testing, precision machining, vibration sweeps, and fiber-optic alignment. Each scene has its own gestures, live measurements, and synthesized sound. Read the [English guide](https://willycheng-dev.github.io/hexamotion/?reference=manual&lang=en) or the [English verification results](https://willycheng-dev.github.io/hexamotion/?reference=verification&lang=en). The original full system manual remains in Traditional Chinese.

## Scene library and 26 gesture demonstrations

[![Telescope preview with the platform tilt trace and scene selector](docs/screenshots/library-en.jpg)](https://willycheng-dev.github.io/hexamotion/?scene=optics&sheet=catalog&lang=en)

In the [interactive scene library](https://willycheng-dev.github.io/hexamotion/?scene=marine&sheet=catalog&lang=en), swipe across the preview to change scenes. Drag the orange playhead to inspect the measurement at that instant. Select the eye to preview another scene or select its title to enter. Each silent clip was recorded from the simulator. The live scene takes over when you enter.

Open the hand icon by the input readings to watch a one- or two-finger demonstration. Try twisting two fingers over the ocean to change the direction of the waves, then spread them apart to increase the swell. You can pause or replay the demonstration without moving the live platform.

## Controls and workspaces

Drag the real-world scene to change its inputs. Drag the platform view to orbit the mechanism. Double-tap the scene to center its inputs, or focus it and press Home. Open **Precision controls** for the scene’s dedicated instruments. On a phone the two views rearrange when you rotate the device.

Use **Playground** to drop a ball, draw a tracking path, try a maze, or record a run. **Engineering** shows actuator travel and loads and provides controller comparisons, fault injection, and data export.

[Play on GitHub Pages](https://willycheng-dev.github.io/hexamotion/?lang=en) · [ChatGPT Sites mirror](https://hexamotion-studio.ywcheng.chatgpt.site/?lang=en)

## Test and build

```sh
pnpm exec tsc --noEmit
pnpm test
pnpm build
pnpm start
```

Open http://localhost:4187/ to serve the production build. On Windows, the repository also includes launch and stop scripts.

The [visual acceptance guide](visual-qa/README.md) covers browser tests for gesture response, sample accuracy, video playback, layouts and interruption handling.

## How the simulation works

Inverse kinematics converts a six-degree-of-freedom deck pose into six target leg lengths. Rapier advances the rigid bodies and joints at 240 Hz. The lower mounts allow the cylinders to swing while resisting twist around their own axes. Three.js renders the mechanism and the application scene from their shared simulation state.

The interface lives in [app](app/), the mechanics and scene models in [lib](lib/), and the regression suite in [tests](tests/). See the [system manual](docs/system-manual.md) for the model assumptions, experiments, and documentation build instructions.

## License

The project's original software and documentation are available under the [MIT License](LICENSE). This does not change the licenses of third-party dependencies, models, textures, or other assets. See the notices in the [scene asset directories](public/worlds/) and the dependencies' respective licenses.
