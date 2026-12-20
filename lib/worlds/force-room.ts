import * as T from "three";
import { batch, box, group, mat, glow, ring, wire, tube, placard } from "./experience-art";

// The travelling plate and the person are separate. All of the following
// objects are stationary with respect to the floor or their own mounting.
export function laboratory(set: T.Group, door: T.Group, monitor: T.Group) {
  const teal = mat("#256568", 0.39, 0.452),
    ink = mat("#182a33", 0.412, 0.471);
  const ivory = mat("#dbe1db", 0.227, 0.533),
    trim = mat("#9aadaf", 0.612, 0.439);
  const steel = mat("#bdc6c3", 0.785, 0.296),
    aluminium = mat("#788382", 0.88, 0.325);
  const vinyl = mat("#3e5960", 0.126, 0.63),
    leather = mat("#364859", 0.137, 0.819);
  const ash = mat("#c9a47a", 0.084, 0.569),
    ochre = mat("#b1794a", 0.17, 0.47);
  const pilot = glow("#8cefc7", 1.547);
  const darkPad = mat("#171e24", 0.032, 0.857);
  const board = group(monitor);
  box(board, trim, [0.246, 0.188, 0.04], [0, 1.528, -0.047], 0.008);
  box(board, aluminium, [0.102, 0.334, 0.067], [0, 1.434, -0.097], 0.014);
  tube(board, trim, [-0.119, 1.49, -0.123], [0.119, 1.49, -0.123], 0.056, 24);
  for (const sign of [-1, 1]) {
    tube(board, ink, [sign * 0.116, 1.49, -0.123], [sign * 0.136, 1.49, -0.123], 0.044, 24);
    tube(board, steel, [sign * 0.133, 1.49, -0.123], [sign * 0.144, 1.49, -0.123], 0.024, 6);
    for (const j of [-1, 1]) {
      const x = sign * 0.482,
        y = 1.634 + j * 0.285;
      tube(board, steel, [x, y, 0.029], [x, y, 0.0336], 0.0061, 16);
      tube(board, darkPad, [x, y, 0.0335], [x, y, 0.034], 0.00285, 6);
    }
    box(board, trim, [0.038, 0.074, 0.059], [sign * 0.317, 1.32, -0.009], 0.006);
    box(board, aluminium, [0.029, 0.056, 0.052], [sign * 0.419, 1.288, 0.004], 0.007);
    box(board, ink, [0.061, 0.086, 0.451], [sign * 0.259, 0.032, -0.009], 0.018);
    box(board, teal, [0.046, 0.013, 0.299], [sign * 0.259, 0.073, -0.011], 0.004);
    for (const z of [-0.18, 0.18]) {
      tube(board, steel, [sign * 0.258, 0.074, z], [sign * 0.258, 0.078, z], 0.013, 10);
      tube(board, darkPad, [sign * 0.258, 0.077, z], [sign * 0.258, 0.079, z], 0.0067, 6);
    }
  }
  for (let i = 0; i < 34; i++)
    box(board, vinyl, [0.0032, 0.008, 0.007], [-0.108 + 0.0066 * i, 1.341, 0.029]);
  tube(board, pilot, [0.409, 1.34, 0.029], [0.409, 1.34, 0.035], 0.0067, 16);
  box(board, steel, [0.066, 0.006, 0.004], [-0.392, 1.34, 0.031]);
  for (const y of [0.079, 0.19, 1.106, 1.27]) {
    tube(board, teal, [0, y - 0.026, -0.075], [0, y + 0.026, -0.075], y < 0.1 ? 0.106 : 0.063, 24);
    ring(board, steel, y < 0.1 ? 0.103 : 0.063, 0.004, "y", [0, y + 0.017, -0.075]);
  }
  tube(board, vinyl, [0, 0.07, -0.075], [0, 0.63, -0.075], 0.057, 28);
  tube(board, teal, [0, 0.594, -0.075], [0, 0.708, -0.075], 0.068, 28);
  for (let j = 0; j < 4; j++) ring(board, ink, 0.067, 0.00273, "y", [0, 0.608 + j * 0.011, -0.075]);
  for (const s of [-1, 1]) {
    const x = 0.132 * s;
    box(board, trim, [0.058, 0.062, 0.031], [x, 1.404, -0.039], 0.004);
    tube(board, ink, [x, 1.404, -0.054], [x, 1.404, -0.095], 0.0163, 10);
    wire(
      board,
      darkPad,
      [
        [x, 1.404, -0.091],
        [x, 1.385, -0.163],
        [s * 0.111, 1.174, -0.182],
        [s * 0.038, 1.117, -0.116],
        [s * 0.038, 0.621, -0.13],
        [s * 0.056, 0.263, -0.116],
        [s * 0.019, 0.082, -0.116],
      ],
      0.0086,
    );
  }
  // This group is a child of the monitor and travels with its yaw. Its
  // monitor shell and the new mounts are batched by the caller together.
  const room = group(set);
  for (const x of [-4.47, 4.563]) {
    box(room, vinyl, [0.042, 0.107, 7.9], [x, 0.012, 1.025]);
    box(room, ivory, [0.039, 0.018, 7.889], [x, 0.071, 1.02]);
    box(room, ivory, [0.089, 0.068, 7.864], [x, 2.776, 1.013]);
  }
  box(door, steel, [0.008, 0.189, 0.97], [0.046, 0.089, 0]);
  box(door, vinyl, [0.026, 0.081, 0.478], [0.069, 2.026, -0.16]);
  tube(door, steel, [0.086, 2.051, -0.217], [0.197, 2.106, -0.331], 0.009, 8);
  tube(door, steel, [0.197, 2.106, -0.331], [0.052, 2.177, -0.441], 0.009, 8);
  for (let j = 0; j < 3; j++)
    tube(
      door,
      aluminium,
      [0.043, 0.207 + j * 0.836, 0.493],
      [0.043, 0.351 + j * 0.836, 0.493],
      0.014,
      12,
    );
  for (const side of [-1, 1]) {
    box(door, ivory, [0.119, 2.194, 0.065], [0.003, 1.062, 0.532 * side]);
    box(door, trim, [0.009, 0.851, 0.021], [0.066, 1.55, 0.187 * side]);
    box(door, trim, [0.009, 0.024, 0.389], [0.066, 1.55 + 0.41 * side, 0]);
  }
  box(door, ivory, [0.121, 0.087, 1.132], [0.003, 2.178, 0]);
  const id = group(room, -4.439, 1.449, -1.735);
  id.rotation.y = Math.PI * 0.5;
  box(id, teal, [0.291, 0.32, 0.047]);
  placard(id, "03", [0, 0.021, 0.025], 0.237, 0.203, "#f3f2e5", "#285e63");
  box(id, ivory, [0.18, 0.006, 0.006], [0, -0.093, 0.026]);
  // An exercise rail is visible behind the profile view.
  const bay = group(room, 4.43, 0, 1.932);
  bay.rotation.y = -Math.PI / 2;
  for (const s of [-1, 1]) {
    const x = 0.622 * s;
    box(bay, ash, [0.091, 2.436, 0.152], [x, 1.29, 0.017], 0.013);
    for (const h of [0.276, 1.265, 2.281]) {
      box(bay, aluminium, [0.112, 0.189, 0.088], [x, h, -0.104], 0.008);
      tube(bay, steel, [x, h, 0.09], [x, h, 0.113], 0.019, 8);
    }
    box(bay, teal, [0.096, 0.077, 0.156], [x, 0.113, 0.017], 0.007);
  }
  for (let i = 0; i <= 12; i++) {
    const y = 0.276 + i * 0.178;
    tube(bay, ash, [-0.584, y, 0.051], [0.584, y, 0.051], 0.022, 14);
    for (const s of [-1, 1])
      tube(bay, ochre, [s * 0.554, y, 0.051], [s * 0.578, y, 0.051], 0.028, 12);
  }
  for (let i = 0; i < 2; i++) {
    const x = 0.185 + i * 0.167;
    wire(
      bay,
      i ? leather : teal,
      [
        [x, 2.257, 0.096],
        [x, 2.261, 0.057],
        [x, 2.229, 0.007],
        [x - 0.036, 1.82, 0.039],
        [x - 0.036, 1.076 + i * 0.174, 0.14],
        [x + 0.031, 1.083 + i * 0.174, 0.14],
        [x + 0.029, 1.58, 0.129],
        [x, 2.257, 0.096],
      ],
      0.014,
      32,
    );
    tube(
      bay,
      ink,
      [x - 0.087, 1.397 + i * 0.16, 0.131],
      [x + 0.087, 1.397 + i * 0.16, 0.131],
      0.027,
      14,
    );
  }
  for (let i = 0; i < 3; i++) {
    const y = -0.006 + i * 0.058;
    box(bay, i === 1 ? vinyl : leather, [1.448, 0.059, 0.645], [0, y, 0.53], 0.023);
    box(bay, ash, [0.081, 0.026, 0.011], [0.564, y, 0.851], 0.004);
  }
  // Rubber rings locate both therapy balls on the floor.
  for (const [x, z] of [
    [-2.479, -1.88],
    [-2.029, -1.46],
  ]) {
    ring(room, vinyl, 0.133, 0.012, "y", [x, -0.023, z]);
    ring(room, ivory, 0.117, 0.011, "y", [x, -0.017, z]);
  }
  for (let i = 0; i <= 5; i++) {
    const x = i * 1.71 - 4.374;
    box(room, trim, [0.019, 0.012, 7.713], [x, 3.511, 0.953]);
  }
  for (let j = 0; j <= 4; j++)
    box(room, trim, [8.997, 0.012, 0.012], [0.043, 3.511, -2.896 + j * 1.527]);
  for (let j = 0; j < 4; j++) {
    const x = -3.454 + j * 1.71;
    box(room, ivory, [0.842, 0.042, 0.244], [x, 3.49, -2.383]);
    for (let k = 0; k < 6; k++)
      box(room, aluminium, [0.773, 0.018, 0.017], [x, 3.465, -2.474 + k * 0.036]);
  }
  batch(room, true);
  batch(board, true);
}
