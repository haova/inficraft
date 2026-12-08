import {
  computePlanetGeometry,
  getEdgeMidAngle,
  stickAreaAtAngle,
  type PlanetEntity,
  type PlanetGeometry,
  type Point,
} from "../core/planet.ts";

export const DUST_SPAWN_PROB_PER_TICK = 0.08;
export const DUST_SPEED_PER_TICK_MIN = 3.0;
export const DUST_SPEED_PER_TICK_MAX = 5.5;
export const DUST_RADIUS = 1.5;
export const CORRIDOR_HALF_WIDTH = 220;
export const GRAVITY_CONSTANT = 20;
export const BASE_ROTATION_SPEED = 0.008;
export const ONLINE_TICK_LIMIT = 200;
export const MAX_OFFLINE_JUMPS = 5000;

export interface ImpactEffect {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

function getGravitySoftening(maxRadius: number): number {
  return Math.max(8, maxRadius * 1.1);
}

export interface DustParticle {
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  alpha: number;
  radius: number;
}

export interface UniverseState {
  planet: PlanetEntity;
  geometry: PlanetGeometry;
  dust: DustParticle[];
  impacts: ImpactEffect[];
  nextDustId: number;
  planetDirty: boolean;
  planetRotation: number;
  prevPlanetRotation: number;
  angularVelocity: number;
  recoilX: number;
  recoilY: number;
  prevRecoilX: number;
  prevRecoilY: number;
}

export function createUniverseState(planet: PlanetEntity): UniverseState {
  return {
    planet,
    geometry: computePlanetGeometry(planet),
    dust: [],
    impacts: [],
    nextDustId: 1,
    planetDirty: false,
    planetRotation: 0,
    prevPlanetRotation: 0,
    angularVelocity: BASE_ROTATION_SPEED,
    recoilX: 0,
    recoilY: 0,
    prevRecoilX: 0,
    prevRecoilY: 0,
  };
}

function getEffectiveCorridorHalfWidth(maxRadius: number): number {
  return Math.max(CORRIDOR_HALF_WIDTH, maxRadius + 80);
}

function getSpawnRadius(viewportHalfDiag: number, maxRadius: number): number {
  return Math.max(viewportHalfDiag + 40, maxRadius + 160, 400);
}

function spawnDust(state: UniverseState, viewportHalfDiag: number, initialProgress?: number): void {
  const spawnRadius = getSpawnRadius(viewportHalfDiag, state.geometry.maxRadius);
  const corridorHalfWidth = getEffectiveCorridorHalfWidth(state.geometry.maxRadius);

  const angle = Math.random() * Math.PI * 2;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const perpX = -dirY;
  const perpY = dirX;

  const offset = (Math.random() * 2 - 1) * corridorHalfWidth;
  const speed = DUST_SPEED_PER_TICK_MIN + Math.random() * (DUST_SPEED_PER_TICK_MAX - DUST_SPEED_PER_TICK_MIN);
  const vx = dirX * speed;
  const vy = dirY * speed;

  const travelOffset = initialProgress !== undefined ? (initialProgress * 2 - 1) * spawnRadius : -spawnRadius;
  const x = state.planet.x + dirX * travelOffset + perpX * offset;
  const y = state.planet.y + dirY * travelOffset + perpY * offset;

  state.dust.push({
    id: state.nextDustId++,
    x,
    y,
    prevX: x - vx,
    prevY: y - vy,
    vx,
    vy,
    alpha: 0.35 + Math.random() * 0.5,
    radius: 0.9 + Math.random() * 0.9,
  });
}

function pointToSegmentClosest(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { t: number; x: number; y: number; distSq: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return { t, x: cx, y: cy, distSq: ex * ex + ey * ey };
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): { t: number; x: number; y: number } | null {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;

  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { t, x: ax + t * rX, y: ay + t * rY };
  }
  return null;
}

function segmentToSegmentClosest(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): { tAB: number; hitX: number; hitY: number; distSq: number } {
  const hit = segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy);
  if (hit) {
    return { tAB: hit.t, hitX: hit.x, hitY: hit.y, distSq: 0 };
  }

