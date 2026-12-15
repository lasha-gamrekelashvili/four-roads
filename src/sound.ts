import { mark } from './marks.ts';
import type { Phase, Sim } from './sim.ts';

// A soft plucked tone for rewards and a lower register for warnings.
export class Sound {
  private context?: AudioContext;
  private phase: Phase = 'build';
  private buildings = 0;
  private nextChime = 0;
  private nextClash = 0;
  private muted = false;

  constructor(button: HTMLButtonElement) {
    button.innerHTML = mark('sound');
    button.onclick = () => {
      this.muted = !this.muted;
      button.innerHTML = mark(this.muted ? 'muted' : 'sound');
      button.title = this.muted ? 'Enable sound' : 'Mute sound';
      button.setAttribute('aria-pressed', String(!this.muted));
      if (this.muted) void this.context?.suspend();
      else this.begin();
    };
  }

  begin(): void {
    if (this.muted || !window.AudioContext) return;
    this.context ??= new AudioContext();
    void this.context.resume();
    this.play([294, 440, 587]);
  }

  private play(notes: number[], length = 0.38, volume = 0.055): void {
    const ctx = this.context;
    if (!ctx || this.muted) return;
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.092;
      osc.type = 'triangle';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + length);
    });
  }

  update(sim: Sim): void {
    // A short metallic beat for the front line, shared across simultaneous clashes.
    if (this.context && !this.muted && this.context.currentTime >= this.nextClash && sim.events.some(e => e.t === 'clash')) {
      this.nextClash = this.context.currentTime + .21;
      this.play([168], .105, .03);
      this.play([1175], .068, .013);
      this.play([1866], .095, .007);
    }
    if (this.phase !== sim.phase) {
      this.phase = sim.phase;
      if (this.phase === 'wave') this.play([147, 147, 220], 0.55);
      if (this.phase === 'draft' || this.phase === 'won') this.play([392, 494, 587, 784], 0.65);
      if (this.phase === 'lost') this.play([220, 165, 110], 0.8);
    }
    const defenses = sim.towers.length + sim.squads.length;
    if (this.buildings < defenses) this.play([196, 392], 0.23);
    this.buildings = defenses;
    if (sim.events.some(e => e.t === 'leak' || e.t === 'gate')) this.play([147, 98]);
    else if (sim.events.length && performance.now() > this.nextChime) {
      if (sim.events.some(e => e.t === 'kill')) {
        this.play([784, 988], 0.17, 0.023);
        this.nextChime = performance.now() + 170;
      }
    }
  }
}
