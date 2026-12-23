/**
 * Schemas for Domain 5 practice content (topics 5.1 to 5.6).
 * Data shapes only. No JSON imports here, so the content validator can use these safely.
 */
import { z } from 'zod';
import { topicIdSchema } from './schemas';

export const explainedOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  explanation: z.string().min(1),
});
export type ExplainedOption = z.infer<typeof explainedOptionSchema>;

export const plainOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type PlainOption = z.infer<typeof plainOptionSchema>;

/* Topic 5.2: pick the best prompt */
export const promptSelectionSchema = z.object({
  kind: z.literal('prompt-selection'),
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  task: z.string().min(1),
  notes: z.array(z.string().min(1)).default([]),
  options: z.array(explainedOptionSchema).min(3).max(4),
  answerId: z.string().min(1),
  takeaway: z.string().min(1),
  reviewed: z.boolean().default(false),
});
export type PromptSelectionItem = z.infer<typeof promptSelectionSchema>;

/* Topic 5.1: review an AI assistant output */
export const reviewDecisionSchema = z.enum(['accept', 'modify', 'reject']);
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>;

export const assistantReviewSchema = z.object({
  kind: z.literal('assistant-review'),
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  scenario: z.string().min(1),
  assistantOutput: z.string().min(1),
  decisionExplanations: z.object({
    accept: z.string().min(1),
    modify: z.string().min(1),
    reject: z.string().min(1),
  }),
  answerDecision: reviewDecisionSchema,
  reasons: z.array(explainedOptionSchema).min(3).max(4),
  answerReasonId: z.string().min(1),
  explanation: z.string().min(1),
  reviewed: z.boolean().default(false),
});
export type AssistantReviewItem = z.infer<typeof assistantReviewSchema>;

/* Topic 5.6: parse a syslog line */
export const syslogItemSchema = z.object({
  kind: z.literal('syslog-line'),
  id: z.string().min(1),
  topicId: topicIdSchema,
  line: z.string().min(1),
  reviewed: z.boolean().default(false),
});
export type SyslogItem = z.infer<typeof syslogItemSchema>;

/* Topics 5.3 and 5.4: flash modules */
export const flashCardSchema = z.object({
  id: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
});
export type FlashCard = z.infer<typeof flashCardSchema>;

export const flashCheckSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  options: z.array(plainOptionSchema).min(2).max(4),
  answerId: z.string().min(1),
  explanation: z.string().min(1),
});
export type FlashCheck = z.infer<typeof flashCheckSchema>;

export const flashModuleSchema = z.object({
  kind: z.literal('flash'),
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  cards: z.array(flashCardSchema).min(3),
  checks: z.array(flashCheckSchema).min(3),
  reviewed: z.boolean().default(false),
});
export type FlashModule = z.infer<typeof flashModuleSchema>;

/* Topic 5.5: mini Ansible lab */
export const ansibleTaskSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(['predict', 'fix']),
  title: z.string().min(1),
  playbook: z.string().min(1),
  question: z.string().min(1),
  options: z.array(explainedOptionSchema).min(3).max(4),
  answerId: z.string().min(1),
  explanation: z.string().min(1),
});
export type AnsibleTask = z.infer<typeof ansibleTaskSchema>;

export const ansibleModuleSchema = z.object({
  kind: z.literal('ansible'),
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  summary: z.string().min(1),
  intro: z.string().min(1),
  tip: z.string().optional(),
  tasks: z.array(ansibleTaskSchema).min(3),
  reviewed: z.boolean().default(false),
});
export type AnsibleModule = z.infer<typeof ansibleModuleSchema>;

export const aiItemSchema = z.discriminatedUnion('kind', [
  promptSelectionSchema,
  assistantReviewSchema,
  syslogItemSchema,
  flashModuleSchema,
  ansibleModuleSchema,
]);
export type AiItem = z.infer<typeof aiItemSchema>;
