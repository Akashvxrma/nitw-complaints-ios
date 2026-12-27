// Which model adapter serves a request. Both adapters return untrusted JSON: the caller validates it with Zod.
import { UnavailableError } from '@complaints/shared';
import type { Config } from '../config';
import { createGemini } from './gemini';
import { stubProvider } from './stub';

export type Frame = { mimeType: string; data: Uint8Array };

export type AiProvider = {
  model: string;
  analyzeImages(frames: Frame[]): Promise<unknown>;
};

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

/** Fails closed outside development: a stub there would present invented findings as analysis. */
export function aiProvider(config: Config): AiProvider {
  const selected = config.AI_PROVIDER ?? (config.GEMINI_API_KEY ? 'gemini' : 'stub');
  if (selected === 'gemini' && config.GEMINI_API_KEY) {
    return createGemini(config.GEMINI_API_KEY, config.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL, config.GEMINI_API_BASE);
  }
  if (config.ENVIRONMENT !== 'development') throw new UnavailableError('AI assist is not configured');
  return stubProvider;
}
