import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03']);

function isTransientIdleError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  if (e.code && TRANSIENT_IDLE_CODES.has(e.code)) return true;
  const msg = (e.message || '').toLowerCase();
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('terminating connection due to administrator command') ||
    msg.includes('connection closed')
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const isServerless =
      process.env.VERCEL === '1' ||
      Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
      process.env.SERVERLESS === 'true';

    const databaseUrl = (process.env.DATABASE_URL || '').trim();
    const useSsl =
      process.env.PG_SSL === 'true' ||
      databaseUrl.includes('sslmode=require') ||
      databaseUrl.includes('ssl=true');

    const parsedMax = Number(process.env.PG_POOL_MAX);
    const poolMax = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : isServerless ? 3 : 20;

    const poolConfig: PoolConfig = {
      ...(databaseUrl
        ? { connectionString: databaseUrl }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
          }),
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: poolMax,
      idleTimeoutMillis: isServerless ? 5000 : 15000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: isServerless,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    };

    global._postgresPool = new Pool(poolConfig);

    global._postgresPool.on('connect', (client) => {
      client.on('error', (err) => {
        if (!isTransientIdleError(err)) {
          console.warn('SQL client notice:', err.message);
        }
      });
    });

    global._postgresPool.on('error', (err) => {
      // Cloud SQL / serverless pooler idle drops are evicted automatically by pg.Pool;
      // only warn concisely for non-transient errors instead of dumping raw client/socket objects.
      if (!isTransientIdleError(err)) {
        console.warn('SQL pool notice:', err.message);
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
