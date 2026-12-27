import { HOME } from './host';

/** Background music: public/music/song.mp3, looped. Nothing is downloaded until the visitor presses play. */
class Music {
  private ctx: AudioContext | null = null;
  private song!: HTMLAudioElement;
  private master!: GainNode;
  private timer = 0;
  private level = 0.5;
  private quiet = false;

  private build() {
    this.ctx = new AudioContext();
    this.song = new Audio(`${HOME}music/song.mp3`);
    this.song.loop = true;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    // Volume goes through a gain node because iPhones ignore the volume of an audio element.
    this.ctx.createMediaElementSource(this.song).connect(this.master).connect(this.ctx.destination);
  }

  private fade(to: number, seconds: number) {
    this.master?.gain.setTargetAtTime(to, this.ctx!.currentTime, seconds);
  }

  private applyLevel(seconds: number) {
    if (this.ctx) this.fade(this.quiet ? 0 : this.level ** 1.6, seconds);
  }

  /** Rejects when the song cannot be loaded. */
  async play() {
    clearTimeout(this.timer);
    if (!this.ctx) this.build();
    // Both start inside the click itself, or phones refuse to make a sound.
    await Promise.all([this.ctx!.resume(), this.song.play()]);
    this.applyLevel(0.6);
  }

  pause() {
    if (!this.ctx) return;
    this.fade(0, 0.08);
    this.timer = window.setTimeout(() => this.song.pause(), 300);
  }

  setVolume(level: number) {
    this.level = level;
    if (!this.song?.paused) this.applyLevel(0.08);
  }

  setMuted(muted: boolean) {
    this.quiet = muted;
    this.applyLevel(0.08);
  }
}

export const music = new Music();
