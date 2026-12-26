/**
 * Her model does one thing at a time. Saving a fact about someone right after a reply took four
 * seconds on a server without a graphics card, just when they were most likely to write back. So
 * that waits until the chat is quiet, and stops the moment someone needs her.
 */
type Job = (signal: AbortSignal) => Promise<unknown>;
export class QuietTime {
  private jobs: { run: Job; tries: number }[] = [];
  private timer?: NodeJS.Timeout;
  private stop?: AbortController;
  private readonly busy: () => boolean;
  private readonly pause: number;
  constructor(busy: () => boolean, pause = 15_000) { this.busy = busy; this.pause = pause; }

  add(run: Job): void {
    this.jobs.push({ run, tries: 0 });
    if (this.jobs.length > 12) this.jobs.shift();
    this.wait();
  }
  /** Someone needs her: whatever is running stops, and starts over once it's quiet again. */
  interrupt(): void {
    this.stop?.abort();
    if (this.jobs.length) this.wait();
  }
  private wait(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.next(), this.pause);
    this.timer.unref();
  }
  private async next(): Promise<void> {
    if (this.stop) return;
    if (this.busy()) return this.wait();
    const job = this.jobs.shift();
    if (!job) return;
    const stop = this.stop = new AbortController();
    await job.run(stop.signal).catch(() => {});
    this.stop = undefined;
    if (stop.signal.aborted) {
      if (++job.tries < 4) this.jobs.unshift(job);
      if (this.jobs.length) this.wait();
    } else if (this.jobs.length) void this.next();
  }
}
