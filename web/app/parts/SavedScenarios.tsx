import { SCENARIO_LISTS } from '../../../src/shared/api';
import { PutOnDesk } from './PutOnDesk';
import { centralDate } from '../../shared/central-time';
import { itemsIn, LIST_TITLES, listProgress, SAVED_PATH, SCENARIO_PATH, scenarioOf, scenarioTitle } from '../regulations/scenario';
import { changeScenarios, useScenarios } from '../scenarios-store';
import { MAIN_WINDOW } from '../window-names';
import { ConfirmButton } from './ConfirmButton';

export function SavedScenarios() {
  const { scenarios, failed } = useScenarios();
  return (
    <section id="workspace-scenarios" class="plate workspace-plate saved-scenarios" aria-labelledby="saved-scenarios-title">
      <h2 id="saved-scenarios-title">Scenarios</h2>
      <p class="basis">Scenarios saved from the regulations tab, each with its lists. They are yours alone.</p>
      {failed && scenarios === null && <p class="notice">The scenarios did not load. Reload this page.</p>}
      {scenarios !== null && scenarios.length === 0 && <p class="empty">No scenarios saved yet.</p>}
      {scenarios !== null && scenarios.length > 0 && (
        <ul class="items">
          {scenarios.map((saved) => (
            <li class="item" key={saved.id}>
              <a class="item-title saved-scenario-link" href={SAVED_PATH(saved.id)} target={MAIN_WINDOW}>
                {saved.title}
              </a>
              <p class="item-meta item-meta-flush">
                {scenarioTitle(scenarioOf(saved)) || 'Scenario'}, last changed {centralDate(saved.updatedAt)}
              </p>
              <ul class="saved-scenario-lists">
                {SCENARIO_LISTS.map((list) => (
                  <li key={list}>
                    {LIST_TITLES[list].title}: {listProgress(itemsIn(saved.items, list))}
                  </li>
                ))}
              </ul>
              <div class="item-actions">
                <PutOnDesk offer={{ kind: 'scenario', refKey: String(saved.id), title: saved.title, pin: { itemKey: `scenario:${saved.id}`, title: saved.title, detail: scenarioTitle(scenarioOf(saved)) || 'Scenario', path: SAVED_PATH(saved.id) } }} />
                <ConfirmButton label="Delete" confirmLabel="Delete for good. This cannot be undone" describes={saved.title} onConfirm={() => void changeScenarios('DELETE', `/${saved.id}`)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <a class="button button-small" href={SCENARIO_PATH} target={MAIN_WINDOW}>
        Start a scenario
      </a>
    </section>
  );
}
