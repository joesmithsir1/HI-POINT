import type { AreaMeasures, UseRate } from './api';

export type Route = 'smoke' | 'vape' | 'dab' | 'eat';

export type BandKey = 'consumers2134' | 'consumers3554' | 'consumers5564' | 'consumers65Plus';

export type ShareKey = 'shareAdults2134' | 'shareAdults3554' | 'shareAdults5564' | 'shareAdults65Plus';

export interface AgeBand {
  key: BandKey;
  label: string;
  share: ShareKey;
  parts: Array<[string, number]>;
}

export const ROUTES: Route[] = ['smoke', 'vape', 'dab', 'eat'];

export const AGE_BANDS: AgeBand[] = [
  { key: 'consumers2134', label: '21 to 34', share: 'shareAdults2134', parts: [['18 to 24', 4], ['25 to 34', 10]] },
  { key: 'consumers3554', label: '35 to 54', share: 'shareAdults3554', parts: [['35 to 44', 10], ['45 to 54', 10]] },
  { key: 'consumers5564', label: '55 to 64', share: 'shareAdults5564', parts: [['55 to 64', 1]] },
  { key: 'consumers65Plus', label: '65 and older', share: 'shareAdults65Plus', parts: [['65 and older', 1]] },
];

export type ConsumerFields = Pick<AreaMeasures, 'consumersSmoke' | 'consumersVape' | 'consumersDab' | 'consumersEat' | 'consumersDaily' | BandKey>;

export type ConsumerBase = Pick<AreaMeasures, 'adults21Plus' | 'estimatedConsumers' | ShareKey>;

export const NO_CONSUMER_FIELDS: ConsumerFields = {
  consumersSmoke: null,
  consumersVape: null,
  consumersDab: null,
  consumersEat: null,
  consumersDaily: null,
  consumers2134: null,
  consumers3554: null,
  consumers5564: null,
  consumers65Plus: null,
};

export function bandRate(rates: UseRate[], band: AgeBand, read: (rate: UseRate) => number): number | null {
  let weighted = 0;
  let years = 0;
  for (const [label, weight] of band.parts) {
    const rate = rates.find((candidate) => candidate.kind === 'age' && candidate.label === label);
    if (rate === undefined) return null;
    weighted += read(rate) * weight;
    years += weight;
  }
  return weighted / years;
}

export function consumerFields(area: ConsumerBase, rates: UseRate[]): ConsumerFields {
  const bands = AGE_BANDS.map((band) => {
    const share = area[band.share];
    const current = bandRate(rates, band, (rate) => rate.currentUse);
    return share === null || current === null ? null : { band, weight: area.adults21Plus * share * current };
  });
  const total = bands.reduce((sum, entry) => sum + (entry?.weight ?? 0), 0);
  if (bands.includes(null) || total <= 0) return NO_CONSUMER_FIELDS;
  const fields: ConsumerFields = { consumersSmoke: 0, consumersVape: 0, consumersDab: 0, consumersEat: 0, consumersDaily: 0, consumers2134: 0, consumers3554: 0, consumers5564: 0, consumers65Plus: 0 };
  for (const entry of bands) {
    const { band, weight } = entry!;
    const consumers = (area.estimatedConsumers * weight) / total;
    fields[band.key] = consumers;
    fields.consumersSmoke! += (consumers * bandRate(rates, band, (rate) => rate.smoke)!) / 100;
    fields.consumersVape! += (consumers * bandRate(rates, band, (rate) => rate.vape)!) / 100;
    fields.consumersDab! += (consumers * bandRate(rates, band, (rate) => rate.dab)!) / 100;
    fields.consumersEat! += (consumers * bandRate(rates, band, (rate) => rate.eat)!) / 100;
    fields.consumersDaily! += consumers * bandRate(rates, band, (rate) => rate.dailyUse / rate.currentUse)!;
  }
  return fields;
}
