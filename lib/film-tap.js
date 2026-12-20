// Stereo programme capture. The only input is the simulator limiter.
// No microphone. An unconnected output never duplicates the monitor mix.
class ProgrammeBus extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = 0;
    this.block = new Float32Array(2048);
    this.port.onmessage = (e) => {
      if (e.data === "end") this.closed = true;
    };
  }
  process(inputs) {
    if (this.closed) return false;
    const [left, right = left] = inputs[0];
    if (!left) return true;
    for (let at = 0; at < left.length;) {
      const n = Math.min(1024 - this.frames, left.length - at);
      this.block.set(left.subarray(at, at + n), this.frames);
      this.block.set(right.subarray(at, at + n), 1024 + this.frames);
      at += n;
      this.frames += n;
      if (this.frames === 1024) {
        const samples = this.block;
        this.port.postMessage(samples, [samples.buffer]);
        this.frames = 0;
        this.block = new Float32Array(2048);
      }
    }
    return true;
  }
}
registerProcessor("hexamotion-programme", ProgrammeBus);
