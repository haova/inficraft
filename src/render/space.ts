import { Application, Container } from "pixi.js";

export interface Space {
  app: Application;
  worldLayer: Container;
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

  const worldLayer = new Container();
  const centerWorld = () => {
    worldLayer.position.set(app.screen.width * 0.5, app.screen.height * 0.5);
  };
  centerWorld();
  app.renderer.on("resize", centerWorld);
  app.stage.addChild(worldLayer);

  container.appendChild(app.canvas);

  return { app, worldLayer };
}
