/**
 * Node never finishes reading a compressed page that arrives damaged, and its own time limit doesn't
 * stop it. Her replies go one at a time, so a single bad page from a wiki left her silent until a restart.
 */

/** Reads what came back, and gives up for real when the time is up. */
export function inTime<T>(signal: AbortSignal, read: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
    read.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

/** Done when this reply is, or after ten minutes: whatever goes wrong with one, the next in line still gets theirs. */
export function inTurn(job: Promise<unknown>, ms = 600_000): Promise<void> {
  return new Promise(resolve => {
    const late = setTimeout(() => { console.error("A reply never finished; moving on to the next one."); resolve(); }, ms);
    const done = () => { clearTimeout(late); resolve(); };
    job.then(done, done);
  });
}
