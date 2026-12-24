import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type RegulationArea, type Regulations, type RegulationTopic, type Rule, type RuleBlock, type RuleSummary, type RuleText } from '../../../src/shared/api';
import { progress } from '../cycle';
import { useBarTitle } from '../bar-store';
import { longDate } from '../dates';
import { Exportable } from '../parts/Exportable';
import { PinButton } from '../parts/PinButton';
import { Marked, RuleTable } from '../parts/RuleTable';
import { ScenarioPanel } from '../parts/Scenario';
import { Screen, Screens, WhenClosed } from '../parts/Screens';
import { StateRulesNow } from '../parts/StateChanges';
import { SCENARIO, SCENARIO_PATH } from '../regulations/scenario';
import { focusRuleBlock, takeRuleBlockFocus, useRegulations, useRuleText } from '../regulations-store';
import {
  areaCountText,
  areaPath,
  citedRules,
  doneCount,
  entriesText,
  blockForCite,
  entryCount,
  isConstitution,
  foundBlockCount,
  foundCount,
  located,
  neighbors,
  paragraphsText,
  ruleName,
  rulePath,
  searchRegulations,
  searchRuleText,
  topicPath,
  topicTitle,
  wordsOf,
} from '../regulations/search';
import { Link } from '../router';
import { REGULATIONS_PATH } from '../sections';

const BLOCKS_SHOWN = 6;

function sourceLine(regulations: Regulations): string {
  const source = regulations.ruleSource;
  return source === null ? '' : `${source.name}, published ${longDate(source.publishedOn)}, in effect ${longDate(source.effectiveOn)}.`;
}

