import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSettings } from '../../lib/settingsStore';
import { getBlueprint } from '../../lib/blueprints';
import { useCustomCards } from '../../lib/customCards';
import { flashcardSchema, type FlashcardType } from '../../lib/schemas';
import { hasCloze } from '../../lib/flashcards';

const fieldCls =
  'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none';

export default function CreateCardPage() {
  const navigate = useNavigate();
  const blueprintVersion = useSettings((s) => s.blueprintVersion);
  const bp = getBlueprint(blueprintVersion);
  const addCards = useCustomCards((s) => s.addCards);

  const [type, setType] = useState<FlashcardType>('basic');
  const [topicId, setTopicId] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [tags, setTags] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const domains = bp.domains.map((d) => ({
    ...d,
    topics: bp.topics.filter((t) => t.id.split('.')[0] === d.id.split('.')[0]),
  }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!topicId) {
      setError('Choose a topic.');
      return;
    }
    if (type === 'cloze' && !hasCloze(front)) {
      setError('A cloze card needs the hidden part in {{c1::...}} in the front.');
      return;
    }
    const tagList = tags
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const parsed = flashcardSchema.safeParse({
      id: `custom-${Date.now().toString(36)}`,
      topicId,
      type,
      front: front.trim(),
      back: back.trim(),
      tags: tagList,
      source: 'original',
      reviewed: false,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the card fields.');
      return;
    }
    setSaving(true);
    try {
      await addCards([parsed.data]);
      navigate('/flashcards');
    } catch {
      setSaving(false);
      setError('Could not save the card on this device. Try again.');
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/flashcards" className="inline-block text-sm text-sky-400 hover:text-sky-300">
        ← Back to flashcards
      </Link>
      <div>
        <h2 className="text-xl font-bold text-slate-50">Create my own card</h2>
        <p className="mt-1 text-sm text-slate-400">
          Your card is saved on this device and joins the study queue like any other card.
        </p>
      </div>

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div>
          <label htmlFor="card-type" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Card type
          </label>
          <select
            id="card-type"
            value={type}
            onChange={(e) => setType(e.target.value as FlashcardType)}
            className={fieldCls}
          >
            <option value="basic">Basic (question and answer)</option>
            <option value="cloze">Cloze (fill the missing part)</option>
            <option value="command">Command to purpose (show a command, recall what it does)</option>
          </select>
        </div>

        <div>
          <label htmlFor="card-topic" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Topic
          </label>
          <select id="card-topic" value={topicId} onChange={(e) => setTopicId(e.target.value)} required className={fieldCls}>
            <option value="">Choose a topic...</option>
            {domains.map((d) => (
              <optgroup key={d.id} label={`${d.id} ${d.name}`}>
                {d.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} {t.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="card-front" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Front
          </label>
          <textarea
            id="card-front"
            rows={3}
            required
            value={front}
            onChange={(e) => setFront(e.target.value)}
            placeholder={
              type === 'command'
                ? 'Example: show ip nat translations'
                : type === 'cloze'
                  ? 'Example: The default port for HTTPS is {{c1::443}}.'
                  : 'The question or prompt shown first.'
            }
            className={fieldCls}
          />
        </div>

        <div>
          <label htmlFor="card-back" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Back (answer)
          </label>
          <textarea
            id="card-back"
            rows={3}
            required
            value={back}
            onChange={(e) => setBack(e.target.value)}
            placeholder={
              type === 'command'
                ? 'What the command does, and when to use it.'
                : 'The answer, with a short reason if useful.'
            }
            className={fieldCls}
          />
        </div>

        <div>
          <label htmlFor="card-tags" className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Tags (optional)
          </label>
          <input
            id="card-tags"
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="acl, placement"
            className={fieldCls}
          />
          <p className="mt-1 text-xs text-slate-500">Separate tags with commas. Tags help you filter cards later.</p>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/50 bg-rose-500/10 p-3 text-sm text-rose-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save card'}
        </button>
      </form>
    </div>
  );
}
