import { useMenuFit } from '../competitors-store';
import { longDate } from '../dates';
import { joined, NEEDS } from '../menu-fit';
import { WhoServes } from '../parts/WhoServes';

export function CompetitorsOverview({ path }: { path: string }) {
  const fit = useMenuFit();
  if (fit === null) return <p class="empty">Comparing the stores.</p>;
  const waiting = fit.stores.filter((store) => !store.hasMenu).map((store) => store.name);
  return (
    <div class="overview">
      <WhoServes fit={fit} path={path} />
      <p class="basis">
        {fit.capturedOn === null ? '' : `Menus as of ${longDate(fit.capturedOn)}. `}A larger circle means more products, or more hours for {NEEDS.at(-1)!.name.toLowerCase()}. Prices are list prices before tax.
        {waiting.length > 0 && ` ${joined(waiting)} will show here after the first menu is read.`}
      </p>
    </div>
  );
}
