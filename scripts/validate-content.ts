import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { blueprintSchema } from '../src/lib/schemas';
import { validateContent, printCoverage, type RawContent } from '../src/lib/validateContent';
import type { Blueprint, BlueprintVersion } from '../src/lib/schemas';

const root = resolve(process.cwd());
const blueprintsDir = join(root, 'src', 'data', 'blueprints');
const contentDir = join(root, 'src', 'data', 'content');

function readBlueprint(version: BlueprintVersion): Blueprint {
  const file = join(blueprintsDir, `${version}.json`);
  return blueprintSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
}

function readContentFolder(kind: keyof RawContent): unknown[] {
  const dir = join(contentDir, kind);
  if (!existsSync(dir)) return [];
  const items: unknown[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.json')) continue;
    const data = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    if (Array.isArray(data)) items.push(...data);
    else {
      console.error(`Content file ${kind}/${name} must contain a JSON array.`);
      process.exit(1);
    }
  }
  return items;
}

const blueprints = [readBlueprint('v2.0'), readBlueprint('v1.1')];
const raw: RawContent = {
  questions: readContentFolder('questions'),
  flashcards: readContentFolder('flashcards'),
  lessons: readContentFolder('lessons'),
  labs: readContentFolder('labs'),
  ai: readContentFolder('ai'),
};

const result = validateContent(blueprints, raw);
console.log(printCoverage(result.coverage));

if (result.ok) {
  console.log(
    `\nContent validation passed (${raw.questions.length} questions, ${raw.flashcards.length} flashcards, ${raw.lessons.length} lessons, ${raw.labs.length} labs, ${raw.ai?.length ?? 0} AI items).`,
  );
  process.exit(0);
} else {
  console.error(`\nContent validation failed with ${result.errors.length} error(s):`);
  for (const err of result.errors) console.error(`- ${err}`);
  process.exit(1);
}
