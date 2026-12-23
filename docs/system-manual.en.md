# HEXAMOTION Six-axis motion lab

Can a platform stay level on the deck of a rolling ship?

System 5.0 · Manual 5.0.0 · 2026-12-22

Open **Scene library**, choose **Wave Compensation** and drag up on the sea. Watch the hull, then the six actuators. Which ones extend first? As the waves grow, compare the angle of the deck with the angle of the ship.

For an experiment you can run in a minute, start with Chapter 3. For the mechanism behind it, read Chapters 16 to 18. Search for the name of any tool, enlarge an illustration or download the PDF and Markdown editions from the chapter list.

## 1 A machine you can experiment with

The first version of this project was a working miniature Stewart platform built by its author at university. Nine years later, with AI as a collaborator, the author brought it to the browser. The dimensions and behavior documented here belong to the simulation. They are not measurements of that original machine.

Six telescoping legs connect a moving deck to a base. Changing their lengths together lets the deck move in three directions and turn about three axes. Put a ball on the deck and the problem changes. The platform now needs to accelerate the ball towards a target, then tilt the other way to slow it down before it overshoots.

### What happens when you move a finger

| Stage | What it does |
|---|---|
| Gesture | An input surface reads your drag and maps it to the active scene, axis or task. |
| Task | A moving reference, an experiment or a controller turns that input into a pose request. |
| Kinematics | The solver calculates the six distances between pairs of joints and checks constraints. |
| Physics | Rapier steps the moving bodies, contacts and loads. In full dynamics, the leg servos act on the mechanism. |
| Feedback | The measured state drives the platform drawing, readings, sound and the next control step. |

A ball can roll past a target, make contact with a wall or leave the deck. For a good first observation, start a centering task and see when the direction of the tilt changes relative to the direction of the ball.

## 2 Find your workspace

The launch screen shows what the simulator is preparing. A direct scene link waits for both the scene and the platform to draw a frame before handing over control. When you first open Free control, all six legs perform a short stroke check. Use the skip icon beside the progress bar to return to neutral. Reduced motion skips this demonstration.

The top bar switches between three workspaces on one site. The name of the current scene and its controls float over the top of the picture. **Scenarios** has its own clock and objects. **Playground** and **Engineering** share a second simulation. Leave a workspace to suspend it and return to continue. For a comparison using the same ball, start in Free play and switch to Engineering.

| Workspace | Try this |
|---|---|
| Scenarios | Open Wave Compensation. Drag the sea, then switch to Inspect and watch the legs respond. |
| Playground | Drag a ball onto the deck. Enable Auto-center and see how early the platform begins to brake. |
| Engineering | Compare the requested and measured lengths of a leg on the scope as you change the pose. |

### Where to drag

**Drag the scene to give a command. Drag the platform in Orbit to change the view.** Split puts them together. Open Precision controls to adjust one value at a time. The scene stays interactive.

In Immersive, drag the rig inset or flick its handle to dock it in a corner. Drag the lower left to resize. Double-tap the handle or press Home to reset. Use arrows to fine-tune or Enter to cycle corners or sizes. Inspect puts the platform in front while the small scene still accepts gestures. Choose Split to return.

![Choose Inspect, drag up on the small ocean view, then select Measure → Attitude. As the orange line tilts, see how closely the green line follows the white reference.](../public/docs/figures/level-en.jpg)

### A toolbar that follows the task

The bar under the platform normally holds Launch, Push deck, X-ray and Explode. Select Measurement layers, Change rig camera or Capture on its right side and the same bar changes to the matching options. The back key on the left or Escape returns to the platform tools. On a keyboard, press M, V or C to open a set and press the same key again to go back. Narrow screens hide the tools that do not fit. They remain available from the top bar or the panels.

Orange marks the value you asked for. Mint marks the value the platform reached. The gap between them is the tracking error at that moment.

### The small window

The small window leaves room for the camera selector. The speedometer and earthquake plot move out of its way. To resize with the keyboard, focus the corner handle and use the arrow keys.

### Touch and display

On a phone, rotate between a stacked layout and a side-by-side view. Close a sheet with its close control, the return-to-control tab or a downward drag from the title. To identify a toolbar icon, hold it for half a second. Slide across the row to read the other labels. Lift your finger to dismiss the label, then tap once to use the tool. The red emergency stop responds immediately on contact, even with a second finger. Lift both fingers and tap again to release it.

Open Display & input to try Midnight, Laboratory and Hangar. Use the first two to compare reflections on the machined surfaces. Start with Auto. Small panes on dense phone screens get extra detail while the frame rate allows. High can render extra samples for cables and fasteners in smaller views within the pixel budget. On a hot or slow device, switch to Eco. The simulation step stays fixed. Haptics depend on the device and browser. You can also hide idle tools in Immersive. The lighting button switches to the bright lab. The moon takes you back to the last dark setting in this session.

### Reading and saving

Open the search field or press / in the manual. Jump to a chapter in the contents, use the previous and next controls or drag the progress ruler. The browser can remember text size and bookmarks.

Tap a screenshot in the manual. A phone in portrait shows the mobile view first. Use the screen icon or press D to compare it with the same step on desktop. Swipe to change images. Double-tap or pinch to zoom, then drag to pan. Press 0 to fit the image, or Page Up and Page Down to browse. Use the book icon in the toolbar to jump to the instructions for that picture.

Download files you want to keep before switching languages or refreshing. Chapter 9 covers the Director and its temporary library.

## 3 Thirteen scenarios and their gestures

### Preview before entering

Filter **Scene library** by category or type a name, motion or reading. An eye icon previews a scene. A row or a thumbnail opens the live simulation. On desktop, hover to preview. Swipe across the large preview to change scenes, tap to pause, or move the orange playhead on the plot. Try pausing at the apex of a turn. With focus on the preview, the arrow keys change scenes. With focus on the ruler, they step through frames.

Each silent preview lasts 4.8 seconds. Its plotted readings were sampled at 30 Hz during the same run. Watching a preview leaves your current commands intact. Reduced motion or data-saving preferences can hold playback until you start it. If video playback fails, you can still open the scene.

### Start on the live image

Drag directly on the scene. A left drag uses one finger. A right drag simulates two. Move across to twist or pan and vertically to spread, pinch or slide. Release to hold the command. Double-tap, use the zero control or focus the scene and press Home to return to neutral. Hold Shift while dragging for one quarter sensitivity. The percentage beside your fingertip is an input. The numbers below the scene are outputs.

On the platform, tap the seat, gimbal or other fixture to move in and track it. Drag to orbit and pinch to change the distance. Tap the fixture again to pull back. If the fixture is hard to tap, select **Payload** in the camera views under **Lab tools**. Switching scenarios reframes the new fixture. Free control restores the overview.

In **Gesture guide**, try One finger and Two fingers. When you see Your turn, drag in the practice view. Move both dots into the green bands until they turn into diamonds. In the Two fingers lesson, a left drag also works. The practice simulation runs separately. You can return to the live scene without losing the original command.

### Two-finger controls

| Scene group | Gesture |
|---|---|
| Flight, driving, rail | Rotate both fingers to steer or bank. Slide them together vertically for the second input. |
| Waves, earthquake, balance | Rotate to change direction and spread to increase the disturbance. |
| Mirror, docking, fiber | Move both fingers together for fine positioning. |
| Cinema, machining, sweep | Pan horizontally for the first axis and pinch for the second. |
| Stabilization | Rotate for gain and spread to change shake frequency. |

Open Precision controls for a dedicated instrument. Both surfaces share the same command. Open Camera & effects with the camera icon in the upper right of the scene. Every scene has four angles and two to four effects. Pause if you want to compare the same instant from two positions. Open a scene directly by adding its identifier to the address, for example `?scene=marine&lang=en`.

- **Choose the effect and angle together.** Press the effect row, slide sideways to preview, then slide up to a photo and release. Release outside the menu to cancel. Tap any single option to change just that setting.
- **Use the keyboard.** Preview effects with the left and right arrows. Press the up arrow to reach the photographs. Move with the arrow keys and press Enter to apply, or Esc to close.
- **Freeze a corner.** Pause as the car turns. Move from Chase to Overhead to judge the distance to the apex, then look out from the driver's seat. The car holds the same pose. Enable reduced motion on your device to cut directly to each view.

| Scene | Instrument | Observation |
|---|---|---|
| Flight cockpit `flight` | Bank the yoke and pull back to climb. | Compare the cockpit horizon to the actual deck roll. Watch the wing tip during a bank at sunset. |
| Driving motion `driving` | Turn the wheel. Brake on the left and accelerate on the right. | Find a line from overhead and switch to the interior. Compare Dry, Rain, Dusk and Night at the same turn. |
| Wave Compensation `marine` | Rotate the compass and raise the crest. | Watch the horizon from the bridge. Check deck tilt against hull tilt under lights and rain. |
| Earthquake shake table `seismic` | Raise the waveform, then rotate its bearing. | Check roof travel, then choose Stress to watch the crossed braces exchange tension and compression. |
| Telescope secondary mirror `optics` | Scrub the two drums sideways. | Center the star on the focal plane. Compare the secondary mirror angle with the reflected ray. |
| Spacecraft docking `docking` | Drag the capture ring into the reticle. | Alignment within 3 mm enables an axial feed of 3 mm/s. Look at the gap from the ring camera. |
| Railway cornering `rail` | Adjust the tilt and move the speed lever. | At the window, bring the LAT reading on the table close to zero. Watch the handhold settle, then inspect the wheelsets. |
| Motion cinema `cinema` | Drag the film strip for speed and adjust the motion lever. | Ride shows the projected film. In Motion seat, six light bars track strut extension in the order of the base joints. |
| Image stabilization `camera` | Scrub the lens rings for gain and frequency. | Compare both images at once. Select Gimbal and Trajectories to see 1.45 s of raw motion in orange and corrected motion in green. The model uses a 780-pixel focal length and a first-order stabilizer. |
| Balance perturbation `balance` | Draw a vector outwards from the footprints. | Compare arm motion with the loads under each foot. In Readings, choose Load markers for a five-second history of the center of pressure. This inverted-pendulum estimate is for teaching only. |
| Curved-surface machining `machining` | Turn the feed wheel and pinch to change the path radius. | Compare the cutting tip and the tool path. The preview removes virtual stock along the measured path without simulating cutting force. |
| Frequency sweep test `vibration` | Sweep the spectrum and change damping. | Use Trace to mark peak-to-peak travel. Compare the steady-state curve in teal with four seconds of measured gain in orange. Change damping to move the theoretical peak. |
| Fiber-optic coupling `photonics` | Scan the chip and use two fingers to refine the peak. | Look at the end face and power map. A rising pitch and denser pulses indicate stronger coupling in the Gaussian model. |

### Read the four large-scale scenes

**Flight.** The aircraft moves at 130 m/s. Bank enters the coordinated-turn heading rate as gravity times the tangent of bank, divided by speed. Pitch changes altitude. Synthetic gusts continue after centering. Drag right to lower the right wing and pull down to raise the nose. The ailerons and elevators rotate about their hinge axes to show control input. The simulation does not solve aerodynamic loads on these surfaces. In the cockpit, read heading at the top of the glass, airspeed in knots on the left, altitude in feet on the right and bank at the bottom. Short windows retain the bank reference and angle. Scrub the director timeline to revisit the recorded position and altitude. At sunset, look for the cabin lights and the lake reflections. The terrain combines swisstopo imagery and Terrain Tiles elevations. It repeats in mirrored tiles beyond the original area. Use it for a simulated flight only.

