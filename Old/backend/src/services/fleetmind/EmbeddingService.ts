import { logger } from '../../utils/logger';
import { config } from '../../config/env';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;
const MAX_BATCH_SIZE = 2048;
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000;

let openaiClient: { embeddings: { create: (params: { model: string; input: string[] }) => Promise<{ data: { embedding: number[] }[] }> } } | null = null;

async function getClient(): Promise<NonNullable<typeof openaiClient> | null> {
    if (openaiClient) return openaiClient;

    const apiKey = config.fleetMind.openaiApiKey;
    if (!apiKey) {
        logger.warn('[EmbeddingService] OPENAI_API_KEY is not configured — embedding disabled');
        return null;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic import typing
    const OpenAI = (await import('openai')).default as any;
    openaiClient = new OpenAI({ apiKey }) as NonNullable<typeof openaiClient>;
    return openaiClient;
}

async function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Embed a single query string. Returns a 1536-dim vector, or null if embedding is unavailable.
 */
export async function embedQuery(text: string): Promise<number[] | null> {
    const results = await embedBatch([text]);
    if (results === null) return null;
    return results[0];
}

/**
 * Embed multiple texts in batches of up to 2048.
 * Retries with exponential backoff on 429/5xx.
 * Returns null if the OpenAI client is not configured.
 */
export async function embedBatch(texts: string[]): Promise<number[][] | null> {
    if (texts.length === 0) return [];

    const client = await getClient();
    if (client === null) return null;

    const results: number[][] = [];

    for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
        const batch = texts.slice(i, i + MAX_BATCH_SIZE);
        const embeddings = await embedWithRetry(batch, client);
        results.push(...embeddings);
    }

    return results;
}

async function embedWithRetry(
    texts: string[],
    client: NonNullable<typeof openaiClient>
): Promise<number[][]> {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
            const response = await client.embeddings.create({
                model: EMBEDDING_MODEL,
                input: texts
            });
            return response.data.map(d => d.embedding);
        } catch (error: unknown) {
            const status = (error as { status?: number }).status;
            const isRetryable = status === 429 || (status !== undefined && status >= 500);

            if (!isRetryable || attempt === MAX_RETRIES - 1) {
                logger.error('[EmbeddingService] Embedding failed after retries', {
                    attempt: attempt + 1,
                    textsCount: texts.length,
                    status,
                    error: error instanceof Error ? error.message : String(error)
                });
                // v15 T7-05: 401/403 = auth error permanente (key revocada/expirada).
                // BullMQ no debe re-intentar; marcar el error como unrecoverable para que
                // el worker lo mueva a dead letter sin generar retry storm.
                if (status === 401 || status === 403) {
                    const permanentErr = new Error(
                        `Embedding auth error (${status}) — check OPENAI_API_KEY`
                    ) as Error & { unrecoverable?: boolean };
                    permanentErr.unrecoverable = true;
                    throw permanentErr;
                }
                throw error;
            }

            const delay = BASE_DELAY_MS * Math.pow(2, attempt);
            logger.warn('[EmbeddingService] Retrying embedding request', {
                attempt: attempt + 1,
                status,
                delayMs: delay
            });
            await sleep(delay);
        }
    }

    throw new Error('Unreachable');
}

export { EMBEDDING_DIMENSIONS };
