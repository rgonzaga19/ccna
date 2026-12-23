import { lessonSchema, type Lesson } from './schemas';
import domain2Raw from '../data/content/lessons/domain2.json';
import domain3Raw from '../data/content/lessons/domain3.json';

function parseLessons(raw: unknown[]): Lesson[] {
  return raw.map((item, i) => {
    const parsed = lessonSchema.safeParse(item);
    if (!parsed.success) {
      throw new Error(`Invalid lesson at index ${i}: ${parsed.error.message}`);
    }
    return parsed.data;
  });
}

export const lessons: Lesson[] = parseLessons([...(domain2Raw as unknown[]), ...(domain3Raw as unknown[])]);

const byTopicId = new Map<string, Lesson>();
for (const lesson of lessons) {
  if (!byTopicId.has(lesson.topicId)) byTopicId.set(lesson.topicId, lesson);
}

/** Returns the first lesson for a topic ID (for example "3.3" or "3.3.c" when a lesson uses a subtopic ID). */
export function lessonForTopic(topicId: string): Lesson | undefined {
  return byTopicId.get(topicId);
}
