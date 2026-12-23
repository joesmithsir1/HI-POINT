CREATE TABLE ticket_offers (
  promotion_id INTEGER PRIMARY KEY REFERENCES house_promotions (id)
) STRICT;

INSERT INTO ticket_offers (promotion_id)
SELECT id FROM house_promotions WHERE name = 'Ticket to Toke';
