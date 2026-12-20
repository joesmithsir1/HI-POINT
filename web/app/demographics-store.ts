import { useEffect, useState } from 'preact/hooks';
import type { Demographics } from '../../src/shared/api';
import { api } from './api';
import shapesAddress from './data/zip-shapes.json?url';
import type { Shapes } from './demographics/projection';

export interface DemographicData extends Demographics {
  shapes: Shapes;
}

let cached: DemographicData | null = null;
let pending: Promise<DemographicData | null> | null = null;

async function load(): Promise<DemographicData | null> {
  const [data, shapes] = await Promise.all([api<Demographics>('GET', '/api/demographics'), fetch(shapesAddress).then((response) => (response.ok ? (response.json() as Promise<Shapes>) : null))]);
  return data.data === null || shapes === null ? null : { ...data.data, shapes };
}

export function useDemographics(): { data: DemographicData | null; failed: boolean } {
  const [data, setData] = useState(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached !== null) return;
    pending ??= load()
      .catch(() => null)
      .then((result) => {
        cached = result;
        pending = null;
        return result;
      });
    void pending.then((result) => (result === null ? setFailed(true) : setData(result)));
  }, []);
  return { data, failed };
}
