import type { Traffic, TrafficCount, TrafficCounter, TrafficHourRow, TrafficKind } from '../shared/api';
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
  const [basis, counts, counter, hours] = await db.batch([
    db.prepare('SELECT count_year AS countYear, source, read_on AS readOn FROM traffic_basis WHERE id = 1'),
    db.prepare(
      `SELECT id, kind, road, stretch, miles_from_store AS milesFromStore, passes_store AS passesStore, vehicles_per_day AS vehiclesPerDay,
              first_direction AS firstDirection, first_count AS firstCount, second_direction AS secondDirection, second_count AS secondCount
       FROM traffic_counts ORDER BY position, id`,
    ),
    db.prepare(
      `SELECT road, place, miles_from_store AS milesFromStore, stations, first_day AS firstDay, last_day AS lastDay, days, months_missing AS monthsMissing, source
       FROM traffic_counter WHERE id = 1`,
    ),
    db.prepare('SELECT direction, weekday, days, vehicle_sums AS vehicleSums FROM traffic_hours ORDER BY direction, weekday'),
  ]);
  const place = (counter?.results?.[0] ?? null) as Omit<TrafficCounter, 'rows'> | null;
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
    counter:
      place === null
        ? null
        : {
            ...place,
            rows: ((hours?.results ?? []) as Array<Omit<TrafficHourRow, 'vehicleSums'> & { vehicleSums: string }>).map((row) => ({ ...row, vehicleSums: JSON.parse(row.vehicleSums) as number[] })),
          },
  };
  return json(report);
}