  let bestT = 0;
  let bestX = cx;
  let bestY = cy;
  let bestDistSq = Infinity;

  const aToCD = pointToSegmentClosest(ax, ay, cx, cy, dx, dy);
  if (aToCD.distSq < bestDistSq) {
    bestDistSq = aToCD.distSq;
    bestT = 0;
    bestX = aToCD.x;
    bestY = aToCD.y;
  }

  const bToCD = pointToSegmentClosest(bx, by, cx, cy, dx, dy);
  if (bToCD.distSq < bestDistSq) {
    bestDistSq = bToCD.distSq;
    bestT = 1;
    bestX = bToCD.x;
    bestY = bToCD.y;
  }

  const cToAB = pointToSegmentClosest(cx, cy, ax, ay, bx, by);
  if (cToAB.distSq < bestDistSq) {
    bestDistSq = cToAB.distSq;
    bestT = cToAB.t;
    bestX = cx;
    bestY = cy;
  }

  const dToAB = pointToSegmentClosest(dx, dy, ax, ay, bx, by);
  if (dToAB.distSq < bestDistSq) {
    bestDistSq = dToAB.distSq;
    bestT = dToAB.t;
    bestX = dx;
    bestY = dy;
  }

  return { tAB: bestT, hitX: bestX, hitY: bestY, distSq: bestDistSq };
}

function findCollisionEdge(
  prev: Point,
  next: Point,
  planet: PlanetEntity,
  geometry: PlanetGeometry,
): { edgeIndex: number; hitPoint: Point } | null {
  const near = pointToSegmentClosest(planet.x, planet.y, prev.x, prev.y, next.x, next.y);
  const broadRadius = geometry.maxRadius + DUST_RADIUS;
  if (near.distSq > broadRadius * broadRadius) {
    return null;
  }

  const hitRadiusSq = DUST_RADIUS * DUST_RADIUS;
  const vertices = geometry.vertices;
  const count = vertices.length;

  let bestEdge = -1;
  let bestT = Infinity;
  let bestDistSq = Infinity;
  let bestPoint: Point = next;

  for (let i = 0; i < count; i++) {
    const v0 = vertices[i];
    const v1 = vertices[(i + 1) % count];
    const res = segmentToSegmentClosest(prev.x, prev.y, next.x, next.y, v0.x, v0.y, v1.x, v1.y);
    if (res.distSq <= hitRadiusSq) {
      if (res.tAB < bestT - 1e-6 || (Math.abs(res.tAB - bestT) <= 1e-6 && res.distSq < bestDistSq)) {
        bestEdge = i;
        bestT = res.tAB;
        bestDistSq = res.distSq;
        bestPoint = { x: res.hitX, y: res.hitY };
      }
    }
  }

  return bestEdge >= 0 ? { edgeIndex: bestEdge, hitPoint: bestPoint } : null;
}

function applyPlanetGravity(particle: DustParticle, planet: PlanetEntity, maxRadius: number): void {
  const dx = planet.x - particle.x;
  const dy = planet.y - particle.y;
  const distSq = dx * dx + dy * dy;
  if (distSq < 1e-6) return;

  const softening = getGravitySoftening(maxRadius);
  const accel = (GRAVITY_CONSTANT * planet.size) / (distSq + softening * softening);
  const dist = Math.sqrt(distSq);
  particle.vx += (dx / dist) * accel;
  particle.vy += (dy / dist) * accel;
}

function rotateAroundPlanet(point: Point, planet: PlanetEntity, angle: number): Point {
  const dx = point.x - planet.x;
  const dy = point.y - planet.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: planet.x + dx * cos - dy * sin,
    y: planet.y + dx * sin + dy * cos,
  };
}

