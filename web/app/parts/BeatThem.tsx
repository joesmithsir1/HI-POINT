import type { StoreSummary } from '../../../src/shared/api';
import { useCustomerReviews, useHeadToHead, useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { count, money } from '../format';
import { starsText } from '../google-rating';
import { complaintsOf, edges, hereText, needText, plainForm, winAnswer, type Edge } from '../menu-fit';
import { bulkOff } from '../ounces';
import { storeNameParts } from '../sections';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';

const GAPS = 3;

function Pairs({ title, list, name }: { title: string; list: Edge[]; name: string }) {
  return (
    <div class="beat-side">
      <h3>{title}</h3>
      <ul>
        {list.map(({ need, own, theirs }) => {
          const most = Math.max(own, theirs);
          return (
            <li key={need.id}>
              <span class="beat-name">{need.name}</span>
              <span class="beat-bar is-home">
                <span style={{ width: `${(own / most) * 100}%` }} aria-hidden="true" />
                <span class="visually-hidden">Hi-Pointe: </span>
                <b>{needText(own)}</b>
              </span>
              <span class="beat-bar">
                <span style={{ width: `${(theirs / most) * 100}%` }} aria-hidden="true" />
                <span class="visually-hidden">{name}: </span>
                <b>{needText(theirs)}</b>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function BeatThem({ store, path }: { store: StoreSummary; path: string }) {
  const fit = useMenuFit();
  const matches = useHeadToHead();
  const reviews = useCustomerReviews();
  const short = storeNameParts(store.name).name;
  if (fit === null || matches === null) return <p class="empty">Comparing the two stores.</p>;
  const match = matches.find((each) => each.storeId === store.id);
  const found = edges(fit, store.id);
  const complaints = complaintsOf(reviews?.stores.find((voice) => voice.storeId === store.id));
  const seen = new Set<string>();
  const gaps = (match?.lowerPriced ?? [])
    .map((gap) => {
      const off = bulkOff(fit.bulk, gap.formWeight);
      return { ...gap, off, over: gap.list.hiPointe * (1 - off) - gap.list.competitor };
    })
    .filter((gap) => gap.over > 0)
    .sort((a, b) => b.over - a.over)
    .filter((gap) => !seen.has(gap.brand) && seen.add(gap.brand))
    .slice(0, GAPS);
  const read = store.menuCapturedOn !== null;
  const answer = read ? winAnswer(store.name, found, match) : store.name;
  return (
    <section class="plate beat-plate">
      <header class="section-plate-head">
        <h2>{answer}</h2>
        <PinButton item={{ itemKey: `store:${store.id}`, title: store.name, detail: read ? answer : store.address, path }} />
      </header>
      <p class="beat-facts">
        {starsText(store)} from {count(store.googleReviewCount ?? 0)} Google reviews.
      </p>
      {read && (
        <Exportable
          title={`Hi-Pointe Cannabis and ${store.name}: where each is stronger, menus as of ${longDate(store.menuCapturedOn!)}`}
          rows={() =>
            Promise.resolve({
              headers: ['What consumers want', 'Hi-Pointe', store.name, 'Stronger'],
              rows: [...found.ours.map((edge) => [edge, 'Hi-Pointe'] as const), ...found.theirs.map((edge) => [edge, store.name] as const)].map(([edge, winner]) => [edge.need.name, needText(edge.own), needText(edge.theirs), winner]),
            })
          }
        >
          <p class="beat-key">
            <span class="is-home">Hi-Pointe</span>
            <span>{short}</span>
          </p>
          <div class="beat-sides">
            {found.ours.length > 0 && <Pairs title="Hi-Pointe is stronger" list={found.ours} name={short} />}
            {found.theirs.length > 0 && <Pairs title={`${short} is stronger`} list={found.theirs} name={short} />}
          </div>
        </Exportable>
      )}
      <div class="beat-sides beat-more">
        {gaps.length > 0 && (
          <div class="beat-side">
            <h3>Same product, lower price there</h3>
            <ul class="fit-lines">
              {gaps.map((gap) => (
                <li key={gap.id}>
                  <span class="fit-what">
                    {gap.brand}, {plainForm(gap.formWeight)}
                  </span>
                  <span class="fit-here">{hereText(gap.list.hiPointe, gap.off)}</span>
                  <span class="fit-there">{money(gap.list.competitor)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {complaints.length > 0 && (
          <div class="beat-side">
            <h3>What their customers complain about</h3>
            {complaints.map((complaint) => (
              <p key={complaint.subject}>
                <b>{complaint.subject}.</b> {complaint.detail}
              </p>
            ))}
          </div>
        )}
      </div>
      {!read && <p class="basis">Its menu, prices and promotions show here after its first menu is read.</p>}
    </section>
  );
}
