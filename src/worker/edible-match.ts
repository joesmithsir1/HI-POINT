const SIZES = [2.5, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 120, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1500, 2000];
const TESTED_WITHIN = 0.15;
const NAMED_WITHIN = 0.2;
const SMALL_AMOUNTS = 200;
const LARGE_AMOUNTS = 760;
const TOO_CHEAP = 2;
const CANNABINOIDS = ['CBC', 'CBD', 'CBG', 'CBN', 'THCV'];
const LARGEST_PAIR = 30;
const LARGEST_OF_THREE = 5;
const LARGEST_BESIDE_TWO = 10;

function ratios(): Array<[string, string]> {
  const largestFirst = (parts: number[]): string => [...parts].sort((a, b) => b - a).join(':');
  const found: number[][] = [[1, 1, 1, 1]];
  for (let part = 1; part <= LARGEST_PAIR; part += 1) found.push([part, 1], [1, part]);
  for (let part = 1; part <= LARGEST_BESIDE_TWO; part += 1) found.push([part, 1, 1], [1, part, 1], [1, 1, part]);
  for (let a = 1; a <= LARGEST_OF_THREE; a += 1) for (let b = 1; b <= LARGEST_OF_THREE; b += 1) for (let c = 1; c <= LARGEST_OF_THREE; c += 1) found.push([a, b, c]);
  return [...new Map(found.map((parts) => [parts.join(':'), largestFirst(parts)])).entries()];
}

const NAME = "(' ' || REPLACE(REPLACE(LOWER(products.product_name), ' mg', 'mg'), ',', '') || ' ')";
const TESTED = 'CAST(products.weight_or_size AS REAL)';
const PIECES = 'COALESCE(products.pack_count, 1)';
const NAMES_AN_AMOUNT = `${NAME} GLOB '*[0-9]mg*'`;

const amounts = (): number[] => [...Array.from({ length: SMALL_AMOUNTS }, (_, index) => index + 1), ...Array.from({ length: LARGE_AMOUNTS }, (_, index) => SMALL_AMOUNTS + (index + 1) * 5)];

const namedNear = (amount: string): string => `(SELECT named.value FROM json_each('${JSON.stringify(amounts())}') AS named
      WHERE ABS(named.value - ${amount}) <= ${NAMED_WITHIN} * named.value AND ${NAME} GLOB '*[^0-9.]' || named.value || 'mg*'
      ORDER BY ABS(named.value - ${amount}) LIMIT 1)`;

const STANDARD = `COALESCE((SELECT size.value FROM json_each('${JSON.stringify(SIZES)}') AS size
      WHERE ABS(size.value - ${TESTED}) <= ${TESTED_WITHIN} * size.value ORDER BY ABS(size.value - ${TESTED}) LIMIT 1), ${TESTED})`;

const THC = `CASE WHEN products.weight_or_size NOT LIKE '% mg' OR ${TESTED} <= 0 THEN NULL ELSE COALESCE(
    ${namedNear(TESTED)},
    CASE WHEN ${PIECES} > 1 THEN ${namedNear(`${TESTED} * ${PIECES}`)} END,
    CASE WHEN NOT ${NAMES_AN_AMOUNT} OR (${PIECES} > 1 AND ${namedNear(`${TESTED} / ${PIECES}`)} IS NOT NULL) THEN ${STANDARD} END) END`;

const RATIO = `COALESCE((SELECT ratio.value ->> 1 || ' ' FROM json_each('${JSON.stringify(ratios())}') AS ratio WHERE ${NAME} GLOB '*[^0-9:]' || (ratio.value ->> 0) || '[^0-9:]*' LIMIT 1), '')`;

const BESIDE_THC = `(SELECT GROUP_CONCAT(kind.value, '/') FROM json_each('${JSON.stringify(CANNABINOIDS)}') AS kind WHERE ${NAME} LIKE '%' || kind.value || '%')`;

const EXTRACT = `CASE WHEN ${NAME} LIKE '%rosin%' OR ${NAME} LIKE '%solventless%' THEN ', rosin' WHEN ${NAME} LIKE '%live resin%' THEN ', live resin' ELSE '' END`;

const BLENDED = "products.form LIKE 'Ratio%'";
const TYPE = "CASE WHEN INSTR(products.form_weight, ',') > 0 THEN SUBSTR(products.form_weight, 1, INSTR(products.form_weight, ',') - 1) ELSE products.form END";

const CLOSEST_AGREED = `(SELECT MIN(agreed.list_cents / agreed.thc_mg) FROM products AS agreed
    WHERE agreed.category = 'Edibles' AND agreed.thc_mg > 0 AND LOWER(agreed.brand) = LOWER(products.brand) AND LOWER(agreed.product_name) LIKE '%mg%')`;

export const EDIBLE_THC = `UPDATE products SET thc_mg = ${THC} WHERE products.category = 'Edibles'`;

export const EDIBLE_DOUBTS = `UPDATE products SET thc_mg = NULL
  WHERE products.thc_mg > 0 AND NOT ${NAMES_AN_AMOUNT} AND products.list_cents / products.thc_mg * ${TOO_CHEAP} < ${CLOSEST_AGREED} AND products.category = 'Edibles'`;

export const EDIBLE_MATCHES = `UPDATE products SET
  package_size = CASE WHEN products.thc_mg IS NULL THEN products.weight_or_size ELSE CASE WHEN products.thc_mg = CAST(products.thc_mg AS INTEGER) THEN CAST(products.thc_mg AS INTEGER) ELSE products.thc_mg END || ' mg' END,
  edible_match = CASE
    WHEN products.thc_mg IS NULL OR ${TYPE} IN ('', 'Form not stated') OR (${BLENDED} AND ${BESIDE_THC} IS NULL) THEN ''
    ELSE ${TYPE} || ', ' || CASE WHEN products.thc_mg = CAST(products.thc_mg AS INTEGER) THEN CAST(products.thc_mg AS INTEGER) ELSE products.thc_mg END || ' mg'
      || CASE WHEN ${BLENDED} THEN ', ' || ${RATIO} || ${BESIDE_THC} ELSE '' END
      || CASE WHEN ${BLENDED} AND products.form_weight NOT LIKE '%chocolate%' AND ${NAME} LIKE '%chocolate%' THEN ', chocolate' ELSE '' END || ${EXTRACT}
  END WHERE products.category = 'Edibles'`;

export const ONE_PACKAGE = "(is_single = 1 OR category = 'Edibles')";
