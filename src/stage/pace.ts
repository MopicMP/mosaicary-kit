/**
 * A long loop's way of letting the page draw and answer between its steps, and of stopping
 * when nobody wants its result any more.
 *
 * Building the figure of a large blueprint is seconds of work, done on the page's only
 * thread: until it ends, nothing scrolls, nothing answers the pointer, and a hover panel
 * left behind by a pointer that has moved on keeps building all the same. With a pace the
 * loop gives the thread back every `slice` milliseconds and asks its signal on the way back,
 * so the page stays alive and an abandoned build ends at the next step.
 *
 * Asked as `if (pace.due()) await pace.rest()`: a loop of a hundred thousand steps that
 * awaited on each would spend its time on promises.
 */
export interface Pace {
  /** Whether the loop has had the thread for its slice. */
  due(): boolean;
  /** Gives the thread back for a moment; throws if the signal was aborted meanwhile. */
  rest(): Promise<void>;
}

export function pace(signal?: AbortSignal, slice = 12): Pace {
  let since = performance.now();
  return {
    due: () => performance.now() - since >= slice,
    async rest() {
      // A message rather than a timer: a timer nested this deep waits at least four
      // milliseconds, a message only for whatever the page has queued.
      await new Promise<void>((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.addEventListener('message', () => {
          port1.close();
          resolve();
        });
        port1.start();
        port2.postMessage(null);
      });
      signal?.throwIfAborted();
      since = performance.now();
    },
  };
}
