import type { IncomingMessage, ServerResponse } from 'http';
import { app, ensureDatabaseSeeded } from '../server.ts';

let seededOnce: Promise<void> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!seededOnce) {
    seededOnce = ensureDatabaseSeeded().catch((err) => {
      seededOnce = null;
      console.warn('Serverless warmup notice:', err instanceof Error ? err.message : err);
    });
  }
  await seededOnce;
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