**Driving.** The car follows a closed 702.83 m circuit. Drag across the road to change line, up to accelerate and down to brake. Compare two speeds at the same corner. Switch to the interior and follow the orange mark on the wheel as the driver turns. The mirror shows the view of the circuit from a rear camera. Grade, crossfall and vertical curvature affect body roll, pitch and suspension heave. At night, watch the headlights sweep the verge. Rain changes visibility, reflections and sound. Tire grip settings stay the same. Speed, local curvature and line changes feed the motion cues. The deck can only reproduce cues within its reach.

**Waves.** The boat and scaled base share three swell components. The base reproduces heave at 1:100. The deck tries to stay level in world coordinates. The reduction is 100% times one minus the ratio of deck to hull RMS tilt. A negative reading means the deck is moving more. The display withholds a percentage when there is insufficient history or the hull RMS tilt does not exceed 0.1 degrees. Look along the bow to see foam track the waterline. The surface uses refractive indices of 1 for air and 1.34 for water. Transmitted rays sample the nearby hull, with approximate color attenuation. This optical model does not change the motion of the base. See [The Level Sea Surface](https://www.oceanopticsbook.info/view/surfaces/the-level-sea-surface).

**Earthquake.** A 12-second synthetic record drives a spring-supported 0.65 Hz mass. Both the foundation and the relative deflection use a 90:1 display scale. In Exterior and Floor drift, the nine floors follow an assumed first mode. Choose Office and compare the base motion in X and Y with the relative X motion of the top of Level 5 and the roof. Turn the excitation through 90 degrees. The X reading drops while the pendant still swings in depth. Measurements stay in rig millimeters. This visualization cannot establish building safety.

**Try a different model.** Choose Stress. Each of nine floors responds to the horizontal acceleration of the deck. Read the diagonals as viewed from the front. The slash rises to the right and the backslash falls to the right. Orange positive numbers mean tension and blue negative numbers mean compression, in MPa. Tower and Street show the floor with the largest absolute stress at that instant. Office stays on Level 5 and Roof stays on Level 9. The separate specimen reading still tracks the physical slider. See Chapter 18 for assumptions.

### Level, position and time

The main plots show four seconds of motion. Some instruments need a wider view. Inspect shows the platform prominently. A horizon compares the deck and base, a position plot shows an offset or a reference circle, and waveform instruments retain six seconds. The seismic and sweep masses move on a physical slide that reacts back on the deck. The sweep ratio compares world X displacement RMS values with a 1.2 s exponential time constant. See `lib/applications.ts` for the cue models and `tests/applications.ts` for checks.

## 4 Reading the mechanism

### Panel controls

Open Workspace layout in Engineering. On wide displays you can swap the control and telemetry panels, drag the dividers, or focus on the platform or scope. On a phone, select the instrument you need and scroll within its panel.

Drag the scale or tap a point. The minus and plus keys step once on a tap and repeat on a hold. With a mouse, the current value appears above the handle while you drag. Hold Shift as you drag for finer steps. For an exact value, edit the number, then press Enter or leave the field. Escape cancels the draft. Each field has its own limits. The combined six-axis pose also has to satisfy the stroke and joint constraints.

### Camera and measurement layers

Orbit changes the camera. Use a wheel or a pinch to zoom. Try front, side and top views to tell translation from tilt. Drawing, throwing or using an axis handle takes over the drag. Reassemble an exploded view before judging distances between parts.

Choose Measure on the platform. Start with a small tilt in Free control, then experiment with one of the eight overlays.

| Layer | Interpretation |
|---|---|
| Axial force | Green pushes and orange pulls. Arrow length follows the square root of relative force. |
| Load | Absolute axial force divided by rated force, with a logarithmic color scale from blue to red. |
| Target pose | An orange outline shows the request. The distance is the separation between the two deck centers. |
| Reach | A cyan envelope for translation with deck parallel to base. Only joint angles and stroke constrain it. Loads and collisions are excluded. |
| Deck trace | The bright end is the current center. Follow the fade to look back three simulation seconds. |
| Joint angles | Measured from the mounting face normal to the extension axis. The orange arc marks the lower joint. |
| Inverse kinematics | The line between joint centers defines leg length. Compare the length for a requested pose to the measured length. |
| Attitude | White is level, orange is the base and green is the moving deck. Try this in Wave Compensation. |

Select a leg to read the current length and examine its joints. Both ends pivot with the linkage. A mounting reference constrains the housing so that it cannot spin freely around the shaft.

![Select Payload from the platform camera menu or tap the gimbal. Watch where the lens points relative to the moving deck.](../public/docs/figures/payload-en.jpg)

### Playground and Engineering shortcuts

| Key | Action |
|---|---|
| Space | Pause or play away from buttons, links and editable fields. |
| H | Return Home. Leaves the objects in place. Unavailable during scoring and replay. |
| E | Emergency stop. Release the brake before resuming control. |
| Escape | Leave presentation mode, close a manipulator or dismiss the current dialog. |
| Backquote | Toggle the Engineering command console. |
| M, V, C | Open or close the measurement, view and capture sets of the platform toolbar in Scenarios. |
| Arrows or WASD | Tilt during an active maze or manual challenge. |

Each frame samples the latest drag before physics. Losing focus clears held keys and gestures. Reset a latched command separately. Physics runs at 240 Hz and feedback defaults to 120 Hz, independent of display refresh. Slow devices may lag behind real time.

## 5 Launches, objects and reset

### Drag a ball or throw it

From Free play in Playground, drag a sphere from the tray to the deck. Release when its landing marker appears. For a simple drop, select a sphere and tap Drop. For an initial velocity, choose Throw. Start inside the platform and swipe in the desired direction. A tap drops the ball in place.

A direct throw starts 120 mm above the surface and travels horizontally at up to 0.85 m/s. Orbit is suspended during this gesture. The preview estimates pre-impact flight with the current deck held still. Friction, rebound, rotation and further movement affect what happens after contact.

### Repeatable launches

In Engineering, open Launch Settings and select an object. In the overhead view, drag in Point mode to set the start, or drag from the start in Aim mode to set direction and speed. With focus on the map, arrows move the start in 5 mm steps. In Aim mode, left and right change the azimuth by 2 degrees. Up and down adjust speed by 0.05 m/s. Release coordinates and velocity use the deck frame, rotated into world space.

| Parameter | Range | Default and convention |
|---|---|---|
| X, Y | Each within 95% of the platform radius | 90, 65 mm. A pair of allowed values can still lie outside the deck. |
| Height | 40 to 600 mm | 120 mm above the deck |
| Azimuth | ±180° | −145°. Zero points along +X, 90° along +Y. |
| Elevation | ±80° | −15°. Positive points upward. |
| Speed | 0 to 1.5 m/s | Zero releases the object at rest. |

Center resets the start to the origin and clears velocity. Edge drops at (130, −70) mm. Aim in uses atan2(−Y, −X) and tracks the start. If the speed is zero away from center, it supplies 0.3 m/s. Change azimuth to unlock.

### Five balls and three other loads

All five comparison spheres have a diameter of 40 mm. Default masses are 2.7 g for table tennis, 39 g for rubber, 22 g for wood, 83 g for glass and 260 g for steel. A 120 g wooden block, 350 g cylinder and 10 kg test weight demonstrate collision and loading. Only spheres are eligible for ball tracking.

Drop all five materials for a quick visual comparison. To compare coefficients at a controlled initial state, launch one ball at a time using the same start and velocity. A fallen object still uses one of the twelve slots until cleared.

![Drag from the tray and release over the deck. The five materials shown together make it easy to spot differences in rolling and bounce.](../public/docs/figures/play-en.jpg)

| Control | Preserved | Changed |
|---|---|---|
| Clear objects | Pose, clock and active control task | Removes launched bodies. Auto-center can wait for the next ball. |
| Return Home | Objects and clock | Requests a neutral pose. |
| Reset Simulation | Files you have saved separately | Rebuilds the physical world and clears the current objects, tasks and injected faults. |
| Restart a level | Level selection | Restores the prescribed starting conditions. |

Free drops and clears are unavailable while scoring. Clearing objects does not release an emergency stop. See `app/engine-launch.tsx`, `lib/launch.ts`, `lib/test-bodies.ts` and `lib/simulation.ts`.

## 6 Five ways to play

### Free play

Drop a table-tennis ball and enable Auto-center. Once it reaches the middle, change to circular motion. Try the same settings with wood and glass. Compare time to capture the circle and the tracking error. Turn on Ball trails, Contact ripples and the vector overlay. Teal shows velocity, amber acceleration and purple the target direction.

Radius ranges from 20 to 180 mm, with a smaller maximum if the deck is small. Set clockwise or counterclockwise motion at 10 to 180 mm/s. Small circles may limit the speed. Watch the difference between requested speed, the limited target speed and measured ball speed.

### Draw a Path

1. Draw a single stroke on the 3D surface. Releasing joins and smooths the ends. Restore the previous line or choose a figure eight, heart, flower or circle.
2. Set a speed from 20 to 160 mm/s. The default is 80 mm/s. Check path length and estimated lap time. The reference slows before tight turns.
3. Use Drop & track when you need a ball, or Start tracking to follow an existing one. The settings also let you enable the path without adding a ball.
4. Watch the controller approach, capture and accelerate along the path. It follows one ball. A drawn path specifies the ball's XY coordinates. Use a pose trajectory in Engineering to prescribe six-axis deck motion instead.

![Use the top view to check which way the ball turns at the crossing. Draw a new line on the deck to change course.](../public/docs/figures/path-en.jpg)

### Maze

Start Level and Drop Ball rebuilds the level under standard conditions. Swipe the deck or use arrows or WASD. Releasing levels the deck while the ball keeps rolling. Start braking with a small reverse swipe before the corner. Pass through the lit rings in sequence and settle at the finish.

| Maze | Tip | Limit / par |
|---|---|---|
| 01 Switchback Basics | Brake before the first wall and turn back. | 120 / 45 s |
| 02 Staggered Gates | Follow six checkpoints around three staggered walls. | 150 / 60 s |
| 03 Between the Holes | The two holes are physical gaps in the floor. Stay outside their rims. | 120 / 45 s |
| 04 Tidal gates | Two gates slide in opposite directions over a 4.8 s cycle. Go left through the first and wait for the right exit. | 120 / 38 s |

Finish with the ball touching the floor within 27 mm of the target and moving below 45 mm/s for 0.6 s. Collisions and time over par affect your score.

The overhead map shows walls, sliding gates, gaps and the active ring. ΔX and ΔY are the target coordinates minus the ball center. Positive closing speed means you are getting closer. A negative value means you are moving away. Wide layouts place these readings below the course. On a phone use the ball tracking tool to see the map, speed and distance.

![There are two sliding gates in course four. Roll into the lit ring, brake with a short reverse gesture and wait for an opening.](../public/docs/figures/maze-en.jpg)

### Challenges and instant replay

Center Sprint allows 60 seconds to reach the origin. Precision Stop allows 75 seconds to reach (−100, 100) mm. Both require contact within 15 mm of the target below 25 mm/s for 0.8 s. Wave Survival rocks the base and gives you 30 seconds to stay within a radius of 180 mm.

Energy-Efficient Control allows 45 seconds to reach (−70, 65) mm and hold for 1.2 s. Work accumulates across all six legs from first contact. Try small corrections and early braking.

Opening Engineering pauses a scored attempt. Choose whether to continue or leave it. When the run ends, use Instant replay to scrub through up to 15 recent seconds. Download a 1600 × 1000 PNG scorecard with the route or copy a link that selects the level without starting the recipient's clock.

In replay, the light trail shows the path through the room and the map shows the ball relative to the moving deck. As you seek across a ring the arrows and distance follow that target. The Director starts a fresh trace when the target changes. Older files can have gaps where no data was recorded.

### Record Video

Open the Director to frame a live experiment, trim an instant replay or follow a moving ball. Chapter 9 covers stills, video and temporary storage.

## 7 Engineering and the scope

### Pose and Legs

Set X to 20 mm and Pitch to 4°. Watch the target and actual markers. X and Y allow ±65 mm. Z runs from −80 to +100 mm relative to home. Angular inputs are bounded by ±12° and the active geometry. S-Curve, Minimum Jerk, Trapezoid, Linear and Step specify how a point command evolves in time. A continuous drag streams valid commands. The servos still enforce velocity, acceleration and jerk limits.

Switch to Legs. Change one requested length by 1 mm. Forward kinematics looks for a compatible pose near the current one while the other five target lengths stay fixed. Measured lengths can still respond to load and transients. If the request fails, return home and try a smaller adjustment. The 3D manipulator lets you drag the colored axes to translate or rotate.

![In Engineering, select Auto tasks and start 6D Trajectory. Set the scope to a single leg and compare the three traces for A01.](../public/docs/figures/scope-en.jpg)

On compact displays the axes are grouped. XYZ selects translation and R° selects rotation. In Legs, use 1–3 and 4–6 to switch banks.

### Automatic tasks and disturbance

Open Auto to level the deck, center a ball, compensate for waves, run a pose trajectory or follow a circle or drawn route. Press the active task again to stop it. Watch for a request to add a ball. A translation jog changes X, Y or Z by 10 mm. Compare the responses to an impulse, an angular impulse and continuous disturbance. Then change controller and repeat.

### Telemetry and fault injection

| Panel | What to inspect |
|---|---|
| Overview | Pose, leg travel, axial force, stroke margins and the Jacobian condition number. Select a leg for details. |
| Ball | Position in deck coordinates, speed, spin, tracking error and group spread. The group target uses an arithmetic mean of centers. |
| Physics | Full dynamics or a kinematic deck. Switching resets the simulation. Adjust gravity, surface, payload, offset or rebound. |
| Viewer | Leg length, request, error, speed, acceleration, axial force, power, estimated current and temperature, and accumulated travel. |

Deck friction presets are 0.70 for rubber, 0.38 for aluminum, 0.22 for carbon fiber, 0.08 for glass and 0.01 for ice. Rebound ranges from 0 to 1 and gravity from 0 to 20 m/s². Each sphere additionally has its own factors.

Record a baseline. Then change one variable at a time. Try position noise from 0 to 8 mm, bias up to ±10 mm, delay from 0 to 300 ms or dropout from 0 to 80%. A failed drive loses its actuation, which can destabilize the deck. Restore the drive or reset the experiment afterwards.

### Measure response time with cursors A and B

1. In Scope, choose a single leg length and verify which leg is selected. Time windows are 2, 5, 10, 15 and 30 seconds at 30 samples per second. The solid green trace is measured length. Orange dashes show the IK target. Blue dots show the limited servo command.
2. Send a pose change, then freeze the graph. The simulation keeps running. Drag the two cursors to read the time and value differences. Select a legend entry to change the visible traces.
3. Spread two fingers for detail, pinch for a longer interval or slide them together to pan. A frozen scope keeps up to 30 seconds of history. A and B stay attached to their samples as you zoom. An arrow points to a marker outside the current interval. Tap A or B below the graph to bring it back.
4. Focus the graph. Use + and − to zoom. Left and right move one sample, or ten with Shift. Up and down switch cursors. Home and End jump to the edges. Enter toggles measurement and Escape resumes the live view.
5. Compare all six errors to find the largest transient. Other channels cover pose, ball movement, forces and mechanical work. In chart settings, CSV exports every series in the visible interval. PNG includes the visible traces and marker labels. During replay, the graph uses only the selected recording.

![Freeze and expand the trace. Drag A and B to two points of interest. Read the elapsed time and the change in value under Δ.](../public/docs/figures/cursors-en.jpg)

Relevant files include `app/engine-drive.tsx`, `app/engine-readings.tsx`, `app/oscilloscope.tsx`, `lib/signals.ts` and `lib/plot.ts`.

## 8 Controllers, geometry and experiments

### Compare controllers

Choose PID, Cascaded PID, LQR, MPC or Adaptive in Tune. Depending on the algorithm, change gains or a prediction horizon of 10 to 60 steps. Servo damping ranges from 0.6 to 1.8. Feedback can update at 60, 120 or 240 Hz. Changing the algorithm or rate resets the controller's internal state.

Save a setting as A, change one parameter, then compare it to the current B. Alternatively, test all five controllers together. Each trial uses an independent simulation, initial position (100, −65) mm, initial velocity (0.025, 0.015) m/s and a maximum duration of 14 seconds. First check whether the ball stayed on the deck. Then compare settling time, RMS position error, peak tilt, speed and mechanical work. A missing settling time means the trial did not settle. You can interrupt a study or download its results.

![All five runs start at the same position. Check for a lost ball before comparing settling times. Each trial uses the same test ball, independent of the objects on the live rig.](../public/docs/figures/controller-en.jpg)

### Geometry and Mechanical Limits

| Diagram | Gesture | Ranges |
|---|---|---|
| Attachments | Drag an anchor to resize the whole ring. | Base radius 300 to 550 mm. Upper radius 200 to 380 mm. |
| Stroke | Drag the two end markers to inspect available travel. | Minimum length 250 to 500 mm. Maximum length 500 to 850 mm. |
| Payload | Slide the weight left or right to inspect static axial forces. | Platform 5 to 80 kg. Load 0 to 300 kg. Offset along X up to ±150 mm. |
| Servo | Inspect the step command and limits. | Speed 30 to 300 mm/s, acceleration 0.2 to 3 m/s², jerk 2 to 40 m/s³, force 200 to 5,000 N per leg. |

Each square on the plan spans 50 mm. When the stroke handles are close together, follow the leader lines to their actual scale positions. If both limits reach 500 mm, drag either handle away to restore a usable range.

Check the home pose, end clearances and force warnings first. The load diagram solves static equilibrium. The step graph describes a command. Use full dynamics to study impacts. Save any recording you need before applying new geometry.

![The two bolt circles share a top view. As you change their radii, check the home lengths and available stroke before applying the changes.](../public/docs/figures/datum-en.jpg)

### Ten bench trials

In Experiments, try simultaneous axis motion, a wave of leg extensions, spatial tracking and a limit scan. Follow with a free drop, an edge recovery, disturbance rejection and ship stabilization. The final two trials simulate drive failure and emergency braking. Check the preview and starting conditions before launching a trial. The brake test needs a manual release.

### Six-axis pose keyframes

Create 2 to 30 poses. The first time is zero. Edit the interval, translation and rotation at later keys. Duplicate or delete keys, undo a change or load a sample. Preview shows the command. Execution checks the intermediate segments and applies servo limits. Lengthen intervals to reduce lag. Play once, mirror or loop. A loop with different endpoints adds a two-second return to the first key.

### Frequency response

The rig study tests 0.1, 0.2, 0.4, 0.7, 1, 1.5 and 2 Hz. It requests sinusoidal pitch up to 2° subject to geometry. Each test warms up an independent world and measures the fundamental gain and phase over whole periods. Saturation or instability changes the interpretation. The separate Frequency sweep test scene compares specimen and platform displacement.

### Command console and scripts

Try a command in the Engineering console first. The script editor checks the entire program before executing it and identifies the first invalid line. Use one command per line, up to 100 commands. A # starts a comment. The `wait` instruction takes an integer from 0 to 10,000 milliseconds of simulation time. Stopping cancels pending commands. Effects already applied remain in the simulation.

```text
pose pitch 5deg
wait 1500
pose x 10mm
wait 1000
home
wait 1500
ball.spawn
center on
```

Also try `actuator 3 length 490mm`, `center off`, `controller lqr`, `disturbance` and `estop`. Pose axes are x, y, z, roll, pitch and yaw. Use mm for translations and deg for angles. The `reset` instruction resets the experiment. See `lib/commands.ts` for the exact grammar.

## 9 Replay, filming and saving your work

### Choose what you want to keep

| Goal | Open | Result |
|---|---|---|
| Watch the last move again | Instant replay or Director → Source | Up to 15 seconds of state. Slow it down or change the angle. |
| Save an experiment | Engineering → Record and replay | Up to five minutes of state. Export a JSON file. |
| Measure a signal | Scope or Files | A CSV for the chosen curve or the last 30 seconds of samples. |
| Share a view | Director | A PNG or a video in a format your browser can encode. |

The replay timeline shows ball speed and skips lost-ball samples. If there is no usable speed, it shows platform tilt from horizontal. Tap the diamond to pause at the highest sample. Scrub to a moment, pull up without lifting, then move sideways for fine control. Return to the timeline for full speed. With the slider focused, press P to jump to the peak or use the arrow keys for one frame. Hold Shift for eighths of a frame. The recording contains 30 states per second. Views between them are interpolated.

### Compare two moments

Start instant replay in Engineering and open Compare. To see which leg extended the most during a tilt, pause on a level frame, choose Pin A and scrub to the peak. The cyan outline stays at A while the solid deck follows B. Use the eye to hide the outline or the arrows to swap A and B. Choose Length. Positive values indicate extension and negative values indicate retraction. Select a row to locate the leg on the rig.

You can also compare thrust and deck pose. Differences use B minus A before rounding. Translation is in millimetres, rotation in degrees and force in newtons. Short screens give priority to the differences. With the timeline focused, press A to pin the current frame or Shift-drag to move A. On touchscreens keep one finger on B and move A with a second finger. Returning to live operation clears the pin.

### Film a corner in five steps

1. **Frame.** Open Director in Driving motion. Select 9:16 and Inset. Drag the platform to a corner clear of the car. Try Pair to show the road and the machine at once. Use Readings to include instruments, Logo for a signature or Clean for the image alone.
2. **Move.** Start with Tour, Orbit, Crane, Macro, Track ball or Static. Ball tracking needs a visible ball. Scrub the timeline, add keys and drag a diamond to change its time. Use up to 16 keys. Select a key, then drag across the rig to turn the camera. Use two fingers to pan or zoom. Undo and redo are available.
3. **Lens.** Aim at Machine, Deck, Leg or Ball. Adjust azimuth, elevation, focal length and distance. Where depth of field is available, focus on the target or set a distance. Press F to enlarge the monitor and F again to restore it.
4. **Source.** Shoot live for 5, 10, 15, 30 or 60 seconds. If the corner has already passed, use the recent buffer. Trim the in and out points and play at ¼, ½, 1 or 2 times the original speed. Playground and Engineering also accept a recorded experiment. Editing a replay pauses the live simulation and synthesizes sound from the saved frames. Output duration is capped at 60 seconds. Try scrubbing a machining take. The cut, chips and instrument traces reflect the selected instant. Return to Live to resume with the original stock surface.
5. **Takes.** The camera saves a PNG. Enable audio or choose a silent take before pressing the red record button. Press it again to stop early. Play the result, drag the seek bar or focus it and use the arrow keys to step through the clip. Download the selected take or open the system share sheet on supported devices.

![Frame the car and the rig together. Select a diamond on the timeline, orbit the rig and play from just before the bend to see the new camera move.](../public/docs/figures/director-en.jpg)

| Frame | HD | Full HD |
|---|---|---|
| Landscape 16:9 | 1280 × 720 | 1920 × 1080 |
| Portrait 9:16 | 720 × 1280 | 1080 × 1920 |
| Square 1:1 | 960 × 960 | 1440 × 1440 |

Save a PNG with the joint in close-up and zoom in on the piston and scale. High samples five positions inside each pixel at the same instant. Standard samples three and Eco uses one. Auto follows the current tier. A single view over 2.7 megapixels retains one pass at native resolution. The compositor draws lettering and readings last. Video uses a separate rendering path.

If preparation takes a moment, the monitor shows the current step. Press the × beside it or use Escape to cancel. If the audio device stays unavailable, retry with sound off. A slow encoder can trigger an automatic format switch. Recording time starts when the first frame is captured.

Director tries AVC in MP4 with AAC for sound. The browser recorder may also deliver WebM. Frame rate depends on the device. A slower encoder can hold a frame longer to preserve elapsed time. If playback stutters, try a five-second HD take.

Takes keeps the three newest photos and three newest videos in separate lists. A fourth item replaces the oldest item of the same type. Download what you need before leaving, reloading or switching languages. If the browser has no usable video encoder, you can still capture PNGs. Codec, resolution and audio support vary by device.

### Experiment data

A state recording saves 30 samples per simulated second up to 9,000 frames. Each sample carries pose, target, base, leg lengths and object transforms. Starting a new recording clears the previous one. Replay can show recorded states. It cannot reconstruct the full contact history and momentum needed to resume physics at an arbitrary frame.

`HEXAMOTION-experiment.json` uses StewartLab version 1. It includes geometry, control settings, physics, profile, scenario, circle and path settings, snapshots, pose keys, results, recording geometry, frames and recent measurements. Importing a compatible file up to 128 MiB replaces the active experiment and recording. The new simulation moves from home to the saved target. Export your current work first.

Save preset stores settings and paths in the browser. Use JSON if local storage is unavailable. The full signal CSV covers the last 900 samples. It begins with `t,pitch_target_deg,pitch_actual_deg,ball_x_mm,ball_y_mm,energy_J`. Further columns include ball velocity, actual and requested pose, and each leg's measured length, target length and force. Columns 36 through 41 contain servo command lengths such as `A01_command_mm`. The last two are `ball_target_x_mm` and `ball_target_y_mm`, giving 43 columns. Absent ball or target data leaves the corresponding fields blank.

See `lib/replay.ts`, `lib/director.ts`, `lib/film-compositor.ts`, `lib/video-writer.ts` and `app/lab-records.tsx`.

## 10 Sound, arrows and model limits

### Listen to the same bend from two seats

Enable audio in Railway cornering. Switch between exterior and interior views, then enter the tunnel. The carriage filters some high frequencies. The tunnel adds a short echo. Move closer to an extending actuator on the platform and listen for changes in position and level.

Each of the 13 applications has a sound model. A twin-engine aircraft cuts through the air. Waves, a diesel engine and a buoy bell surround the ship. Windows rattle as the ground shakes. The observatory, spacecraft, cinema, studio, balance trainer, machining cell, vibration test and optical bench each use distinct machinery sounds, beats or cues.

With headphones on, move around the ship. The diesel engine is aft, the spray breaks at the bow and the bell stays with the buoy. In night rain, thunder follows the light by about 1.7 seconds. On the balance platform, the sound under each foot follows its share of the load. The 13 scenes place 28 sound sources in space. As the camera moves, their stereo position, level and tone change. Wind and room noise remain diffuse.

Web Audio synthesizes the sound. Six drives respond to velocity, acceleration and axial force. Camera position, distance and the room influence the mix. Contact events trigger impacts. Ball material and speed shape rolling sound. These cues cannot predict noise levels on a real machine. A browser may need a user gesture before playback starts.

### Distinguish the two sets of arrows

| Location | Color | Meaning |
|---|---|---|
| Above the ball | Mint, amber, violet | Velocity, net acceleration, direction to the target |
| Along the legs | Green outward, orange inward | Positive push or negative pull. Length uses square-root scaling. Read the value in N. |
| Load overlay | Blue through red | Absolute axial force divided by rated force, on a logarithmic color scale |

Gravity, contact, damping and platform motion all contribute to measured ball acceleration. Arrow lengths are scaled and capped. The amber arrow alone cannot isolate friction.

### Rendering and simulation

Rapier solves the moving sleeves, rods, platform and joint constraints. Fixtures attach to the deck with collision shapes based on their silhouettes. Three.js renders machining marks, seals, cooling fins, sockets, fasteners, markings and the flexible cable paths. Fixed hardware follows its parent part.

Switch to the joint close-up and ease into a roll. Watch the twin bands next to the plug travel with the orange jacket. Each cable has 33 equal segments sized for the installed frame. It follows both strain reliefs and bends to fit the current pose. Seeking back to a pose gives the same route. The shape approximation omits cable inertia.

The solver omits thread contact, cable tension, fluids, machining tolerances and fatigue. The load overlay cannot predict local material stress. The library uses short clips captured from this simulator. Once you enter a scene, your device renders both the application and the hexapod live.

## 11 Technology

| Layer | Main components | Purpose |
|---|---|---|
| Interface | React, React DOM, Lucide, Motion, TypeScript | Workspaces, instruments, motion, keyboard and touch |
| Build | Vite and its React plugin | Traditional Chinese and English bundles, styles and assets |
| Rendering | Three.js, WebGL 2 | Materials, lighting, application worlds, cameras and depth of field |
| Physics | Rapier 3D, WebAssembly | Rigid bodies, joints, contacts and controller trials |
| Computation and plots | Web Worker, Canvas 2D, SVG | Independent tests, traces and engineering drawings |
| Sound and video | Web Audio, WebCodecs, MediaRecorder | Synthesis, encoding and fallback recording |
| Verification | Playwright, Node.js | Device layouts, downloads, gestures and continuous motion |
| Documentation | Python 3.10+, ReportLab and a CJK TrueType font | HTML, PDF and Markdown from two language sources |

The six direct runtime dependencies are React, React DOM, Lucide, Motion, Three.js and Rapier. See `pnpm-lock.yaml` for exact versions. Workspaces use one router. Existing `lab.html` links still open the corresponding tools.

## 12 Launch, develop and build

### Try the Windows preview

Extract the whole package into a writable folder. Look for `dist/index.html` and double-click `Start HEXAMOTION.cmd`. It opens `http://127.0.0.1:4187/?lang=en`. The other launcher, `啟動 HEXAMOTION.cmd`, opens Traditional Chinese. You can close the launcher window once the page opens. Use `Stop HEXAMOTION.cmd` when you are done.

The local server listens on the loopback interface. Use Node.js 22.13 or later. The Windows launcher can also look for a Node runtime bundled with Codex Desktop. It checks the app name and distribution folder at `/__stewart_health`. If another program already uses port 4187, run the first command below in PowerShell from the project root. Use the second when you want to stop that preview.

```powershell
.\scripts\Launch-HEXAMOTION.ps1 -Port 4188 -Language en
.\scripts\Launch-HEXAMOTION.ps1 -Port 4188 -Stop
```

Server logs are in `work/launcher/`. Your browser needs WebGL 2 and WebAssembly. Opening the HTML file directly can prevent modules and physics from loading.

### Run the source

Install with pnpm using the lockfile. The second command starts the English development server. Use `pnpm dev --mode zh` for Traditional Chinese. The default development port is 4186. Check the terminal for the actual address.

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

### Make a production build

```powershell
pnpm typecheck
pnpm lint
pnpm test
pnpm docs:check
pnpm build
pnpm test:local
pnpm start
```

The distribution in `dist/` includes both languages. After changing the source or manual, review the text and run `pnpm docs:build` as described in chapter 27 before checking and rebuilding. For a site in a subdirectory, substitute `pnpm build /hexamotion/` with the actual prefix. Building creates local files only.

`pnpm test:local` starts a temporary server, checks routes, documents, content types and partial video reads, then stops the server. Chapter 26 covers browser tests.

## 13 Local data and privacy

Changing the language reloads the page. Download important recordings and experiments first. Changing workspaces usually preserves your progress. Starting a new game, an experiment or a fresh recording can replace part of that state.

| Location | Contents | Retention |
|---|---|---|
| Current tab | Physics world, instant replay, recordings and recent takes | Export before leaving or refreshing |
| Browser storage | Language, scene mute, studio, quality, haptics, idle tools, layout, reader type size and bookmarks | Shared on the same site and browser until cleared |
| Local results and experiments | Best score per game and one saved preset | Download files if browser storage is unavailable |
| Device files | JSON, CSV, PNG, video and manuals | Stored in the chosen download folder. Keep your own backups. |

The browser runs the control loop, physics, sound and video composition. The app has no automatic cloud sync for scores, ball traces or videos. A hosting service delivers the site and may log requests according to its own rules. Moving to a different domain or port gives the page a different storage space.

Capture uses the rendered views and synthesized audio. It needs no camera or microphone access. Copying a link uses the clipboard. Sharing opens a system picker on supported devices. If you use an external tool host, review how that host handles data.

## 14 WebMCP in a compatible host

Playground and Engineering check for `document.modelContext.registerTool`. All controls still work without it. The tools act on this simulation only. There is no physical device connection or public HTTP command service.

| Tool | Arguments and effect |
|---|---|
| `read_stewart_state` | Returns a copy of pose, target, six actuators, ball, body count, task, route, game, panel and brake status |
| `set_stewart_pose` | `pose` contains x, y, z, roll, pitch and yaw in meters and radians. Height z is absolute. Returns the limited target. |
| `start_ball_centering` | Centers existing balls or waits for a launch |
| `set_ball_circle` | `enabled` switches tracking. Radius 0.02 to 0.18 m, speed 0.01 to 0.18 m/s, direction 1 or −1 |
| `set_stewart_drawn_path` | `enabled` switches tracking. Supply 4 to 1,024 XY points or `eight`, `heart`, `circle` or `flower`. Speed 0.02 to 0.16 m/s. |
| `start_stewart_game` | Use `maze` or `challenge` for `kind` and supply a matching `id`. Resets the experiment, opens Playground and prepares one ball. |
| `set_stewart_joystick` | During a manual game, send `x` and `y` from −1 to 1. Set both to zero to level the deck. |

Maze IDs are `switchback`, `slalom`, `islands` and `tide`. Challenge IDs are `center`, `precision`, `sea` and `energy`. Send the following argument to `start_stewart_game` to open the energy challenge with the matching URL and camera.

```json
{"kind":"challenge","id":"energy"}
```

The tools reject conflicting writes while the brake is engaged, during replay, during a script or while editing an experiment. A tool cannot replace a recording with a new game. A manual game blocks automatic tracking. Hiding the page or leaving the lab cancels registrations through AbortController. Use the new registrations when you return.

See `lib/webmcp.ts`. Both `tests/bridge.ts` and `visual-qa/bridge.cjs` use a local registration stub. No external model is needed.

## 15 Finding the implementation

### Trace a gesture

When you drag a ball, the interface reads pointer positions and previews a throw. On release it sends the position and velocity to Simulation. Rapier calculates the landing, contact and bounce. An active controller uses the measurements to command a pose. Inverse kinematics converts that pose to six leg requests. The renderer reads the resulting physical state and shows the trail and instruments.

| Area | Start here |
|---|---|
| Workspaces, loading and URLs | `app/station.tsx`, `app/workspace-loader.tsx`, `lib/workspace-route.ts` |
| Catalog and previews | `app/scene-library.tsx`, `app/reel-player.tsx`, `public/worlds/` |
| Main surface and gestures | `app/studio.tsx`, `app/stage-focus.tsx`, `app/motion-pad.tsx`, `lib/touch-surface.ts` |
| Interface styling and motion | `app/v9/tokens.css`, `app/v9/motion.ts`, `app/v9/rig-bar.tsx`, `docs/v9/` |
| Applications and lessons | `lib/applications.ts`, `lib/worlds/`, `app/studio-guide.tsx`, `lib/rehearsal.ts` |
| Playground and Engineering | `app/page.tsx`, `app/play-deck.tsx`, `app/play-hands.tsx`, `app/engineering-deck.tsx` |
| Measurements and trials | `app/oscilloscope.tsx`, `lib/signals.ts`, `lib/studies.ts`, `app/dialogs.tsx` |
| Director and output | `app/director-room.tsx`, `lib/director.ts`, `lib/film-compositor.ts`, `lib/video-writer.ts` |
| Reader and languages | `app/workspace-reference.tsx`, `app/ui.en.json`, `scripts/localize-ui.mjs`, `docs/` |

### Shared simulation and presentation

| Area | Source |
|---|---|
| Kinematics, actuators and control | `lib/kinematics.ts`, `lib/actuator-assembly.ts`, `lib/servo.ts`, `lib/controllers.ts` |
| World, recording and commands | `lib/simulation.ts`, `lib/replay.ts`, `lib/commands.ts`, `lib/trajectory.ts` |
| Balls, games and scoring | `lib/test-bodies.ts`, `lib/launch.ts`, `lib/mazes.ts`, `lib/play-session.ts`, `lib/score-card.ts` |
| Machine, lighting and lens | `lib/scene.ts`, `lib/machined-model.ts`, `lib/photostage.ts`, `lib/instrument-lens.ts` |
| Sound and stereo image | `lib/actuator-audio.ts`, `lib/contact-sound.ts`, `lib/scene-sound.ts` |
| Behavior and visual checks | `tests/`, `visual-qa/` |
| Build and local server | `scripts/build-bilingual.mjs`, `scripts/serve-local.mjs`, `vite.config.ts` |

`public/` contains assets available to site visitors. The next build overwrites changes made directly in `dist/`.

## 16 Coordinates, dimensions and defaults

### Where height starts

World Z points up. Physics uses meters, seconds, kilograms, radians and newtons. A pose is `[x, y, z, roll, pitch, yaw]`. Three.js uses ZYX Euler order, equivalent to `Rz(yaw) Ry(pitch) Rx(roll)`.

The home pose is `[0, 0, 0.48, 0, 0, 0]`. Z in the pose panel and the console command `pose z 20mm` both use an offset from home. The command requests an absolute height of 500 mm. In a WebMCP pose array, enter 0.5 m directly.

Ball position, launch point, circular motion and drawn XY paths use coordinates attached to the deck. Turn the platform and the same local point moves to a different world position.

### Mechanism

| Parameter | Default | Meaning |
|---|---|---|
| Degrees of freedom and actuators | 6 and 6 | Three translations and three rotations |
| Base and deck joint radii | 420 and 290 mm | Measured to joint centers. The rim extends farther. |
| Shortest and longest leg | 380 and 680 mm | 300 mm of stroke |
| Deck and payload mass | 24 and 0 kg | Payload range 0 to 300 kg, subject to geometry checks |
| Command velocity limit | 180 mm/s | Applied separately per leg |
| Command acceleration limit | 1,400 mm/s² | 1.4 m/s² |
| Command jerk limit | 18 m/s³ | Rate of change of acceleration |
| Leg force limit | 1,800 N | Applies to tension and compression |
| Combined tilt limit | 12° | Angle of the platform normal from world vertical |
| Joint limit | 48° | Angle of the leg axis from each mounting normal |

The base anchors are 75 mm above the base origin at 12°, 108°, 132°, 228°, 252° and 348°. The top anchors are at local height zero and 48°, 72°, 168°, 192°, 288° and 312°. Connect matching indices. The regular deck collider is a hexagonal prism with a 333 mm circumradius, from local Z −16 to +22 mm.

Manual commands first limit X and Y to ±120 mm, absolute Z to 340 through 620 mm and yaw to ±0.3 rad, about ±17.19°. Roll and pitch are individually limited by the configured tilt. The next checks cover actual leg lengths, joint angles and combined tilt. A combination of six individually valid inputs can still be unreachable. Geometry changes require a new world and a valid home pose.

### Time and contact

| Parameter | Default | Meaning |
|---|---|---|
| Physics step | 1/240 s | About 4.167 ms and 12 solver iterations per step |
| Position measurement | 240 Hz | Sampled in simulation time |
| Outer ball loop | 120 Hz | Once every two steps |
| Ball trail | 60 Hz | A new point every four steps |
| Measurements and state recording | 30 Hz | One sample every eight steps |
| Condition and status | 10 Hz | Once every 24 steps |
| Gravity | 9.81 m/s² | Along negative world Z |
| Surface friction and restitution | 0.7 and 0.45 | Contact model inputs |
| Shell linear and angular damping | 0.01 and 0.15 | Other balls use material factors |
| Deck linear and angular damping | 0.08 and 0.12 | Rigid body damping |
| Automatic tilt | Smaller of mechanical limit and 8° | Leaves maneuvering room |
| Simultaneous objects | 12 | Clear fallen objects to free their slots |

Mazes and challenges reset geometry, PID, dynamics, gravity, damping, simulation speed and random seed. Games start with restitution 0.25. The maze floor uses friction 0.65. Both the maze floor and the maze ball use restitution 0.1.

See `lib/kinematics.ts`, `lib/simulation.ts`, `lib/leg-stroke.ts` and `lib/play-session.ts`.

## 17 From pose to leg lengths and back

### Check a reading by hand

Return home and select Inverse kinematics and A01. The default base and deck radii are 420 and 290 mm. Their joint angles differ by 36°. The law of cosines gives a horizontal separation of about 251.84 mm. The vertical separation is 480 minus 75, or 405 mm.

```text
d² = 420² + 290² − 2 × 420 × 290 × cos(36°)
L = √(d² + 405²) ≈ 476.92 mm
```

All six legs have the same absolute angular separation. Each should read about 476.9 mm at home. Increase pitch and observe which legs lengthen. Load and transient lag can affect actual readings in dynamics mode.

### Inverse kinematics

Let t and R translate and rotate the deck, and tᵦ and Rᵦ the base. For local anchors pᵢ and bᵢ, the world endpoints are `Pᵢ = R pᵢ + t` and `Bᵢ = Rᵦ bᵢ + tᵦ`. Each leg spans the distance `Lᵢ = ‖Pᵢ − Bᵢ‖`. The base can move independently on a wave while the platform tracks a level target in world space.

### Forward kinematics

Given six lengths, start near a known pose. Each iteration uses inverse kinematics to calculate length residuals, finite differences with a step of 0.000001 to build a pose Jacobian, and Gauss–Jordan elimination with pivoting to find a correction. The solve stops on a pivot below 1e−12.

The solver uses up to 14 iterations. It clamps corrections per coordinate to ±35 mm or ±0.1 rad, then tries scales of 1, 0.5, 0.25 and 0.125. Each accepted step must reduce the sum of squared residuals. A maximum length residual below 1e−7 m allows early exit. The final general check requires residual below 1e−5 m, finite numbers and Z above 0.18 m. This finds a nearby solution. Other assembly configurations can have solutions too.

When adjusting one leg, the last accepted target pose seeds the calculation. The five other target lengths stay fixed. The ruler probes in both directions and uses bisection to narrow the boundary, rounded inward to 0.1 mm. Every new request is solved and checked again.

### Reach, conditioning and force distribution

The translation envelope assumes the deck stays parallel to the base. At each XY location, it intersects the heights allowed by all six strokes and joint angles. Loads, collisions, wiring and manual command limits can further restrict movement.

Row i of the velocity Jacobian is `[uᵢᵀ, (rᵢ × uᵢ)ᵀ]`. Here uᵢ is the unit vector up the leg and rᵢ runs from the platform origin to the top anchor. This maps world linear and angular velocity to extension rates. The finite-difference matrix for the pose solve instead uses Euler angles.

For conditioning, divide the three angular columns by the top anchor radius and compute `κ∞(J) = ‖J‖∞ ‖J⁻¹‖∞`. Inversion failure returns 1e9. A condition number above 100 flags sensitivity to small errors.

Virtual work gives `Jᵀ f = wrench`. The gravity feedforward includes deck, payload, specimen and actuator weights. Eccentric ballast has the inertia of a cube with 100 mm sides. Moving the same mass off center changes how the six legs share the load.

See `lib/kinematics.ts`, `lib/reach.ts`, `lib/leg-stroke.ts` and `lib/actuator-assembly.ts`.

## 18 Dynamics, servos and contact

### From cylinder to deck

In full dynamics, the empty rig contains 15 bodies. These are the ground, moving base, 24 kg platform and six pairs of sleeves and rods. Each sleeve weighs 1.30 kg and each rod 0.48 kg. Each leg has a keyed lower joint, a prismatic slide and a spherical upper joint. The 18 impulse joints let the sleeve pivot in two directions, constrain twist about its own axis and guide the rod along the slide.

At default geometry the main barrel, guide and rod are 265, 80 and 360 mm long. Their collision radii are 30, 19.5 and 13 mm. The prismatic stroke runs from 380 to 680 mm between joint centers. At 680 mm the rod still overlaps the sleeve by 25 mm.

Thrust sums 20,000 N/m times the length error, 566 N·s/m times the rate error and a gravity feedforward term. The result is limited to ±1,800 N. Endpoint velocities include rotation. Equal and opposite forces act on the rod and sleeve. Joints transmit the reactions to the platform and base. A ball or a load can move the deck in return.

Beyond the joint angle limit, a compliant stop uses 220 N·m/rad of stiffness, 4 N·m·s/rad of damping and a maximum torque of 90 N·m. A sharp impact can cause a brief constraint error. The Rapier length scale is 0.05 m to suit small ball contacts. Geometry remains in meters.

### Scale fixtures

| Application | Mass kg | Application | Mass kg |
|---|---:|---|---:|
| Flight | 3.2 | Docking | 3.6 |
| Driving | 3.8 | Railway | 3.4 |
| Marine | 2.6 | Cinema | 2.8 |
| Seismic | 2.4 | Camera | 1.4 |
| Telescope | 1.6 | Balance | 2.0 |
| Machining | 5.2 | Sweep | 2.2 |
| Fiber optics | 1.5 | Free control | 0 |

All fixtures seat on the mounting face 22 mm above the deck reference. The main components share their dimensions with the contact geometry. The model uses analytic shapes for balls, cylinders and boxes. Rings such as the steering wheel have separate angular sectors to preserve the opening. Mass is distributed by collider volume. Stitching, markings and thin trim are surface details. A ball can bounce off a seat back or pass through the beam between the fibers.

Each vibration table has a fixed assembly of 0.8 kg. The seismic specimen weighs 1.6 kg with a natural frequency of 0.65 Hz and damping ratio of 0.09. The sweep specimen weighs 1.4 kg with a natural frequency of 1.02 Hz and an adjustable scene damping ratio of 0.04 to 0.20. Both use a slide along deck X with stops at ±40 mm. Stiffness is `m(2πf)²`, damping is `2ζm(2πf)` and motor force is capped at 100 N.

The office fixture is a damped spherical pendulum with a length of 0.84 m. The input uses measured deck acceleration. In Stress, X uses the absolute acceleration of the Level 5 ceiling. Horizontal inputs have a gain of six and a 4 m/s² limit on the resultant. Vertical acceleration has unit gain. The filter time constant is 55 ms and the damping rate is 1.68 s⁻¹. The furniture moves rigidly with its floor. The lamp and furniture exert no load on the simulated table.

### From story drift to axial stress

Stress estimates mean base acceleration along X from successive platform velocities at 120 Hz. Each of nine rigid floors has one horizontal translation relative to the foundation. This observer runs alongside the physical slider, so camera cuts preserve its history. It exerts no force on the table.

- **Geometry and mass.** Each story is 3.32 m high. The lower six stories are 17.97 × 14.84 m in plan and the upper three are 14.96 × 11.83 m. The assumed mass per floor is 1,330 kg/m² times its area plus 42,000 kg. Two facades carry eight pinned braces in total per story. Each square steel tube measures 102 mm across with a 4 mm wall.
- **Axial stress.** A brace spans B horizontally and H vertically with initial length L. For a story moving right by d relative to the one below, the rising diagonal extends by approximately `d × (H / 3.32) × (B / L)` in metres. Its crossing member has the opposite sign. Divide extension by L and multiply by the assumed elastic modulus of 200 GPa. See [OpenStax on stress and strain](https://openstax.org/books/university-physics-volume-1/pages/12-3-stress-strain-and-elastic-modulus).
- **Street view.** In landscape, watch the survey van on the right in the wide shot, then look at the trees and signals from street level. The street and tower share the measured acceleration of the deck. The canopy and posts use illustrative modes at 0.83 and 1.72 Hz with damping ratios of 0.252 and 0.139. The tyres stay planted while the van and wagons respond at 1.31 and 1.61 Hz, with damping ratios of 0.318 and 0.354. The rendering exaggerates and limits their travel. It leaves the instrument readings unchanged.
- **Integration.** The equations use [uniform base excitation](https://opensees.github.io/OpenSeesDocumentation/user/manual/model/pattern/uniformExcitationPattern.html) and [Rayleigh damping](https://opensees.github.io/OpenSeesDocumentation/user/manual/model/damping/rayleigh.html), set to 0.046 at reference frequencies of 0.65 and 2.2 Hz. The [Newmark average acceleration method](https://opensees.github.io/OpenSeesDocumentation/user/manual/analysis/integrator/Newmark.html) advances each floor with γ = 1/2 and β = 1/4. The links explain the methods. The site uses its own TypeScript solver.
- **Scope.** The 90× visual scale never enters the stress calculation. This teaching model omits torsion, yielding, buckling, joint failure and soil interaction. Use it to compare signs and phase. It cannot establish the safety of a building.

### What changes in Realtime

Realtime solves forward kinematics from six servo commands and sets the next pose of a kinematic rigid body. The ball still experiences gravity, contact and rolling. Contact forces cannot drive that platform back. Leg forces are estimates of the support required for the specified motion. An external impulse changes that estimated load while the deck follows its commands. Choose full dynamics to study how the deck reacts.

### How a leg starts braking

Inverse kinematics gives an ideal length. The servo command must also satisfy velocity, acceleration and jerk limits. Near the target, the tracker behaves as a second-order system with `ω = 18/√(1 + 0.25 × payload/deck mass)` and default damping ratio ζ of 1.05.

For remaining travel e, the preliminary speed request is `ωe/(2ζ)`. Its magnitude is bounded by the smallest of the speed limit, `√(maximum acceleration × abs(e))` and `0.72 × (maximum jerk × e²)^(1/3)`. The allowed speed drops as travel runs out.

The tracker multiplies velocity error by `2ζω` to request acceleration. A discrete arithmetic sum reserves enough speed margin to reduce acceleration to zero. Acceleration may change by at most the jerk limit times the step duration. This reduces persistent oscillation under heavy payloads and low jerk settings.

These constraints apply to the command. Impacts and inertia still affect actual velocity and acceleration. In Scope, compare the target, servo command and measurement.

### Point moves and continuous input

For one pose command use `p(u) = p₀ + (p₁ − p₀)s(u)` with normalized time u between 0 and 1. With no explicit duration the planner takes the larger of 0.55 s and 1.8 times the greatest leg length change divided by the speed limit.

| Profile | s(u) | Effect |
|---|---|---|
| Linear | u | Linear interpolation |
| Step | 1 | Immediate planning target. Servo limits still apply. |
| S-Curve | 3u² − 2u³ | Cubic with zero speed at both ends |
| Minimum Jerk | 10u³ − 15u⁴ + 6u⁵ | Zero speed and acceleration at both ends |
| Trapezoid | Quadratic over the first and last quarters | Constant middle speed |

S-Curve is cubic smoothstep. The individual servo commands enforce jerk limits separately. Continuous dragging feeds validated targets to the servos without restarting the point motion profile on each event. Pose animation can play once, mirror or loop. If a loop has different endpoints, the system adds a two-second return.

### Objects and contacts

| Object | Dimensions | Default mass |
|---|---|---:|
| Table tennis ball | 40 mm diameter | 2.7 g |
| Rubber ball | 40 mm diameter | 39 g |
| Wood ball | 40 mm diameter | 22 g |
| Glass marble | 40 mm diameter | 83 g |
| Steel ball | 40 mm diameter | 260 g |
| Wooden cube | 65 mm sides | 120 g |
| Cylinder | 50 mm diameter, 75 mm high | 350 g |
| Weight | 65 mm sides | 10 kg |

The table tennis model uses thin-shell inertia `I = (2/3)mr²`. Other spheres use solid inertia. Both balls and deck use continuous collision detection. Linear and angular damping approximate losses. The model omits wind fields, lift and the Magnus effect.

Surface friction settings are 0.7 for rubber, 0.38 for aluminum, 0.22 for carbon fiber, 0.08 for glass and 0.01 for ice. Each ball also has friction, rebound and damping factors. Use these values to compare simulated responses. They have no physical calibration.

A contact enters the impact list when its total force exceeds `max(0.12 N, 2.5mg)`. The last 24 events are kept. This reduces repeated sounds from resting support forces. The list includes landings and other contacts. It does not directly measure impact energy.

See `lib/servo.ts`, `lib/actuator-assembly.ts`, `lib/application-fixtures.ts` and `lib/test-bodies.ts`.

## 19 Ball sensing and feedback

### Why does the deck move before the ball lands?

Enable automatic centering and release a ball from 120 mm. Watch its height and the contact indicator. The deck can start to catch a low ball before it touches down. The indicator waits for the physics engine to find contact with the floor. A ball at the same height in an open hole can fall straight through.

The tracker accepts all five spheres. It transforms each center into deck coordinates. It subtracts the deck velocity at that point from the ball velocity before rotating the difference. Rotation and an offset payload can both affect this reading.

| State | Test |
|---|---|
| Lost | Local Z below −35 mm or radial distance more than 55 mm outside the deck circumcircle |
| Available | Within the loss limits and center Z at most 95 mm |
| Contact | Center Z between 22 and 90 mm, with a solver contact on a floor collider or a contact gap of at most 0.01 mm |
| Airborne | Still in bounds without floor contact. Touching another ball or a wall alone counts as airborne |

### Tracking one ball or several

- Latest selects the last available ball added. Selected uses the requested ball when possible and otherwise falls back to Latest.
- Group takes equal averages of position, velocity and rolling response. A steel ball and a table tennis ball contribute equally. Their physical center of mass lies closer to the steel ball.
- A change of tracked IDs clears the integral, sample history, acceleration estimate, settling timer and path entry. Automatic control waits for a new ball when the last one falls off.
- Circle and freehand tracking follow one ball. Starting either switches Group to Latest.

### Five controllers

Each axis uses position error e and velocity error v relative to the moving reference. X drives Pitch and Y drives Roll with the opposite sign. Defaults are Kp=0.4, Ki=0 and Kd=0.4. After feedforward the combined tilt is capped at the smaller of 8° and the configured mechanical tilt limit.

1. PID uses `u = −Kp·e − Kd·v − Ki·I`. The integral I stays within ±0.3 and updates only while that axis is below saturation.
2. Cascaded PID sets `v* = clip(−2Kp·e, ±0.25 m/s)` in the outer loop. The inner loop uses `u = Kd·(v* − v) − Ki·I`. Both loops share one set of gains.
3. LQR uses position and velocity. Gains follow the control interval dt and rolling response b. A has rows [1, dt] and [0, 1]. B has entries [b·dt²/2, b·dt]. State weights are 1 and 0.7. The input weight is 3. The discrete Riccati solver takes up to 1,500 iterations.
4. MPC plans 10 to 60 steps of 35 ms each. The default 30 steps cover 1.05 s. It shifts the last solution one step ahead and projects each of 45 gradient updates back inside the tilt limits.
5. Adaptive adjusts a separate PID proportional multiplier for each axis, between 0.75 and 1.3. It rises by 0.015 per second above 20 mm error and falls by 0.005 per second otherwise.

The rolling response b is predicted acceleration per radian near level. The thin shell uses `3g/5`. The four solid spheres use `5g/7`. The model follows the current gravity setting g. Slip, friction and impacts still affect the actual motion. At zero gravity LQR and MPC return zero rolling command.

### Sensors and limits

The 240 Hz clock keeps up to 120 sensor samples. Dropout can discard a sample. The two position channels receive independent uniform noise plus fixed bias. Velocity keeps its measured value. Each controller update uses the latest sample at or before the present time minus the delay. Without a new sample the previous command holds.

To estimate recovery margin, subtract 25 mm, current radius and stopping distance `v²/(2b·sin θ)` from the deck circumradius. θ is the available tilt. The worst margin governs a group. Below 50 mm the margin is low. A negative value signals likely overshoot. Servo delays, corners and collisions can change the outcome.

Center lock requires less than 4 mm centroid error, floor contact for every tracked ball and speed below 18 mm/s for over 0.75 s. RMS distance from the origin must also stay below 4 mm for one ball or `22√N mm` for a group. Two widely separated balls on opposite sides cannot pass on their average alone.

See `lib/simulation.ts`, `lib/controllers.ts`, `lib/test-bodies.ts` and `tests/rolling.ts`.

## 20 Circle and drawn paths

### Try a small circle

In Play, open Drop & circle settings. Try a radius of 58 mm and a requested speed of 103 mm/s. The panel reads “Limited by radius” and shows 69.6 mm/s and a lap time of about 5.24 s. This is the period of the reference after entry and acceleration. Friction and tracking error can change the measured lap time.

The defaults are 80 mm and 80 mm/s. Set the radius between 20 and 180 mm, with a further limit of the deck inradius minus 45 mm. Request 10 to 180 mm/s in either direction. In meters and seconds, `v = min(request, 1.2r, √(0.35r))`. The last two terms limit angular speed and centripetal acceleration.

Release a ball after enabling the task. At contact, `atan2(y,x)` sets the entry angle. The reference moves onto the circle in three seconds with a minimum-jerk profile. Angular speed then rises smoothly over three more seconds. Changing radius, direction or speed restarts this entry.

### Draw a path the ball can follow

The figure eight, heart, flower and circle presets each start with 180 points. Freehand strokes use the same processing.

1. Read 4 to 2,048 finite points. Clip to the safe radius and merge neighboring points within 0.1 mm.
2. Close the loop. It needs 80 mm total length and at least 15 mm in each dimension. If rejected, enlarge the drawing and round the turns.
3. Resample at equal distances into 48 controls. Smooth three times with `(previous + 2 × current + next)/4`.
4. Fit a periodic cubic B-spline. Sample 1,536 points for curvature, speed and timing. The smoothed curve becomes the reference.

### Speed through bends

Set a freehand speed of 20 to 160 mm/s. At curvature κ, `v = min(request, √(0.25/κ), 1/κ)`. Forward and backward passes limit tangential acceleration to 0.08 m/s². Speeds under 2 mm/s or a planned lap above 300 s require a simpler drawing.

On contact the controller finds the nearest sample, then uses three seconds to enter and three to gather speed. With unit tangent T, curvature vector K, speed v and tangential acceleration a, reference acceleration is `K·v² + T·a`. The feedforward terms are `Pitch = ax/b` and `Roll = −ay/b` with b from Chapter 19. A positive divisor has a lower bound of 0.1. At zero response feedforward is disabled.

This planner limits planar motion without optimizing six individual leg forces. Open Track X or Track Y on the scope for actual ball position, target and signed error, calculated as target minus actual. New recordings keep the moving target and each revision of a drawing. Missing signals in older files remain blank.

See `lib/circle-path.ts`, `lib/drawn-path.ts` and `lib/simulation.ts`.

## 21 Launch and disturbance

### Launch on the deck

Choose the throw tool, press the deck to pick a point, drag in the direction of travel and release. For a vertical drop, tap within four screen pixels of the start. Both pointer positions are projected onto the same deck pose so movement under a resting finger cannot add lateral speed.

- In Studio and Engineering, start within 230 mm of center. For a clear swipe, speed is 2.5 times the drag distance in meters, capped at 0.85 m/s. The center starts 120 mm above the surface with horizontal velocity.
- In Play, the multiplier is 3.16 with a 1.08 m/s cap. Adjust height from 40 to 550 mm. Dragging directly from the tray to the deck gives zero horizontal speed.

### Repeat a precise launch

In Advanced launch, choose an object, set the starting point and adjust the velocity vector. Drag on the diagram for coarse changes and edit the numeric fields for fine control. Up to 12 objects can share a simulation.

| Parameter | Default | Range |
|---|---:|---|
| X, Y | 90, 65 mm | Each about ±95% of the circumradius |
| Release height | 120 mm | 40 to 600 mm |
| Azimuth | −145° | ±180° |
| Elevation | −15° | ±80° |
| Initial speed | 0 m/s | 0 to 1.5 m/s |

Azimuth a, elevation e and speed s give local velocity `[s cos(e)cos(a), s cos(e)sin(a), s sin(e)]`. Aiming at center uses `atan2(−y,−x)` and updates when the starting point moves. Editing azimuth releases the lock.

At release the system rotates the velocity into world coordinates without adding deck velocity. The landing preview holds the current deck pose fixed and accounts for gravity and the distance from the center to the bottom of the object. The physics engine handles later collisions, rolling and deck motion.

The low-level `spawn()` defaults to 180 mm and accepts 40 to 800 mm. Each horizontal coordinate is clamped to ±300 mm and each world velocity component to ±3 m/s. Some allowed positions lie outside the hexagon.

### Disturbances in Engineering

| Input | Vector |
|---|---|
| Linear impulse | [1.2, −0.6, 0.25] N·s |
| Angular impulse | [0.13, −0.1, 0] N·m·s |
| Continuous force | [15sin(3.4t), 10sin(2.7t), 4cos(1.9t)] N |

Start recording before a single impulse. Use cursors A and B to measure time to peak and inspect how each leg returns toward its original length.

See `lib/launch.ts`, `lib/scene.ts`, `app/engine-launch.tsx` and `lib/simulation.ts`.

## 22 Mazes, challenges and scoring

### Learn to brake

Use the ball control tool and slide on the deck, or press WASD or the arrow keys. Releasing your finger commands a level deck. The ball keeps rolling. To stop on a ring, briefly tilt in the opposite direction before you reach it, then let go as the ball slows.

Each input axis is limited to ±1. Every eight physics steps X commands Pitch and Y commands negative Roll, up to 4.5° per axis with a 0.1 s transition. A scored run starts from fixed mechanical, ball and surface settings. The timer starts at floor contact. A ball that fails to reach the start in four seconds ends the attempt.

### Four mazes

| Course | Route | Limit / par | Rings |
|---|---|---|---:|
| 01 Switchback Basics | Go right and then left around the two walls | 120 / 45 s | 4 |
| 02 Staggered Gates | Brake before turning around each of three walls | 150 / 60 s | 6 |
| 03 Between the Holes | Stay outside the two 70 mm square cutouts | 120 / 45 s | 4 |
| 04 Tidal gates | Wait for the gap on the left, then cross on the right | 120 / 38 s | 4 |

The rendered 600 mm square floor and its colliders use the same tile layout. The holes have no floor. In the fourth course, two 64 g gates slide on rails attached to the deck. They move in opposite directions with target travel ±60 mm and period 4.8 s. Each motor can apply up to 0.23 N. A ball blocking a gate can delay it. Replay uses the measured gate travel.

Visit each ring in sequence, within 26 mm of center and touching the floor. After the last ring, stay within 27 mm of the finish, touching the floor and below 45 mm/s for 0.6 s.

### Four challenges

Start at (115, −85) mm. A stop requires distance below 15 mm, speed below 25 mm/s and continuous contact.

| Challenge | Goal | Limit | Completion |
|---|---|---:|---|
| Center Sprint | Origin | 60 s | Hold 0.8 s, par 16 s |
| Precision Stop | (−100, 100) mm | 75 s | Hold 0.8 s, par 24 s |
| Wave Survival | Within 180 mm | 30 s | Stay inside throughout the swell |
| Energy-Efficient Control | (−70, 65) mm | 45 s | Hold 1.2 s while minimizing work |

Wave Survival drives the base with heave `9sin(1.1t) mm`, Roll `0.035sin(0.8t) rad` and Pitch `0.028sin(0.65t) rad`. You control the deck yourself. Try Engineering to see automatic compensation.

### Score and medals

- Mazes and the first two stop challenges start from 1,000 points. Subtract seven points for each second over par and three per counted impact. The first 0.4 s are ignored. Counted impacts are at least 0.16 s apart.
- Wave Survival uses `1000 − 2200 × RMS`, with RMS distance to center in meters.
- Energy-Efficient Control uses `20000/(20 + W)`. From touchdown to completion, integrate the absolute value of force times velocity for each leg. Sum these values in joules to obtain W. At 20 J the score is 500. This measures mechanical work and excludes electrical losses.
- Successful scores are rounded and limited to 100 through 1,000. Gold begins at 850 and silver at 650. Other successes earn bronze. A failed attempt scores zero.

Loss, a local center height below 5 mm, automatic control, emergency stop, replay or reset can end a manual attempt. Traces record one point every 16 physics steps, up to 2,200 points. A higher successful score updates `stewart-v2-best` in this browser. Save the result card as a PNG.

See `lib/mazes.ts`, `lib/sliding-gate.ts`, `lib/play-session.ts` and `lib/score-card.ts`.

## 23 Reading measurements and experiments

### Measured length, target and command

Select a leg and change Pitch. Compare the orange target with the light blue servo command and the green measurement. The gap between orange and blue reflects travel and motion limits. The gap between blue and green depends on deck motion and load.

Full dynamics measures between joint endpoints on the sleeve and piston. Kinematics derives length from deck and base poses using IK. Adjacent physics samples give speed and acceleration by finite differences. The attitude panel reports rates of change of Euler angles.

### Electrical and thermal estimates

| Reading | Calculation |
|---|---|
| Drive current | Absolute thrust divided by 150, in A |
| Mechanical power | Absolute value of axial force times leg speed, in W |
| Mechanical work | Integral of power for the six legs over time, in J |
| Temperature | Starts at 24 °C with `dT/dt = 0.018I² − 0.008(T − 24)` |

Use these estimates to compare simulated motion. Actual electrical consumption and temperature depend on the motor, drive, regeneration and cooling system.

### Support force in kinematics

FK prescribes position and orientation. The estimated support follows `Jᵀf = [F, M]`. It includes the center of mass offset, angular acceleration, inertia, gravity, continuous disturbance and the moving test specimen. A single external impulse becomes an equivalent force or torque over eight physics steps, visible in a 30 Hz sample. This estimate omits ball reaction forces and the motion of the legs themselves. A limited or failed drive may supply less force than the prescribed motion requires.

For a static check, add 8 kg at X=60 mm to the bare 24 kg deck at 9.81 m/s². The vertical components of the six forces sum to about 313.92 N. Their moment about Y at deck origin is about −4.71 N·m. Full dynamics gives different readings because the legs also have mass.

### Signals, recordings and storage

- The scope keeps 900 live samples at 30 Hz. Export the selected signal from the graph or the full 43-column CSV described in Chapter 9 from the experiment files panel.
- A state recording holds up to 9,000 frames, about five minutes. Frames include deck, base, legs and objects, with joint positions, moving targets, course progress and measured gate travel when available. Some older recordings contain geometry alone.
- The JSON format remains `StewartLab` version 1. Import rebuilds the world and restores usable settings and a valid target. You can replay recorded states. The solver cache, unfinished scores, personal bests and audio preferences are outside this restoration.
- Use Director for a video to share with sound. Keep the experiment JSON if you need to measure which leg approached its limit first.

### Comparison and frequency sweep

An A/B or five-controller comparison uses independent simulations. Each trial releases a table tennis ball at (100, −65) mm, height 80 mm and speed components (25, 15) mm/s for up to 14 seconds. Geometry, gravity, physics mode, ball mass, damping, friction, rebound, payload offset and random seed are shared. Check completion before comparing errors or work if the ball falls off or the rig becomes unstable.

The Pitch sweep uses the smaller of 2° and the configured tilt limit. At frequency f it warms up for `max(4, 2/f)` seconds, then measures `max(1, ceil(4f))` full periods. Sine and cosine projections provide gain and phase. Results apply to the chosen amplitude and can change at saturation.

See `lib/kinematic-loads.ts`, `lib/signals.ts`, `lib/ball-reference.ts`, `lib/studies.ts` and `tests/support.ts`.

## 24 Pause, braking and reset

### What do you want to keep?

| Action | Result |
|---|---|
| Pause | Stop simulated time. Orbit the view, inspect data or advance a single step. |
| Emergency stop | End the script and automatic commands, cancel pending disturbances and hold current leg lengths. |
| Release brake | The manual platform waits for a new command. Application scenes restart from their initial state. |
| Clear objects | Remove objects, trails and tracking statistics. Keep deck and task settings. Tracking waits for another ball. |
| Reset all | Rebuild the rig, remove objects and faults, stop recording and replay. Keep the saved take until a new recording or import. |
| Retry | Restore fixed course settings and prepare the starting ball. |

Braking takes time. In full dynamics, the platform and ball can still move. Release the brake explicitly before resetting. The emergency stop in this application affects the simulation only.

### Status priority

Mechanical diagnostics update every 24 physics steps. When several conditions apply, they appear in this order.

1. EMERGENCY STOP indicates active braking.
2. ACTUATOR FAULT means at least one drive has failed. Its drive force and estimated current fall to zero. Kinematics holds the last commanded length. Full dynamics can lose support.
3. SATURATION indicates at least 98% of the configured force limit.
4. SINGULARITY indicates a normalized Jacobian condition estimate above 100.
5. LIMIT APPROACH means less than 8% stroke margin. Divide the distance to the nearer endpoint by the full stroke and multiply by 200%. Mid-stroke is 100%.
6. NOMINAL means that none of these checks has triggered.

The system pauses and brakes if the pose becomes non-finite, deck Z falls below 170 mm or absolute Roll or Pitch exceeds 0.65 rad. Inspect the load and command, release the brake and reset. Try again with a smaller amplitude or payload.

## 25 Troubleshooting

### Startup and display

| Symptom | What to try |
|---|---|
| No model after launch | Use a served URL and allow WebGL 2, WebAssembly and JavaScript. Check the loading message. Static preview offers clips if 3D is unavailable. |
| Missing dist/index.html | Extract the complete player package or build the source as shown in Chapter 12. |
| Port 4187 in use | Check the application and directory in the health response. For a different service, use the alternative port in Chapter 12. |
| Rendering interrupted | Wait for graphics recovery. Retry if prompted and save any accessible downloads before refreshing. |
| Hot phone or slow frames | Choose Auto or Eco. Turn off recording, depth of field or unnecessary overlays. A 240 Hz physics clock does not imply 240 displayed frames per second. |
| No search hits | Try a shorter keyword. The reader searches the current language edition. |

### Interaction and experiments

| Symptom | What to try |
|---|---|
| Dragging only moves the camera | In Studio drag the simulated world. In Play choose cast, ball control or drawing. Orbit moves the camera. |
| Disabled tool | Check braking, exploded view, replay, a scored run, encoding or loading. |
| No ball after enabling centering | The controller waits for a release. Tap on the deck or drag a ball from the tray. |
| Two balls split apart | Group control steers their average. Track the latest ball or select one. |
| The ball rolls after release | Counter-tilt sooner. Begin with a small height, low speed and higher friction. |
| Orbit slower than requested | Check the target speed and lap time. Tight turns, entry and acceleration can limit speed. |
| Leg command rejected | Check stroke, joint angle and combined tilt. Return home and try a small change inside the reachable range. |
| No target trace | Free drops have no target. Enable a task and wait for contact, or choose a take that recorded a target. |
| Missed a maze ring | Follow the sequence with the ball on the floor. Brake and dwell at the finish. |

### Audio and files

| Symptom | What to try |
|---|---|
| No sound | Use the audio switch. Check tab, site and device volume. Some sounds stop at rest, pause or brake. |
| Interrupted video or photos only | Stay in the foreground. Try a shorter duration and HD. The available encoder determines video and audio formats. PNG capture remains available. |
| Missing balls after JSON import | Open state replay. Import rebuilds the world without the complete history of solved contacts. |
| Scores absent on another device | Storage depends on browser and site origin. Save a PNG result card to keep a copy. |

## 26 Verification and reproducible cases

### Compare the scene and platform

![Wave compensation. Drag the sea, then compare the orange vessel trace with the mint residual tilt of the deck.](../public/docs/figures/marine-en.jpg)

V9 keeps the V8 physics and controllers. The following regression values use the default geometry, fixed inputs and fixed physics steps. Hand position, duration and previous actions affect an interactive run. Run `pnpm test` from the project root to repeat these cases.

| Case | Input | Simulated result |
|---|---|---|
| Flight | Bank 80%, pitch 65%, then reverse both, 3.5 s each | Right bank, aircraft / deck +8.18° / +8.09°. Left −6.12° / −6.11°. |
| Racing | Turn 80% right with 85% throttle for 3.5 s, then 80% left with 85% braking for 6 s | Speed 31.38 to 10.18 m/s. Peak deck roll in the second interval 4.13°. |
| Marine | Direction 45% and wave height 75%, run through 11 s | Vessel / deck tilt RMS 3.373° / 0.348°. Peak heave 16.18 mm and leg excursion 45.63 mm. |
| Seismic | Excite along the rail at 80% for 9 s | Peak relative travel 13.536 mm. At 90× visual scale the roof moves 1.218 scene meters. |
| Specimen sweep | Compare 0.512 and 1.02 Hz, then raise damping | Displacement ratio rises from 1.33 to 5.49 and falls to 2.83 with more damping. |

The flight deck follows the bank. Marine compensation aims to keep the platform level while the vessel tilts. The earthquake values in the table describe the slider. For the separate nine-story observer in Stress, run `node --import tsx --test tests/structural-response.ts` to check force balance, elastic energy, static limits, free decay, time step convergence and playback.

In `tests/payload.ts`, the deck stays at home while a 40 mm steel sphere drops on a designated surface of each of the 13 assemblies. In this run, the first contact point was within 0.21 mm of the predicted surface height in every case. This compares the solver against its own collision geometry at those locations and drop heights. Physical accuracy requires independent calibration.

### Change the inertia

In `tests/rolling.ts` a steel ball starts at (75, 0) mm, height 45 mm. The circle radius is 58 mm with 103 mm/s requested and 69.6 mm/s applied. Measure RMS distance from ball center to reference from second seven to second twelve.

| Gravity | PID | LQR |
|---|---:|---:|
| 9.81 m/s² | 2.93 mm | 1.92 mm |
| 3.71 m/s² | 7.34 mm | 3.95 mm |

These cases exercise trajectory, gravity and material response together. Relative performance can change with speed, controller settings or noise.

### Browser acceptance

Build as in Chapter 12. Select Playwright and your browser as shown in `visual-qa/README.md`. Run the following from the project root. Each run writes a separate results directory.

```powershell
node visual-qa/run.cjs --list
node visual-qa/run.cjs --v8
node visual-qa/run.cjs --full
node visual-qa/run.cjs --performance
node visual-qa/run.cjs --engines
node visual-qa/run.cjs --soak
```

`--v8` covers the basic workflows and V8 interactions. `--full` increases coverage across sizes, languages and scenes. Use `--performance` to measure loading and continuous input. Use `--engines` to check additional browser engines. The `--soak` run applies continuous input to each scene for three minutes. Open `index.html` in the result directory. Follow failures to screenshots, data and logs. Repeat the same conditions after a change.

Interface motion has its own checks. Build for the root path, then run `pnpm test:interface`. It covers the changing toolbar, rapid clicks, reduced motion, keyboard focus, phone gestures and whether the simulation keeps running during an animation.

For launch and photo checks, run `node visual-qa/run.cjs --full --steps=surface-ready,photo-index,print-stage,print-worlds`. Inspect the first frame on each 3D surface, scan the contact sheets for repeated or incorrectly sized previews and compare still captures to a high-density reference.

Inspect entry, interaction, completion, braking and recovery. Watch continuous animation and rotate the viewport. Touch emulation on a computer cannot measure phone temperature, tactile feedback, speakers or sustained battery use.

## 27 Keeping the manual in sync

### Sources and outputs

| Purpose | Files |
|---|---|
| Traditional Chinese and English | `docs/system-manual.md` and `docs/system-manual.en.md` |
| Revision and date | `docs/manual-meta.json` |
| Illustrations | `public/docs/figures/` |
| HTML reader | `public/docs/index.html` and `public/docs/english.html` |
| Downloads | `stewart-playground-manual` and `stewart-playground-manual.en` under `public/docs/`, both as PDF and Markdown |
| Experiments | `scripts/build-verification.mjs` reads the results in chapter 26 and builds `public/verification.html` and `public/verification.en.html` |
| Asset credits | Select the stage or any scene in the reader. Source files are `public/stage/credits.txt` and `public/worlds/SCENE/credits.txt`. Replace SCENE with the identifier in chapter 3. |
| Sync manifest | `public/docs/manual-manifest.json` |

Both manuscripts use matching chapter numbers. When updating an interaction, parameter or limit, check both manuscripts and their reader links. Direct edits to generated HTML disappear on the next build.

### Generation

Building documentation requires Python 3.10 or later, ReportLab and TrueType fonts covering English and Traditional Chinese. Windows uses Microsoft JhengHei by default. If Python is outside the executable search path, set its location in the current PowerShell session. Use one of the two build commands below, with explicit font paths on other systems.

```powershell
$env:STEWART_DOCS_PYTHON = 'C:/path/to/python.exe'
pnpm docs:build
pnpm docs:build --font '/path/to/regular.ttf' --bold-font '/path/to/bold.ttf'
```

A browser is sufficient to read the PDF, open the HTML manual or use the hosted application. See Chapter 12 for local startup.

### Review after changes

1. Update both manuscripts, the revision and date, and any affected images.
2. Run `pnpm docs:build`. Review the covers, tables of contents, page breaks, captions, mathematics, links and downloads in each language.
3. Run `pnpm docs:check`. Follow Chapters 12 and 26 for the build and acceptance workflow. Keep the code, sources and downloads together.

`pnpm build` checks the manifest and reports changed tracked files, including code, documents, images and generated output. File hashes can identify stale output. Review the interface and text together to verify their meaning.

## 28 Release notes and glossary

### Manual 5.0.0 · 2026-12-22

- A redesigned interface. One application bar replaces two, the scene title floats over the picture and the 3D windows gain space.
- The platform toolbar changes with measurement, view and capture work, with M, V and C as shortcuts.
- The scene library leads with a large picture that carries into the scene you open. Engineering dials show their value while you drag and gear down with Shift.
- Physics, kinematics, controllers and file formats are unchanged. Existing experiment JSON files and links still work.

### Manual 4.0.0 · 2026-12-18

- Three lighting environments, quality controls and close inspection of the mechanism. Thirteen worlds with different camera views, split comparison and a floating rig window.
- Five balls, drag and drop, a moving gate course, slow replay and score cards. Engineering adds resizable panels, two measurement cursors and comparison of five controllers.
- Deck contact comes from collision data. Rolling prediction follows body inertia and gravity. The scope adds servo commands, ball targets and tracking errors.
- Director supports camera editing, depth of field and three output ratios. The manual includes search, matching phone and desktop views, and HTML and PDF editions in both languages.

### Earlier releases

| Revision | Date | Change |
|---|---|---|
| 3.5.2 | 2026-12-16 | Thirteen animated previews, synchronized plots, gesture examples and mobile guidance |
| 3.5.1 | 2026-12-16 | Light and dark sets, bilingual navigation, four-second marine reduction and exploded view framing |
| 3.5.0 | 2026-11-27 | Direct scene gestures, two-finger input, precision controls and anti-rotation mounts for all six actuators |
| 3.4.0 | 2026-11-24 | Three workspaces in one site, integrated references and bounded portrait views |
| 3.3.0 | 2026-11-24 | Mobile cockpit, fixed instruments, touch handling and long-press protection |
| 3.2.0 | 2026-11-24 | All thirteen scenes accessible, custom instruments and synthesized stereo sound |
| 3.1.0 | 2026-11-23 | Flight, racing, marine and earthquake scenes with direct links and paired capture |
| 3.0.0 | 2026-11-23 | Studio and lab, six telescoping assemblies, 18 joints, gesture pad and Vite build |

### Glossary

| Term | Meaning here |
|---|---|
| 6 DOF | Three translations and three rotations |
| IK | Inverse kinematics converts a pose into six leg lengths |
| FK | Forward kinematics finds a nearby feasible pose from leg lengths |
| Feedback | Use a measurement and the reference error to adjust motion |
| Feedforward | Use known reference motion to anticipate a control input |
| RMS | Square root of the mean square, in the original units |
| Jerk | Rate of change of acceleration |
| Curvature | How quickly a path turns with distance |
| WebGL and WASM | Browser graphics and WebAssembly computation |
| Dynamics and kinematics | Dynamics applies forces. Kinematics prescribes motion. |
| Local storage | Data in this browser for this site origin |
| State replay and video | Replay renders recorded simulation data. A video contains encoded media. |
