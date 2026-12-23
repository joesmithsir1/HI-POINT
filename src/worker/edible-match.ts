const SIZES = [2.5, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 120, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1500, 2000];
const TESTED_WITHIN = 0.15;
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

const NAME = "(' ' || LOWER(products.product_name) || ' ')";
const TESTED = 'CAST(products.weight_or_size AS REAL)';
const NAMED = `${NAME.replace('LOWER(products.product_name)', "REPLACE(LOWER(products.product_name), ' mg', 'mg')")} GLOB '*[^0-9.]' || size.value || 'mg*'`;

const SIZE = `COALESCE((SELECT size.value || ' mg' FROM json_each('${JSON.stringify(SIZES)}') AS size
    WHERE products.weight_or_size LIKE '% mg' AND ABS(size.value - ${TESTED}) <= ${TESTED_WITHIN} * size.value
    ORDER BY ${NAMED} DESC, ABS(size.value - ${TESTED}) LIMIT 1), products.weight_or_size)`;

const RATIO = `COALESCE((SELECT ratio.value ->> 1 || ' ' FROM json_each('${JSON.stringify(ratios())}') AS ratio WHERE ${NAME} GLOB '*[^0-9:]' || (ratio.value ->> 0) || '[^0-9:]*' LIMIT 1), '')`;

const BESIDE_THC = `(SELECT GROUP_CONCAT(kind.value, '/') FROM json_each('${JSON.stringify(CANNABINOIDS)}') AS kind WHERE ${NAME} LIKE '%' || kind.value || '%')`;

const EXTRACT = `CASE WHEN ${NAME} LIKE '%rosin%' OR ${NAME} LIKE '%solventless%' THEN ', rosin' WHEN ${NAME} LIKE '%live resin%' THEN ', live resin' ELSE '' END`;

const PIECE = `CASE WHEN ${NAME} GLOB '*[^a-z]mini[^a-z]*' THEN ', mini' WHEN ${NAME} GLOB '*[^a-z]mega[^a-z]*' THEN ', mega' ELSE '' END`;

const BLENDED = "products.form LIKE 'Ratio%'";

export const EDIBLE_SIZES = `UPDATE products SET package_size = ${SIZE} WHERE products.category = 'Edibles'`;

export const EDIBLE_MATCHES = `UPDATE products SET edible_match = CASE
    WHEN products.form_weight = '' AND ${BLENDED} THEN ''
    WHEN products.form IN ('', 'Form not stated') OR products.form_weight LIKE 'Form not stated%' OR products.weight_or_size NOT LIKE '% mg' THEN ''
    WHEN ${BLENDED} AND ${BESIDE_THC} IS NULL THEN ''
    ELSE CASE WHEN products.form_weight = '' THEN products.form || ', ' || products.package_size ELSE REPLACE(products.form_weight, products.weight_or_size, products.package_size) END
      || CASE WHEN ${BLENDED} THEN ', ' || ${RATIO} || ${BESIDE_THC} ELSE '' END || CASE WHEN ${BLENDED} AND products.form_weight NOT LIKE '%chocolate%' AND ${NAME} LIKE '%chocolate%' THEN ', chocolate' ELSE '' END || ${EXTRACT} || ${PIECE}
  END WHERE products.category = 'Edibles'`;
