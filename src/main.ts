import { createPersister, initDb, loadEntity, loadWorldTime, saveEntity, saveWorldTime } from "./core/db.ts";
import { createPlanetX, ENTITY_X_ID, isPlanetEntity, type PlanetEntity } from "./core/planet.ts";
import {
  AUTO_SAVE_INTERVAL_MS,
  TICK_MS,
  advanceWorldClock,
  createWorldClock,
  toWorldTimeRecord,
  type WorldClock,
} from "./core/time.ts";
import { createSpace, type Space } from "./render/space.ts";
import { createUniverseRenderer, renderUniverse, type UniverseRenderer } from "./render/universe.ts";
import {
  ONLINE_TICK_LIMIT,
  createUniverseState,
  seedAmbientDust,
  stepUniverse,
  type UniverseState,
} from "./systems/universe.ts";

function getViewportHalfDiag(space: Space): number {
  return Math.hypot(space.app.screen.width, space.app.screen.height) * 0.5;
}

function startMainLoop(
  db: IDBDatabase,
  clock: WorldClock,
  space: Space,
  universe: UniverseState,
  renderer: UniverseRenderer,
): void {
  const persistWorld = createPersister(async () => {
    clock.updatedAt = Date.now();
    await saveWorldTime(db, toWorldTimeRecord(clock));
    if (universe.planetDirty) {
      universe.planetDirty = false;
      try {
        await saveEntity(db, universe.planet);
      } catch (error) {
        universe.planetDirty = true;
        throw error;
      }
    }
  });

  const startGapMs = Math.max(0, Date.now() - clock.updatedAt);
  let lastFrameTime = performance.now() - startGapMs;
  let lastSaveTime = lastFrameTime;

  function frame(nowPerf: number): void {
    const deltaMs = nowPerf - lastFrameTime;
    lastFrameTime = nowPerf;

    const ticks = advanceWorldClock(clock, deltaMs);
    if (ticks > 0) {
      const planetChanged = stepUniverse(universe, ticks, getViewportHalfDiag(space));
      if (planetChanged && ticks > ONLINE_TICK_LIMIT) {
        lastSaveTime = nowPerf;
        persistWorld();
      }
    }

    renderUniverse(renderer, universe, clock.accumulatorMs / TICK_MS);
    space.app.render();

    if (nowPerf - lastSaveTime >= AUTO_SAVE_INTERVAL_MS) {
      lastSaveTime = nowPerf;
      persistWorld();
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

  const savedPlanet = await loadEntity<PlanetEntity>(db, ENTITY_X_ID);
  let planet: PlanetEntity;
  if (isPlanetEntity(savedPlanet)) {
    planet = savedPlanet;
  } else {
    planet = createPlanetX(clock.tick);
    await saveEntity(db, planet);
  }
  console.info(`[Inficraft] Planet X loaded (size: ${planet.size})`);

  const appContainer = document.getElementById("app") ?? document.body;
  const space = await createSpace(appContainer);
  const universe = createUniverseState(planet);
  seedAmbientDust(universe, getViewportHalfDiag(space));
  const renderer = createUniverseRenderer(space.worldLayer);

  startMainLoop(db, clock, space, universe, renderer);
}

bootstrap();
