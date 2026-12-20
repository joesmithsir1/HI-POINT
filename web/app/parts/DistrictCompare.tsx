import type { District, Market } from '../../../src/shared/api';
import { compareTable, districtName } from '../market/figures';
import { Exportable } from './Exportable';
import { FigureTable } from './FigureTable';

export const STATE_STUDIES =
  'Missouri Division of Cannabis Regulation: Phase 1 Cannabis Market Study, October 2026, and Phase 2 Economic Impact Study, December 2026. The state reports cannabis figures by the congressional districts drawn after the 2010 census.';

export function DistrictCompare({ market, districts, year }: { market: Market; districts: District[]; year: number }) {
  const names = districts.map(districtName).join(' and ');
  return (
    <Exportable title={`${names} against Missouri, ${year}`} note={STATE_STUDIES}>
      <FigureTable figures={compareTable(market, districts, year)} />
    </Exportable>
  );
}
