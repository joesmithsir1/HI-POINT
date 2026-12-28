import { useState } from 'preact/hooks';
import { chooseStore, chosenStoreId } from '../competitors-store';
import { count } from '../format';
import { MenuBrowser } from '../parts/MenuBrowser';
import { PricePoints } from '../parts/PricePoints';
import { useStores } from '../stores-store';

type Look = 'menu' | 'prices';

const LOOKS: Array<[Look, string]> = [
  ['menu', 'Products'],
  ['prices', 'Price points'],
];

export function EveryMenuPage({ path }: { path: string }) {
  const stores = useStores();
  const [chosen, setChosen] = useState<number | null>(chosenStoreId);
  const [look, setLook] = useState<Look>('menu');
  if (stores === null) return <p class="empty">Loading the stores.</p>;
  const read = stores.filter((store) => store.menuCapturedOn !== null);
  const store = read.find((each) => each.id === chosen) ?? read.find((each) => each.isHiPointe) ?? read[0];
  if (store === undefined) return <p class="empty">No menus have been read yet.</p>;
  return (
    <div class="store-page every-menu">
      <section class="plate store-panel">
        <div class="every-menu-head">
          <div class="field">
            <label for="menu-store">Store</label>
            <select
              id="menu-store"
              value={store.id}
              onChange={(event) => {
                const id = Number(event.currentTarget.value);
                chooseStore(id);
                setChosen(id);
              }}
            >
              {read.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
          </div>
          <div class="segmented" role="group" aria-label="Show">
            {LOOKS.map(([value, label]) => (
              <button key={value} type="button" class="segment" aria-pressed={look === value} onClick={() => setLook(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <h2>{store.name}</h2>
        {look === 'menu' && <p class="basis">Each product is listed once, with every size beside it. {count(store.productsListed)} prices in all.</p>}
        {look === 'menu' ? <MenuBrowser key={store.id} store={store} /> : <PricePoints key={store.id} store={store} path={path} />}
      </section>
    </div>
  );
}
