/** Fixed simulation ticks over the provider's variable draw/update cadence.
 * Long background pauses are discarded instead of replaying stale input.
 * This clock does not attempt to replace PlayCanvas's own animation/physics. */
export function createFixedClock({ hz = 60, maxSteps = 6 } = {}) {
  if (!Number.isInteger(hz) || hz < 10 || hz > 240 || !Number.isInteger(maxSteps) ||
      maxSteps < 1 || maxSteps > 30) throw new RangeError('Invalid simulation rate');
  const step=1/hz, maxDelta=step*maxSteps;
  let accumulator=0, ticks=0, dropped=0;
  return {
    step,
    advance(delta, update) {
      if (!Number.isFinite(delta) || delta<0) throw new RangeError('Invalid frame delta');
      const accepted=Math.min(maxDelta,delta);
      dropped+=delta-accepted;
      accumulator+=accepted;
      let count=0;
      while (count<maxSteps && accumulator+1e-9>=step) {
        accumulator=Math.max(0,accumulator-step);
        update(step);
        ticks++;count++;
      }
      return { count, alpha:Math.min(1,accumulator/step), ticks,dropped };
    },
    reset(){accumulator=0;},
    get ticks(){return ticks;},
    get droppedSeconds(){return dropped;}
  };
}
