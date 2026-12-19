-- Asaba Classic Supermarket PostgreSQL schema (initial migration).
-- Monetary amounts are integer UGX; timestamps are stored as timestamptz.
CREATE TABLE IF NOT EXISTS app_migrations (
  version integer PRIMARY KEY,
  name text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  category_id text REFERENCES categories(id) ON DELETE SET NULL,
  price_ugx bigint NOT NULL CHECK (price_ugx >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  published boolean NOT NULL DEFAULT false,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS customers (
  id text PRIMARY KEY,
  email text,
  phone text,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE TABLE IF NOT EXISTS staff (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  number text NOT NULL UNIQUE,
  customer_id text REFERENCES customers(id) ON DELETE SET NULL,
  status text NOT NULL,
  payment_status text NOT NULL,
  total_ugx bigint NOT NULL CHECK (total_ugx >= 0),
  created_at timestamptz NOT NULL,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS order_items (
  id bigserial PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id text REFERENCES products(id) ON DELETE SET NULL,
  qty integer NOT NULL CHECK (qty > 0),
  unit_price_ugx bigint NOT NULL CHECK (unit_price_ugx >= 0),
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider text,
  status text NOT NULL,
  amount_ugx bigint NOT NULL CHECK (amount_ugx >= 0),
  provider_reference text,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory_movements (
  id text PRIMARY KEY,
  product_id text REFERENCES products(id) ON DELETE SET NULL,
  delta integer NOT NULL,
  created_at timestamptz NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_published ON products(published);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_inventory_product_time ON inventory_movements(product_id, created_at DESC);
