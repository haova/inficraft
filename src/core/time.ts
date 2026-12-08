import type { WorldTimeRecord } from "./db.ts";

export const TICKS_PER_SECOND = 20;
export const TICK_MS = 1000 / TICKS_PER_SECOND;
export const AUTO_SAVE_INTERVAL_MS = 5000;

export interface WorldClock {
  tick: number;
  genesisAt: number;
  updatedAt: number;
  accumulatorMs: number;
}

export function createWorldClock(
  record: WorldTimeRecord | undefined,
  now: number = Date.now(),
): WorldClock {
  return {
    tick: record?.tick ?? 0,
    genesisAt: record?.genesisAt ?? now,
    updatedAt: record?.updatedAt ?? now,
    accumulatorMs: 0,
  };
}

export function advanceWorldClock(
  clock: WorldClock,
  deltaMs: number,
  now: number = Date.now(),
): number {
  clock.accumulatorMs += Math.max(0, deltaMs);

  const ticksAdvanced = Math.floor(clock.accumulatorMs / TICK_MS);
  if (ticksAdvanced > 0) {
    clock.tick += ticksAdvanced;
    clock.accumulatorMs %= TICK_MS;
  }

  clock.updatedAt = now;
  return ticksAdvanced;
}

export function toWorldTimeRecord(clock: WorldClock): WorldTimeRecord {
  return {
    tick: clock.tick,
    updatedAt: clock.updatedAt,
    genesisAt: clock.genesisAt,
  };
}
