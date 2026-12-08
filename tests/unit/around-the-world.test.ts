import { describe, expect, it } from 'vitest';
import {
  aroundTheWorldTargets,
  getAroundTheWorldView,
  type AroundTheWorldLevel,
  type Dart,
} from '../../src/scoring/index.js';

const d = (sector: number, multiplier: 1 | 2 | 3 = 1): Dart => ({ sector, multiplier });
const miss = d(0);
const view = (level: AroundTheWorldLevel, darts: Dart[], players = ['A', 'B']) =>
  getAroundTheWorldView({ config: { level, players }, darts });

describe('around the world targets', () => {
  it('beginner: 1 to 20 then the bull', () => {
    const labels = aroundTheWorldTargets('beginner').map((t) => t.label);
    expect(labels).toHaveLength(21);
    expect(labels.slice(0, 3)).toEqual(['1', '2', '3']);
    expect(labels.at(-2)).toBe('20');
    expect(labels.at(-1)).toBe('Bull');
  });

  it('pro: S1, D1, T1 ... S20, D20, T20', () => {
    const labels = aroundTheWorldTargets('pro').map((t) => t.label);
    expect(labels).toHaveLength(60);
    expect(labels.slice(0, 4)).toEqual(['S1', 'D1', 'T1', 'S2']);
    expect(labels.at(-1)).toBe('T20');
  });
});

describe('around the world play', () => {
  it('beginner: single, double and triple all count', () => {
    const v = view('beginner', [d(1, 3), d(2, 2), d(3, 1)]);
    expect(v.remaining.A).toBe(3);
  });

  it('beginner: a miss or another number keeps the same target', () => {
    const v = view('beginner', [miss, d(5), d(1)]);
    expect(v.remaining.A).toBe(1);
  });

  it('pro: only the exact combination advances', () => {
    expect(view('pro', [d(1, 2), d(1, 3), d(2)]).remaining.A).toBe(0);
    expect(view('pro', [d(1), d(1, 2), d(1, 3)]).remaining.A).toBe(3);
  });

  it('a dart that hits lets the player keep throwing, even at the next target', () => {
    const v = view('beginner', [d(1), d(2), d(2)]);
    expect(v.remaining.A).toBe(2);
    expect(v.currentPlayer).toBe('B');
  });

  it('players take turns of three darts', () => {
    const one = view('beginner', [d(1), miss]);
    expect(one.currentPlayer).toBe('A');
    expect(one.dartsLeft).toBe(1);
    const two = view('beginner', [d(1), miss, miss, d(1)]);
    expect(two.currentPlayer).toBe('B');
    expect(two.dartsLeft).toBe(2);
    expect(two.remaining).toEqual({ A: 1, B: 1 });
  });

  it('the first player to hit the last target wins and the game ends', () => {
    const sequence = Array.from({ length: 20 }, (_, i) => d(i + 1));
    // A throws 1-3, B misses, and so on; keep A hitting one dart per turn.
    const darts: Dart[] = [];
    sequence.forEach((dart) => darts.push(dart, miss, miss, miss, miss, miss));
    const almost = view('beginner', darts);
    expect(almost.winner).toBeNull();
    expect(almost.remaining.A).toBe(20);
    const won = view('beginner', [...darts, d(25, 2)]);
    expect(won.winner).toBe('A');
    expect(won.finishers).toEqual(['A']);
    // The others may go on: B throws next, A is skipped from now on.
    expect(won.currentPlayer).toBe('B');
    expect(won.dartsLeft).toBe(3);
  });

  it('the game is over once every player has finished', () => {
    const all = aroundTheWorldTargets('beginner').map((t) => d(t.sector));
    const solo = view('beginner', all, ['A']);
    expect(solo.winner).toBe('A');
    expect(solo.currentPlayer).toBeNull();
    expect(solo.dartsLeft).toBe(0);
  });

  it('pro: T20 wins', () => {
    const darts = aroundTheWorldTargets('pro').map((t) => d(t.sector, t.multiplier ?? 1));
    const v = view('pro', darts, ['A']);
    expect(v.winner).toBe('A');
  });
});

describe('around the world darts and hits', () => {
  it('names the target each dart hit, null for a miss', () => {
    const v = view('pro', [d(1), miss, d(1, 2)], ['A']);
    expect(v.visits[0]?.hits).toEqual(['S1', null, 'D1']);
  });

  it('counts the darts each player has thrown since the start', () => {
    const v = view('beginner', [d(1), miss, miss, d(1), d(2)]);
    expect(v.dartsThrown).toEqual({ A: 3, B: 2 });
  });
});

describe('around the world after the winner', () => {
  const all = aroundTheWorldTargets('beginner').map((t) => d(t.sector));
  /** A hits every target in 7 turns (3 darts each); B and C miss meanwhile. */
  function aWins(): Dart[] {
    const darts: Dart[] = [];
    for (let i = 0; i < all.length; i += 3) {
      darts.push(...all.slice(i, i + 3), miss, miss, miss, miss, miss, miss);
    }
    return darts.slice(0, -6); // A finishes on the last dart of turn 7: B and C did not throw yet
  }

  it('skips the players who finished and ranks the others as they finish', () => {
    const afterA = aWins();
    let v = view('beginner', afterA, ['A', 'B', 'C']);
    expect(v.finishers).toEqual(['A']);
    expect(v.currentPlayer).toBe('B');
    expect(v.round).toBe(7);
    // B misses a turn, C misses a turn: back to B, not A, in round 8.
    v = view('beginner', [...afterA, miss, miss, miss, miss, miss, miss], ['A', 'B', 'C']);
    expect(v.currentPlayer).toBe('B');
    expect(v.round).toBe(8);
  });

  it('ends when the last player finishes, with every player ranked', () => {
    const darts = [...aWins()];
    // B then C hit every target, three per turn, taking turns.
    for (let i = 0; i < all.length; i += 3) {
      darts.push(...all.slice(i, i + 3));
      darts.push(...all.slice(i, i + 3));
    }
    const v = view('beginner', darts, ['A', 'B', 'C']);
    expect(v.finishers).toEqual(['A', 'B', 'C']);
    expect(v.winner).toBe('A');
    expect(v.currentPlayer).toBeNull();
    expect(v.dartsThrown).toEqual({ A: 21, B: 39, C: 39 });
  });
});
