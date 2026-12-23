import Dexie, { type Table } from 'dexie';
import type { Flashcard, QuestionReport, StudySession, UserProgress } from './schemas';

/**
 * Local-only storage. All study data stays on the device.
 * Each table has a string primary key so progress survives schema upgrades.
 */
export class ReviewerDatabase extends Dexie {
  progress!: Table<UserProgress, string>;
  sessions!: Table<StudySession, string>;
  customCards!: Table<Flashcard, string>;
  questionReports!: Table<QuestionReport, string>;

  constructor(name = 'ccna-reviewer') {
    super(name);
    this.version(1).stores({
      progress: 'id, kind, itemId, topicId, dueAt, bookmarked',
      sessions: 'id, kind, startedAt, blueprintVersion',
    });
    // v2 adds custom (user-created or imported) flashcards.
    this.version(2).stores({
      progress: 'id, kind, itemId, topicId, dueAt, bookmarked',
      sessions: 'id, kind, startedAt, blueprintVersion',
      customCards: 'id, topicId',
    });
    // v3 adds local "Report an error" notes for practice questions.
    this.version(3).stores({
      progress: 'id, kind, itemId, topicId, dueAt, bookmarked',
      sessions: 'id, kind, startedAt, blueprintVersion',
      customCards: 'id, topicId',
      questionReports: 'id, questionId, createdAt',
    });
  }
}

export const db = new ReviewerDatabase();