function stepOnlineTick(state: UniverseState, viewportHalfDiag: number): boolean {
  let planetChanged = false;

  state.prevPlanetRotation = state.planetRotation;
  state.prevRecoilX = state.recoilX;
  state.prevRecoilY = state.recoilY;

  state.planetRotation += state.angularVelocity;
  state.angularVelocity += (BASE_ROTATION_SPEED - state.angularVelocity) * 0.06;
  state.recoilX *= 0.65;
  state.recoilY *= 0.65;

  const activeImpacts: ImpactEffect[] = [];
  for (const impact of state.impacts) {
    impact.age += 1;
    if (impact.age < impact.maxAge) {
      activeImpacts.push(impact);
    }
  }
  state.impacts = activeImpacts;

  if (Math.random() < DUST_SPAWN_PROB_PER_TICK) {
    spawnDust(state, viewportHalfDiag);
  }

  const maxDistSq = (getSpawnRadius(viewportHalfDiag, state.geometry.maxRadius) + 80) ** 2;
  const surviving: DustParticle[] = [];

  for (const particle of state.dust) {
    particle.prevX = particle.x;
    particle.prevY = particle.y;
    applyPlanetGravity(particle, state.planet, state.geometry.maxRadius);
    particle.x += particle.vx;
    particle.y += particle.vy;

    const localPrev = rotateAroundPlanet({ x: particle.prevX, y: particle.prevY }, state.planet, -state.planetRotation);
    const localNext = rotateAroundPlanet({ x: particle.x, y: particle.y }, state.planet, -state.planetRotation);
    const collision = findCollisionEdge(localPrev, localNext, state.planet, state.geometry);

    if (collision) {
      const hitAngle = Math.atan2(collision.hitPoint.y - state.planet.y, collision.hitPoint.x - state.planet.x);
      const worldHit = rotateAroundPlanet(collision.hitPoint, state.planet, state.planetRotation);
      const rx = worldHit.x - state.planet.x;
      const ry = worldHit.y - state.planet.y;
      const torque = rx * particle.vy - ry * particle.vx;
      const inertia = Math.max(40, state.planet.size * state.geometry.maxRadius);
      state.angularVelocity += Math.max(-0.04, Math.min(0.04, torque / (inertia * 8)));

      const recoilScale = 0.6 / (1 + Math.sqrt(state.planet.size - 1) * 0.4);
      state.recoilX += particle.vx * recoilScale;
      state.recoilY += particle.vy * recoilScale;
      state.impacts.push({ x: worldHit.x, y: worldHit.y, age: 0, maxAge: 14 });

      stickAreaAtAngle(state.planet, hitAngle, 1);
      state.geometry = computePlanetGeometry(state.planet);
      state.planetDirty = true;
      planetChanged = true;
      continue;
    }

    const dx = particle.x - state.planet.x;
    const dy = particle.y - state.planet.y;
    if (dx * dx + dy * dy <= maxDistSq) {
      surviving.push(particle);
    }
  }

  state.dust = surviving;
  return planetChanged;
}

function getCaptureProbPerTick(geometry: PlanetGeometry, size: number): number {
  const corridorWidth = 2 * getEffectiveCorridorHalfWidth(geometry.maxRadius);
  const approxRadius = geometry.perimeter / (Math.PI * 2);
  const softening = getGravitySoftening(geometry.maxRadius);
  const escapeTerm = (2 * GRAVITY_CONSTANT * size) / Math.hypot(approxRadius, softening);
  const gravityFocus = Math.min(4, Math.sqrt(1 + escapeTerm / 18));
  const projectedWidth = (geometry.perimeter / Math.PI) * gravityFocus + 2 * DUST_RADIUS;
  const hitRatio = Math.min(1, projectedWidth / corridorWidth);
  return Math.min(0.95, DUST_SPAWN_PROB_PER_TICK * hitRatio);
}

