import { onTape } from "./measure-feed";
import * as T from "three";
import { raceLapLength } from "./race-course";
import { box, group, mesh, mat, instrumentTexture } from "./experience-art";
import type { WorldFrame } from "./types";

/** Rear camera occupies the same housing as the original car mesh. Its UVs
 * are mirror-flipped. Both feed and telemetry are frozen on simulation pause. */
export function raceSensor(scene: T.Scene, body: T.Group) {
  const interior = group(body);
  const mirror = new T.PerspectiveCamera(18, 3.8, 0.06, 390);
  const target = new T.WebGLRenderTarget(480, 128);
  target.texture.name = "HX-06 · live rear camera";
  const panel = group(interior, -0.01, 1.081, -0.266);
  panel.rotation.y = -0.12;
  const dark = mat(0x101217, 0.28, 0.46);
  box(panel, dark, [0.238, 0.067, 0.021], [0, 0, -0.007], 0.009);
  const path = new T.Shape();
  const w = 0.111,
    h = 0.027,
    k = 0.01;
  path.moveTo(-w + k, h);
  path.lineTo(w - k, h);
  path.quadraticCurveTo(w, h, w, h - k);
  path.lineTo(w, -h + k);
  path.quadraticCurveTo(w, -h, w - k, -h);
  path.lineTo(-w + k, -h);
  path.quadraticCurveTo(-w, -h, -w, -h + k);
  path.lineTo(-w, h - k);
  path.quadraticCurveTo(-w, h, -w + k, h);
  const strip = new T.ShapeGeometry(path, 9),
    uv = strip.attributes.uv,
    pos = strip.attributes.position;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, 0.5 - (0.5 * pos.getX(i)) / w, 0.5 + (0.5 * pos.getY(i)) / h);
  const reflect = mesh(
    panel,
    strip,
    new T.MeshBasicMaterial({ map: target.texture, color: 0xd6e8f6 }),
    0,
    0,
    0.004,
  );
  reflect.castShadow = false;
  const cluster = group(interior, -0.346, 0.866, -0.447);
  cluster.rotation.x = -0.307;
  box(cluster, dark, [0.266, 0.09, 0.023], [0, 0, 0], 0.011);
  const info = instrumentTexture(768, 240);
  mesh(
    cluster,
    new T.PlaneGeometry(0.249, 0.074),
    new T.MeshBasicMaterial({ map: info, color: new T.Color(1.8, 1.8, 1.8) }),
    0,
    0,
    0.012,
  );
  const ctx = info.ink;
  const focus = new T.Vector3();
  const eye = new T.Vector3();
  let refreshed = -1,
    last = -1,
    variant = -1;
  return {
    update(f: WorldFrame, active: boolean, light: number) {
      if (active !== interior.visible || variant !== light) last = -1;
      variant = light;
      interior.visible = active;
      if (!active) return;
      if (onTape(f) || Math.abs(f.t - refreshed) > 0.03) {
        if (onTape(f)) last = -1;
        refreshed = f.t;
        const kmh = f.speed * 3.6;
        const g = Math.min(5, 1 + Math.floor(kmh / 36));
        ctx.fillStyle = "#04090c";
        ctx.fillRect(0, 0, 768, 240);
        ctx.textAlign = "center";
        ctx.fillStyle = "#a7c4ce";
        ctx.font = "600 34px Arial";
        ctx.fillText("GEAR", 82, 212);
        ctx.fillText("KM/H", 384, 221);
        ctx.fillStyle = "#ffcb39";
        ctx.font = "bold 108px Consolas";
        ctx.fillText(g + "", 82, 155);
        ctx.fillStyle = "#f9fbff";
        ctx.font = "bold 143px Consolas";
        ctx.fillText(Math.round(kmh) + "", 384, 166);
        ctx.fillStyle = "#76e1fd";
        ctx.font = "bold 42px Consolas";
        ctx.fillText("LAP", 682, 126);
        ctx.fillText(("0" + (1 + Math.floor(f.course / raceLapLength))).slice(-2), 682, 176);
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle =
            (kmh % 36) / 36 > i / 22 - 0.28
              ? i < 12
                ? "#5bf3a7"
                : i < 15
                  ? "#ffca3a"
                  : "#ff3130"
              : "#243339";
          ctx.fillRect(12 + i * 42, 9, 33, 21);
        }
        const brake = Math.max(0, -f.longitudinal / 6);
        const throttle = Math.max(0, f.longitudinal / 4.5);
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = i < 10 * brake ? "#ff3827" : "#4a2323";
          ctx.fillRect(176, 195 - 16 * i, 22, 12);
          ctx.fillStyle = i < 10 * throttle ? "#2fdc99" : "#203939";
          ctx.fillRect(558, 195 - 16 * i, 22, 12);
        }
        info.publish();
      }
      mirror.position.copy(eye.set(0, 1.113, 2.291).applyMatrix4(body.matrixWorld));
      mirror.lookAt(focus.set(0, 0.258, 12).applyMatrix4(body.matrixWorld));
    },
    draw(gl: T.WebGLRenderer, tier: number) {
      if (
        !interior.visible ||
        (!gl.shadowMap.needsUpdate && Math.abs(refreshed - last) < (tier > 0 ? 0.029 : 0.09))
      )
        return;
      last = refreshed;
      const auto = gl.shadowMap.autoUpdate,
        previous = gl.getRenderTarget();
      const visible = body.visible;
      try {
        body.visible = false;
        gl.shadowMap.autoUpdate = false;
        gl.setRenderTarget(target);
        gl.render(scene, mirror);
      } finally {
        gl.setRenderTarget(previous);
        gl.shadowMap.autoUpdate = auto;
        body.visible = visible;
      }
    },
    dispose() {
      target.dispose();
    },
  };
}
