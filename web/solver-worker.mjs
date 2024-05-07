import { Model } from '../src/model.mjs';
import { inspectRecommendation } from '../src/policy.mjs';

self.onmessage = ({ data }) => {
  const { pack, profile, history, objective, budget, probe } = data;
  try {
    const model = new Model(pack, profile);
    const state = model.replay(history);
    const result = inspectRecommendation(model, state, { objective, budget, probe,
      onProgress: progress => self.postMessage({ type: 'progress', ...progress }) });
    self.postMessage({ type: 'result', ...result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  }
};
