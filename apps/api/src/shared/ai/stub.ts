// The deterministic adapter: one fixed, labelled vision answer for local development.
import type { AiProvider } from './provider';

export const STUB_MODEL = 'stub-v1';

export const stubProvider: AiProvider = {
  model: STUB_MODEL,
  analyzeImages: async () => ({
    category: 'WASHROOM',
    severity: 'medium',
    confidence: 0.62,
    title: 'Leaking washroom tap (demo suggestion)',
    boxes: [{ frame: 0, box_2d: [300, 250, 700, 750] }],
  }),
};
