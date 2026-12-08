import { describe, expect, it } from 'vitest';
import {
  aroundTheWorldTargets,
  computeAroundTheWorldStats,
  computePlayerStats,
  type Dart,
  type FinishedGameInput,
} from '../../src/scoring/index.js';

const T = (sector: number): Dart => ({ sector, multiplier: 3 });
const D = (sector: number): Dart => ({ sector, multiplier: 2 });
const S = (sector: number): Dart => ({ sector, multiplier: 1 });
const MISS: Dart = { sector: 0, multiplier: 1 };

/** One player, 301: 180, a bust after two darts, then a 121 checkout. */
const soloGame: FinishedGameInput = {
  startScore: 301,
  players: ['1'],
  doubleOutPlayers: ['1'],
  darts: [
    // 180: 121 left.
    T(20),
    T(20),
    T(20),
    // T20 leaves 61, the second T20 leaves 1: a bust after two darts.
    T(20),
    T(20),
    // T20 T19 D2 checks out 121.
    T(20),
    T(19),
    D(2),
  ],
  winner: '1',
};

describe('computePlayerStats', () => {
  it('counts bust darts with 0 points in the 3-dart average', () => {
    const stats = computePlayerStats('1', [soloGame]);
    // 180 + 0 (bust, 2 darts) + 121 = 301 points over 8 darts.
    expect(stats.threeDartAverage).toBe(112.9);
  });

  it('reports best visit, 180s, 100+ visits and highest checkout', () => {
    const stats = computePlayerStats('1', [soloGame]);
    expect(stats.bestVisit).toBe(180);
    expect(stats.count180).toBe(1);
    expect(stats.visits100Plus).toBe(2);
    expect(stats.highestCheckout).toBe(121);
  });

  it('counts games played, won and the win percentage', () => {
    const lost: FinishedGameInput = {
      startScore: 301,
      players: ['1', '2'],
      // Player 1 misses three times, player 2 scores 80.
      darts: [MISS, MISS, MISS, T(20), S(20), MISS],
      winner: '2',
    };
    const stats = computePlayerStats('1', [soloGame, lost, { ...lost, winner: '2' }]);
    expect(stats.gamesPlayed).toBe(3);
    expect(stats.gamesWon).toBe(1);
    expect(stats.winPercent).toBe(33.3);
  });

  it('ignores games the player did not play', () => {
    const stats = computePlayerStats('9', [soloGame]);
    expect(stats.gamesPlayed).toBe(0);
    expect(stats.winPercent).toBe(0);
    expect(stats.threeDartAverage).toBeNull();
    expect(stats.highestCheckout).toBeNull();
    expect(stats.bestVisit).toBe(0);
  });

  it('has no checkout for a player who never won', () => {
    const lost: FinishedGameInput = {
      startScore: 301,
      players: ['1', '2'],
      darts: [S(20), S(20), S(20)],
      winner: '2',
    };
    const stats = computePlayerStats('1', [lost]);
    expect(stats.highestCheckout).toBeNull();
    expect(stats.threeDartAverage).toBe(60);
  });
});

describe('around the world statistics', () => {
  const all = aroundTheWorldTargets('beginner').map((t) => ({
    sector: t.sector,
    multiplier: 1 as const,
  }));
  const miss = { sector: 0, multiplier: 1 as const };

  it('counts the darts to finish of every game the player finished, won or not', () => {
    // A finishes first in 21 darts; B then finishes too, in 24 (three misses first).
    const darts = [...all.slice(0, 3), miss, miss, miss];
    for (let i = 3; i < all.length; i += 3)
      darts.push(...all.slice(i, i + 3), ...all.slice(i - 3, i));
    darts.push(...all.slice(18, 21));
    const game = { level: 'beginner' as const, players: ['A', 'B'], winners: ['A'], darts };
    expect(computeAroundTheWorldStats('A', [game])).toMatchObject({
      gamesPlayed: 1,
      gamesWon: 1,
      gamesFinished: 1,
      bestDarts: 21,
      averageDarts: 21,
    });
    expect(computeAroundTheWorldStats('B', [game])).toMatchObject({
      gamesWon: 0,
      gamesFinished: 1,
      bestDarts: 24,
    });
  });

  it('has no darts result without a finished game', () => {
    const game = { level: 'pro' as const, players: ['A'], winners: [], darts: [miss] };
    expect(computeAroundTheWorldStats('A', [game])).toMatchObject({
      gamesFinished: 0,
      bestDarts: null,
      averageDarts: null,
    });
  });

  it('averages over the finished games only, skipping games without the player', () => {
    const solo = (extraMisses: number) => ({
      level: 'beginner' as const,
      players: ['A'],
      winners: ['A'],
      darts: [...Array.from({ length: extraMisses }, () => miss), ...all],
    });
    const other = { level: 'beginner' as const, players: ['B'], winners: ['B'], darts: all };
    expect(computeAroundTheWorldStats('A', [solo(0), solo(1), solo(3), other])).toMatchObject({
      gamesPlayed: 3,
      gamesFinished: 3,
      bestDarts: 21,
      averageDarts: 22.3, // (21 + 22 + 24) / 3 = 22.33
    });
  });
});
