import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DragSpeed, Release } from "../app/direct-motion";
import { worldIds } from "../lib/worlds/types";

test("A pause before lifting is not a flick, even without a final move event", () => {
  const v = new DragSpeed();
  assert.equal(v.add(0, 0), 0);
  assert.equal(v.add(25, 22), 880);
  assert.equal(v.add(36, 36), 1000);
  assert.equal(v.add(151, 36), 0);
  assert.equal(v.add(165, 22), -1000);
  assert.equal(v.add(175, -1000), -2500);
});

test("Re-grabbing a moving sheet cancels the stale dismissal and tracks without lag", (t) => {
  const frames = new Map<number, FrameRequestCallback>();
  let reduced = false,
    order = 0;
  const mock: Record<string, unknown> = {
    requestAnimationFrame: (f: FrameRequestCallback) => {
      frames.set(++order, f);
      return order;
    },
    cancelAnimationFrame: (id: number) => {
      frames.delete(id);
    },
    matchMedia: () => ({ matches: reduced }),
  };
  for (const [key, value] of Object.entries(mock)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const tick = (t: number) => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((fn) => fn(performance.now() + t));
  };
  let moved = 0,
    dismissed = 0,
    normal = 0;
  const s = new Release((value) => {
    moved = value;
  });
  s.set(66);
  assert.equal(moved, 66);
  s.to(700, 740, () => dismissed++);
  tick(20);
  assert(moved > 66 && moved < 700);
  const captured = moved;
  s.stop();
  tick(490);
  assert.equal(dismissed, 0);
  assert.equal(moved, captured);
  s.set(22);
  s.to(0, -260, () => normal++);
  for (const ms of [10, 28, 45, 88, 200, 340]) {
    const prev = moved;
    tick(ms);
    assert(moved >= 0 && moved <= prev);
  }
  assert.equal(moved, 0);
  assert.equal(normal, 1);
  assert.equal(dismissed, 0);
  s.set(188);
  s.to(-40, -750, () => normal++);
  tick(20);
  s.to(320, 800, () => normal++);
  tick(340);
  assert.equal(normal, 2);
  assert.equal(moved, 320);
  reduced = true;
  s.to(700, 0, () => dismissed++);
  assert.equal(dismissed, 1);
  assert.equal(moved, 700);
  assert.equal(frames.size, 0);
});

test("Every catalog item ships a poster, a real clip and one measurement per frame", () => {
  for (const id of worldIds) {
    const file = (ext: string) =>
      readFileSync(new URL("../public/worlds/previews/" + id + ext, import.meta.url));
    const { samples, fps } = JSON.parse(file(".json").toString());
    assert.equal(fps, 30, id);
    assert.equal(samples.length, fps * 4.8, id);
    assert(samples.every(Number.isFinite), id);
    assert(new Set(samples).size > 1, id);
    const movie = file(".mp4");
    assert.equal(movie.subarray(4, 8).toString(), "ftyp", id);
    assert(movie.includes("avc1") && movie.includes("moov") && movie.includes("mdat"), id);
    // Our constant-frame-rate writer uses a single AVC visual sample entry.
    // Check the encoded dimensions and sample count independently of CSS.
    const stsd = movie.indexOf("stsd");
    const avc = movie.indexOf("avc1", stsd);
    const stsz = movie.indexOf("stsz");
    assert(stsd > 0 && avc > stsd && stsz > avc, id);
    assert.equal(movie.readUInt16BE(avc + 28), 1056, id);
    assert.equal(movie.readUInt16BE(avc + 30), 528, id);
    assert.equal(movie.readUInt32BE(stsz + 12), samples.length, id);
    assert(!movie.includes("soun"), id);
    assert.equal(file(".poster.webp").subarray(8, 12).toString(), "WEBP", id);
  }
});

test("Every launcher, camera, tour, specimen and maze has its own correctly framed WebP", () => {
  const photos = new Map<string, string>();
  const group = (dir: string, names: readonly string[], w: number, h: number) => {
    for (const name of names) {
      const file = dir + "/" + name + ".webp";
      const data = readFileSync(new URL("../public/stage/" + file, import.meta.url));
      assert.equal(data.subarray(0, 4).toString(), "RIFF", file);
      assert.equal(data.readUInt32LE(4), data.length - 8, file);
      assert.equal(data.subarray(8, 16).toString(), "WEBPVP8X", file);
      assert.equal(data.readUIntLE(24, 3) + 1, w, file);
      assert.equal(data.readUIntLE(27, 3) + 1, h, file);
      assert(data.length > 750, file + " too small");
      const key = data.toString("base64");
      assert(!photos.has(key), file + " repeats " + photos.get(key));
      photos.set(key, file);
    }
  };
  group("specimens", ["ball", "rubber", "steel", "glass", "wood"], 216, 216);
  group("courses", ["switchback", "slalom", "islands", "tide"], 300, 300);
  group("takes", ["orbit", "reveal", "still", "follow", "crane", "bearing"], 340, 213);
  group("cameras", ["engineering", "free", "maze", "challenge", "path", "film"], 583, 369);
  group(
    "cameras",
    [
      "orbit",
      "top",
      "front",
      "side",
      "actuator",
      "cinematic",
      "iso",
      "board",
      "ball",
      ...worldIds.map((id) => "payload-" + id),
    ],
    342,
    216,
  );
  assert.equal(photos.size, 43);
});
