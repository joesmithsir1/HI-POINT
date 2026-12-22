import { useEffect, useState } from 'preact/hooks';
import type { District, Market } from '../../../src/shared/api';
import { useBarTitle } from '../bar-store';
import { monthYear } from '../dates';
import { count, money } from '../format';
import {
  asGiven,
  barShare,
  categoryTable,
  changeText,
  districtName,
  districtTable,
  inMillions,
  inYear,
  largeMoney,
  percent,
  sectionHash,
  sectionIndex,
  sectionOfHash,
  yearsOf,
  type Figures,
  type MarketSection,
} from '../market/figures';
import { useMarket } from '../market-store';
import { DistrictCompare, STATE_STUDIES } from '../parts/DistrictCompare';
import { Exportable } from '../parts/Exportable';
import { FigureTable } from '../parts/FigureTable';
import { PinButton } from '../parts/PinButton';
import { openScreen } from '../parts/Screens';
import { usePhone } from '../phone';
import { useHash, useTrail } from '../router';

const PHASE_1 = 'Missouri Division of Cannabis Regulation, Phase 1 Cannabis Market Study, October 2026';
const PHASE_2 = 'Missouri Division of Cannabis Regulation, Phase 2 Economic Impact Study, December 2026';

function Plate({ id, open, title, basis, children }: { id: MarketSection; open: MarketSection | 'all' | null; title: string; basis: string; children: preact.ComponentChildren }) {
  if (open !== 'all' && open !== id) return null;
  return (
    <section class="plate market-plate" id={`market-${id}`}>
      <header class="section-plate-head">
        <div>
          <h2>{title}</h2>
          <p class="basis">{basis}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function statewideFigures(market: Market): Figures {
  const years = market.years.filter((entry) => entry.dispensarySales !== null);
  return {
    headers: ['Year', 'Dispensary sales, in millions of dollars', 'Change from the year before', 'Dispensaries with sales', 'Sales per dispensary, in millions of dollars'],
    rows: years.map((entry, index) => [
      String(entry.year),
      inMillions(entry.dispensarySales!),
      changeText(entry.dispensarySales!, years[index - 1]?.dispensarySales ?? undefined),
      String(entry.dispensaries),
      inMillions(entry.salesPerDispensary!),
    ]),
  };
}

function monthFigures(market: Market): Figures {
  return {
    headers: ['Month', 'All sales, in millions of dollars', 'Adult-use, in millions of dollars', 'Medical, in millions of dollars', 'Medical share of sales'],
    rows: [...market.months].reverse().map((entry) => [monthYear(entry.month), asGiven(entry.totalMillions), asGiven(entry.adultUseMillions), asGiven(entry.medicalMillions), percent(entry.medicalMillions / entry.totalMillions)]),
  };
}

function supplyFigures(market: Market): Figures {
  return {
    headers: ['Year', 'Grams moved from cultivators, in millions', 'Cultivation licenses', 'Manufacturing sales, in millions of dollars', 'Manufacturing licenses', 'Delivery sales, in millions of dollars', 'Dispensaries delivering'],
    rows: market.years.map((entry) => [
      String(entry.year),
      inMillions(entry.cultivationGrams),
      String(entry.cultivationLicenses),
      inMillions(entry.manufacturingSales),
      String(entry.manufacturingLicenses),
      entry.deliverySales === null ? 'Not reported' : inMillions(entry.deliverySales),
      entry.deliveryLicenses === null ? 'Not reported' : String(entry.deliveryLicenses),
    ]),
  };
}

function factorFigures(market: Market, districts: District[]): Figures {
  return {
    headers: ['What affects the purchase', 'Missouri, say it affects what they buy', 'Missouri, named the most important', ...districts.map((district) => `${districtName(district)}, say it affects what they buy`)],
    rows: market.factors.map((factor) => [
      factor.factor,
      percent(factor.share),
      factor.mostImportant === null ? 'Not reported' : percent(factor.mostImportant),
      ...districts.map((district) => percent(district.factors[factor.factor] ?? 0)),
    ]),
  };
}

function spendingFigures(market: Market): Figures {
  return {
    headers: ['Category', 'All consumers', 'Adult-use consumers', 'Medical patients'],
    rows: market.spending.map((entry) => [entry.category, money(entry.allConsumers), entry.adultUse === null ? 'Not reported' : money(entry.adultUse), entry.patients === null ? 'Not reported' : money(entry.patients)]),
  };
}

function economyFigures(market: Market): Figures {
  return {
    headers: ['District', 'Direct jobs at licensed businesses', 'Jobs at suppliers', 'Jobs from household spending', 'All jobs supported', 'Tax revenue, fiscal year 2023, in millions of dollars', 'Fiscal year 2024', 'Fiscal year 2025'],
    rows: market.districts.map((district) => [
      districtName(district),
      count(district.directJobs),
      count(district.supplierJobs),
      count(district.householdSpendingJobs),
      count(district.allJobs),
      district.tax2023Millions.toFixed(1),
      district.tax2024Millions.toFixed(1),
      district.tax2025Millions.toFixed(1),
    ]),
  };
}

function DistrictBars({ market, year, chosen, onChoose }: { market: Market; year: number; chosen: number; onChoose: (district: number) => void }) {
  const sales = market.districts.map((district) => inYear(district, year)?.sales ?? 0);
  return (
    <ol class="district-bars">
      {market.districts.map((district, index) => (
        <li key={district.district}>
          <button class="district-bar-row" type="button" aria-pressed={district.district === chosen} onClick={() => onChoose(district.district)}>
            <span class="district-bar-name">
              {district.holdsHiPointe && <span class="district-home" aria-hidden="true" />}
              {districtName(district)}
              {district.holdsHiPointe && <span class="visually-hidden">, the district Hi-Pointe is in</span>}
            </span>
            <span class="district-bar-area">{district.area}</span>
            <span class="district-bar-track" aria-hidden="true">
              <span class="district-bar-fill" style={{ width: `${barShare(sales[index]!, sales)}%` }} />
            </span>
            <span class="district-bar-value">{largeMoney(sales[index]!)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function SalesByYear({ market }: { market: Market }) {
  const years = market.years.filter((entry) => entry.dispensarySales !== null);
  const values = years.map((entry) => entry.dispensarySales!);
  if (years.length === 0) return null;
  return (
    <figure class="market-years" aria-label="Dispensary sales by year">
      {years.map((entry, index) => (
        <div class="market-year" key={entry.year}>
          <span class="market-year-value">{largeMoney(entry.dispensarySales!)}</span>
          <span class="market-year-bar" aria-hidden="true">
            <span class={index === years.length - 1 ? 'is-latest' : undefined} style={{ height: `${barShare(entry.dispensarySales!, values)}%` }} />
          </span>
          <span class="market-year-name">{entry.year}</span>
          <span class="market-year-change">{index === 0 ? 'First year counted' : `${changeText(entry.dispensarySales!, values[index - 1])} from ${years[index - 1]!.year}`}</span>
        </div>
      ))}
      <figcaption class="basis">Dispensary sales by year. The latest year is marked.</figcaption>
    </figure>
  );
}

export function MarketPage({ path }: { path: string }) {
  const { market, failed } = useMarket();
  const [year, setYear] = useState(0);
  const [chosen, setChosen] = useState(0);
  const hash = useHash();
  const [picked, setOpen] = useState<MarketSection | 'all'>(() => sectionOfHash(location.hash) ?? 'sales');
  const phone = usePhone();
  const trail = useTrail();
  const step = phone ? sectionOfHash(sectionHash((trail[0] ?? '') as MarketSection)) : null;
  const open = phone ? step : picked;
  useEffect(() => {
    const chosen = sectionOfHash(hash);
    if (chosen !== null) setOpen(chosen);
  }, [hash]);
  const choose = (section: MarketSection | 'all'): void => {
    if (phone) return openScreen(trail, 0, section);
    setOpen(section);
    history.replaceState(history.state, '', `${location.pathname}${sectionHash(section)}`);
  };
  useBarTitle(market === null || step === null ? null : (sectionIndex(market).find((entry) => entry.id === step)?.title ?? null), 0);
  if (failed) return <p class="notice">The market data did not load. Reload this page.</p>;
  if (market === null) return <p class="empty">Loading the market data.</p>;

  const years = yearsOf(market);
  const shown = years.includes(year) ? year : years.at(-1)!;
  const home = market.districts.find((district) => district.holdsHiPointe) ?? market.districts[0]!;
  const district = market.districts.find((candidate) => candidate.district === chosen) ?? home;
  const latest = market.years.at(-1)!;
  const before = market.years.at(-2);
  const month = market.months.at(-1)!;
  const nearby = market.districts.filter((candidate) => candidate.zipsOnMap.length > 0);
  const homeYear = inYear(home, latest.year);

  return (
    <div class={`market${step === null ? '' : ' screen'}`}>
      {step === null && (
        <nav class="market-index" aria-label="Sections of Missouri market data">
          {sectionIndex(market).map((entry, position) => (
            <button key={entry.id} type="button" class="market-index-entry" aria-pressed={open === entry.id} onClick={() => choose(entry.id)}>
              <span class="market-index-place" aria-hidden="true">
                {position + 1}
              </span>
              <span class="market-index-title">{entry.title}</span>
              <span class="market-index-figure">{entry.figure}</span>
              <span class="market-index-label">{entry.label}</span>
            </button>
          ))}
          {!phone && (
            <button type="button" class="market-index-entry market-index-all" aria-pressed={open === 'all'} onClick={() => choose('all')}>
              <span class="market-index-title">Every section on one page</span>
              <span class="market-index-label">All seven, one after another</span>
            </button>
          )}
        </nav>
      )}
      <Plate id="sales" open={open} title="Statewide sales" basis={`Yearly figures: ${PHASE_1}, from the state's track-and-trace records. Monthly figures: the state's monthly sales totals, which are counted separately from the study.`}>
        <SalesByYear market={market} />
        <dl class="fact-tiles">
          <div>
            <dt>Dispensary sales, {latest.year}</dt>
            <dd>{largeMoney(latest.dispensarySales!)}</dd>
          </div>
          <div>
            <dt>Change from {latest.year - 1}</dt>
            <dd>{changeText(latest.dispensarySales!, before?.dispensarySales ?? undefined)}</dd>
          </div>
          <div>
            <dt>Dispensaries with sales, {latest.year}</dt>
            <dd>{latest.dispensaries}</dd>
          </div>
          <div>
            <dt>Sales per dispensary, {latest.year}</dt>
            <dd>{largeMoney(latest.salesPerDispensary!)}</dd>
          </div>
          <div>
            <dt>All sales, {monthYear(month.month)}</dt>
            <dd>${asGiven(month.totalMillions)} million</dd>
          </div>
          {homeYear !== undefined && (
            <div>
              <dt>
                {districtName(home)} sales, {latest.year}
              </dt>
              <dd>{largeMoney(homeYear.sales)}</dd>
            </div>
          )}
        </dl>
        <div class="market-pin">
          <PinButton
            item={{ itemKey: `market:sales:${latest.year}`, title: `Missouri dispensary sales, ${latest.year}: ${largeMoney(latest.dispensarySales!)}`, detail: `${latest.dispensaries} dispensaries with sales. ${PHASE_1}.`, path: `${path}${sectionHash('sales')}` }}
          />
        </div>
        <h3 class="market-subhead">By year</h3>
        <Exportable title="Missouri dispensary sales by year" note={PHASE_1}>
          <FigureTable figures={statewideFigures(market)} />
        </Exportable>
        <h3 class="market-subhead">By month, latest first</h3>
        <Exportable title="Missouri cannabis sales by month" note={month.basis}>
          <FigureTable figures={monthFigures(market)} />
        </Exportable>
      </Plate>

      <Plate
        id="districts"
        open={open}
        title="The eight districts"
        basis={`${STATE_STUDIES} Hi-Pointe is in ${districtName(home)}. Choose a district to set it beside Missouri.`}
      >
        <div class="segmented market-years" role="group" aria-label="Year">
          {years.map((candidate) => (
            <button key={candidate} type="button" class="segment" aria-pressed={candidate === shown} onClick={() => setYear(candidate)}>
              {candidate}
            </button>
          ))}
        </div>
        <DistrictBars market={market} year={shown} chosen={district.district} onChoose={setChosen} />
        <h3 class="market-subhead">
          {districtName(district)} beside Missouri, {shown}
        </h3>
        <DistrictCompare market={market} districts={[district]} year={shown} />
        <h3 class="market-subhead">All eight districts, {shown}</h3>
        <Exportable title={`Missouri dispensary sales by district, ${shown}`} note={`${PHASE_1}. The concentration score is the study's Herfindahl-Hirschman Index by license: under 1,000 means sales are spread across many stores.`}>
          <FigureTable figures={districtTable(market, shown)} wide />
        </Exportable>
      </Plate>

      <Plate id="categories" open={open} title={`What sells in each district, ${shown}`} basis={`Share of each district's dispensary sales by category. ${PHASE_1}. The Missouri column is the eight districts added together.`}>
        <Exportable title={`Share of dispensary sales by category and district, ${shown}`} note={PHASE_1}>
          <FigureTable figures={categoryTable(market, shown)} wide />
        </Exportable>
      </Plate>

      <Plate
        id="consumers"
        open={open}
        title="What consumers say affects what they buy"
        basis={`The study's survey of 1,033 Missouri adults who consumed cannabis in the past month, taken March 16 to April 3, 2026. ${PHASE_1}. The study says to read district answers with caution.`}
      >
        <Exportable title="What affects what Missouri consumers buy" note={PHASE_1}>
          <FigureTable figures={factorFigures(market, nearby)} />
        </Exportable>
        <h3 class="market-subhead">What a consumer spends in a month, from every source</h3>
        <Exportable title="Monthly cannabis spending per past-month consumer in Missouri" note={PHASE_1}>
          <FigureTable figures={spendingFigures(market)} />
        </Exportable>
      </Plate>

      <Plate id="supply" open={open} title="Growers, makers and delivery" basis={`${PHASE_1}, from the state's track-and-trace records.`}>
        <Exportable title="Missouri cultivation, manufacturing and delivery by year" note={PHASE_1}>
          <FigureTable figures={supplyFigures(market)} wide />
        </Exportable>
      </Plate>

      <Plate id="groups" open={open} title="What dispensary groups told the state" basis={`Answers from the dispensary ownership groups that took the state's survey, April 27 to May 29, 2026. Not every group answered every question. ${PHASE_2}.`}>
        <Exportable title="Dispensary ownership groups' answers to the state survey" note={PHASE_2}>
          <dl class="survey-answers">
            {market.survey.map((entry) => (
              <div key={entry.question}>
                <dt>{entry.question}</dt>
                <dd>{entry.answers}</dd>
              </div>
            ))}
          </dl>
        </Exportable>
      </Plate>

      <Plate id="economy" open={open} title="Jobs and tax by district" basis={`${PHASE_2}. Statewide the study counts 10,398 direct jobs and 43,359 jobs in all; district figures are rounded and add to one more.`}>
        <Exportable title="Cannabis jobs and tax revenue by Missouri district" note={PHASE_2}>
          <FigureTable figures={economyFigures(market)} wide />
        </Exportable>
      </Plate>
    </div>
  );
}
