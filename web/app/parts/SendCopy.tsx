import { useState } from 'preact/hooks';
import { useAccounts } from '../projects-store';

interface SendCopyProps {
  id: string;
  hint: string;
  onSend: (accountId: number) => Promise<string | null>;
}

export function SendCopy({ id, hint, onSend }: SendCopyProps) {
  const others = useAccounts().filter((account) => !account.isSelf);
  const [chosen, setChosen] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  if (others.length === 0) return <p class="empty">There is no other account to send a copy to.</p>;

  async function send(event: Event): Promise<void> {
    event.preventDefault();
    if (chosen === '') return setStatus('Choose who receives the copy.');
    setBusy(true);
    const result = await onSend(Number(chosen));
    setBusy(false);
    setStatus(result ?? 'The copy was not sent. Try again.');
    if (result !== null) setChosen('');
  }

  return (
    <form class="send-copy" onSubmit={(event) => void send(event)}>
      <div class="add-row">
        <label class="visually-hidden" for={id}>
          Who receives the copy
        </label>
        <select id={id} value={chosen} onChange={(event) => setChosen(event.currentTarget.value)}>
          <option value="">Choose who receives it</option>
          {others.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
        <button data-hint={hint} class="button button-solid" type="submit" disabled={busy}>
          Send a copy
        </button>
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
    </form>
  );
}
