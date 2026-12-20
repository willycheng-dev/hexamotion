import test from "node:test";
import assert from "node:assert/strict";
import { Simulation, type Profile } from "../lib/simulation";
import { HOME, DEG, ik, type Pose } from "../lib/kinematics";

test("Hand targets reach the servos during a drag while typed commands keep their profiles", async () => {
  const sim = await Simulation.create();
  sim.recent.enabled = true;
  try {
    for (const profile of ["Linear", "Trapezoid", "Step", "S-Curve", "Minimum Jerk"] as Profile[]) {
      sim.initialize();
      sim.profile = profile;
      for (let j = 0; j < 48; j++) sim.tick();
      const peak = (stream: boolean) => {
        let far = 0;
        for (let j = 1; j <= 60; j++) {
          const pose = [...HOME] as Pose;
          pose[4] = (j / 60) * DEG * 5;
          assert(stream ? sim.followHand(pose) : sim.setPose(pose));
          for (let i = 0; i < 4; i++) {
            sim.tick();
            for (const a of sim.actuators) {
              assert(a.command >= sim.geometry.minLength && a.command <= sim.geometry.maxLength);
              assert(Math.abs(a.commandVelocity) <= sim.geometry.maxVelocity + 0.0001);
            }
            far = Math.max(far, Math.abs(sim.pose[4] / DEG));
          }
        }
        return far;
      };
      const discrete = peak(false);
      sim.initialize();
      sim.profile = profile;
      const held = peak(true);
      console.log(profile, { discrete, held });
      if (profile === "Minimum Jerk" || profile === "S-Curve") assert(held > discrete + 2);
      assert(held > 3 && held < 5.1);
      for (let j = 0; j < 180; j++) sim.tick();
      assert(Math.abs(sim.pose[4] / DEG - 5) < 0.15);
    }
    sim.initialize();
    const length = ik(HOME, sim.geometry)[3];
    for (let j = 0; j < 50; j++) {
      assert(sim.setActuator(3, length + j * 0.00025, true));
      for (let i = 0; i < 4; i++) sim.tick();
    }
    assert(sim.actuators[3].length - length > 0.007);
    sim.stop();
    assert(!sim.followHand(HOME));
    assert(!sim.setActuator(3, length, true));
    sim.release();
    assert(sim.replay(true));
    assert(!sim.followHand(HOME));
  } finally {
    sim.dispose();
  }
});

import { strokeBand } from "../lib/leg-stroke";
test("Single-leg ruler keeps all five other targets, including near FK and command boundaries", async () => {
  const s = await Simulation.create();
  let error = 0,
    points = 0;
  try {
    const poses: Pose[] = [
      HOME,
      [0.04, -0.02, 0.5, DEG * 4, -DEG * 6, 0.02],
      [-0.02, 0.018, 0.53, -DEG * 5, DEG * 2, -0.085],
      [0, 0, 0.52, 0, 0, 0.29],
    ];
    for (const pose of poses) {
      for (let i = 0; i < 6; i++) {
        assert(s.setPose(pose));
        const start = ik(s.target, s.geometry, s.basePose);
        const { low, high } = strokeBand(s.target, i, s.geometry, s.basePose);
        assert(
          low < high && low >= s.geometry.minLength * 1000 && high <= s.geometry.maxLength * 1000,
        );
        for (let j = 0; j <= 40; j++) {
          assert(s.setPose(pose));
          const length = (low + ((high - low) * j) / 40) / 1000;
          assert(s.setActuator(i, length, true), JSON.stringify({ pose, i, low, high, length }));
          const end = ik(s.target, s.geometry, s.basePose);
          for (let k = 0; k < 6; k++)
            error = Math.max(error, Math.abs(end[k] - (i === k ? length : start[k])));
          points++;
        }
        assert(s.setPose(pose));
        for (const invalid of [
          s.geometry.minLength - 0.0005,
          s.geometry.maxLength + 0.0005,
          (low - 0.3) / 1000,
          (high + 0.3) / 1000,
        ]) {
          assert(!s.setActuator(i, invalid), JSON.stringify({ pose, i, invalid, low, high }));
          assert.deepEqual(s.target, pose);
        }
      }
    }
    console.log({ points, errorMM: error * 1000 });
    assert(error < 1e-6);
  } finally {
    s.dispose();
  }
});
