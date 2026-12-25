import { useMemo, useRef, useState } from 'preact/hooks';
import type { CustomerGroups } from '../../../src/shared/api';
import { AGE_BANDS } from '../../../src/shared/consumers';
import type { ZipDemand } from '../best-targets';
import { useCustomerReviews, useMenuFit } from '../competitors-store';
import { mentionsText, voiceOf } from '../customer-reviews';
import { dollars, GROUP_CATEGORIES, roughly } from '../customer-groups';
import { longDate } from '../dates';
import type { DemographicData } from '../demographics-store';
import { rounded } from '../demographics/consumers';
import type { Point } from '../demographics/dots';
import { labelSpots } from '../demographics/label-spots';
import { mapFrame, type MapFrame } from '../demographics/projection';
import { pictureOfSvg } from '../export/svg-picture';
import { count } from '../format';
import { joined, needText, NOUN } from '../menu-fit';
import { usePhone } from '../phone';
import { createProject } from '../projects-store';
import { navigate } from '../router';
import { useStoreMatches } from '../store-matches-store';
import { beatProject, buyerWords, consumersOf, countedWords, FARTHER, groupIds, homeSpots, matchWith, placeName, rivalsToBeat, type BuyerPick, type Farther, type HomeSpot, type Match, type Rival } from '../store-to-beat';
import type { AgePick } from '../target-groups';
import { money } from '../target-moves';
import { Choices } from './Choices';
import { Exportable } from './Exportable';
import { Part } from './GroupParts';
import { PinButton } from './PinButton';
import { TopZipLabels, TopZipOutlines, type TopZip } from './TopZips';

const MAP_WIDE = 480;
const MAP_PAD = 10;
const PIN = 24;
const RIVALS = 6;
const BRANDS = 6;
const ENOUGH = 0.1;
const DOTS = [10, 25, 50, 100];
const SPOTS = 240;
const LABELED = 3;

const WHO: Array<{ id: BuyerPick['who']; label: string }> = [
  { id: 'all', label: 'Everyone' },
  { id: 'women', label: 'Women' },
  { id: 'men', label: 'Men' },
];
const AGES: Array<{ id: AgePick; label: string }> = [{ id: 'all', label: 'All ages' }, ...AGE_BANDS.map((band) => ({ id: band.key, label: band.label }))];
const PRODUCTS = GROUP_CATEGORIES.map((category) => ({ id: category, label: category }));

const picked: BuyerPick & { farther: Farther } = { who: 'women', age: 'all', category: 'Edibles', farther: '2' };

const capital = (text: string): string => text.replace(/^./, (letter) => letter.toUpperCase());
const milesText = (farther: Farther): string => `${farther} ${farther === '1' ? 'mile' : 'miles'}`;

function dotsOf(zips: ZipDemand[], spots: Record<string, HomeSpot[]>, ids: string[], frame: MapFrame, perDot: number, wins: (spot: HomeSpot) => boolean): { closest: string; others: string } {
  const paths = { closest: '', others: '' };
  let counted = 0;
  for (const zip of zips) {
    const before = Math.round(counted / perDot);
    counted += consumersOf(zip, ids);
    for (const spot of (spots[zip.zip.zip] ?? []).slice(0, Math.round(counted / perDot) - before)) {
      const [x, y] = frame.point(...spot.at);
      paths[wins(spot) ? 'closest' : 'others'] += `M${x.toFixed(1)} ${y.toFixed(1)}h0`;
    }
  }
  return paths;
}