function FoundRuleGroup({ rule, whole, blocks, words, onOpen }: { rule: Rule; whole: boolean; blocks: RuleBlock[]; words: string[]; onOpen: () => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? blocks : blocks.slice(0, BLOCKS_SHOWN);
  return (
    <section class="plate rule-found">
      <header class="section-plate-head">
        <h3>
          <Link href={rulePath(rule.number)} onNavigate={onOpen}>
            {ruleName(rule.number)} {rule.title}
          </Link>
        </h3>
        <span class="chapter-count">{whole && blocks.length === 0 ? 'The whole rule' : paragraphsText(blocks.length)}</span>
      </header>
      {shown.length > 0 && (
        <ul class="rule-hits">
          {shown.map((block) => (
            <li key={block.id}>
              <Link
                class="rule-hit"
                href={rulePath(rule.number)}
                onNavigate={() => {
                  focusRuleBlock(block.id);
                  onOpen();
                }}
              >
                {block.cite !== '' && <span class="rule-hit-cite">{block.cite}</span>}
                <span class="rule-hit-text">
                  <Marked text={block.text} words={words} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {blocks.length > BLOCKS_SHOWN && !all && (
        <button data-hint="Shows every matching paragraph of this rule" class="button button-small" type="button" onClick={() => setAll(true)}>
          Show all {blocks.length}
        </button>
      )}
    </section>
  );
}

function Results({ regulations, ruleText, typed, onOpen }: { regulations: Regulations; ruleText: RuleText | null; typed: string; onOpen: () => void }) {
  const found = searchRegulations(regulations, typed);
  const words = wordsOf(typed);
  const total = foundCount(found);
  const inRules = ruleText === null ? null : searchRuleText(ruleText.rules, typed);
  return (
    <section class="rule-results" aria-labelledby="rule-results-title">
      <h2 id="rule-results-title">
        {entriesText(total)} {total === 1 ? 'matches' : 'match'} “{typed.trim()}”
      </h2>
      <p class="visually-hidden" role="status">
        {entriesText(total)} found
      </p>
      {found.length === 0 && inRules?.length === 0 && <p class="empty">Nothing in the regulations matches. Try a different word.</p>}
      {found.map(({ area, topic, rows }) => (
        <section class="plate rule-found" key={`${area.slug}/${topic.slug}`}>
          <header class="section-plate-head">
            <h3>
              <Link href={topicPath(area, topic)} onNavigate={onOpen}>
                {topicTitle(area, topic)}
              </Link>
            </h3>
            <span class="chapter-count">
              {rows.length} of {entriesText(topic.rows.length)}
            </span>
          </header>
          <RuleTable area={area} topic={topic} rows={rows} words={words} />
        </section>
      ))}
      {regulations.rules.length > 0 && (
        <>
          <h2 id="rule-text-results-title">
            {inRules === null ? 'Searching the rule text' : `${paragraphsText(foundBlockCount(inRules))} of the rule text ${foundBlockCount(inRules) === 1 ? 'matches' : 'match'}`}
          </h2>
          {inRules?.map((group) => (
            <FoundRuleGroup key={group.rule.number} rule={group.rule} whole={group.whole} blocks={group.blocks} words={words} onOpen={onOpen} />
          ))}
        </>
      )}
    </section>
  );
}

function RuleLinks({ rules }: { rules: RuleSummary[] }) {
  return (
    <ul class="rule-list">
      {rules.map((rule) => (
        <li key={rule.number}>
          <Link class="rule-list-link" href={rulePath(rule.number)}>
            <span class="rule-list-number">{ruleName(rule.number)}</span>
            <span class="rule-list-title">{rule.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Landing({ regulations }: { regulations: Regulations }) {
  return (
    <Screens label="Missouri regulations">
      <Screen id="areas" title="By area of the business" figure={String(regulations.areas.length)} detail="Promotions, deadlines, packaging and the rest, with every rule in each">
        <section class="plate plate-marked rule-lead">
          <h2 class="rule-lead-title">Where the {regulations.areas.reduce((total, area) => total + entryCount(area), 0)} entries fall</h2>
          <ul class="rule-bars">
            {[...regulations.areas]
              .sort((a, b) => entryCount(b) - entryCount(a))
              .map((area, index, sorted) => (
                <li key={area.slug}>
                  <Link class="rule-bar" href={areaPath(area)} hint={`Opens ${area.title}`}>
                    <span class="rule-bar-name">{area.title}</span>
                    <span class="rule-bar-count">{entryCount(area)}</span>
                    <span class="rule-bar-track" aria-hidden="true">
                      <span style={{ width: `${Math.max(2, Math.round((entryCount(area) / entryCount(sorted[0]!)) * 100))}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
          <p class="rule-overview">{regulations.overview}</p>
          <p class="basis">Rules current as of {longDate(regulations.asOf)}.</p>
        </section>
      </Screen>
      <Screen id="state-now" title="What the state has now" detail="The rules in effect, draft and proposed rules, read every day">
        <StateRulesNow />
      </Screen>
      <Screen id="scenario" href={SCENARIO_PATH} title="Scenario mode" detail="Describe a situation and get every rule it touches">
        <section class="plate scenario-invite" aria-labelledby="scenario-invite-title">
          <h2 id="scenario-invite-title">Scenario mode</h2>
          <p class="basis">Describe a situation, such as an event, a promotion, a vendor request or an incident, and get one sheet of every rule it touches, the deadlines, and the questions the rules leave open.</p>
          <Link class="button button-solid" href={SCENARIO_PATH}>
            Start a scenario
          </Link>
        </section>
      </Screen>
      <section class="rule-areas" aria-labelledby="rule-areas-title">
        <h2 id="rule-areas-title">Areas of the business</h2>
        <p class="basis">Each area opens to its subcategories. Each subcategory opens to its rules and their sources.</p>
        <ul class="chapter-grid">
          {regulations.areas.map((area) => (
            <li key={area.slug}>
              <Link class="plate chapter-card rule-card" href={areaPath(area)}>
                <span class="chapter-count">{areaCountText(area)}</span>
                <span class="chapter-title">{area.title}</span>
                <span class="chapter-point">{area.point}</span>
                <span class="chapter-open">
                  <span class="chapter-open-mark" aria-hidden="true" />
                  Open
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {regulations.rules.some((rule) => isConstitution(rule.number)) && (
        <Screen id="constitution" title="The constitution" detail="Article XIV, both sections, in full">
          <section class="plate rule-texts" aria-labelledby="rule-constitution-title">
            <h2 id="rule-constitution-title">The constitution</h2>
            <p class="basis">Article XIV of the Missouri Constitution, both sections, to read in full. Every Art. XIV citation on these pages opens its paragraph here.</p>
            <RuleLinks rules={regulations.rules.filter((rule) => isConstitution(rule.number))} />
          </section>
        </Screen>
      )}
      {regulations.rules.some((rule) => !isConstitution(rule.number)) && (
        <Screen id="rule-text" title="The rule text" figure={String(regulations.rules.filter((rule) => !isConstitution(rule.number)).length)} detail="Every rule of 19 CSR 100-1, in full">
          <section class="plate rule-texts" aria-labelledby="rule-texts-title">
            <h2 id="rule-texts-title">The rule text</h2>
            <p class="basis">
              All {regulations.rules.filter((rule) => !isConstitution(rule.number)).length} rules of 19 CSR 100-1, to read in full. {sourceLine(regulations)}
            </p>
            <RuleLinks rules={regulations.rules.filter((rule) => !isConstitution(rule.number))} />
          </section>
        </Screen>
      )}
      <Screen id="citing" title="How rules are cited" figure={String(regulations.terms.length)} detail="Terms and what they mean">
        <section class="plate rule-terms" aria-labelledby="rule-terms-title">
          <h2 id="rule-terms-title">How rules are cited</h2>
          <p class="basis">{regulations.citing}</p>
          <details class="company-more">
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              Show the {regulations.terms.length} terms
            </summary>
            <Exportable title="Missouri regulations: how rules are cited" note={`Rules current as of ${longDate(regulations.asOf)}.`}>
              <table class="rule-table">
                <thead>
                  <tr>
                    <th scope="col">Term</th>
                    <th scope="col">Meaning</th>
                    <th scope="col" class="rule-source">
                      How it is cited here
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {regulations.terms.map((term) => (
                    <tr key={term.term}>
                      <th scope="row">{term.term}</th>
                      <td data-label="Meaning">{term.meaning}</td>
                      <td data-label="How it is cited here" class="rule-source">
                        {term.citedAs}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Exportable>
          </details>
        </section>
      </Screen>
    </Screens>
  );
}

function TopicBody({ regulations, area, topic }: { regulations: Regulations; area: RegulationArea; topic: RegulationTopic }) {
  const several = area.topics.length > 1;
  const tally = progress(doneCount(topic), topic.rows.length);
  return (
    <section class="rule-topic" aria-labelledby={several ? 'rule-topic-title' : 'rule-area-title'}>
      {several && <h3 id="rule-topic-title">{topic.title}</h3>}
      {topic.point !== '' && <p class="rule-point">{topic.point}</p>}
      {topic.basis !== '' && <p class="basis">{topic.basis}</p>}
      {topic.notes.map((note) => (
        <p class="rule-note" key={note}>
          {note}
        </p>
      ))}
      {topic.checkable && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={tally.label} />
          <span>{tally.label}</span>
        </div>
      )}
      <Exportable title={`Missouri regulations: ${topicTitle(area, topic)}`} note={`Rules current as of ${longDate(regulations.asOf)}.`}>
        <RuleTable area={area} topic={topic} rows={topic.rows} words={[]} />
      </Exportable>
    </section>
  );
}

function RulePanel({ regulations, summary, ruleText }: { regulations: Regulations; summary: RuleSummary; ruleText: RuleText | null }) {
  useBarTitle(ruleName(summary.number), 0);
  const body = useRef<HTMLDivElement>(null);
  const rule = ruleText?.rules.find((candidate) => candidate.number === summary.number);
  const { previous, next } = neighbors(regulations.rules, summary.number);
  const constitution = isConstitution(summary.number);
  const url = rule !== undefined && rule.sourceUrl !== '' ? rule.sourceUrl : (regulations.ruleSource?.url ?? '');

  useEffect(() => {
    if (rule === undefined) return;
    const focus = takeRuleBlockFocus();
    const id = typeof focus === 'string' ? (blockForCite(rule.blocks, focus)?.id ?? null) : focus;
    const block = id === null ? null : (body.current?.querySelector(`[data-block="${id}"]`) ?? null);
    if (block === null) return;
    block.classList.add('is-found');
    block.scrollIntoView({ block: 'center' });
  }, [rule?.number]);

  return (
    <section class="plate chapter-panel rule-panel" aria-labelledby="rule-area-title">
      <nav class="chapter-trail" aria-label="Regulation levels">
        <Link class="button button-small" href={REGULATIONS_PATH}>
          Back to all areas
        </Link>
        <div class="rule-turn">
          {previous !== null && (
            <Link class="button button-small" href={rulePath(previous.number)} label={`${ruleName(previous.number)} ${previous.title}`}>
              {constitution || isConstitution(previous.number) ? 'Previous' : 'Previous rule'}
            </Link>
          )}
          {next !== null && (
            <Link class="button button-small" href={rulePath(next.number)} label={`${ruleName(next.number)} ${next.title}`}>
              {constitution || isConstitution(next.number) ? 'Next' : 'Next rule'}
            </Link>
          )}
        </div>
      </nav>
      <header class="chapter-head rule-head">
        <div>
          <p class="chapter-count">{ruleName(summary.number)}</p>
          <h2 id="rule-area-title">{summary.title}</h2>
          {rule !== undefined && <p class="company-statement">{rule.purpose}</p>}
          <p class="basis">
            {constitution ? (
              <>
                {rule?.sourceNote ?? ''}{' '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  Open the official text
                  <span class="visually-hidden"> (opens in a new tab)</span>
                </a>
              </>
            ) : (
              `${sourceLine(regulations)} Tables in the rule are not reproduced here; each is marked with its page.`
            )}
          </p>
        </div>
        <PinButton
          item={{ itemKey: `rule-text:${summary.number}`, title: `${ruleName(summary.number)} ${summary.title}`.slice(0, LIMITS.title), detail: (rule?.purpose ?? '').slice(0, LIMITS.detail), path: rulePath(summary.number) }}
        />
      </header>
      {rule === undefined ? (
        <p class="empty">Loading the rule text.</p>
      ) : (
        <div class="rule-text" ref={body}>
          {rule.blocks.map((block) =>
            block.kind === 'table' ? (
              <p key={block.id} class="rule-block rule-block-table" data-block={block.id}>
                A table appears here in the official rule, on page {block.page}.{' '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  Open the official rule
                  <span class="visually-hidden"> (opens in a new tab)</span>
                </a>
              </p>
            ) : (
              <p key={block.id} class={`rule-block rule-level-${block.level}${block.kind === 'note' ? ' rule-block-note' : ''}`} data-block={block.id}>
                {block.text}
              </p>
            ),
          )}
          <p class="rule-authority">
            {constitution ? 'History' : 'Authority'}: {rule.authority}
          </p>
        </div>
      )}
    </section>
  );
}

function AreaPanel({ regulations, area, topic }: { regulations: Regulations; area: RegulationArea; topic: RegulationTopic | null }) {
  useBarTitle(area.topics.length > 1 && topic !== null ? topic.title : area.title, 0);
  const several = area.topics.length > 1;
  const inTopic = several && topic !== null;
  const cited = citedRules(area, regulations.rules);
  return (
    <section class="plate chapter-panel rule-panel" aria-labelledby="rule-area-title">
      <nav class="chapter-trail" aria-label="Regulation levels">
        <Link class="button button-small" href={inTopic ? areaPath(area) : REGULATIONS_PATH}>
          {inTopic ? `Back to ${area.title}` : 'Back to all areas'}
        </Link>
        <div class="chapter-steps">
          {regulations.areas.map((candidate) => (
            <Link key={candidate.slug} class="chapter-step" href={areaPath(candidate)} current={candidate.slug === area.slug} label={candidate.title}>
              {''}
            </Link>
          ))}
        </div>
      </nav>
      <header class="chapter-head">
        <p class="chapter-count">{areaCountText(area)}</p>
        <h2 id="rule-area-title">{area.title}</h2>
        {!inTopic && <p class="company-statement">{area.point}</p>}
        {!inTopic && area.basis !== '' && <p class="basis">{area.basis}</p>}
      </header>
      {several && topic === null && (
        <ul class="rule-topics" aria-label={`Subcategories of ${area.title}`}>
          {area.topics.map((candidate) => (
            <li key={candidate.slug}>
              <Link class="rule-topic-link" href={topicPath(area, candidate)}>
                <span class="chapter-open-mark" aria-hidden="true" />
                <span class="rule-topic-name">{candidate.title}</span>
                <span class="chapter-count">{entriesText(candidate.rows.length)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {inTopic && (
        <nav class="views" aria-label={`Subcategories of ${area.title}`}>
          {area.topics.map((candidate) => (
            <Link key={candidate.slug} class="view-link" href={topicPath(area, candidate)} current={candidate.slug === topic.slug}>
              {candidate.title}
            </Link>
          ))}
        </nav>
      )}
      {topic !== null && <TopicBody regulations={regulations} area={area} topic={topic} />}
      {cited.length > 0 && (
        <section class="rule-cited" aria-labelledby="rule-cited-title">
          <h3 id="rule-cited-title">Rule text cited in this area</h3>
          <RuleLinks rules={cited} />
        </section>
      )}
    </section>
  );
}

export function RegulationsPage({ trail }: { trail: string[] }) {
  const regulations = useRegulations();
  const [typed, setTyped] = useState('');

  if (regulations === null) return <p class="empty">Loading the regulations.</p>;
  if (regulations.areas.length === 0) return <p class="empty">No regulations have been loaded yet.</p>;

  return <Regulated regulations={regulations} trail={trail} typed={typed} setTyped={setTyped} />;
}

function Regulated({ regulations, trail, typed, setTyped }: { regulations: Regulations; trail: string[]; typed: string; setTyped: (value: string) => void }) {
  const scenario = trail[0] === SCENARIO && (trail.length === 1 || (trail.length === 2 && /^[1-9][0-9]{0,9}$/.test(trail[1]!)));
  const place = located(regulations, scenario ? [] : trail);
  useBarTitle(scenario ? 'Scenario mode' : null, 0);
  const searching = wordsOf(typed).length > 0;
  const ruleText = useRuleText(searching || place.rule !== null || scenario);
  const total = regulations.areas.reduce((sum, area) => sum + entryCount(area), 0);

  return (
    <div class="regulations">
      <WhenClosed>
        <form class="search-row rule-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label class="visually-hidden" for="rule-search">
            Search all {total} entries and the rule text by keyword, topic or citation
          </label>
          <input
            id="rule-search"
            type="search"
            maxLength={LIMITS.searchText}
            placeholder="Keyword, topic or citation"
            value={typed}
            onInput={(event) => setTyped(event.currentTarget.value)}
          />
          {typed !== '' && (
            <button data-hint="Clears the search" class="button" type="button" onClick={() => setTyped('')}>
              Clear
            </button>
          )}
        </form>
      </WhenClosed>
      {searching ? (
        <Results regulations={regulations} ruleText={ruleText} typed={typed} onOpen={() => setTyped('')} />
      ) : scenario ? (
        <ScenarioPanel key={trail[1] ?? 'new'} regulations={regulations} rules={ruleText?.rules ?? null} savedId={trail[1] === undefined ? null : Number(trail[1])} />
      ) : place.missing ? (
        <p class="empty">
          This address is not part of the regulations. <Link href={REGULATIONS_PATH}>See all areas</Link>
        </p>
      ) : place.rule !== null ? (
        <RulePanel key={place.rule.number} regulations={regulations} summary={place.rule} ruleText={ruleText} />
      ) : place.area === null ? (
        <Landing regulations={regulations} />
      ) : (
        <AreaPanel regulations={regulations} area={place.area} topic={place.topic} />
      )}
    </div>
  );
}
