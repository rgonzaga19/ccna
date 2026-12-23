import { flashcardSchema, type Flashcard, type FlashcardType } from './schemas';
import { hasCloze } from './flashcards';

export const CSV_HEADER = 'topicId,type,front,back,tags';

const TYPES: FlashcardType[] = ['basic', 'cloze', 'command'];

/** Splits CSV text into rows of fields. Handles quoted fields with commas, quotes, and newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else if (ch === '\r') {
      // ignore, \n ends the row
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function escapeField(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function flashcardsToCsv(cards: Flashcard[]): string {
  const lines = [CSV_HEADER];
  for (const card of cards) {
    lines.push(
      [
        card.topicId,
        card.type,
        card.front,
        card.back,
        card.tags.join(';'),
      ]
        .map(escapeField)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}

export interface CsvImportResult {
  cards: Flashcard[];
  errors: string[];
}

/**
 * Parses flashcards from CSV text.
 * Expected columns: topicId,type,front,back,tags (tags separated by ";" or "|"). A header row is optional.
 */
export function parseFlashcardsCsv(
  text: string,
  validTopics: Set<string>,
  idBase: string,
): CsvImportResult {
  const cards: Flashcard[] = [];
  const errors: string[] = [];
  const rows = parseCsv(text);
  if (rows.length === 0) {
    return { cards, errors: ['The CSV is empty.'] };
  }
  let start = 0;
  if (rows[0][0]?.trim().toLowerCase() === 'topicid') start = 1;

  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    const rowNo = r + 1;
    if (row.length < 4) {
      errors.push(`Row ${rowNo}: expected at least 4 columns (topicId,type,front,back,tags).`);
      continue;
    }
    const topicId = row[0].trim();
    const type = row[1].trim().toLowerCase();
    const front = row[2].trim();
    const back = row[3].trim();
    const tags = (row[4] ?? '')
      .split(/[;|]/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    if (!validTopics.has(topicId)) {
      errors.push(`Row ${rowNo}: unknown topic ID "${topicId}".`);
      continue;
    }
    if (!TYPES.includes(type as FlashcardType)) {
      errors.push(`Row ${rowNo}: type must be basic, cloze, or command (got "${type}").`);
      continue;
    }
    if (type === 'cloze' && !hasCloze(front)) {
      errors.push(`Row ${rowNo}: a cloze card needs {{c1::...}} in the front.`);
      continue;
    }
    const parsed = flashcardSchema.safeParse({
      id: `${idBase}-${r - start + 1}`,
      topicId,
      type,
      front,
      back,
      tags,
      source: 'original',
      reviewed: false,
    });
    if (!parsed.success) {
      errors.push(`Row ${rowNo}: ${parsed.error.issues[0]?.message ?? 'invalid card'}.`);
      continue;
    }
    cards.push(parsed.data);
  }

  return { cards, errors };
}

/** Builds a safe file name for the exported CSV. */
export function csvFileName(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `ccna-flashcards-${y}-${m}-${d}.csv`;
}
