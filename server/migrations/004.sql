-- Additive V3 schema. Monetary amounts are integer UZS.
ALTER TABLE promo_codes ADD COLUMN banner TEXT NOT NULL DEFAULT '';
ALTER TABLE promo_codes ADD COLUMN announce INTEGER NOT NULL DEFAULT 1;
ALTER TABLE promo_codes ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN bundle TEXT;
ALTER TABLE product_sizes ADD COLUMN unit_cost INTEGER CHECK(unit_cost >= 0);
ALTER TABLE order_items ADD COLUMN cost INTEGER CHECK(cost >= 0);
ALTER TABLE order_items ADD COLUMN variant INTEGER;
ALTER TABLE order_items ADD COLUMN components TEXT;
ALTER TABLE orders ADD COLUMN bonus_used INTEGER NOT NULL DEFAULT 0 CHECK(bonus_used >= 0);
ALTER TABLE orders ADD COLUMN refunded INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN reward INTEGER NOT NULL DEFAULT 0 CHECK(reward >= 0);
ALTER TABLE orders ADD COLUMN reward_days INTEGER NOT NULL DEFAULT 0;
CREATE TABLE bonus_ledger (
 id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id),
 order_id INTEGER REFERENCES orders(id), kind TEXT NOT NULL, amount INTEGER NOT NULL,
 reason TEXT NOT NULL, at TEXT NOT NULL, expires TEXT, UNIQUE(order_id,kind)
);
CREATE INDEX bonus_by_customer ON bonus_ledger(customer_id,at);
CREATE TABLE expenses (
 id TEXT PRIMARY KEY, day TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),
 note TEXT NOT NULL, admin_id INTEGER NOT NULL REFERENCES admins(id), at TEXT NOT NULL
);
CREATE INDEX expenses_day ON expenses(day);
CREATE INDEX orders_completion ON orders(status,updated_at);
CREATE INDEX promo_customer ON promo_redemptions(promo_id,customer_key);
CREATE INDEX orders_phone ON orders(phone);
-- Retain redemption history while releasing historic cancellations.
UPDATE promo_codes SET used_count=GREATEST(0,used_count-(SELECT COUNT(*) FROM promo_redemptions pr JOIN orders o ON o.id=pr.order_id WHERE pr.promo_id=promo_codes.id AND o.status='cancelled'));
