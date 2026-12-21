import type { Traffic, TrafficCount, TrafficKind } from '../shared/api';
import { json } from './http';

interface CountRow {
  id: number;
  kind: TrafficKind;
  road: string;
  stretch: string;
  milesFromStore: number;
  passesStore: number;
  vehiclesPerDay: number;
  firstDirection: string;
  firstCount: number;
  secondDirection: string;
  secondCount: number | null;
}

export async function readTraffic(db: D1Database): Promise<Response> {
  const [basis, counts] = await db.batch([
    db.prepare('SELECT count_year AS countYear, source, read_on AS readOn FROM traffic_basis WHERE id = 1'),
    db.prepare(
      `SELECT id, kind, road, stretch, miles_from_store AS milesFromStore, passes_store AS passesStore, vehicles_per_day AS vehiclesPerDay,
              first_direction AS firstDirection, first_count AS firstCount, second_direction AS secondDirection, second_count AS secondCount
       FROM traffic_counts ORDER BY position, id`,
    ),
  ]);
  const about = (basis?.results?.[0] ?? null) as { countYear: number; source: string; readOn: string } | null;
  const report: Traffic = {
    countYear: about?.countYear ?? null,
    source: about?.source ?? '',
    readOn: about?.readOn ?? null,
    counts: ((counts?.results ?? []) as unknown as CountRow[]).map(
      (row): TrafficCount => ({
        id: row.id,
        kind: row.kind,
        road: row.road,
        stretch: row.stretch,
        milesFromStore: row.milesFromStore,
        passesStore: row.passesStore === 1,
        vehiclesPerDay: row.vehiclesPerDay,
        directions: [
          { name: row.firstDirection, vehiclesPerDay: row.firstCount },
          ...(row.secondCount === null ? [] : [{ name: row.secondDirection, vehiclesPerDay: row.secondCount }]),
        ],
      }),
    ),
  };
  return json(report);
}
