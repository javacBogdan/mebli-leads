CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, role text NOT NULL CHECK(role IN ('owner','manager')), active boolean NOT NULL DEFAULT true, password_hash text NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id), expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS settings (id integer PRIMARY KEY CHECK(id=1), version integer NOT NULL, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id text PRIMARY KEY, number bigserial UNIQUE NOT NULL, request_id text UNIQUE NOT NULL, version integer NOT NULL, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS revisions (id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id), number integer NOT NULL, data jsonb NOT NULL, UNIQUE(order_id,number));
CREATE TABLE IF NOT EXISTS jobs (id bigserial PRIMARY KEY, payload jsonb NOT NULL, attempts integer NOT NULL DEFAULT 0, next_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz, last_error text NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS jobs_pending ON jobs(next_at) WHERE delivered_at IS NULL;
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
