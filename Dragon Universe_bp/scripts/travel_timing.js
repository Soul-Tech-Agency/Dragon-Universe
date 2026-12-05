// Measurement for the travel debug package (planets and Kaioshin). Lines go to the Content Log with the prefix [Timing].
// Off in the code and in the normal package (every call is a no-op), like CONFIG.DEBUG_PERF / DEBUG_DAMAGE:
// tools/package-addon.mjs refuses a normal package with it true, and `--debug` turns it on only in the packaged copy.
import { system } from "@minecraft/server";

export const DU_TRAVEL_TIMING = false;

let serial = 0;

/** A timer for one trip, or undefined when the flag is off. mark() logs the game tick and the wall clock,
 *  with the change since the previous mark (d) and since the start (t). */
export function travelTimer(label) {
  if (!DU_TRAVEL_TIMING) return undefined;
  const name = label + " #" + ++serial;
  const startTick = system.currentTick, startMs = Date.now();
  let lastTick = startTick, lastMs = startMs;
  return {
    mark(phase, detail) {
      try {
        const tick = system.currentTick, ms = Date.now();
        console.warn("[Timing] " + name + " " + phase + (detail ? " (" + detail + ")" : "") + " currentTick=" + tick + " now=" + ms +
          " dTicks=" + (tick - lastTick) + " dMs=" + (ms - lastMs) + " tTicks=" + (tick - startTick) + " tMs=" + (ms - startMs));
        lastTick = tick;
        lastMs = ms;
      } catch (error) { /* measurement never breaks travel */ }
    },
  };
}
