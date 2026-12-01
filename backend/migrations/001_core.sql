CREATE TABLE organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL REFERENCES organizations,
 name text NOT NULL, email text NOT NULL UNIQUE, role text NOT NULL CHECK(role IN ('manager','collaborator')),
 password_hash text NOT NULL, must_change boolean NOT NULL DEFAULT true, UNIQUE(org,id)
);
CREATE TABLE sessions (
 digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE sectors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL REFERENCES organizations, name text NOT NULL,
 UNIQUE(org,id), UNIQUE(org,name)
);
CREATE TABLE routines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL REFERENCES organizations,
 title text NOT NULL, instruction text NOT NULL, sector_id uuid NOT NULL, assignee_id uuid NOT NULL,
 time time NOT NULL, start_date date NOT NULL, weekdays integer[] NOT NULL, active boolean NOT NULL DEFAULT true,
 UNIQUE(org,id), FOREIGN KEY(org,sector_id) REFERENCES sectors(org,id), FOREIGN KEY(org,assignee_id) REFERENCES users(org,id)
);
CREATE TABLE occurrences (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), org uuid NOT NULL, routine_id uuid NOT NULL,
 date date NOT NULL, title text NOT NULL, instruction text NOT NULL, sector_id uuid NOT NULL, assignee_id uuid NOT NULL,
 time time NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done','blocked')),
 reason text, version integer NOT NULL DEFAULT 1, cancelled boolean NOT NULL DEFAULT false,
 overridden boolean NOT NULL DEFAULT false, executed boolean NOT NULL DEFAULT false,
 UNIQUE(routine_id,date), UNIQUE(org,id), FOREIGN KEY(org,routine_id) REFERENCES routines(org,id),
 FOREIGN KEY(org,sector_id) REFERENCES sectors(org,id), FOREIGN KEY(org,assignee_id) REFERENCES users(org,id),
 CHECK(status <> 'blocked' OR length(trim(reason))>0 AND reason IS NOT NULL)
);
CREATE INDEX agenda_period ON occurrences(org,date);
CREATE TABLE history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org uuid NOT NULL, occurrence_id uuid NOT NULL,
 from_status text NOT NULL, to_status text NOT NULL, author_id uuid NOT NULL, reason text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(org,occurrence_id) REFERENCES occurrences(org,id), FOREIGN KEY(org,author_id) REFERENCES users(org,id)
);
