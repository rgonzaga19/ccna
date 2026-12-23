import type { Question, QuestionOption } from './schemas';

export type QuestionResponse = string | string[];

export const CONFIDENCE_OPTIONS: { value: 'guessed' | 'unsure' | 'sure'; label: string }[] = [
  { value: 'guessed', label: 'Guessed' },
  { value: 'unsure', label: 'Unsure' },
  { value: 'sure', label: 'Sure' },
];

/** Option IDs that make up the correct answer (empty for fill-in-the-blank). */
export function correctOptionIds(question: Question): string[] {
  if (Array.isArray(question.answer)) return question.answer;
  if (question.type === 'fillblank') return [];
  return [question.answer];
}

/** How many options a multiple-choice question expects ("choose two" means 2). */
export function multiSelectionCount(question: Question): number {
  return Array.isArray(question.answer) ? question.answer.length : 1;
}

export function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function cliTokens(value: string): string[] {
  return normalizeText(value)
    .replace(/[;,]/g, ' ')
    .split(' ')
    .filter(Boolean);
}

/**
 * Accepts IOS command abbreviations such as "sh ip int br" for "show ip interface brief".
 * Each typed word must be an exact word or a prefix of at least two letters.
 */
function cliTokensMatch(input: string[], target: string[]): boolean {
  if (input.length === 0 || input.length !== target.length) return false;
  return input.every((token, i) => {
    const full = target[i];
    if (token === full) return true;
    return token.length >= 2 && full.startsWith(token);
  });
}

/** Fill-in-the-blank marking: case-insensitive, ignores extra spaces, accepts listed variants. */
export function isFillBlankCorrect(question: Question, input: string): boolean {
  if (typeof question.answer !== 'string') return false;
  const normalizedInput = normalizeText(input);
  if (normalizedInput === '') return false;
  const accepted = [question.answer, ...(question.acceptedAnswers ?? [])];
  for (const candidate of accepted) {
    if (normalizedInput === normalizeText(candidate)) return true;
    // Abbreviation matching applies only to command questions (tagged "command").
    if (question.tags.includes('command')) {
      if (cliTokensMatch(cliTokens(input), cliTokens(candidate))) return true;
    }
  }
  return false;
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((value, i) => value === sortedB[i]);
}

export function isCorrectResponse(question: Question, response: QuestionResponse): boolean {
  switch (question.type) {
    case 'multi':
      return Array.isArray(response) && Array.isArray(question.answer) && sameSet(response, question.answer);
    case 'dragdrop':
      return (
        Array.isArray(response) &&
        Array.isArray(question.answer) &&
        response.length === question.answer.length &&
        response.every((value, i) => value === question.answer[i])
      );
    case 'fillblank':
      return typeof response === 'string' && isFillBlankCorrect(question, response);
    default:
      return typeof response === 'string' && response === question.answer;
  }
}

/** Human-readable correct answer for the feedback panel. */
export function answerText(question: Question): string {
  if (question.type === 'fillblank') {
    return Array.isArray(question.answer) ? question.answer.join(', ') : question.answer;
  }
  const ids = correctOptionIds(question);
  if (question.type === 'dragdrop') {
    return ids.map((id) => question.options.find((o) => o.id === id)?.text ?? id).join(' → ');
  }
  return ids.map((id) => question.options.find((o) => o.id === id)?.text ?? id).join('; ');
}

/** Wrong options with their explanation text, in the question's original option order. */
export function wrongOptionNotes(question: Question): { id: string; text: string; why: string }[] {
  const correct = new Set(correctOptionIds(question));
  return question.options
    .filter((o) => !correct.has(o.id))
    .map((o) => ({ id: o.id, text: o.text, why: question.whyWrong[o.id] ?? '' }))
    .filter((o) => o.why !== '');
}

export function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const PINNED_OPTION = /^(all|none) of the above\b/i;

export function isPinnedOption(option: QuestionOption): boolean {
  return PINNED_OPTION.test(option.text.trim());
}

/** Shuffles answer choices but keeps "All of the above" / "None of the above" at the end. */
export function shuffleOptions(options: QuestionOption[], rng: () => number): QuestionOption[] {
  const movable = options.filter((o) => !isPinnedOption(o));
  const pinned = options.filter((o) => isPinnedOption(o));
  return [...shuffled(movable, rng), ...pinned];
}

/**
 * Returns a display copy of the question with option order randomised.
 * Grading still uses option IDs, so the answer does not change.
 */
export function shuffleQuestionOptions(question: Question, seed: string): Question {
  if (question.options.length === 0) return question;
  const rng = mulberry32(hashSeed(`${seed}:${question.id}`));
  let options = shuffleOptions(question.options, rng);
  if (question.type === 'dragdrop' && Array.isArray(question.answer) && question.answer.length > 1) {
    // Drag-and-drop starts scrambled and must never start in the correct order.
    if (options.every((o, i) => o.id === question.answer[i])) {
      options = [...options.slice(1), options[0]];
    }
  }
  return { ...question, options };
}
