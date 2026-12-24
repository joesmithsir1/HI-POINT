import { useEffect, useState } from 'preact/hooks';
import { COUNT_BOUGHT, COUNT_HEARD, COUNT_USED, type CountAnswer, type CountToday, type CountUsed, type SessionInfo } from '../../../src/shared/api';
import { api } from '../api';
import { count } from '../format';

const TODAY = '/api/customer-counts/today';

async function signOut(): Promise<void> {
  await api<null>('DELETE', '/api/session');
  location.replace('/sign-in');
}

function Question<T extends string>({ id, title, note, options, chosen, onChoose, large }: { id: string; title: string; note?: string; options: ReadonlyArray<{ id: T; label: string }>; chosen: T | null; onChoose: (id: T) => void; large?: boolean }) {
  return (
    <section class="count-question" aria-labelledby={id}>
      <h2 id={id}>
        {title} {note !== undefined && <span>{note}</span>}
      </h2>
      <div class={`count-options${large === true ? ' is-large' : ''}`} role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button key={option.id} class="count-option" type="button" aria-pressed={chosen === option.id} onClick={() => onChoose(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}

const YES_NO = [
  { id: 'yes', label: 'Yes, first visit' },
  { id: 'no', label: 'No, been before' },
] as const;
const named = (labels: readonly string[]): Array<{ id: string; label: string }> => labels.map((label) => ({ id: label, label }));

export function CountPage({ session }: { session: SessionInfo | null }) {
  const [today, setToday] = useState<number | null>(null);
  const [used, setUsed] = useState<CountUsed | null>(null);
  const [visit, setVisit] = useState<'yes' | 'no' | null>(null);
  const [bought, setBought] = useState('');
  const [heard, setHeard] = useState('');
  const [last, setLast] = useState<CountAnswer | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api<CountToday>('GET', TODAY).then((result) => {
      if (result.data !== null) setToday(result.data.people);
    });
  }, []);

  async function save(): Promise<void> {
    if (used === null || visit === null) return setStatus('Choose an answer to the first two questions.');
    const answer: CountAnswer = { used, firstVisit: visit === 'yes', bought, heard };
    setBusy(true);
    const result = await api<CountToday>('POST', '/api/customer-counts', answer);
    setBusy(false);
    if (!result.ok || result.data === null) return setStatus('This was not counted. Try again.');
    setToday(result.data.people);
    setLast(answer);
    setUsed(null);
    setVisit(null);
    setBought('');
    setHeard('');
    setStatus('Counted.');
    scrollTo(0, 0);
  }

  async function undo(): Promise<void> {
    if (last === null) return;
    setBusy(true);
    const result = await api<CountToday>('DELETE', '/api/customer-counts', last);
    setBusy(false);
    if (!result.ok || result.data === null) return setStatus('This was not taken back. Try again.');
    setToday(result.data.people);
    setLast(null);
    setStatus('The last one was taken back.');
  }

  const again = <T extends string>(current: T, next: T): T | '' => (current === next ? '' : next);
  return (
    <div class="count-page">
      <header class="count-head">
        <div>
          <h1>Customer count</h1>
          <p>No names, no phone numbers. Only these answers are kept.</p>
        </div>
        <p class="count-today">
          <strong>{today === null ? '' : count(today)}</strong> counted today
        </p>
      </header>
      <p class="count-status" role="status">
        {status}
        {last !== null && (
          <button data-hint="Takes back the last person counted" class="button button-small" type="button" disabled={busy} onClick={() => void undo()}>
            Take back the last one
          </button>
        )}
      </p>
      <main>
        <Question id="count-used" title="How long have you used cannabis?" options={COUNT_USED} chosen={used} onChoose={setUsed} large />
        <Question id="count-visit" title="Is this your first visit to Hi-Pointe?" options={YES_NO} chosen={visit} onChoose={setVisit} large />
        <Question id="count-bought" title="What did they buy first?" note="Optional" options={named(COUNT_BOUGHT)} chosen={bought} onChoose={(next) => setBought(again(bought, next))} />
        <Question id="count-heard" title="How did they hear about the store?" note="Optional" options={named(COUNT_HEARD)} chosen={heard} onChoose={(next) => setHeard(again(heard, next))} />
      </main>
      <div class="count-save">
        <button data-hint="Adds this person to today’s count" class="button button-solid" type="button" disabled={busy || used === null || visit === null} onClick={() => void save()}>
          Count this person
        </button>
      </div>
      <footer class="count-foot">
        {session?.countsOnly === true ? (
          <button data-hint="Signs you out on this device" class="button button-small" type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        ) : (
          <a href="/customer-groups">Back to customer groups</a>
        )}
      </footer>
    </div>
  );
}
