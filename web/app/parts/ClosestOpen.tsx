import { useMemo, useState } from 'preact/hooks';
import type { BestTargetsData, CustomerGroups } from '../../../src/shared/api';
import { WEEK } from '../../../src/shared/store-hours';
import type { ZipDemand } from '../best-targets';
import { closestByHour, homePoints, type OpenHour } from '../closest-open';
import type { DemographicData } from '../demographics-store';
import { rounded } from '../demographics/consumers';
import { count } from '../format';
import { timeOf } from '../open-hours';
import { homeSpots } from '../store-to-beat';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const NOON = 12;
const hourName = (hour: number): string => timeOf(hour * 60).replace(/^./, (letter) => letter.toUpperCase());

function hoursText(hours: OpenHour[], day: string): { title: string; text: string } | null {
  const noon = hours.find((each) => each.hour === NOON);
  const missed = hours.filter((each) => !each.open);
  if (noon === undefined || missed.length === 0) return null;
  const best = missed.reduce((top, each) => (each.people > top.people ? each : top));
  const others = best.others === 1 ? 'only 1 other dispensary is open' : best.others === 0 ? 'no other dispensary is open' : `only ${best.others} other dispensaries are open`;
  return {
    title: `${day} at ${timeOf(best.hour * 60)}, Hi-Pointe would be the closest open store for ${rounded(best.people)} consumers`,
    text: `At noon it is the closest for ${rounded(noon.people)}. ${best.others < noon.others / 2 ? `At ${timeOf(best.hour * 60)} ${others}, against ${count(noon.others)} at noon.` : ''}`.trim(),
  };
}

export function ClosestOpen({ data, zips, groups, found, path }: { data: DemographicData; zips: ZipDemand[]; groups: CustomerGroups; found: BestTargetsData; path: string }) {
  const [day, setDay] = useState('0');
  const own = groups.standing.find((store) => store.isHiPointe)?.hours ?? null;
  const home = data.stores.find((store) => store.isHiPointe);
  const points = useMemo(() => (home === undefined ? [] : homePoints(zips, homeSpots(data), [home.longitude, home.latitude], found.rivalHours)), [data, zips, found]);
  const hours = useMemo(() => (own === null ? [] : closestByHour(points, found.rivalHours, own, Number(day))), [points, found, day]);
  if (own === null || hours.length === 0) return null;
  const words = hoursText(hours, WEEK[Number(day)]!);
  const title = words?.title ?? 'When Hi-Pointe is the closest open store';
  const most = Math.max(1, ...hours.map((each) => each.people));
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>{title}</h2>
          {words !== null && <p class="basis">{words.text}</p>}
        </div>
        <PinButton item={{ itemKey: `closest-open:${day}`, title, detail: words?.text ?? '', path }} />
      </header>
      <Choices label="Day" id="closest-open-day" choices={WEEK.map((name, index) => ({ id: String(index), label: name }))} chosen={day} onChoose={setDay} />
      <Exportable
        title={`Consumers with Hi-Pointe as their closest open store, ${WEEK[Number(day)]}`}
        note="Estimated, by straight-line distance."
        rows={async () => ({ headers: ['Hour', 'Hi-Pointe', 'Consumers closest to it, if open', 'Other dispensaries open'], rows: hours.map((each) => [hourName(each.hour), each.open ? 'Open' : 'Closed', rounded(each.people), String(each.others)]) })}
      >
        <ol class="open-bars">
          {hours.map((each) => (
            <li key={each.hour} class={each.open ? 'is-open' : ''} title={`${hourName(each.hour)}: ${rounded(each.people)} consumers, ${each.others} other dispensaries open`}>
              <span class="open-hour">{hourName(each.hour)}</span>
              <span class="open-track">
                <span style={{ width: `${(each.people / most) * 100}%` }} />
              </span>
              <strong>{rounded(each.people)}</strong>
              <span class="open-others">{each.others} others open</span>
            </li>
          ))}
        </ol>
      </Exportable>
      <ul class="win-key">
        <li>
          <span class="open-mark is-open" aria-hidden="true" /> Hi-Pointe is open
        </li>
        <li>
          <span class="open-mark" aria-hidden="true" /> Hi-Pointe is closed. What it would be if open
        </li>
      </ul>
      <p class="basis">These are people, not sales. Fewer people shop late, and there are no sales figures here for those hours. A store with no hours on file counts as closed. Check what the city and the lease allow before changing hours.</p>
    </section>
  );
}
