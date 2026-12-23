/**
 * Loads the Domain 5 practice content and provides grading helpers.
 * All content is original exam practice, not vendor documentation.
 */
import {
  aiItemSchema,
  type AiItem,
  type AnsibleModule,
  type AnsibleTask,
  type AssistantReviewItem,
  type ExplainedOption,
  type FlashModule,
  type PlainOption,
  type PromptSelectionItem,
  type ReviewDecision,
  type SyslogItem,
} from './aiSchemas';
import rawPrompts from '../data/content/ai/prompt-selection.json';
import rawReviews from '../data/content/ai/assistant-review.json';
import rawSyslog from '../data/content/ai/syslog-lines.json';
import rawModules from '../data/content/ai/modules.json';

const rawAi: unknown[] = [
  ...(rawPrompts as unknown[]),
  ...(rawReviews as unknown[]),
  ...(rawSyslog as unknown[]),
  ...(rawModules as unknown[]),
];

function parseAiItems(raw: unknown[]): AiItem[] {
  return raw.map((item, i) => {
    const parsed = aiItemSchema.safeParse(item);
    if (!parsed.success) {
      const label =
        item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      throw new Error(`Invalid AI content (${label}): ${parsed.error.message}`);
    }
    return parsed.data;
  });
}

export const builtinAiItems: AiItem[] = parseAiItems(rawAi);

export const promptSelections: PromptSelectionItem[] = builtinAiItems.filter(
  (x): x is PromptSelectionItem => x.kind === 'prompt-selection',
);
export const assistantReviews: AssistantReviewItem[] = builtinAiItems.filter(
  (x): x is AssistantReviewItem => x.kind === 'assistant-review',
);
export const syslogLines: SyslogItem[] = builtinAiItems.filter((x): x is SyslogItem => x.kind === 'syslog-line');
export const flashModules: FlashModule[] = builtinAiItems.filter((x): x is FlashModule => x.kind === 'flash');
export const ansibleModules: AnsibleModule[] = builtinAiItems.filter((x): x is AnsibleModule => x.kind === 'ansible');

export function getAiModule(id: string): FlashModule | AnsibleModule | undefined {
  return (
    flashModules.find((m) => m.id === id) ??
    ansibleModules.find((m) => m.id === id)
  );
}

/* ------------------------------------------------------------------ */
/* Grading                                                             */
/* ------------------------------------------------------------------ */

export interface ChoiceGrade {
  correct: boolean;
  answerId: string;
  answerText: string;
  chosen: { id: string; text: string; explanation?: string } | null;
}

/** Grade one authored multiple-choice item (options may carry an explanation). */
export function gradeChoice(
  options: (PlainOption & { explanation?: string })[],
  answerId: string,
  choiceId: string | null,
): ChoiceGrade {
  const answer = options.find((o) => o.id === answerId);
  const chosen = choiceId ? (options.find((o) => o.id === choiceId) ?? null) : null;
  return {
    correct: choiceId !== null && choiceId === answerId,
    answerId,
    answerText: answer?.text ?? '',
    chosen,
  };
}

export function gradePromptSelection(item: PromptSelectionItem, choiceId: string | null): ChoiceGrade {
  return gradeChoice(item.options, item.answerId, choiceId);
}

export function gradeAnsibleTask(task: AnsibleTask, choiceId: string | null): ChoiceGrade {
  return gradeChoice(task.options, task.answerId, choiceId);
}

export interface ReviewGrade {
  correct: boolean;
  decisionCorrect: boolean;
  reasonCorrect: boolean;
  chosenDecision: ReviewDecision | null;
  answerDecision: ReviewDecision;
  chosenDecisionExplanation: string;
  answerDecisionExplanation: string;
  chosenReason: ExplainedOption | null;
  answerReason: ExplainedOption | null;
  explanation: string;
}

/** Grade an AI assistant review: the learner picks a decision (accept/modify/reject) and a reason. */
export function gradeAssistantReview(
  item: AssistantReviewItem,
  decision: ReviewDecision | null,
  reasonId: string | null,
): ReviewGrade {
  const answerReason = item.reasons.find((r) => r.id === item.answerReasonId) ?? null;
  const chosenReason = reasonId ? (item.reasons.find((r) => r.id === reasonId) ?? null) : null;
  const decisionCorrect = decision === item.answerDecision;
  const reasonCorrect = reasonId !== null && reasonId === item.answerReasonId;
  return {
    correct: decisionCorrect && reasonCorrect,
    decisionCorrect,
    reasonCorrect,
    chosenDecision: decision,
    answerDecision: item.answerDecision,
    chosenDecisionExplanation: decision ? item.decisionExplanations[decision] : '',
    answerDecisionExplanation: item.decisionExplanations[item.answerDecision],
    chosenReason,
    answerReason,
    explanation: item.explanation,
  };
}

export const REVIEW_DECISIONS: { id: ReviewDecision; label: string; hint: string }[] = [
  { id: 'accept', label: 'Accept', hint: 'Use the diagnosis and fix as written.' },
  { id: 'modify', label: 'Modify', hint: 'Keep part of it and change the rest before you use it.' },
  { id: 'reject', label: 'Reject', hint: 'Do not use it.' },
];

export const REVIEW_DECISION_LABELS: Record<ReviewDecision, string> = {
  accept: 'Accept',
  modify: 'Modify',
  reject: 'Reject',
};
