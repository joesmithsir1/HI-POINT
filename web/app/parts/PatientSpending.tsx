import { money } from '../format';
import { useMarket } from '../market-store';
import { Bar } from './Consumers';

export function PatientSpending() {
  const { market } = useMarket();
  const products = market === null ? [] : market.spending.filter((entry) => entry.adultUse !== null && entry.patients !== null);
  if (products.length === 0) return null;
  const most = Math.max(...products.map((entry) => Math.max(entry.adultUse!, entry.patients!)));
  const patients = products.reduce((sum, entry) => sum + entry.patients!, 0);
  const adults = products.reduce((sum, entry) => sum + entry.adultUse!, 0);
  return (
    <section class="plate">
      <header class="section-plate-head">
        <div>
          <h2>Medical patients spend {money(patients)} a month, adult-use consumers {money(adults)}</h2>
          <p class="basis">Measured. Average spending per past-month consumer, licensed and unlicensed sources together. Missouri Cannabis Market Study, Phase 1, October 2026. Statewide, not local.</p>
        </div>
      </header>
      <div class="spend-grid">
        {products.map((entry) => (
          <div class="spend-row" key={entry.category}>
            <h3 class="spend-name">{entry.category}</h3>
            <Bar label="Adult-use consumers" share={(entry.adultUse! / most) * 100} value={money(entry.adultUse!)} detail="a month" />
            <Bar label="Medical patients" share={(entry.patients! / most) * 100} value={money(entry.patients!)} detail="a month" />
          </div>
        ))}
      </div>
    </section>
  );
}
