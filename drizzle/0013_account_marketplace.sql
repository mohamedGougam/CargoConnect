ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile jsonb;

CREATE TABLE IF NOT EXISTS account_records (
  id text PRIMARY KEY NOT NULL,
  owner_id text NOT NULL,
  kind text NOT NULL,
  publication text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS account_records_owner_idx ON account_records (owner_id);
CREATE INDEX IF NOT EXISTS account_records_publication_idx ON account_records (publication);

CREATE TABLE IF NOT EXISTS account_enquiries (
  id text PRIMARY KEY NOT NULL,
  listing_id text NOT NULL,
  from_user_id text NOT NULL,
  from_name text NOT NULL,
  to_user_id text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS account_enquiries_listing_idx ON account_enquiries (listing_id);
CREATE INDEX IF NOT EXISTS account_enquiries_owner_idx ON account_enquiries (to_user_id);
