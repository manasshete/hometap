CREATE TABLE IF NOT EXISTS hometap_requests (
  id uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('sandbox', 'mainnet')),
  payer_token text NOT NULL UNIQUE,
  status_token text NOT NULL UNIQUE,
  qr text NOT NULL,
  recipient text NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS hometap_quotes (
  id text PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES hometap_requests(id),
  debit text NOT NULL,
  fee text NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS hometap_attempts (
  request_id uuid PRIMARY KEY REFERENCES hometap_requests(id),
  quote_id text NOT NULL UNIQUE REFERENCES hometap_quotes(id),
  payer text NOT NULL,
  state text NOT NULL CHECK (state IN ('reserving', 'signing', 'submitted', 'confirmed', 'paid', 'review')),
  order_id text UNIQUE,
  destination text,
  memo text,
  xdr text,
  expires_at timestamptz,
  tx_hash text UNIQUE,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  completed_at timestamptz
);
