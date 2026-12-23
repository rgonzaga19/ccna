import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { lessonForTopic } from '../../lib/lessons';
import { useLessonProgress } from '../../lib/lessonProgress';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import type { CheckQuestion } from '../../lib/types';
import { Diagram } from '../../components/diagrams/Diagram';

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-slate-100">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code key={i} className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[0.9em] text-sky-300">
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, bi) => {
        const lines = block.split('\n').filter((l) => l.trim() !== '');
        if (lines.length === 0) return null;
        const isList = lines.every((l) => /^(\d+\.|-)\s/.test(l));
        if (isList) {
          const items = lines.map((l) => l.replace(/^(\d+\.|-)\s/, ''));
          if (/^\d+\./.test(lines[0])) {
            return (
              <ol key={bi} className="list-decimal space-y-1 pl-5 marker:text-slate-500">
                {items.map((it, i) => (
                  <li key={i}>
                    <Inline text={it} />
                  </li>
                ))}
              </ol>
            );
          }
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5 marker:text-slate-500">
              {items.map((it, i) => (
                <li key={i}>
                  <Inline text={it} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <div key={bi} className="space-y-2">
            {lines.map((line, i) => (
              <p key={i}>
                <Inline text={line} />
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h3>
      {children}
    </section>
  );
}

function CheckQuestionCard({ question, index }: { question: CheckQuestion; index: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const answered = selected !== null;
  const isCorrect = selected === question.answer;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <p className="text-sm font-medium text-slate-100">
        <span className="mr-2 text-xs font-semibold text-sky-400">Q{index + 1}</span>
        <Inline text={question.prompt} />
      </p>
      <div className="mt-3 space-y-2">
        {question.options.map((opt) => {
          const isAnswer = opt.id === question.answer;
          const isPicked = opt.id === selected;
          let cls = 'border-slate-700 bg-slate-800/50 text-slate-200 hover:border-sky-500/60';
          if (answered) {
            if (isAnswer) cls = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-100';
            else if (isPicked) cls = 'border-rose-500/60 bg-rose-500/10 text-rose-100';
            else cls = 'border-slate-800 bg-slate-900 text-slate-500';
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => setSelected(opt.id)}
              className={`block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default ${cls}`}
            >
              <span className="mr-2 font-mono text-xs uppercase opacity-70">{opt.id}</span>
              <Inline text={opt.text} />
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-sm" role="status">
          <p className={isCorrect ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'}>
            {isCorrect ? 'Correct.' : 'Not quite. Look at the highlighted answer.'}
          </p>
          <p className="mt-1 text-slate-300">
            <Inline text={question.explanation} />
          </p>
        </div>
      )}
    </div>
  );
}

export default function LessonPage() {
  const { topicId = '' } = useParams();
  const lesson = lessonForTopic(topicId);
  const lessonId = lesson?.id ?? '';
  const entry = useLessonProgress((s) => (lessonId ? s.entries[lessonId] : undefined));
  const load = useLessonProgress((s) => s.load);
  const setCompleted = useLessonProgress((s) => s.setCompleted);
  const setBookmarked = useLessonProgress((s) => s.setBookmarked);
  const setNotes = useLessonProgress((s) => s.setNotes);
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const [notesDraft, setNotesDraft] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  const savedNotes = entry?.notes ?? '';
  useEffect(() => {
    setNotesDraft(savedNotes);
  }, [savedNotes]);

  if (!lesson) {
    return (
      <div className="space-y-4">
        <Link to="/learn" className="inline-block text-sm text-sky-400 hover:text-sky-300">
          ← Back to Learn
        </Link>
        <h2 className="text-xl font-bold text-slate-50">Lesson not available</h2>
        <p className="text-sm text-slate-400">
          No lesson exists for topic {topicId || 'unknown'} yet. Domain 3 (IP Routing) is the first complete domain.
          Other domains arrive in later steps.
        </p>
      </div>
    );
  }

  const bp = getBlueprint(blueprintVersion);
  const topic = bp.topics.find((t) => t.id === lesson.topicId);
  const completed = entry?.completed === true;
  const bookmarked = entry?.bookmarked === true;

  const saveNotes = async () => {
    if (savedNotes === notesDraft) return;
    await setNotes(lesson.id, lesson.topicId, notesDraft);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/learn/domain/${lesson.topicId.split('.')[0]}`}
          className="text-sm text-sky-400 hover:text-sky-300"
        >
          ← Domain {lesson.topicId.split('.')[0]}
        </Link>
        <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400">
          Draft content · not yet reviewed
        </span>
      </div>

      <div>
        <p className="font-mono text-xs text-slate-500">Topic {lesson.topicId}</p>
        <h2 className="mt-1 text-xl font-bold text-slate-50">{lesson.title}</h2>
        {topic && <p className="mt-1 text-sm text-slate-400">{topic.title}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={bookmarked}
          onClick={() => void setBookmarked(lesson.id, lesson.topicId, !bookmarked)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            bookmarked
              ? 'border-amber-500/60 bg-amber-500/10 text-amber-200'
              : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60'
          }`}
        >
          {bookmarked ? '★ Bookmarked' : '☆ Bookmark'}
        </button>
        <button
          type="button"
          aria-pressed={completed}
          onClick={() => void setCompleted(lesson.id, lesson.topicId, !completed)}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            completed
              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
              : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60'
          }`}
        >
          {completed ? '✓ Completed' : 'Mark complete'}
        </button>
      </div>

      <section className="rounded-xl border border-sky-500/40 bg-sky-500/10 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-300">Exam focus</h3>
        <p className="mt-2 text-sm leading-relaxed text-sky-50">
          <Inline text={lesson.examFocus} />
        </p>
      </section>

      <Section title="Explanation">
        <RichText text={lesson.explanation} />
        {lesson.diagram && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900 p-3">
            <Diagram id={lesson.diagram} />
          </div>
        )}
      </Section>

      {lesson.config && (
        <Section title="Config">
          <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
            <code>{lesson.config}</code>
          </pre>
        </Section>
      )}

      {lesson.verify && (
        <Section title="Verify">
          <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-200">
            <code>{lesson.verify}</code>
          </pre>
        </Section>
      )}

      {lesson.commonFaults.length > 0 && (
        <Section title="Common faults and fixes">
          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Symptom
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Fix
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                {lesson.commonFaults.map((f, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 align-top text-slate-300">
                      <Inline text={f.fault} />
                    </td>
                    <td className="px-3 py-2 align-top text-slate-300">
                      <Inline text={f.fix} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section title="Remember">
        <ul className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-300">
          {lesson.remember.map((r, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-0.5 shrink-0 font-semibold text-sky-400">{i + 1}.</span>
              <span>
                <Inline text={r} />
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Check yourself">
        <div className="space-y-3">
          {lesson.checkQuestions.map((q, i) => (
            <CheckQuestionCard key={q.id} question={q} index={i} />
          ))}
        </div>
      </Section>

      <Section title="My notes">
        <label htmlFor="lesson-notes" className="sr-only">
          Notes for this lesson
        </label>
        <textarea
          id="lesson-notes"
          rows={4}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onBlur={() => void saveNotes()}
          placeholder="Write your own notes. They stay on this device."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => void saveNotes()}
            className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
          >
            Save notes
          </button>
          <span className="text-xs text-slate-500" role="status">
            {saved ? 'Notes saved on this device.' : 'Notes stay on this device only.'}
          </span>
        </div>
      </Section>
    </div>
  );
}
