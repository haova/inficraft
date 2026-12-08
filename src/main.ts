import { initDb } from "./core/db.ts";

async function bootstrap(): Promise<void> {
  const { schemaVersion, issue } = await initDb();
  if (issue) {
    console.error("[World Issue][DB]", issue);
  } else {
    console.info(`[Inficraft] DB ready (schemaVersion: ${schemaVersion})`);
  }
}

void bootstrap();