function BeatMap({ data, zips, spots, pick, rival, name, farther }: { data: DemographicData; zips: ZipDemand[]; spots: Record<string, HomeSpot[]>; pick: BuyerPick; rival: Rival; name: string; farther: Farther }) {
  const svg = useRef<SVGSVGElement>(null);
  const near = useMemo(
    () =>
      zips.filter((zip) => {
        const homes = spots[zip.zip.zip] ?? [];
        return rival.zips.some((each) => each.zip === zip.zip.zip) || homes.filter((spot) => spot.farther <= Number(farther)).length > homes.length * ENOUGH;
      }),
    [zips, spots, farther, rival],
  );
  const frame = useMemo(() => mapFrame(Object.fromEntries(near.map((zip) => [zip.zip.zip, data.shapes[zip.zip.zip] ?? []])), MAP_WIDE, MAP_PAD), [near, data.shapes]);
  const ids = groupIds(pick);
  const perDot = DOTS.find((each) => each * SPOTS >= Math.max(...near.map((zip) => consumersOf(zip, ids)))) ?? DOTS.at(-1)!;
  const dots = dotsOf(near, spots, ids, frame, perDot, (spot) => spot.place.key === rival.place.key && spot.farther <= Number(farther));
  const home = data.stores.find((store) => store.isHiPointe)!;
  const pins: Array<{ at: Point; look: string; name: string }> = [
    { at: frame.point(...rival.place.at), look: 'win-theirs', name },
    { at: frame.point(home.longitude, home.latitude), look: 'win-ours', name: 'Hi-Pointe' },
  ];
  const top = rival.zips.slice(0, LABELED).flatMap((each): TopZip[] => near.filter((zip) => zip.zip.zip === each.zip).map((zip) => ({ zip: zip.zip, count: roughly(each.spend) })));
  const labels = labelSpots(
    top.map(({ zip }) => ({ at: frame.point(zip.labelLongitude, zip.labelLatitude), rings: (data.shapes[zip.zip] ?? []).map((ring) => ring.map(([longitude, latitude]) => frame.point(longitude, latitude))) })),
    pins.map((pin) => ({ at: pin.at, wide: PIN, tall: PIN })),
    [],
    0.85,
  );
  const title = `Where ${buyerWords(pick)} live near ${name}`;
  return (
    <Exportable title={title} table={false} picture={() => pictureOfSvg(svg.current!, title, `Blue dots live closest to ${name} and no more than ${milesText(farther)} farther from Hi-Pointe. One dot is ${perDot} estimated ${countedWords(pick)}.`, [])}>
      <svg class="zip-map homes-map win-map" ref={svg} viewBox={`0 0 ${frame.width} ${frame.height.toFixed(0)}`} role="img" aria-label={title}>
        {near.map((zip) => (
          <path key={zip.zip.zip} class="zip-shape zip-plain" d={frame.path(data.shapes[zip.zip.zip] ?? [])}>
            <title>{zip.zip.zip}</title>
          </path>
        ))}
        <g class="map-dots">
          <path class="dots-others" d={dots.others} />
          <path class="dots-closest" d={dots.closest} />
        </g>
        <TopZipOutlines top={top} pathOf={(zip) => frame.path(data.shapes[zip] ?? [])} />
        {pins.map((pin) => (
          <g key={pin.name} class={`win-pin ${pin.look}`} transform={`translate(${pin.at[0].toFixed(1)} ${pin.at[1].toFixed(1)})`}>
            <path d="M0 -9L9 0L0 9L-9 0Z" />
            <title>{pin.name}</title>
          </g>
        ))}
        <TopZipLabels top={top} spots={labels} />
      </svg>
      <ul class="win-key">
        <li>
          <span class="win-mark win-ours" aria-hidden="true" /> Hi-Pointe
        </li>
        <li>
          <span class="win-mark win-theirs" aria-hidden="true" /> {name}
        </li>
        <li>
          <span class="win-dot" aria-hidden="true" /> Homes to win, {perDot} people each
        </li>
      </ul>
    </Exportable>
  );
}

