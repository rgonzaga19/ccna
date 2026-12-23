import { z } from 'zod';

export const blueprintVersionSchema = z.enum(['v2.0', 'v1.1']);
export type BlueprintVersion = z.infer<typeof blueprintVersionSchema>;

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date in YYYY-MM-DD format');

const domainSchema = z.object({
  id: z.string().regex(/^\d+\.0$/),
  name: z.string().min(1),
  weight: z.number().min(0).max(100),
});

const subtopicSchema = z.object({
  id: z.string().regex(/^\d+\.\d+\.[a-z]$/),
  title: z.string().min(1),
});

const topicSchema = z.object({
  id: z.string().regex(/^\d+\.\d+$/),
  title: z.string().min(1),
  subtopics: z.array(subtopicSchema).optional(),
});

export const blueprintSchema = z
  .object({
    version: blueprintVersionSchema,
    effectiveFrom: isoDateSchema,
    lastExamDate: isoDateSchema.optional(),
    domains: z.array(domainSchema).min(1),
    topics: z.array(topicSchema).min(1),
  })
  .superRefine((bp, ctx) => {
    const weightSum = bp.domains.reduce((sum, d) => sum + d.weight, 0);
    if (weightSum !== 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['domains'],
        message: `Domain weights must sum to 100, got ${weightSum}`,
      });
    }
    const domainPrefixes = new Set(bp.domains.map((d) => d.id.split('.')[0]));
    for (const topic of bp.topics) {
      if (!domainPrefixes.has(topic.id.split('.')[0])) {
        ctx.addIssue({
          code: 'custom',
          path: ['topics'],
          message: `Topic ${topic.id} does not belong to any domain`,
        });
      }
      for (const sub of topic.subtopics ?? []) {
        if (!sub.id.startsWith(`${topic.id}.`)) {
          ctx.addIssue({
            code: 'custom',
            path: ['topics'],
            message: `Subtopic ${sub.id} does not match topic ${topic.id}`,
          });
        }
      }
    }
  });

export type Blueprint = z.infer<typeof blueprintSchema>;
export type Domain = z.infer<typeof domainSchema>;
export type Topic = z.infer<typeof topicSchema>;
export type Subtopic = z.infer<typeof subtopicSchema>;

export const topicIdSchema = z
  .string()
  .regex(/^\d+\.\d+(\.[a-z])?$/, 'Topic ID must look like "3.3" or "3.3.c"');

export const questionTypeSchema = z.enum([
  'single',
  'multi',
  'dragdrop',
  'fillblank',
  'exhibit',
  'cli-sim',
]);
export type QuestionType = z.infer<typeof questionTypeSchema>;

export const optionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type QuestionOption = z.infer<typeof optionSchema>;

export const exhibitSchema = z.object({
  kind: z.enum(['text', 'image']),
  content: z.string().min(1),
  caption: z.string().optional(),
});
export type Exhibit = z.infer<typeof exhibitSchema>;

export const questionSchema = z.object({
  id: z.string().min(1),
  topicId: topicIdSchema,
  type: questionTypeSchema,
  difficulty: z.number().int().min(1).max(3),
  stem: z.string().min(1),
  options: z.array(optionSchema).default([]),
  answer: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
  /** Extra accepted spellings for fill-in-the-blank answers (the main answer is always accepted). */
  acceptedAnswers: z.array(z.string().min(1)).optional(),
  explanation: z.string().min(1),
  whyWrong: z.record(z.string(), z.string()).default({}),
  exhibit: exhibitSchema.optional(),
  tags: z.array(z.string()).default([]),
  source: z.literal('original'),
  sourceRefs: z.array(z.string()).optional(),
  reviewed: z.boolean().default(false),
});
export type Question = z.infer<typeof questionSchema>;

export const flashcardTypeSchema = z.enum(['basic', 'cloze', 'command']);
export type FlashcardType = z.infer<typeof flashcardTypeSchema>;

export const flashcardSchema = z.object({
  id: z.string().min(1),
  topicId: topicIdSchema,
  type: flashcardTypeSchema,
  front: z.string().min(1),
  back: z.string().min(1),
  tags: z.array(z.string()).default([]),
  source: z.literal('original'),
  sourceRefs: z.array(z.string()).optional(),
  reviewed: z.boolean().default(false),
});
export type Flashcard = z.infer<typeof flashcardSchema>;

