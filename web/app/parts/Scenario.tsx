import { useState } from 'preact/hooks';
import { LIMITS, SCENARIO_LISTS, type Regulations, type Rule, type SavedScenario, type ScenarioList } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { downloadScenario } from '../export/download';
import { useAccounts } from '../projects-store';
import { changeScenarios, useScenarios } from '../scenarios-store';
import { fileRegulationRow, focusRuleBlock } from '../regulations-store';
import {
  areaCounts,
  BLANK_SCENARIO,
  CATEGORIES,
  factorLabels,
  filedCount,
  itemsIn,
  LIST_TITLES,
  listProgress,
  ruleCount,
  SAVED_PATH,
  sameScenario,
  savedInput,
  SCENARIO_PATH,
  scenarioOf,
  scenarioOutline,
  scenarioSheet,
  sheetGrid,
  sheetIds,
  scenarioTitle,
  SITUATIONS,
  toggled,
  withCategory,
  type Scenario,
  type Sheet,
  type SheetRow,
} from '../regulations/scenario';
import { ruleName, rulePath, topicPath, topicTitle } from '../regulations/search';
import { Link, navigate } from '../router';
import { aiOn, chatHash, problemText, providerLabel, startAiScenario, useAiSettings } from '../ai-store';
import { AI_SECTION } from '../sections';
import { Exportable } from './Exportable';
import { ConfirmButton } from './ConfirmButton';
import { Marked, RuleTable } from './RuleTable';

function Tags({ regulations, slugs }: { regulations: Regulations; slugs: string[] }) {
  return (
    <ul class="scenario-tags" aria-label="Filed under">
      {factorLabels(regulations.factors, slugs).map((label) => (
        <li key={label}>{label}</li>
      ))}
    </ul>
  );
}

function RowList({ regulations, entries, columns }: { regulations: Regulations; entries: SheetRow[]; columns: Array<[number, string]> }) {
  return (
    <ul class="scenario-rows">
      {entries.map(({ area, topic, row, matched }) => (
        <li class="scenario-row" key={row.id}>
          <p class="scenario-row-title">{row.cells[0]}</p>
          {columns
            .filter(([index]) => (row.cells[index] ?? '') !== '')
            .map(([index, label]) => (
              <p class="scenario-row-detail" key={index}>
                <span class="scenario-row-label">{label}:</span> {row.cells[index]}
              </p>
            ))}
          <p class="scenario-row-where">
            <Link href={topicPath(area, topic)}>{topicTitle(area, topic)}</Link>
          </p>
          <Tags regulations={regulations} slugs={matched} />
        </li>
      ))}
    </ul>
  );
}

