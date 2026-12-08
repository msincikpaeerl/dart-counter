import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/server/app.js';
import { createDatabase, migrateDatabase } from '../../src/server/db.js';

// Needs a real PostgreSQL: runs in CI only (docs/dev/testing.md).
const databaseUrl = process.env['DATABASE_URL'];

describe.skipIf(!databaseUrl)('deleting a game (PostgreSQL)', () => {
  const db = createDatabase(databaseUrl ?? '');
  const pool = new pg.Pool({ connectionString: databaseUrl });
  let app: FastifyInstance;
  let uploadDir: string;

  beforeAll(async () => {
    await migrateDatabase(databaseUrl ?? '');
    uploadDir = await mkdtemp(join(tmpdir(), 'dart-counter-delete-'));
    app = await buildApp({ db, uploadDir });
  });

  afterAll(async () => {
    await app.close();
    await db.close();
    await pool.end();
    await rm(uploadDir, { recursive: true, force: true });
  });

  const count = async (table: 'games' | 'game_players' | 'darts', gameId: number) =>
    Number(
      (
        await pool.query<{ n: string }>(
          `SELECT count(*) AS n FROM ${table} WHERE ${table === 'games' ? 'id' : 'game_id'} = $1`,
          [gameId],
        )
      ).rows[0]?.n,
    );

  it('removes the game, its players and its darts, and keeps the players themselves', async () => {
    const player = await db.createPlayer({
      name: `Delete-${randomUUID()}`,
      nickname: null,
      photoPath: null,
    });
    const game = await db.createAroundTheWorldGame('beginner', [player.id]);
    const throwDart = (sector: number) =>
      app.inject({
        method: 'POST',
        url: `/api/games/${game.id}/darts`,
        payload: { sector, multiplier: 1 },
      });
    // In progress: refused.
    await throwDart(1);
    expect((await app.inject({ method: 'DELETE', url: `/api/games/${game.id}` })).statusCode).toBe(
      409,
    );
    for (let sector = 2; sector <= 20; sector++) await throwDart(sector);
    await throwDart(25);
    expect((await db.getGame(game.id))?.status).toBe('finished');
    expect(await count('darts', game.id)).toBe(21);

    expect((await app.inject({ method: 'DELETE', url: `/api/games/${game.id}` })).statusCode).toBe(
      204,
    );
    expect(await count('games', game.id)).toBe(0);
    expect(await count('game_players', game.id)).toBe(0);
    expect(await count('darts', game.id)).toBe(0);
    expect(await db.getPlayer(player.id)).not.toBeNull();
  });
});
