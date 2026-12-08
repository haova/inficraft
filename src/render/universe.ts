import { Graphics, type Container } from "pixi.js";
import type { UniverseState } from "../systems/universe.ts";

export interface UniverseRenderer {
  planetGraphics: Graphics;
  dustGraphics: Graphics;
  effectsGraphics: Graphics;
  renderedPlanetSize: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createUniverseRenderer(worldLayer: Container): UniverseRenderer {
  const dustGraphics = new Graphics();
  const planetGraphics = new Graphics();
  const effectsGraphics = new Graphics();
  worldLayer.addChild(dustGraphics, planetGraphics, effectsGraphics);

  return {
    planetGraphics,
    dustGraphics,
    effectsGraphics,
    renderedPlanetSize: -1,
  };
}

export function renderUniverse(renderer: UniverseRenderer, state: UniverseState, tickProgress: number): void {
  if (renderer.renderedPlanetSize !== state.planet.size) {
    renderer.planetGraphics.clear();
    renderer.planetGraphics.poly(state.geometry.vertices, true).fill(0xe8ecf8);
    renderer.renderedPlanetSize = state.planet.size;
  }

  renderer.planetGraphics.rotation = lerp(state.prevPlanetRotation, state.planetRotation, tickProgress);
  renderer.planetGraphics.position.set(
    lerp(state.prevRecoilX, state.recoilX, tickProgress),
    lerp(state.prevRecoilY, state.recoilY, tickProgress),
  );

  const dustG = renderer.dustGraphics;
  dustG.clear();
  for (const particle of state.dust) {
    const rx = lerp(particle.prevX, particle.x, tickProgress);
    const ry = lerp(particle.prevY, particle.y, tickProgress);
    dustG.circle(rx, ry, particle.radius).fill({ color: 0xdbeafe, alpha: particle.alpha });
  }

  const effectsG = renderer.effectsGraphics;
  effectsG.clear();
  for (const impact of state.impacts) {
    const progress = Math.min(1, (impact.age + tickProgress) / impact.maxAge);
    const alpha = (1 - progress) * 0.8;
    const ringRadius = 1.5 + progress * 11;
    effectsG.circle(impact.x, impact.y, ringRadius).stroke({ width: 1.2, color: 0xffffff, alpha });
  }
}
