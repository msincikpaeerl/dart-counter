import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/server/app.js';
import { createMemoryDb } from './memory-db.js';

interface State {
  id: number;
  legs: number;
  sets: number;
  status: string;
  remaining: Record<string, number>;
  round: number;
  leg: number;
  set: number;
  legsWon: Record<string, number>;
  setsWon: Record<string, number>;
  legWon: { playerId: number; set: boolean } | null;
  currentPlayerId: number | null;
  winnerId: number | null;
}

type Throw = [sector: number, multiplier: number];
const T20: Throw = [20, 3];
const ONE: Throw = [1, 1];
const MISS: Throw = [0, 0];
/** 301 simple out: 180, then T20 T20 1. */
const OPEN: Throw[] = [T20, T20, T20];
const CLOSE: Throw[] = [T20, T20, ONE];
const PASS: Throw[] = [MISS, MISS, MISS];

describe('X01 legs and sets', () => {
  let uploadDir: string;
  let app: FastifyInstance;
  let db: ReturnType<typeof createMemoryDb>;
  let ana: number;
  let ben: number;

  beforeEach(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'dart-uploads-'));
    db = createMemoryDb();
    app = await buildApp({ db, uploadDir });
    ana = (await db.createPlayer({ name: 'Ana', nickname: null, photoPath: null })).id;
    ben = (await db.createPlayer({ name: 'Ben', nickname: null, photoPath: null })).id;
  });

  afterEach(async () => {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  });

  const create = (payload: object) =>
    app.inject({
      method: 'POST',
      url: '/api/games',
      payload: { type: 'x01', mode: 301, playerIds: [ana, ben], ...payload },
    });
  async function play(id: number, throws: Throw[]): Promise<State> {
    let state: State | null = null;
    for (const [sector, multiplier] of throws) {
      const response = await app.inject({
        method: 'POST',
        url: `/api/games/${id}/darts`,
        payload: { sector, multiplier },
      });
      state = response.json<State>();
    }
    return state as State;
  }

  it('takes "best of" legs and sets, 1 and 1 by default', async () => {
    const plain = (await create({})).json<State>();
    expect(plain).toMatchObject({ legs: 1, sets: 1 });
    const match = (await create({ legs: 5, sets: 3 })).json<State>();
    expect(match).toMatchObject({ legs: 5, sets: 3 });
    expect((await create({ legs: 2 })).statusCode).toBe(400);
    expect((await create({ legs: 9 })).statusCode).toBe(400);
    expect((await create({ sets: 7 })).statusCode).toBe(400);
  });

  it('announces a leg, resets the scores and goes on until the majority of legs', async () => {
    const game = (await create({ legs: 3 })).json<State>();
    let state = await play(game.id, [...OPEN, ...PASS, ...CLOSE]);
    expect(state).toMatchObject({
      status: 'in_progress',
      winnerId: null,
      leg: 2,
      round: 1,
      legWon: { playerId: ana, set: false },
      currentPlayerId: ben, // Ben opens leg 2
    });
    expect(state.legsWon).toEqual({ [ana]: 1, [ben]: 0 });
    expect(state.remaining).toEqual({ [ana]: 301, [ben]: 301 });
    state = await play(game.id, [MISS]);
    expect(state.legWon).toBeNull();
    state = await play(game.id, [MISS, MISS, ...OPEN, ...PASS, ...CLOSE]);
    expect(state).toMatchObject({ status: 'finished', winnerId: ana, legWon: null });
    expect((await db.getGame(game.id))?.status).toBe('finished');
  });

  it('a set won is announced as such; the rematch keeps the format', async () => {
    const game = (await create({ legs: 1, sets: 3 })).json<State>();
    const state = await play(game.id, [...OPEN, ...PASS, ...CLOSE]);
    expect(state).toMatchObject({ set: 2, legWon: { playerId: ana, set: true } });
    expect(state.setsWon).toEqual({ [ana]: 1, [ben]: 0 });
    const again = await app.inject({ method: 'POST', url: `/api/games/${game.id}/rematch` });
    expect(again.json<State>()).toMatchObject({ legs: 1, sets: 3 });
  });

  it('undo goes back across a leg', async () => {
    const game = (await create({ legs: 3 })).json<State>();
    await play(game.id, [...OPEN, ...PASS, ...CLOSE]);
    const state = (
      await app.inject({ method: 'DELETE', url: `/api/games/${game.id}/darts/last` })
    ).json<State>();
    expect(state).toMatchObject({ leg: 1, round: 2, currentPlayerId: ana });
    expect(state.remaining[ana]).toBe(1);
  });

  it('history: each leg starts from the start score; statistics name the format', async () => {
    const game = (await create({ legs: 3 })).json<State>();
    await play(game.id, [...OPEN, ...PASS, ...CLOSE, ...PASS, ...OPEN, ...PASS, ...CLOSE]);
    const detail = (await app.inject({ method: 'GET', url: `/api/history/${game.id}` })).json<{
      options: string;
      visits: { leg: number; round: number; playerId: number; remaining: number }[];
    }>();
    expect(detail.options).toBe('301 · Simple out · Au meilleur de 3 legs');
    const legTwo = detail.visits.filter((v) => v.leg === 2);
    expect(legTwo[0]).toMatchObject({ round: 1, playerId: ben, remaining: 301 });
    expect(legTwo[1]).toMatchObject({ round: 1, playerId: ana, remaining: 121 });
    const stats = (await app.inject({ method: 'GET', url: `/api/stats/players/${ana}` })).json<{
      groups: { label: string; stats: { gamesWon: number; highestCheckout: number } }[];
    }>();
    expect(stats.groups[0]).toMatchObject({
      label: 'X01 · 301 · Simple out · Au meilleur de 3 legs',
      stats: { gamesWon: 1, highestCheckout: 121 },
    });
  });
});
