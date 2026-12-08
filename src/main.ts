import { createPersister, initDb, loadWorldTime, saveWorldTime } from "./core/db.ts";
import {
  AUTO_SAVE_INTERVAL_MS,
  advanceWorldClock,
  createWorldClock,
  toWorldTimeRecord,
  type WorldClock,
} from "./core/time.ts";
import { createSpace, type Space } from "./render/space.ts";

function startMainLoop(db: IDBDatabase, clock: WorldClock, space: Space): void {
  const persistTime = createPersister(() => {
    clock.updatedAt = Date.now();
    return saveWorldTime(db, toWorldTimeRecord(clock));
  });

  const startGapMs = Math.max(0, Date.now() - clock.updatedAt);
  let lastFrameTime = performance.now() - startGapMs;
  let lastSaveTime = lastFrameTime;

  function frame(nowPerf: number): void {
    const deltaMs = nowPerf - lastFrameTime;
    lastFrameTime = nowPerf;

    advanceWorldClock(clock, deltaMs);
    space.app.render();

    if (nowPerf - lastSaveTime >= AUTO_SAVE_INTERVAL_MS) {
      lastSaveTime = nowPerf;
      persistTime();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

async function bootstrap(): Promise<void> {
  const { db, schemaVersion, issue } = await initDb();
  if (issue) {
    console.error("[World Issue][DB]", issue);
  } else {
    console.info(`[Inficraft] DB ready (schemaVersion: ${schemaVersion})`);
  }

  const savedTime = await loadWorldTime(db);
  const clock = createWorldClock(savedTime);
  console.info(`[Inficraft] World clock loaded at tick ${clock.tick}`);

  const appContainer = document.getElementById("app") ?? document.body;
  const space = await createSpace(appContainer);
  console.info("[Inficraft] Empty space opened");

  startMainLoop(db, clock, space);
}

bootstrap();
