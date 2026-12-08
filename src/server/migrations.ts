/**
 * Database migrations, applied in order at app startup (docs/dev/database.md).
 *
 * Rules: never edit a migration once it is merged; add a new one at the end.
 * They are TypeScript strings (not .sql files) so they are always part of the build.
 */
export interface Migration {
  /** Unique, sortable name; the order of the list is the order of application. */
  name: string;
  sql: string;
}

export const migrations: readonly Migration[] = [
  {
    name: '0001_initial_schema',
    sql: `
CREATE TABLE players (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL CHECK (btrim(name) <> ''),
  nickname    text,
  photo_path  text,
  archived    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- Names are unique ignoring case ("Alice" and "alice" are the same player).
CREATE UNIQUE INDEX players_name_unique ON players (lower(name));

CREATE TABLE games (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  mode              smallint NOT NULL CHECK (mode IN (301, 501)),
  status            text NOT NULL DEFAULT 'in_progress'
                    CHECK (status IN ('in_progress', 'finished', 'abandoned')),
  winner_player_id  bigint REFERENCES players (id),
  started_at        timestamptz NOT NULL DEFAULT now(),
  finished_at       timestamptz,
  CHECK (winner_player_id IS NULL OR status = 'finished')
);
CREATE INDEX games_status_idx ON games (status);

CREATE TABLE game_players (
  game_id     bigint NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  player_id   bigint NOT NULL REFERENCES players (id),
  play_order  smallint NOT NULL CHECK (play_order >= 1),
  PRIMARY KEY (game_id, player_id),
  UNIQUE (game_id, play_order)
);
CREATE INDEX game_players_player_idx ON game_players (player_id);

-- One row per dart thrown. Replaying a game = reading its darts ordered by
-- (visit_number, dart_number). visit_number counts visits across the whole game
-- (1, 2, 3...), each visit belonging to one player, up to 3 darts.
CREATE TABLE darts (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id       bigint NOT NULL,
  player_id     bigint NOT NULL,
  visit_number  integer NOT NULL CHECK (visit_number >= 1),
  dart_number   smallint NOT NULL CHECK (dart_number BETWEEN 1 AND 3),
  segment       smallint NOT NULL CHECK (segment BETWEEN 0 AND 25 AND segment NOT BETWEEN 21 AND 24),
  multiplier    smallint NOT NULL CHECK (multiplier BETWEEN 0 AND 3),
  score         smallint NOT NULL CHECK (score BETWEEN 0 AND 60),
  bust          boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (game_id, player_id) REFERENCES game_players (game_id, player_id) ON DELETE CASCADE,
  UNIQUE (game_id, visit_number, dart_number)
);
CREATE INDEX darts_player_idx ON darts (player_id);
`,
  },
  {
    name: '0002_player_double_out',
    sql: `
-- Existing players finish with simple out; forcing a double is an option of the player.
ALTER TABLE players ADD COLUMN double_out boolean NOT NULL DEFAULT false;
`,
  },
  {
    name: '0003_game_type_and_options',
    sql: `
-- A game has a type (only X01 for now) and options of that type. For X01, "mode" is the
-- starting score (301, 501 or 701) and "double_out" is the finish chosen for the game.
-- Existing games become X01 games with simple out (a player's own double out still applies).
ALTER TABLE games DROP CONSTRAINT games_mode_check;
ALTER TABLE games ADD CONSTRAINT games_mode_check CHECK (mode IN (301, 501, 701));
ALTER TABLE games ADD COLUMN game_type text NOT NULL DEFAULT 'x01' CHECK (game_type IN ('x01'));
ALTER TABLE games ADD COLUMN double_out boolean NOT NULL DEFAULT false;
`,
  },
  {
    name: '0004_around_the_world',
    sql: `
-- A second game type: "around_the_world". It has no starting score (mode becomes optional,
-- the CHECK on it still applies to X01 games) but a level: 'beginner' or 'pro'.
ALTER TABLE games ALTER COLUMN mode DROP NOT NULL;
ALTER TABLE games DROP CONSTRAINT games_game_type_check;
ALTER TABLE games ADD CONSTRAINT games_game_type_check
  CHECK (game_type IN ('x01', 'around_the_world'));
ALTER TABLE games ADD COLUMN level text CHECK (level IN ('beginner', 'pro'));
ALTER TABLE games ADD CONSTRAINT games_type_options_check CHECK (
  (game_type = 'x01' AND mode IS NOT NULL AND level IS NULL)
  OR (game_type = 'around_the_world' AND mode IS NULL AND level IS NOT NULL)
);
`,
  },
  {
    name: '0005_battle_game_type',
    sql: `
-- Battle (two teams): "mode" is the starting hit points of each team (500, 1000 or 2000) and
-- game_players.team tells which team (1 or 2) a player is in. It stays empty for other types.
ALTER TABLE games DROP CONSTRAINT games_mode_check;
ALTER TABLE games ADD CONSTRAINT games_mode_check CHECK (mode IN (301, 501, 701, 500, 1000, 2000));
ALTER TABLE games DROP CONSTRAINT games_game_type_check;
ALTER TABLE games ADD CONSTRAINT games_game_type_check
  CHECK (game_type IN ('x01', 'around_the_world', 'battle'));
ALTER TABLE games DROP CONSTRAINT games_type_options_check;
ALTER TABLE games ADD CONSTRAINT games_type_options_check CHECK (
  (game_type IN ('x01', 'battle') AND mode IS NOT NULL AND level IS NULL)
  OR (game_type = 'around_the_world' AND mode IS NULL AND level IS NOT NULL)
);
ALTER TABLE game_players ADD COLUMN team smallint CHECK (team IN (1, 2));
`,
  },
  {
    name: '0006_x01_legs_and_sets',
    sql: `
-- X01 match format, as "best of" counts: legs per set (1, 3, 5 or 7) and sets (1, 3 or 5).
-- 1 and 1 is a single leg, as every game before this migration.
ALTER TABLE games ADD COLUMN legs smallint NOT NULL DEFAULT 1 CHECK (legs IN (1, 3, 5, 7));
ALTER TABLE games ADD COLUMN sets smallint NOT NULL DEFAULT 1 CHECK (sets IN (1, 3, 5));
`,
  },
];
