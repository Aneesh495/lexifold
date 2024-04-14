import { Model } from '../src/model.mjs';

self.onmessage = ({ data }) => {
  const { pack, profile, history } = data;
  try {
    const model = new Model(pack, profile);
    const state = model.replay(history);
    const candidate = [...state.candidates].sort((a, b) => model.weights[b] - model.weights[a])[0];
    const guess = model.answerGuess[candidate];
    self.postMessage({ type: 'result', word: model.guesses[guess], status: 'Word-frequency pilot',
      branches: [...model.partition(state.candidates, guess)].map(([code, ids]) => ({ code,
        count: ids.length, mass: model.mass(ids) / model.mass(state.candidates) })) });
  } catch (error) {
    self.postMessage({ type: 'error', message: error.message });
  }
};
