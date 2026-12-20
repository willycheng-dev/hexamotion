export interface Hit {
  id: number;
  type: string;
  force: number;
  time: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}
export const TRAIL_SAMPLES = 145;
// Store both spaces. The 3D ribbon follows the flight through the room,
// while the map follows motion relative to the plate at each sample.
export interface PathSample {
  x: number;
  y: number;
  z: number;
  time: number;
  deckX: number;
  deckY: number;
}
export class BodyTrail {
  private points: PathSample[] = [];
  private cursor = 0;
  get length() {
    return this.points.length;
  }
  get revision() {
    return this.cursor;
  }
  constructor(readonly kind: string) {}
  push(p: { x: number; y: number; z: number }, time: number, deck: { x: number; y: number } = p) {
    const point = (this.points[this.cursor++ % TRAIL_SAMPLES] ??= {
      x: 0,
      y: 0,
      z: 0,
      time: 0,
      deckX: 0,
      deckY: 0,
    });
    point.x = p.x;
    point.y = p.y;
    point.z = p.z;
    point.time = time;
    point.deckX = deck.x;
    point.deckY = deck.y;
  }
  at(index: number) {
    return this.points[(index + this.cursor - this.length) % TRAIL_SAMPLES];
  }
}
