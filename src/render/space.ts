import { Application } from "pixi.js";

export interface Space {
  app: Application;
}

export async function createSpace(container: HTMLElement): Promise<Space> {
  const app = new Application();

  await app.init({
    resizeTo: container,
    background: "#000000",
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
    autoStart: false,
  });

  container.appendChild(app.canvas);

  return { app };
}
