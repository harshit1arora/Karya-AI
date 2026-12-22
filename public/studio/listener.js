// Keep a short pre-roll to preserve soft consonants. Never stream ambient audio.
class Listener extends AudioWorkletProcessor {
  constructor() {
    super();
    this.floor = 0.0015;
    this.playing = false;
    this.enabled = true;
    this.reset();
    this.port.onmessage = ({ data }) => {
      this.playing = data.playing;
      if (this.enabled !== data.enabled) {
        this.enabled = data.enabled;
        this.reset();
      }
    };
  }
  reset() {
    this.frames = [];
    this.active = false;
    this.hot = this.quiet = this.size = 0;
  }
  process(inputs) {
    const a = inputs[0]?.[0];
    if (!a || !this.enabled) return true;
    let power = 0;
    for (const x of a) power += x * x;
    const rms = Math.sqrt(power / a.length);
    const loud = rms > Math.max(this.playing ? 0.018 : 0.005, this.floor * 3);
    this.frames.push(a.slice());
    this.size += a.length;
    if (!this.active) {
      if (!loud) this.floor = 0.98 * this.floor + 0.02 * rms;
      this.hot = Math.max(0, this.hot + (loud ? a.length : -a.length));
      if (this.size > sampleRate * 0.27)
        this.size -= this.frames.shift().length;
      if (this.hot >= sampleRate * (this.playing ? 0.11 : 0.09)) {
        this.active = true;
        this.port.postMessage("start");
      }
    } else {
      this.quiet = loud ? 0 : this.quiet + a.length;
      if (
        this.quiet > sampleRate * (this.size < sampleRate * 1.65 ? 0.32 : this.size < sampleRate * 3 ? 0.42 : 0.56) ||
        this.size >= sampleRate * 19
      ) {
        const out = new Float32Array(this.size);
        let offset = 0;
        for (const frame of this.frames) {
          out.set(frame, offset);
          offset += frame.length;
        }
        this.port.postMessage(out, [out.buffer]);
        this.reset();

      }
    }
    return true;
  }
}
registerProcessor("karya-listener", Listener);