function Matching({ match, name, noun, capturedOn }: { match: Match; name: string; noun: string; capturedOn: string | null }) {
  const shown = match.brands.slice(0, BRANDS);
  const rest = match.brands.slice(BRANDS);
  const brandRow = (brand: Match['brands'][number]) => (
    <li key={brand.brand}>
      <strong>{brand.brand}</strong>
      <span>
        {count(brand.products)} {brand.products === 1 ? 'product' : 'products'} from {money(brand.lowest)}
      </span>
      <span class="basis">{brand.stores === 1 ? 'Sold only there' : `Sold at ${brand.stores} nearby competitors`}</span>
    </li>
  );
  return (
    <div class="win-match">
      <Part title="How the menus compare" note={capturedOn === null ? undefined : `Menus as of ${longDate(capturedOn)}.`}>
        <Exportable title={`${capital(noun)}: Hi-Pointe and ${name}`}>
          <table class="win-table">
            <thead>
              <tr>
                <th scope="col">What they look for</th>
                <th scope="col">Hi-Pointe</th>
                <th scope="col">{name}</th>
              </tr>
            </thead>
            <tbody>
              {match.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  <td class={row.own > row.theirs ? 'win-more-ours' : ''}>
                    {needText(row.own)}
                  </td>
                  <td class={row.theirs > row.own ? 'win-more-theirs' : ''}>
                    {needText(row.theirs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Exportable>
      </Part>
      <Part title="Prices to match" note="The same brand, type and size, on both menus. Prices before tax, without promotions.">
        {match.prices.length === 0 ? (
          <p class="empty">Nothing on both menus costs less there.</p>
        ) : (
          <Exportable title={`${capital(noun)} that cost less at ${name}`} note="Prices before tax, without promotions.">
            <table class="win-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Hi-Pointe</th>
                  <th scope="col">{name}</th>
                </tr>
              </thead>
              <tbody>
                {match.prices.map((row) => (
                  <tr key={`${row.product}${row.price}${row.theirs}`}>
                    <th scope="row">{row.product}</th>
                    <td>{money(row.price)}</td>
                    <td class="win-more-theirs">
                      {money(row.theirs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Exportable>
        )}
      </Part>
      <Part title={`${capital(noun)} brands they have and Hi-Pointe does not`}>
        {match.brands.length === 0 ? <p class="empty">Hi-Pointe carries every brand they do.</p> : <ul class="win-brands">{shown.map(brandRow)}</ul>}
        {rest.length > 0 && (
          <details class="company-more">
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              {rest.length} more
            </summary>
            <ul class="win-brands">{rest.map(brandRow)}</ul>
          </details>
        )}
      </Part>
    </div>
  );
}

export function StoreToBeat({ data, zips, groups, path }: { data: DemographicData; zips: ZipDemand[]; groups: CustomerGroups; path: string }) {
  const { matches, failed } = useStoreMatches();
  const fit = useMenuFit();
  const reviews = useCustomerReviews();
  const phone = usePhone();
  const [choice, setChoice] = useState({ ...picked });
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const spots = useMemo(() => homeSpots(data), [data]);
  const rivals = useMemo(() => rivalsToBeat(zips, spots, choice, Number(choice.farther)).slice(0, RIVALS), [zips, spots, choice]);
  const change = (next: Partial<typeof picked>): void => {
    setKey(null);
    setStatus('');
    setChoice({ ...Object.assign(picked, next) });
  };
  if (failed) return <p class="notice">The stores to beat did not load. Reload this page.</p>;
  if (matches === null || fit === null) return <p class="empty">Working out the store to beat.</p>;
  const noun = NOUN[choice.category];
  const rival = rivals.find((each) => each.place.key === key) ?? rivals[0];
  const nameOf = (each: Rival): string => placeName(each.place, matches.names);
  const pickers = (
    <div class="group-picker win-picker" role="group" aria-label="Who to win">
      <Choices label="Who" id="beat-who" choices={WHO} chosen={choice.who} onChoose={(who) => change({ who })} />
      <Choices label="Age" id="beat-age" choices={AGES} chosen={choice.age} onChoose={(age) => change({ age })} />
      <Choices label="What they buy" id="beat-category" choices={PRODUCTS} chosen={choice.category} onChoose={(category) => change({ category })} />
      <Choices label="How much farther Hi-Pointe can be than their closest store" id="beat-farther" choices={FARTHER} chosen={choice.farther} onChoose={(farther) => change({ farther })} />
    </div>
  );
  if (rival === undefined) {
    return (
      <section class="plate">
        {pickers}
        <p class="empty">No homes fit that distance.</p>
      </section>
    );
  }
  const name = nameOf(rival);
  const match = matchWith(rival.place, choice.category, matches, fit, groups);
  const complaints = (reviews === null || rival.place.storeId === null ? undefined : voiceOf(reviews.stores, rival.place.storeId))?.complaints ?? [];
  const places = joined(rival.zips.slice(0, LABELED).map((zip) => zip.zip));

  async function start(): Promise<void> {
    setBusy(true);
    const created = await createProject(beatProject(choice, rival!, name, match, choice.farther));
    setBusy(false);
    if (created === null) return setStatus('The project was not started. Try again.');
    navigate(`/workspace/projects/${created.id}/board`);
  }

  return (
    <section class="plate plate-marked store-to-beat">
      <header class="section-plate-head">
        <div>
          <h2>
            {capital(buyerWords(choice))}: {rival === rivals[0] ? 'the store to beat is ' : ''}
            {name}
          </h2>
          <p class="win-answer">
            About {rounded(rival.consumers)} {countedWords(choice)} live closest to it, and no more than {milesText(choice.farther)} farther from Hi-Pointe. They spend an estimated {dollars(rival.spend)} a month on {noun}, wherever they shop. Most of it is spent by people in {places}.
          </p>
        </div>
        <PinButton item={{ itemKey: `store-to-beat:${choice.who}:${choice.age}:${choice.category}:${choice.farther}:${rival.place.key}`, title: `Take ${buyerWords(choice)} from ${name}`, detail: `About ${rounded(rival.consumers)} ${countedWords(choice)} spend an estimated ${dollars(rival.spend)} a month on ${noun}, most of it from ${places}.`, path }} />
      </header>
      {pickers}
      <div class="win-grid">
        <Part title="Where the homes to win are" measured={false} note="By straight-line distance.">
          <BeatMap data={data} zips={zips} spots={spots} pick={choice} rival={rival} name={name} farther={choice.farther} />
        </Part>
        <Part title="Whose customers to go after" measured={false} note={`What the homes to win near each store spend a month on ${noun}. ${phone ? 'Tap' : 'Press'} a store to see how to match it.`}>
          <Exportable
            title={`Stores to take ${buyerWords(choice)} from`}
            note={`Homes closest to each store and no more than ${milesText(choice.farther)} farther from Hi-Pointe. Estimated.`}
            rows={async () => ({ headers: ['Store', `Spent a month on ${noun}`, capital(countedWords(choice)), 'ZIP codes that spend the most'], rows: rivals.map((each) => [nameOf(each), dollars(each.spend), rounded(each.consumers), each.zips.slice(0, LABELED).map((zip) => zip.zip).join(', ')]) })}
          >
            <ol class="target-ranks win-ranks">
              {rivals.map((each) => (
                <li key={each.place.key}>
                  <button type="button" class="target-rank" aria-pressed={each === rival} data-hint={`Shows how to match ${nameOf(each)}`} onClick={() => setKey(each.place.key)}>
                    <span class="target-rank-name">{nameOf(each)}</span>
                    <strong>{dollars(each.spend)}</strong>
                    <span class="target-rank-track">
                      <span style={{ width: `${(each.spend / rivals[0]!.spend) * 100}%` }} />
                    </span>
                    <span class="target-rank-spend">
                      {rounded(each.consumers)} people in {joined(each.zips.slice(0, LABELED).map((zip) => zip.zip))}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Exportable>
        </Part>
      </div>
      <div class="win-foot">
        <h3>What it takes to match {name}</h3>
        <button type="button" class="button button-solid" disabled={busy} data-hint="Starts a project in the workspace with these prices, brands and ZIP codes" onClick={() => void start()}>
          Put this in the workspace
        </button>
      </div>
      {status !== '' && <p class="notice">{status}</p>}
      {match === null ? <p class="empty">The site does not have this store’s menu, so its products and prices are not compared here.</p> : <Matching match={match} name={name} noun={noun} capturedOn={fit.capturedOn} />}
      {complaints.length > 0 && (
        <Part title="What their customers complain about" note="From public reviews. Where Hi-Pointe does better on these, say so.">
          <ul class="win-complaints">
            {complaints.map((point) => (
              <li key={point.subject}>
                <strong>{point.subject}</strong>
                <span>
                  {point.detail === 'Among the other negatives.' ? 'Also mentioned in the negative reviews.' : point.detail}
                  {point.mentions !== null && ` ${mentionsText(point, 'complaint')}.`}
                </span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      <p class="basis">What each group buys comes from national sales by age and sex, applied to the people in each ZIP code. It does not come from a survey of these homes.</p>
    </section>
  );
}
