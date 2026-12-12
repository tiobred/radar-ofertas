/** Utilidades HTTP comuns aos conectores. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Erro de loja com mensagem segura para log (nunca inclui URL assinada ou segredo). */
export class StoreError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'StoreError';
  }
}

export interface RetryOptions {
  retries?: number; // padrão 2
  baseDelayMs?: number; // padrão 500 (500, 1000…)
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Retry exponencial curto só para erros temporários (rate limit, 5xx, falha de rede). */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  const base = opts.baseDelayMs ?? 500;
  const sleep = opts.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const retryable = (err instanceof StoreError && err.retryable) || (err instanceof TypeError && !(err instanceof StoreError));
      if (!retryable || attempt >= retries) throw err;
      await sleep(base * 2 ** attempt);
    }
  }
}

/** Mensagem curta e segura de qualquer erro. */
export function errorMessage(err: unknown): string {
  if (err instanceof StoreError) return err.message;
  if (err instanceof Error) return err.name === 'TimeoutError' || err.name === 'AbortError' ? 'timeout' : err.name;
  return 'erro desconhecido';
}
