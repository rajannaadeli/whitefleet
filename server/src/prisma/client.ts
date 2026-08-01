import { PrismaClient } from '@prisma/client';

/** Transient Prisma error codes that are safe to retry (connection-level failures). */
const RETRYABLE_CODES = new Set(['P1001', 'P1008', 'P1017']);

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 150;

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function makeClient() {
  const client = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

  // Wrap every query operation with retry-on-transient-failure logic.
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ operation, model, args, query }) {
          let lastError: unknown;
          for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
              return await query(args);
            } catch (err: unknown) {
              lastError = err;
              const code =
                err instanceof Error && 'code' in err
                  ? (err as { code: string }).code
                  : null;

              if (code && RETRYABLE_CODES.has(code) && attempt < MAX_RETRIES) {
                const delay = BASE_DELAY_MS * Math.pow(2, attempt - 1); // 150ms, 300ms
                console.warn(
                  `[prisma] ${model}.${operation} failed with ${code} — retry ${attempt}/${MAX_RETRIES - 1} in ${delay}ms`,
                );
                await sleep(delay);
                continue;
              }

              throw err;
            }
          }
          throw lastError;
        },
      },
    },
  });
}

export const prismaClient = makeClient();

