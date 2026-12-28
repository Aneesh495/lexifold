export const limits = Object.freeze({
  lengths: [3, 4, 5, 6, 7, 8], maxHorizon: 12, maxGuesses: 30000, maxAnswers: 12000,
  maxWeight: 100000000, maxImportBytes: 2 * 1024 * 1024,
});
export const locales = ['en-US', 'en-GB'];
export const modes = ['open', 'hints', 'consistent'];
export const priors = ['uniform', 'frequency'];

export function cleanGuess(value, length) {
  if (typeof value !== 'string') throw new Error('Enter a word first.');
  const word = value.trim().normalize('NFC');
  if (!/^[a-z]+$/i.test(word) || word.length !== length) {
    throw new Error(`Enter exactly ${length} English letters (A to Z).`);
  }
  return word.toLowerCase();
}

export function validateProfile(input) {
  if (!input || !locales.includes(input.locale)) throw new Error('Choose US or UK English.');
  if (!limits.lengths.includes(input.length)) throw new Error('Word length must be 3 to 8.');
  if (!Number.isInteger(input.horizon) || input.horizon < 1 || input.horizon > limits.maxHorizon) {
    throw new Error('Guess limit must be 1 to 12.');
  }
  if (!modes.includes(input.mode) || !priors.includes(input.prior)) throw new Error('Unknown rules or prior.');
  const { locale, length, horizon, mode, prior } = input;
  return { locale, length, horizon, mode, prior };
}

export function validatePack(input) {
  if (input?.version !== 1 || typeof input.name !== 'string' || !input.name.trim()
      || input.name.length > 60 || !locales.includes(input.locale)
      || !limits.lengths.includes(input.length)) throw new Error('Unsupported pack metadata.');
  if (!Array.isArray(input.guesses) || !input.guesses.length || input.guesses.length > limits.maxGuesses
      || !Array.isArray(input.answers) || !input.answers.length
      || input.answers.length > limits.maxAnswers) throw new Error('Pack is empty or exceeds the word counts.');
  const word = value => {
    const cleaned = cleanGuess(value, input.length);
    if (cleaned !== value) throw new Error('Pack words must be lowercase ASCII.');
    return cleaned;
  };
  const guesses = [...new Set(Array.from(input.guesses, word))].sort();
  const lookup = new Set(guesses);
  const answers = new Map();
  for (const entry of input.answers) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new Error('Use [word, weight] for each answer.');
    const [answer, weight] = entry;
    word(answer);
    if (!lookup.has(answer) || answers.has(answer)) throw new Error('Answers must be unique legal guesses.');
    if (!Number.isInteger(weight) || weight < 1 || weight > limits.maxWeight) {
      throw new Error('Answer weights must be positive integers up to 100,000,000.');
    }
    answers.set(answer, weight);
  }
  return { version: 1, name: input.name.trim(), locale: input.locale, length: input.length, guesses,
    answers: [...answers.entries()].sort(([a], [b]) => a < b ? -1 : 1) };
}

export const defaultProfile = { locale: 'en-US', length: 5, horizon: 6, mode: 'open', prior: 'uniform' };

export function tinyPack() {
  return validatePack({ version: 1, locale: 'en-US', length: 5, name: 'Lab sampler',
    guesses: 'apple apply allee ample angle ankle argle belle belly cable eagle ladle maple panel peels plane plate pleat plume shale slate stale steal tales'.split(' '),
    answers: [['apple', 6], ['apply', 2], ['ample', 2], ['angle', 4], ['ankle', 3], ['eagle', 5],
      ['ladle', 1], ['maple', 4], ['plate', 7], ['plume', 1], ['shale', 2], ['slate', 2]] });
}
