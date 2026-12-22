import { useEffect, useState } from 'preact/hooks';
import { AI_PROVIDERS, LIMITS, type AiModel, type AiProvider } from '../../../src/shared/api';
import { aiOn, changeAi, loadAiModels, problemText, providerLabel, removeAiKey, saveAiKey, useAiSettings } from '../ai-store';
import { ConfirmButton } from './ConfirmButton';

export function AiSettings() {
  const settings = useAiSettings();
  const [provider, setProvider] = useState<AiProvider>('openai');
  const [key, setKey] = useState('');
  const [models, setModels] = useState<AiModel[] | null>(null);
  const [modelsFailed, setModelsFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings?.provider) setProvider(settings.provider);
  }, [settings?.provider]);

  useEffect(() => {
    setModels(null);
    if (settings?.provider) void readModels();
  }, [settings?.provider, settings?.keyEnd]);

  if (settings === null) return null;

  async function readModels(): Promise<void> {
    setModelsFailed(false);
    const result = await loadAiModels();
    if (result.ok) return setModels(result.value.models);
    setModelsFailed(true);
    setStatus(problemText(result.problem, settings?.provider ?? ''));
  }

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    const trimmed = key.trim();
    if (trimmed.length < 8 || /\s/.test(trimmed)) return setStatus('Paste the whole key, with no spaces.');
    setBusy(true);
    const result = await saveAiKey(provider, trimmed);
    setBusy(false);
    if (!result.ok) return setStatus(problemText(result.problem, provider));
    setKey('');
    setStatus(`The key ending ${result.value.keyEnd} is saved. Choose a model.`);
  }

  async function set(body: { model?: string; webSearch?: boolean; enabled?: boolean }, done: string): Promise<void> {
    setBusy(true);
    const result = await changeAi(body);
    setBusy(false);
    setStatus(result.ok ? done : problemText(result.problem, settings?.provider ?? ''));
  }

  async function remove(): Promise<void> {
    const result = await removeAiKey();
    setStatus(result.ok ? 'The key is removed. AI mode is off.' : problemText(result.problem, settings?.provider ?? ''));
  }

  const on = aiOn(settings);
  const saved = settings.provider !== null;
  const chosen = models?.some((model) => model.id === settings.model) ? settings.model : '';

  return (
    <section class="panel-section ai-settings" aria-labelledby="ai-settings-title">
      <h4 id="ai-settings-title">AI mode</h4>
      {!settings.serverReady && <p class="ai-settings-note">AI mode is not set up on the server yet. The server needs its AI key secret before a key can be saved.</p>}
      <form class="panel-form" onSubmit={(event) => void save(event)}>
        <div class="field">
          <label for="ai-provider">Provider</label>
          <select id="ai-provider" value={provider} onChange={(event) => setProvider(event.currentTarget.value as AiProvider)} disabled={!settings.serverReady}>
            {AI_PROVIDERS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </div>
        <div class="field">
          <label for="ai-key">{saved ? `Key: ${providerLabel(settings.provider)}, ending ${settings.keyEnd}` : 'Key'}</label>
          <input
            id="ai-key"
            type="password"
            autocomplete="off"
            spellcheck={false}
            maxLength={LIMITS.aiKey}
            placeholder={saved ? 'Paste a new key to replace it' : 'Paste the key'}
            value={key}
            disabled={!settings.serverReady}
            onInput={(event) => setKey(event.currentTarget.value)}
          />
        </div>
        <div class="ai-settings-actions">
          <button data-hint="Stores the key encrypted on the server. It is never shown again." class="button" type="submit" disabled={busy || !settings.serverReady || key.trim() === ''}>
            Save key
          </button>
          {saved && <ConfirmButton label="Remove key" confirmLabel="Remove it" describes="the saved key, which turns AI mode off" onConfirm={() => void remove()} />}
        </div>
      </form>
      {saved && (
        <>
          <div class="field">
            <label for="ai-model">Model</label>
            <select id="ai-model" value={chosen || (models === null ? settings.model : '')} disabled={busy || models === null} onChange={(event) => void set({ model: event.currentTarget.value }, `The model is ${event.currentTarget.value}.`)}>
              <option value="" disabled>
                {modelsFailed ? 'The models could not be loaded' : models === null ? 'Loading the models for this key' : models.length === 0 ? 'This key has no models' : 'Choose a model'}
              </option>
              {models === null && settings.model !== '' && <option value={settings.model}>{settings.model}</option>}
              {(models ?? []).map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name === model.id ? model.id : `${model.name} (${model.id})`}
                </option>
              ))}
            </select>
          </div>
          {modelsFailed && (
            <button data-hint="Asks the provider again for the models this key can use" class="button button-small ai-settings-retry" type="button" onClick={() => void readModels()}>
              Load the models again
            </button>
          )}
          <label class="ai-settings-check">
            <input type="checkbox" checked={settings.webSearch} disabled={busy} onChange={(event) => void set({ webSearch: event.currentTarget.checked }, event.currentTarget.checked ? 'Web search is on.' : 'Web search is off.')} />
            Let the AI search the web
          </label>
          <p class="field-label" id="ai-mode-label">
            AI mode
          </p>
          <div class="segmented" role="group" aria-labelledby="ai-mode-label">
            <button type="button" class="segment" aria-pressed={on} disabled={busy || settings.model === '' || !settings.serverReady} onClick={() => void set({ enabled: true }, 'AI mode is on. AI chat is in the tabs.')}>
              On
            </button>
            <button type="button" class="segment" aria-pressed={!on} disabled={busy} onClick={() => void set({ enabled: false }, 'AI mode is off.')}>
              Off
            </button>
          </div>
          <p class="ai-settings-note">Each question is sent to {providerLabel(settings.provider)} and billed to this key. A question makes two requests: one to choose the site data it needs, one to answer.</p>
        </>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </section>
  );
}
