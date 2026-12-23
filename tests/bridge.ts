import assert from "node:assert/strict";
import test from "node:test";
import { registerLabTools } from "../lib/webmcp";
import { Simulation } from "../lib/simulation";
import { PlaySession, CHALLENGES } from "../lib/play-session";
import { MAZES } from "../lib/mazes";

type Tool = {
  name: string;
  execute(args?: unknown): unknown;
  annotations: { readOnlyHint: boolean };
};
async function exercise(
  run: (scope: {
    commands: Map<string, Tool>;
    sim: Simulation;
    play: PlaySession;
    screen: { panel: string; editing: boolean; routes: string[]; renders: number };
    call: (id: string, args?: unknown) => unknown;
    dispose: () => void;
  }) => void,
) {
  const sim = await Simulation.create();
  const play = new PlaySession(sim);
  const screen = { panel: "free", editing: false, routes: [] as string[], renders: 0 };
  const commands = new Map<string, Tool>();
  const prior = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      modelContext: {
        registerTool(tool: Tool, { signal }: { signal: AbortSignal }) {
          assert(!commands.has(tool.name));
          commands.set(tool.name, tool);
          signal.addEventListener("abort", () => commands.delete(tool.name));
        },
      },
    },
  });
  const dispose = registerLabTools(sim, () => screen.renders++, play, {
    panel: () => screen.panel,
    overlay: () => screen.editing,
    started: (panel, id) => {
      screen.panel = panel;
      screen.routes.push(panel + "/" + id);
    },
  });
  try {
    assert.equal(commands.size, 7);
    run({
      sim,
      play,
      screen,
      commands,
      dispose,
      call: (id, args = {}) => {
        const tool = commands.get(id);
        assert(tool, "Unknown tool: " + id);
        return tool.execute(args);
      },
    });
  } finally {
    dispose();
    if (prior) Object.defineProperty(globalThis, "document", prior);
    else Reflect.deleteProperty(globalThis, "document");
    sim.dispose();
  }
}

test("Host can read and drive pose, centre, circle and drawn curve without spawning or sharing mutable state", async () => {
  await exercise(({ commands, sim, call, screen, dispose }) => {
    const state = commands.get("read_stewart_state")!;
    assert(state.annotations.readOnlyHint);
    const copy = state.execute() as {
      actuators: { length: number }[];
      pose: number[];
      version: string;
    };
    assert.equal(copy.version, "5.0");
    copy.actuators[0].length = 900;
    copy.pose[2] = 900;
    assert(sim.actuators[0].length < 1 && sim.pose[2] < 1);
    for (const pose of [undefined, [0, 0, 0], [0, 0, Infinity, 0, 0, 0]]) {
      assert.throws(() => call("set_stewart_pose", { pose }), /finite/);
    }
    assert.throws(() => call("set_ball_circle", { enabled: true, radius: 0.9 }), /range/);
    assert.throws(() => call("set_ball_circle", { enabled: true, direction: 0 }), /range/);
    for (const p of [{ speed: 3 }, { points: [1, 2, 3, 4] }, { preset: "missing" }]) {
      assert.throws(() => call("set_stewart_drawn_path", { enabled: true, ...p }), /Invalid/);
    }
    assert.equal(screen.renders, 0);
    const pose = [0.018, 0, 0.48, 0, 0.02, 0];
    call("set_stewart_pose", { pose });
    assert.deepEqual(sim.target, pose);
    for (let i = 0; i < 360; i++) sim.tick();
    assert(Math.abs(sim.pose[0] - pose[0]) < 0.001);
    call("start_ball_centering");
    assert.equal(sim.activeTask, "center");
    call("set_ball_circle", { enabled: true, radius: 0.07, speed: 0.055, direction: -1 });
    assert.equal(sim.activeTask, "circle");
    assert.equal(sim.circleDirection, -1);
    call("set_stewart_drawn_path", { enabled: true, preset: "flower", speed: 0.078 });
    const points = structuredClone(sim.pathPoints);
    assert.equal(sim.activeTask, "path");
    call("set_stewart_drawn_path", { enabled: false });
    assert.deepEqual(sim.pathPoints, points);
    assert.equal(sim.objects.length, 0);
    assert.equal(sim.auto, false);
    assert.equal(screen.renders, 5);
    dispose();
    assert.equal(commands.size, 0);
    assert.throws(() => state.execute(), /no longer active/);
  });
});

test("Host starts all eight matching boards and drives physical tilt, without changing games on bad input", async () => {
  await exercise(({ sim, play, call, screen }) => {
    const start = "start_stewart_game",
      control = "set_stewart_joystick";
    assert.throws(() => call(control, { x: 0, y: 0 }), /game/);
    for (const [kind, choices] of [
      ["maze", MAZES],
      ["challenge", CHALLENGES],
    ] as const) {
      for (const { id } of choices) {
        call(start, { kind, id });
        assert(play.active);
        assert.equal(sim.objects.length, 1);
        assert.equal(play.run?.key, id);
        assert.equal(sim.maze?.id, kind === "maze" ? id : undefined);
        assert.equal(screen.routes.at(-1), kind + "/" + id);
        assert.throws(
          () => call(start, { kind: kind === "maze" ? "challenge" : "maze", id }),
          /Unknown/,
        );
        assert.equal(play.run?.key, id);
        assert.throws(() => call("start_ball_centering"), /game/);
        assert.throws(() => call(control, { x: 1.05, y: 0 }), /XY/);
        assert.deepEqual(call(control, { x: 0.4, y: -0.25 }), { x: 0.4, y: -0.25 });
        for (let i = 0; i < 80; i++) {
          sim.tick();
          play.tick();
        }
        assert(sim.pose[3] > 0.002 && sim.pose[4] > 0.002);
        assert.equal(play.run?.phase, "running");
        call(control, { x: 0, y: 0 });
        assert.deepEqual(play.joystick, { x: 0, y: 0 });
        sim.paused = true;
        assert.throws(() => call(control, { x: 0.2, y: 0.1 }), /Resume/);
        sim.paused = false;
      }
    }
    assert.equal(screen.routes.length, 8);
  });
});

test("The host cannot replace recordings or bypass E-stop, an open edit or replay", async () => {
  await exercise(({ sim, screen, call }) => {
    const start = () => call("start_stewart_game", { kind: "challenge", id: "energy" });
    const blocked = (pattern: RegExp) => {
      assert.throws(start, pattern);
      assert.throws(() => call("start_ball_centering"), pattern);
      assert.throws(() => call("set_stewart_joystick", { x: 0, y: 0 }), pattern);
      assert.doesNotThrow(() => call("read_stewart_state"));
    };
    screen.editing = true;
    blocked(/edit/);
    screen.editing = false;
    sim.startRecord();
    for (let i = 0; i < 64; i++) sim.tick();
    assert.throws(start, /recording/);
    assert(sim.recording);
    sim.recording = false;
    assert(sim.replay());
    blocked(/replay/);
    assert(sim.replaying);
    sim.stop();
    blocked(/emergency stop/);
    assert(sim.estop);
    assert.equal(screen.renders, 0);
    sim.release();
    start();
    assert.equal(screen.renders, 1);
  });
});