function pickEdgeBySurfaceLength(geometry: PlanetGeometry): number {
  const { edgeLengths, perimeter } = geometry;
  if (perimeter <= 0) {
    return Math.floor(Math.random() * edgeLengths.length);
  }

  let threshold = Math.random() * perimeter;
  for (let i = 0; i < edgeLengths.length; i++) {
    threshold -= edgeLengths[i];
    if (threshold <= 0) return i;
  }
  return edgeLengths.length - 1;
}

function stepOfflineCatchup(state: UniverseState, ticks: number, viewportHalfDiag: number): boolean {
  let remainingTicks = ticks;
  let jumps = 0;
  let planetChanged = false;
  const sectorCount = state.planet.sectorAreas.length;
  const stepAngle = (Math.PI * 2) / sectorCount;

  while (remainingTicks > 0 && jumps < MAX_OFFLINE_JUMPS) {
    const p = getCaptureProbPerTick(state.geometry, state.planet.size);
    if (p <= 0) break;

    const u = Math.max(Number.MIN_VALUE, Math.random());
    const waitTicks = Math.floor(Math.log(u) / Math.log(1 - p)) + 1;
    if (waitTicks > remainingTicks) {
      remainingTicks = 0;
      break;
    }

    remainingTicks -= waitTicks;
    jumps++;

    const edgeIndex = pickEdgeBySurfaceLength(state.geometry);
    const jitter = (Math.random() - 0.5) * stepAngle;
    const hitAngle = getEdgeMidAngle(sectorCount, edgeIndex) + jitter;

    stickAreaAtAngle(state.planet, hitAngle, 1);
    state.geometry = computePlanetGeometry(state.planet);
    state.planetDirty = true;
    planetChanged = true;
  }

  if (remainingTicks > 0) {
    const batches = 20;
    const chunkTicks = remainingTicks / batches;
    for (let b = 0; b < batches; b++) {
      const p = getCaptureProbPerTick(state.geometry, state.planet.size);
      const expectedHits = Math.round(chunkTicks * p);
      if (expectedHits <= 0) continue;

      const { edgeLengths, perimeter } = state.geometry;
      if (perimeter > 0) {
        let distributed = 0;
        for (let i = 0; i < edgeLengths.length; i++) {
          const share =
            i === edgeLengths.length - 1 ? expectedHits - distributed : (expectedHits * edgeLengths[i]) / perimeter;
          distributed += share;
          if (share > 0) {
            stickAreaAtAngle(state.planet, getEdgeMidAngle(sectorCount, i), share);
          }
        }
        state.planet.size = Math.round(state.planet.size);
        state.geometry = computePlanetGeometry(state.planet);
        state.planetDirty = true;
        planetChanged = true;
      }
    }
  }

  state.planetRotation = (state.planetRotation + ticks * BASE_ROTATION_SPEED) % (Math.PI * 2);
  state.prevPlanetRotation = state.planetRotation;
  state.angularVelocity = BASE_ROTATION_SPEED;
  state.recoilX = 0;
  state.recoilY = 0;
  state.prevRecoilX = 0;
  state.prevRecoilY = 0;
  state.impacts = [];
  state.dust = [];
  seedAmbientDust(state, viewportHalfDiag);

  return planetChanged;
}

export function seedAmbientDust(state: UniverseState, viewportHalfDiag: number): void {
  const ambientCount = Math.floor((getSpawnRadius(viewportHalfDiag, state.geometry.maxRadius) * 2) / 140);
  for (let i = 0; i < ambientCount; i++) {
    spawnDust(state, viewportHalfDiag, Math.random());
  }
}

export function stepUniverse(state: UniverseState, ticks: number, viewportHalfDiag: number): boolean {
  if (ticks <= 0) return false;

  if (ticks <= ONLINE_TICK_LIMIT) {
    let planetChanged = false;
    for (let i = 0; i < ticks; i++) {
      if (stepOnlineTick(state, viewportHalfDiag)) {
        planetChanged = true;
      }
    }
    return planetChanged;
  }

  return stepOfflineCatchup(state, ticks, viewportHalfDiag);
}
