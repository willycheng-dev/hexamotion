import assert from "node:assert/strict";
import { prepareShotLights } from "../lib/worlds/scene-lighting";
import { Group, PerspectiveCamera, PointLight, SpotLight, Scene, Vector3 } from "three";
import { CameraTransition, jointRoute } from "../lib/worlds/camera-transition";
import { frame } from "../lib/worlds/shot";
import { worldIds, type WorldView } from "../lib/worlds/types";
import { springTravel, followWindow, movingWindow } from "../lib/moving-window";

let orbits = 0,
  events = 0;
for (const id of worldIds) {
  for (let a = 0; a < 8; a++)
    for (let b = 0; b < 8; b++) {
      if (jointRoute(id, a, b)) {
        assert.notEqual(a, b);
        assert.equal(Math.floor(a / 4), Math.floor(b / 4));
        orbits++;
      }
    }
}
assert.equal(orbits, 20); // five routes, both directions, two equal effect indices
// A lamp inside a hidden cabin does not contribute light. Its shader slot
// remains available across every camera flip and repeated preparations.
const cabin = new Group(),
  deck = new Scene(),
  bulb = new PointLight(0xffffff, 9),
  spot = new SpotLight(0x01bcff, 4);
const wing = new Group();
cabin.add(bulb, wing);
wing.add(spot);
deck.add(cabin);
for (let i = 0; i < 16; i++) {
  cabin.visible = i % 2 === 0;
  wing.visible = i % 4 === 0;
  prepareShotLights(deck);
  const values: number[] = [];
  deck.traverseVisible((o) => {
    if (o instanceof PointLight || o instanceof SpotLight) values.push(o.intensity);
  });
  assert.equal(values.length, 2);
  assert.equal(
    values.reduce((a, b) => a + b, 0),
    (cabin.visible ? 9 : 0) + (wing.visible && cabin.visible ? 4 : 0),
  );
  assert.equal(deck.children.length, 3);
}
const camera = new PerspectiveCamera();
const optics = { focus: 0 };
const world: WorldView = { scene: new Scene(), camera, optics, update: () => {} };
let alpha = 0,
  copies = 0;
const hold = {
  freeze: () => {
    alpha = 1;
    copies++;
    return true;
  },
  dissolve: (amount: number) => {
    alpha = amount;
  },
};
for (const ratio of [0.35, 0.72, 1, 1.4, 1.8, 2.7]) {
  const pivot = new Vector3(0, 1.2, 0);
  optics.focus = frame(camera, ratio, [5, 5, -19], [0, 1.2, 0], 37, 1.55, 0.11);
  const a = camera.position.clone(),
    p0 = camera.projectionMatrix.clone();
  const motion = new CameraTransition("flight", world, 0, 3, hold);
  assert.equal(motion.kind, "orbit");
  optics.focus = frame(camera, ratio, [-18, 9, 2], [0, 1.2, 0], 44, 1.38, -0.05);
  const b = camera.position.clone(),
    q = camera.quaternion.clone();
  const p1 = camera.projectionMatrix.clone(),
    p2 = camera.projectionMatrixInverse.clone();
  const distance = optics.focus;
  let last = a.clone();
  for (let i = 0; i <= 240; i++) {
    const active = motion.expose(
      world,
      hold,
      () => {
        events++;
        if (i === 0) {
          assert(a.distanceTo(camera.position) < 1e-10);
          assert(Math.abs(camera.projectionMatrix.elements[9] - p0.elements[9]) < 1e-10);
        }
        const focus = camera
          .getWorldDirection(new Vector3())
          .multiplyScalar(optics.focus)
          .add(camera.position);
        assert(focus.distanceTo(pivot) < 1e-8);
        assert(optics.focus >= Math.min(b.distanceTo(pivot), a.distanceTo(pivot)) * 0.999999);
        assert(last.distanceTo(camera.position) / optics.focus < 0.06);
        last.copy(camera.position);
        const e = camera.projectionMatrix.elements;
        assert(Math.abs(e[5] / e[0] - ratio) < 1e-10);
      },
      (i * 1000) / 240,
    );
    assert(b.equals(camera.position) && q.equals(camera.quaternion));
    assert(p1.equals(camera.projectionMatrix) && p2.equals(camera.projectionMatrixInverse));
    assert.equal(optics.focus, distance);
    if (i === 240) assert(!active);
  }
  const jump = new CameraTransition("marine", world, 0, 1, hold);
  assert.equal(jump.kind, "dissolve");
  let amount = 1;
  for (let i = 0; i < 20; i++) {
    jump.expose(world, hold, () => events++, i * 18);
    assert(alpha <= amount && alpha >= 0);
    amount = alpha;
    assert(p1.equals(camera.projectionMatrix) && p2.equals(camera.projectionMatrixInverse));
  }
  assert.equal(alpha, 0);
  const broken = new CameraTransition("driving", world, 0, 3, hold, false, true);
  assert.equal(broken.kind, "dissolve");
  assert.throws(() =>
    broken.expose(
      world,
      hold,
      () => {
        throw new Error("interrupted");
      },
      0,
    ),
  );
  assert(
    b.equals(camera.position) &&
      p1.equals(camera.projectionMatrix) &&
      p2.equals(camera.projectionMatrixInverse),
  );
}
assert.equal(copies, 12);
const host = {} as HTMLElement;
const gate = { width: 640, height: 360, offset: 0, bufferWidth: 640, bufferHeight: 360 };
const old = followWindow(host, gate);
const next = { ...gate, offset: 10 };
const close = followWindow(host, next);
old();
assert.strictEqual(movingWindow(host), next);
close();
assert.equal(movingWindow(host), undefined);
let value = 0;
for (let i = -10; i < 1010; i++) {
  const t = springTravel(i / 1000);
  assert(t >= value && t <= 1);
  value = t;
}
assert.equal(value, 1);
console.log(
  orbits,
  "direct exterior routes;",
  events,
  "camera samples with exact pose restoration",
);
