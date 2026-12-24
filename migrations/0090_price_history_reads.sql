ALTER TABLE tracked_products ADD COLUMN changes INTEGER NOT NULL DEFAULT 0;

UPDATE tracked_products SET changes = counted.changes
FROM (SELECT store_id, listing_key, COUNT(*) - 1 AS changes FROM price_changes GROUP BY store_id, listing_key HAVING COUNT(*) > 1) AS counted
WHERE tracked_products.store_id = counted.store_id AND tracked_products.listing_key = counted.listing_key;

CREATE INDEX tracked_products_gone ON tracked_products (form_weight, category) WHERE gone_on IS NOT NULL;
