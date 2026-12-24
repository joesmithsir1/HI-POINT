DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE counts_only = 1);

DELETE FROM accounts WHERE counts_only = 1;

DROP TABLE customer_counts;