function SheetView({ regulations, rules, scenario }: { regulations: Regulations; rules: Rule[] | null; scenario: Scenario }) {
  const sheet = scenarioSheet(regulations, rules, scenario);
  const counts = areaCounts(sheet);
  const most = counts[0]?.count ?? 0;
  const total = ruleCount(sheet);
  return (
    <section class="scenario-sheet" aria-labelledby="scenario-sheet-title">
      <h2 id="scenario-sheet-title">{scenarioTitle(scenario) === '' ? 'The sheet' : `The sheet: ${scenarioTitle(scenario)}`}</h2>
      <dl class="fact-tiles scenario-tiles">
        <div>
          <dt>Rules that apply</dt>
          <dd>{total}</dd>
        </div>
        <div>
          <dt>Areas of the business</dt>
          <dd>{counts.length}</dd>
        </div>
        <div>
          <dt>Deadlines</dt>
          <dd>{sheet.deadlines.length}</dd>
        </div>
        <div>
          <dt>Questions the rules do not answer</dt>
          <dd>{sheet.questions.length}</dd>
        </div>
      </dl>
      {counts.length > 0 && (
        <section class="plate scenario-areas" aria-labelledby="scenario-areas-title">
          <h3 id="scenario-areas-title">Where the rules come from</h3>
          <ul class="scenario-bars">
            {counts.map(({ area, count }) => (
              <li key={area.slug}>
                <span class="scenario-bar-name">{area.title}</span>
                <span class="scenario-bar-track" aria-hidden="true">
                  <span class="scenario-bar" style={{ width: `${(count / most) * 100}%` }} />
                </span>
                <span class="scenario-bar-count">{count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Exportable title={`Scenario sheet${scenarioTitle(scenario) === '' ? '' : `: ${scenarioTitle(scenario)}`}`} note={`Filed under: ${factorLabels(regulations.factors, scenario.factors).join('; ')}`} rows={() => Promise.resolve(sheetGrid(sheet, regulations.factors))}>
        {sheet.rules.length > 0 && (
          <section class="scenario-part" aria-labelledby="scenario-rules-title">
            <h3 id="scenario-rules-title">Rules that apply</h3>
            {sheet.rules.map(({ area, topic, rows }) => (
              <section class="plate rule-found" key={`${area.slug}/${topic.slug}`}>
                <header class="section-plate-head">
                  <h4>
                    <Link href={topicPath(area, topic)}>{topicTitle(area, topic)}</Link>
                  </h4>
                  <span class="chapter-count">
                    {rows.length} of {topic.rows.length}
                  </span>
                </header>
                <RuleTable area={area} topic={topic} rows={rows.map((entry) => entry.row)} words={[]} />
              </section>
            ))}
          </section>
        )}
        {sheet.deadlines.length > 0 && (
          <section class="plate plate-marked scenario-part" aria-labelledby="scenario-deadlines-title">
            <h3 id="scenario-deadlines-title">Deadlines</h3>
            <RowList regulations={regulations} entries={sheet.deadlines} columns={[[1, 'What has to happen'], [2, 'Time limit'], [3, 'Source']]} />
          </section>
        )}
        {sheet.questions.length > 0 && (
          <section class="plate scenario-part" aria-labelledby="scenario-questions-title">
            <h3 id="scenario-questions-title">Questions the rules do not answer</h3>
            <RowList regulations={regulations} entries={sheet.questions} columns={[[1, 'Why it is open']]} />
          </section>
        )}
      </Exportable>
      {sheet.words.length > 0 && (
        <section class="plate scenario-part" aria-labelledby="scenario-text-title">
          <h3 id="scenario-text-title">Rule text that uses your words</h3>
          <p class="basis">Words looked for: {sheet.words.join(', ')}. Paragraphs that use the rarest of these words, and the most of them, come first.</p>
          {rules === null ? (
            <p class="empty">Loading the rule text.</p>
          ) : sheet.text.length === 0 ? (
            <p class="empty">No paragraph of the rule text uses these words.</p>
          ) : (
            <ul class="rule-hits">
              {sheet.text.map(({ rule, block, words }) => (
                <li key={block.id}>
                  <Link class="rule-hit" href={rulePath(rule.number)} onNavigate={() => focusRuleBlock(block.id)}>
                    <span class="rule-hit-cite">{block.cite === '' ? ruleName(rule.number) : block.cite}</span>
                    <span class="rule-hit-text">
                      <Marked text={block.text} words={words} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {sheet.textMore > 0 && <p class="basis">{sheet.textMore} more paragraphs use at least one of the words. Add words to the description to narrow them.</p>}
        </section>
      )}
    </section>
  );
}

function FilingEditor({ regulations }: { regulations: Regulations }) {
  const [factor, setFactor] = useState(regulations.factors[0]?.slug ?? '');
  const [status, setStatus] = useState('');
  const label = regulations.factors.find((entry) => entry.slug === factor)?.label ?? '';

  async function change(id: number, factors: string[], on: boolean): Promise<void> {
    const next = on ? [...factors, factor] : factors.filter((entry) => entry !== factor);
    setStatus((await fileRegulationRow(id, next)) ? '' : 'The change was not saved. Try again.');
  }

  return (
    <details class="company-more scenario-filing">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        Change what each rule is filed under
      </summary>
      <div class="company-more-body">
        <p class="basis">Choose one of the things that can be present, then tick every rule that belongs under it. Each change is saved as it is made, with who made it.</p>
        <div class="field">
          <label for="scenario-filing-factor">Filed under</label>
          <select id="scenario-filing-factor" value={factor} onChange={(event) => setFactor(event.currentTarget.value)}>
            {regulations.factors.map((entry) => (
              <option key={entry.slug} value={entry.slug}>
                {entry.label} ({filedCount(regulations, entry.slug)})
              </option>
            ))}
          </select>
        </div>
        <p class="form-status" role="status">
          {status}
        </p>
        {regulations.areas.map((area) => (
          <fieldset class="scenario-filing-area" key={area.slug}>
            <legend>{area.title}</legend>
            {area.topics.flatMap((topic) =>
              topic.rows.map((row) => (
                <label class="item-check scenario-filing-row" key={row.id}>
                  <input type="checkbox" checked={row.factors.includes(factor)} onChange={(event) => void change(row.id, row.factors, event.currentTarget.checked)} />
                  <span>
                    {row.cells[0]}
                    <span class="visually-hidden">, filed under {label}</span>
                    {row.filedAt !== null && (
                      <span class="scenario-filed">
                        {' '}
                        Filing changed by {row.filedBy}, {centralDate(row.filedAt)}
                      </span>
                    )}
                  </span>
                </label>
              )),
            )}
          </fieldset>
        ))}
      </div>
    </details>
  );
}

function ScenarioListPart({ saved, list }: { saved: SavedScenario; list: ScenarioList }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const items = itemsIn(saved.items, list);
  const words = LIST_TITLES[list];
  const id = `scenario-${saved.id}-${list}`;

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    if (text.trim() === '') return setStatus('Type the item first.');
    if ((await changeScenarios('POST', `/${saved.id}/items`, { list, text })) === null) return setStatus('This was not added. Try again.');
    setText('');
    setStatus('');
  }

  return (
    <section class="plate scenario-list" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{words.title}</h3>
      <p class="basis">{words.hint}</p>
      {items.length > 0 && (
        <div class="progress-row">
          <progress max={100} value={(items.filter((item) => item.doneAt !== null).length / items.length) * 100} aria-label={listProgress(items)} />
          <span>{listProgress(items)}</span>
        </div>
      )}
      {items.length === 0 ? (
        <p class="empty">Nothing yet.</p>
      ) : (
        <ul class="items">
          {items.map((item) => (
            <li class={`item${item.doneAt === null ? '' : ' is-done'}`} key={item.id}>
              <label class="item-check">
                <input type="checkbox" checked={item.doneAt !== null} onChange={(event) => void changeScenarios('PATCH', `/${saved.id}/items/${item.id}`, { done: event.currentTarget.checked })} />
                <span class="item-title">{item.text}</span>
              </label>
              <div class="item-actions">
                {item.doneAt !== null && <span class="item-meta item-meta-flush">Done {centralDate(item.doneAt)}</span>}
                <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={item.text} onConfirm={() => void changeScenarios('DELETE', `/${saved.id}/items/${item.id}`)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <form class="add-row" onSubmit={(event) => void add(event)}>
        <label class="visually-hidden" for={`${id}-new`}>
          {words.add}
        </label>
        <input id={`${id}-new`} type="text" maxLength={LIMITS.scenarioText} placeholder={words.add} value={text} onInput={(event) => setText(event.currentTarget.value)} />
        <button data-hint={`Adds this to ${words.title.toLowerCase()}`} class="button button-small" type="submit">
          Add
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
    </section>
  );
}

function ScenarioEditor({ regulations, rules, saved }: { regulations: Regulations; rules: Rule[] | null; saved: SavedScenario | null }) {
  const [scenario, setScenario] = useState<Scenario>(saved === null ? BLANK_SCENARIO : scenarioOf(saved));
  const [title, setTitle] = useState(saved?.title ?? '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const me = useAccounts().find((account) => account.isSelf)?.name ?? '';
  const ai = useAiSettings();
  const [analyzing, setAnalyzing] = useState(false);

  async function save(): Promise<void> {
    setBusy(true);
    setStatus('');
    const input = savedInput(scenario, title);
    if (saved === null) {
      const list = await changeScenarios('POST', '', input);
      setBusy(false);
      if (list === null) return setStatus('The scenario was not saved. Try again.');
      navigate(SAVED_PATH(list[0]!.id));
      return;
    }
    const list = await changeScenarios('PATCH', `/${saved.id}`, input);
    setBusy(false);
    setStatus(list === null ? 'The changes were not saved. Try again.' : 'Saved.');
  }

  async function word(): Promise<void> {
    if (saved === null) return;
    const name = await downloadScenario(scenarioOutline(saved, scenarioSheet(regulations, rules, scenarioOf(saved)), regulations.factors, me, Math.floor(Date.now() / 1000)));
    setStatus(name === null ? 'The Word file was not made. Try again.' : `Downloaded: ${name}`);
  }

  const unchanged = saved !== null && sameScenario(saved, scenario, title);
  const sheet = scenarioSheet(regulations, rules, scenario);
  const sent = sheetIds(sheet);
  const textPending = sheet.words.length > 0 && rules === null;

  async function analyze(): Promise<void> {
    setAnalyzing(true);
    setStatus(`Sending the sheet to ${providerLabel(ai?.provider ?? null)}. The analysis can take a minute or two.`);
    const result = await startAiScenario({ title: savedInput(scenario, title).title, label: scenarioTitle(scenario), factors: scenario.factors, notes: scenario.notes.trim(), ...sent });
    setAnalyzing(false);
    if (!result.ok) return setStatus(problemText(result.problem, ai?.provider ?? ''));
    setStatus('');
    navigate(`${AI_SECTION.path}${chatHash(result.value.id)}`);
  }

  return (
    <div class="scenario">
      <section class="plate plate-marked scenario-form" aria-labelledby="scenario-title">
        <h2 id="scenario-title">{saved === null ? 'Scenario mode' : saved.title}</h2>
        {saved !== null && (
          <p class="copy-mark">
            Saved in your workspace. Last changed {centralDate(saved.updatedAt)}. <Link href={SCENARIO_PATH}>Start a new scenario</Link>
          </p>
        )}
        <p class="basis">
          Describe a situation. The sheet below lists every rule filed under what is present, the deadlines that could start, the questions the rules do not answer, and the paragraphs of the rule text that use the words in your description. It is put together from the
          rules on this site, without AI.
        </p>
        <div class="field-row">
          <div class="field">
            <label for="scenario-category">What kind of situation</label>
            <select id="scenario-category" value={scenario.category} onChange={(event) => setScenario(withCategory(scenario, event.currentTarget.value))}>
              <option value="">Choose one</option>
              {CATEGORIES.map((choice) => (
                <option key={choice.slug} value={choice.slug}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
          <div class="field">
            <label for="scenario-situation">Where it stands</label>
            <select id="scenario-situation" value={scenario.situation} onChange={(event) => setScenario({ ...scenario, situation: event.currentTarget.value })}>
              <option value="">Choose one (optional)</option>
              {SITUATIONS.map((choice) => (
                <option key={choice.slug} value={choice.slug}>
                  {choice.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <fieldset class="scenario-factors">
          <legend>What is present. Choosing a kind of situation ticks the usual ones; change them freely.</legend>
          <div class="scenario-factor-grid">
            {regulations.factors.map((factor) => (
              <button
                key={factor.slug}
                type="button"
                class="scenario-factor"
                aria-pressed={scenario.factors.includes(factor.slug)}
                data-hint={`Adds or removes the ${filedCount(regulations, factor.slug)} rules filed under this`}
                onClick={() => setScenario(toggled(scenario, factor.slug))}
              >
                <span class="scenario-factor-label">{factor.label}</span>
                <span class="scenario-factor-count">{filedCount(regulations, factor.slug)}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div class="field">
          <label for="scenario-notes">Describe the situation (optional). Timing, who is involved, what is proposed, what has already happened</label>
          <textarea id="scenario-notes" rows={4} maxLength={LIMITS.note} value={scenario.notes} onInput={(event) => setScenario({ ...scenario, notes: event.currentTarget.value })} />
        </div>
        <div class="field">
          <label for="scenario-name">Name for this scenario (optional). Without one it is named for its kind of situation</label>
          <input id="scenario-name" type="text" maxLength={LIMITS.title} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
        </div>
        <div class="scenario-actions">
          {saved === null ? (
            <>
              <button data-hint="Keeps this scenario in your workspace, with lists for best practice, documents and questions" class="button button-solid" type="button" disabled={busy} onClick={() => void save()}>
                Save to the workspace
              </button>
              <button data-hint="Empties the form and the sheet" class="button" type="button" onClick={() => setScenario(BLANK_SCENARIO)}>
                Clear
              </button>
            </>
          ) : (
            <>
              <button data-hint="Saves the changes to this scenario" class="button button-solid" type="button" disabled={busy || unchanged} onClick={() => void save()}>
                {unchanged ? 'All changes saved' : 'Save changes'}
              </button>
              <button data-hint="Downloads this scenario, its lists and its sheet as a Word file" class="button" type="button" onClick={() => void word()}>
                Download for Word
              </button>
            </>
          )}
        </div>
        {aiOn(ai) && (
          <div class="scenario-ai">
            <button
              data-hint="Sends the rules, deadlines, questions and rule text on this sheet, and only those, to the AI for an analysis in six sections with citations"
              class="button"
              type="button"
              disabled={analyzing || textPending || sent.rowIds.length + sent.blockIds.length === 0}
              onClick={() => void analyze()}
            >
              {analyzing ? 'Analyzing' : 'Analyze with AI'}
            </button>
            <p class="basis">
              The AI answers only from what is on the sheet below: {sent.rowIds.length} rules, deadlines and questions, and {sent.blockIds.length} paragraphs of rule text. It answers in six sections, hard rules, gray areas, Hi-Pointe best practice,
              escalation triggers, a documentation checklist and questions to answer first, with each point tied to its source. Follow-up questions keep these instructions until you end the session.
            </p>
          </div>
        )}
        <p class="form-status" role="status">
          {status}
        </p>
      </section>
      {saved !== null && (
        <section class="scenario-lists" aria-label="Lists for this scenario">
          {SCENARIO_LISTS.map((list) => (
            <ScenarioListPart key={list} saved={saved} list={list} />
          ))}
        </section>
      )}
      {scenario.factors.length === 0 && scenario.notes.trim() === '' ? (
        <p class="empty scenario-empty">Choose a kind of situation or tick what is present, and the sheet appears here.</p>
      ) : (
        <SheetView regulations={regulations} rules={rules} scenario={scenario} />
      )}
      <FilingEditor regulations={regulations} />
    </div>
  );
}

export function ScenarioPanel({ regulations, rules, savedId }: { regulations: Regulations; rules: Rule[] | null; savedId: number | null }) {
  const { scenarios, failed } = useScenarios();
  if (savedId === null) return <ScenarioEditor regulations={regulations} rules={rules} saved={null} />;
  const saved = scenarios?.find((entry) => entry.id === savedId);
  if (saved === undefined) {
    if (scenarios === null && !failed) return <p class="empty">Loading the scenario.</p>;
    return (
      <p class="empty">
        This scenario is not in your workspace. <Link href={SCENARIO_PATH}>Start a new scenario</Link>
      </p>
    );
  }
  return <ScenarioEditor key={saved.id} regulations={regulations} rules={rules} saved={saved} />;
}