export const commonFaultSchema = z.object({
  fault: z.string().min(1),
  fix: z.string().min(1),
});

export const checkQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(1),
  options: z.array(optionSchema).min(2),
  answer: z.string().min(1),
  explanation: z.string().min(1),
});
export type CheckQuestion = z.infer<typeof checkQuestionSchema>;

export const lessonSchema = z.object({
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  examFocus: z.string().min(1),
  explanation: z.string().min(1),
  diagram: z.string().optional(),
  config: z.string().optional(),
  verify: z.string().optional(),
  commonFaults: z.array(commonFaultSchema).default([]),
  remember: z.array(z.string().min(1)).length(3),
  checkQuestions: z.array(checkQuestionSchema).length(3),
  sourceRefs: z.array(z.string()).optional(),
  reviewed: z.boolean().default(false),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const labTypeSchema = z.enum(['configure', 'troubleshoot', 'interpret']);
export type LabType = z.infer<typeof labTypeSchema>;

export const labSchema = z.object({
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  type: labTypeSchema,
  difficulty: z.number().int().min(1).max(3),
  summary: z.string().optional(),
  devices: z.array(z.unknown()).default([]),
  startingConfigs: z.record(z.string(), z.string()).default({}),
  expectedEndState: z.unknown().optional(),
  fault: z.unknown().optional(),
  hints: z.array(z.string()).default([]),
  sourceRefs: z.array(z.string()).optional(),
  reviewed: z.boolean().default(false),
});
export type Lab = z.infer<typeof labSchema>;

export const progressKindSchema = z.enum(['question', 'flashcard', 'lesson', 'lab']);
export type ProgressKind = z.infer<typeof progressKindSchema>;

export const whyMissedSchema = z.enum(['misread', 'knowledge-gap', 'confusion']);
export type WhyMissed = z.infer<typeof whyMissedSchema>;

export const confidenceSchema = z.enum(['guessed', 'unsure', 'sure']);
export type Confidence = z.infer<typeof confidenceSchema>;

export const questionReportSchema = z.object({
  id: z.string().min(1),
  questionId: z.string().min(1),
  reason: z.string().min(1),
  createdAt: z.string().min(1),
});
export type QuestionReport = z.infer<typeof questionReportSchema>;

export const userProgressSchema = z.object({
  id: z.string().min(1),
  kind: progressKindSchema,
  itemId: z.string().min(1),
  topicId: topicIdSchema,
  attempts: z.number().int().min(0).default(0),
  correct: z.number().int().min(0).default(0),
  lastSeenAt: z.string().optional(),
  ease: z.number().positive().optional(),
  intervalDays: z.number().min(0).optional(),
  dueAt: z.string().optional(),
  repetitions: z.number().int().min(0).optional(),
  lapses: z.number().int().min(0).optional(),
  introducedAt: z.string().optional(),
  bookmarked: z.boolean().default(false),
  completed: z.boolean().default(false),
  notes: z.string().optional(),
  /** For practice questions: was the most recent attempt correct? */
  lastCorrect: z.boolean().optional(),
  /** For practice questions: confidence chosen before answering. */
  confidence: confidenceSchema.optional(),
  whyMissed: whyMissedSchema.optional(),
  whyMissedNote: z.string().optional(),
});
export type UserProgress = z.infer<typeof userProgressSchema>;

export const studySessionKindSchema = z.enum([
  'practice',
  'mock',
  'flashcards',
  'lab',
  'subnetting',
  'learn',
]);
export type StudySessionKind = z.infer<typeof studySessionKindSchema>;

export const studySessionSchema = z.object({
  id: z.string().min(1),
  kind: studySessionKindSchema,
  blueprintVersion: blueprintVersionSchema,
  startedAt: z.string().min(1),
  endedAt: z.string().optional(),
  itemsAttempted: z.number().int().min(0).default(0),
  itemsCorrect: z.number().int().min(0).default(0),
  durationMs: z.number().int().min(0).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});
export type StudySession = z.infer<typeof studySessionSchema>;
