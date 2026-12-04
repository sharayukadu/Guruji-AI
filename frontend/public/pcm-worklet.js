// Mic capture: downsample whatever the device rate is to 16 kHz mono Int16 and post ~100 ms frames.
class PCMCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000; // input samples per output sample
    this.phase = 0; this.acc = 0; this.count = 0;
    this.chunk = new Int16Array(1600); this.idx = 0; this.sumSq = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.count++; this.phase += 1;
      if (this.phase >= this.ratio) {
        this.phase -= this.ratio;
        const v = Math.max(-1, Math.min(1, this.acc / this.count));
        this.acc = 0; this.count = 0;
        this.chunk[this.idx++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        this.sumSq += v * v;
        if (this.idx === this.chunk.length) {
          const level = Math.sqrt(this.sumSq / this.idx);
          this.port.postMessage({ pcm: this.chunk.buffer, level }, [this.chunk.buffer]);
          this.chunk = new Int16Array(1600); this.idx = 0; this.sumSq = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("pcm-capture", PCMCapture);
