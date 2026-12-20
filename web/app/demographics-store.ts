import { useEffect, useState } from 'preact/hooks';
import type { Demographics } from '../../src/shared/api';
import { api } from './api';
import contextAddress from './data/map-context.json?url';
import shapesAddress from './data/zip-shapes.json?url';
import type { MapContext } from './demographics/context';
import type { Shapes } from './demographics/projection';

export interface DemographicData extends Demographics {
  shapes: Shapes;
  context: MapContext | null;
}

function fetched<T>(address: string): Promise<T | null> {
  return fetch(address)
    .then((response) => (response.ok ? (response.json() as Promise<T>) : null))
    .catch(() => null);
}

let cached: DemographicData | null = null;
let pending: Promise<DemographicData | null> | null = null;

async function load(): Promise<DemographicData | null> {
  const [data, shapes, context] = await Promise.all([api<Demographics>('GET', '/api/demographics'), fetched<Shapes>(shapesAddress), fetched<MapContext>(contextAddress)]);
  return data.data === null || shapes === null ? null : { ...data.data, shapes, context };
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
