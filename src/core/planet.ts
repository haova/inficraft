import type { EntityBase } from "./entity.ts";

export const ENTITY_X_ID = "e6f637c0-909b-45b2-8f44-8d0ef533b775";
export const PLANET_SECTOR_COUNT = 64;
export const PLANET_UNIT_RADIUS = 2.5;

export interface Point {
  x: number;
  y: number;
}

export interface PlanetEntity extends EntityBase {
  kind: "planet";
  size: number;
  sectorAreas: number[];
}

export interface PlanetGeometry {
  vertices: Point[];
  edgeLengths: number[];
  perimeter: number;
  maxRadius: number;
}

export function createPlanetX(createdAtTick: number): PlanetEntity {
  const initialArea = 1 / PLANET_SECTOR_COUNT;
  return {
    id: ENTITY_X_ID,
    kind: "planet",
    x: 0,
    y: 0,
    createdAtTick,
    size: 1,
    sectorAreas: Array.from({ length: PLANET_SECTOR_COUNT }, () => initialArea),
  };
}

export function isPlanetEntity(value: unknown): value is PlanetEntity {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<PlanetEntity>;
  return (
    typeof candidate.id === "string" &&
    candidate.kind === "planet" &&
    typeof candidate.x === "number" &&
    typeof candidate.y === "number" &&
    typeof candidate.createdAtTick === "number" &&
    typeof candidate.size === "number" &&
    Array.isArray(candidate.sectorAreas) &&
    candidate.sectorAreas.length >= 3 &&
    candidate.sectorAreas.every((area) => typeof area === "number" && Number.isFinite(area) && area > 0)
  );
}

export function computePlanetGeometry(planet: PlanetEntity): PlanetGeometry {
  const count = planet.sectorAreas.length;
  const stepAngle = (Math.PI * 2) / count;
  const vertices: Point[] = new Array(count);
  let maxRadius = 0;

  for (let i = 0; i < count; i++) {
    const angle = i * stepAngle;
    const radius = PLANET_UNIT_RADIUS * Math.sqrt(count * planet.sectorAreas[i]);
    if (radius > maxRadius) maxRadius = radius;
    vertices[i] = {
      x: planet.x + radius * Math.cos(angle),
      y: planet.y + radius * Math.sin(angle),
    };
  }

  const edgeLengths: number[] = new Array(count);
  let perimeter = 0;

  for (let i = 0; i < count; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % count];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    edgeLengths[i] = length;
    perimeter += length;
  }

  return { vertices, edgeLengths, perimeter, maxRadius };
}

function shortestAngleDiff(a: number, b: number): number {
  let diff = (a - b) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

export function settleImpactZone(planet: PlanetEntity, hitAngle: number, maxSteps: number = 48): void {
  const areas = planet.sectorAreas;
  const count = areas.length;
  if (count < 3) return;

  const stepAngle = (Math.PI * 2) / count;
  const centerIndex = ((Math.round(hitAngle / stepAngle) % count) + count) % count;
  const maxRatio = 1 + 0.35 / (1 + Math.sqrt(Math.max(0, planet.size - 1)) * 0.15);

  const queue: number[] = [];
  const queued = new Set<number>();
  for (let offset = -2; offset <= 2; offset++) {
    const idx = (centerIndex + offset + count) % count;
    queue.push(idx);
    queued.add(idx);
  }

  let steps = 0;
  while (queue.length > 0 && steps < maxSteps) {
    const i = queue.shift()!;
    queued.delete(i);
    steps++;

    const left = (i - 1 + count) % count;
    const right = (i + 1) % count;

    for (const neighbor of [left, right]) {
      const excess = areas[i] - areas[neighbor] * maxRatio;
      if (excess > 1e-6) {
        const flow = (excess / (1 + maxRatio)) * 0.5;
        areas[i] -= flow;
        areas[neighbor] += flow;
        if (!queued.has(neighbor)) {
          queue.push(neighbor);
          queued.add(neighbor);
        }
        if (!queued.has(i)) {
          queue.push(i);
          queued.add(i);
        }
      }
    }
  }
}

export function stickAreaAtAngle(planet: PlanetEntity, hitAngle: number, addedArea: number = 1): void {
  const count = planet.sectorAreas.length;
  const stepAngle = (Math.PI * 2) / count;
  const meanRadius = PLANET_UNIT_RADIUS * Math.sqrt(planet.size);
  const contactHalfAngle = Math.min(
    Math.PI * 0.45,
    Math.max(stepAngle * 1.1, Math.atan2(PLANET_UNIT_RADIUS, meanRadius)),
  );

  const weights = new Array<number>(count).fill(0);
  let totalWeight = 0;

  for (let i = 0; i < count; i++) {
    const sectorAngle = i * stepAngle;
    const dist = shortestAngleDiff(sectorAngle, hitAngle);
    if (dist < contactHalfAngle) {
      const weight = Math.cos((dist / contactHalfAngle) * (Math.PI * 0.5)) ** 2;
      weights[i] = weight;
      totalWeight += weight;
    }
  }

  if (totalWeight <= 0) {
    const nearest = Math.round(((hitAngle % (Math.PI * 2)) + Math.PI * 2) / stepAngle) % count;
    planet.sectorAreas[nearest] += addedArea;
  } else {
    for (let i = 0; i < count; i++) {
      if (weights[i] > 0) {
        planet.sectorAreas[i] += (addedArea * weights[i]) / totalWeight;
      }
    }
  }

  planet.size += addedArea;
  settleImpactZone(planet, hitAngle);
}

export function getEdgeMidAngle(sectorCount: number, edgeIndex: number): number {
  return ((edgeIndex + 0.5) * Math.PI * 2) / sectorCount;
}
