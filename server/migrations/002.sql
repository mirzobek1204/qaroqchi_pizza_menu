CREATE TABLE IF NOT EXISTS activity (
 id TEXT PRIMARY KEY,
 admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
 action TEXT NOT NULL,
 subject INTEGER,
 at TEXT NOT NULL,
 details TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS activity_subject ON activity(subject, action, at);
CREATE INDEX IF NOT EXISTS activity_time ON activity(at);
CREATE INDEX IF NOT EXISTS order_status_day ON orders(status, updated_at);
CREATE INDEX IF NOT EXISTS orders_day_id ON orders(order_day,id);
CREATE INDEX IF NOT EXISTS orders_customer_time ON orders(customer_id,created_at);
CREATE INDEX IF NOT EXISTS reviews_time ON order_reviews(created_at);
CREATE INDEX IF NOT EXISTS customers_registered ON customers(created_at);
