import { describe, expect, it } from 'vitest';
import {
  createGame,
  getGameView,
  majorityOf,
  throwDart,
  undoDart,
  type Dart,
  type GameState,
} from '../../src/scoring/index.js';

const S = (sector: number): Dart => ({ sector, multiplier: 1 });
const D = (sector: number): Dart => ({ sector, multiplier: 2 });
const T = (sector: number): Dart => ({ sector, multiplier: 3 });
const BULL = D(25);

function play(state: GameState, ...darts: Dart[]): GameState {
  return darts.reduce(throwDart, state);
}

/** Both players must finish on a double, unless told otherwise. */
const newGame = (start = 501, doubleOutPlayers: string[] = ['A', 'B']) =>
  createGame({ startScore: start, players: ['A', 'B'], doubleOutPlayers });

describe('game flow', () => {
  it('passes the turn after three darts and scores the visit', () => {
    const view = getGameView(play(newGame(), T(20), T(20), T(20)));
    expect(view.remaining).toEqual({ A: 321, B: 501 });
    expect(view.currentPlayer).toBe('B');
    expect(view.dartsLeft).toBe(3);
  });

  it('shows the visit in progress', () => {
    const view = getGameView(play(newGame(), T(20), S(1)));
    expect(view.remaining.A).toBe(440);
    expect(view.currentPlayer).toBe('A');
    expect(view.dartsLeft).toBe(1);
  });

  it('rejects darts after the game is won', () => {
    const won = play(newGame(40), D(20));
    expect(() => throwDart(won, S(1))).toThrow();
  });
});

describe('bust', () => {
  it('busts below 0 and scores 0', () => {
    const view = getGameView(play(newGame(40), T(20), S(5)));
    expect(view.visits[0]).toMatchObject({ bust: true, scored: 0 });
    expect(view.remaining.A).toBe(40);
    expect(view.currentPlayer).toBe('B');
  });

  it('busts when exactly 1 is left, even after earlier darts in the visit', () => {
    const view = getGameView(play(newGame(40), S(20), S(19)));
    expect(view.visits[0]).toMatchObject({ bust: true, scored: 0 });
    expect(view.remaining.A).toBe(40);
    expect(view.currentPlayer).toBe('B');
  });

  it('busts on 0 with a non-double and passes the turn without waiting for more darts', () => {
    const view = getGameView(play(newGame(40), S(20), S(20)));
    expect(view.visits[0]).toMatchObject({ bust: true, scored: 0 });
    expect(view.remaining.A).toBe(40);
    expect(view.currentPlayer).toBe('B');
    expect(view.winner).toBeNull();
  });

  it('treats a treble finish as a bust', () => {
    const view = getGameView(play(newGame(60), T(20)));
    expect(view.visits[0]?.bust).toBe(true);
    expect(view.winner).toBeNull();
  });
});

describe('double out', () => {
  it('wins on a double', () => {
    const view = getGameView(play(newGame(100), T(20), D(20)));
    expect(view.winner).toBe('A');
    expect(view.remaining.A).toBe(0);
    expect(view.currentPlayer).toBeNull();
    expect(view.dartsLeft).toBe(0);
  });

  it('wins on the bull (50)', () => {
    const view = getGameView(play(newGame(170), T(20), T(20), BULL));
    expect(view.winner).toBe('A');
    expect(view.visits[0]).toMatchObject({ finished: true, scored: 170, bust: false });
  });

  it('lets the other player win after a failed visit', () => {
    const view = getGameView(play(newGame(32), S(1), S(1), S(1), D(16)));
    expect(view.winner).toBe('B');
  });
});

describe('simple out (default)', () => {
  it('wins with a single, a treble, a double or the bull that reaches 0', () => {
    for (const [start, dart] of [
      [20, S(20)],
      [60, T(20)],
      [40, D(20)],
      [50, BULL],
      [25, S(25)],
    ] as const) {
      const view = getGameView(play(newGame(start, []), dart));
      expect(view.winner).toBe('A');
      expect(view.remaining.A).toBe(0);
    }
  });

  it('is the rule when no double-out list is given', () => {
    const state = createGame({ startScore: 20, players: ['A'] });
    expect(getGameView(play(state, S(20))).winner).toBe('A');
  });

  it('does not bust on 1 left, and busts only below 0', () => {
    const one = getGameView(play(newGame(40, []), S(20), S(19)));
    expect(one.remaining.A).toBe(1);
    expect(one.visits[0]?.bust).toBe(false);
    const below = getGameView(play(newGame(40, []), T(20)));
    expect(below.visits[0]).toMatchObject({ bust: true, scored: 0 });
  });
});

describe('mixed players', () => {
  it('judges each player by their own option', () => {
    // A is simple out, B must finish on a double; both reach 0 with a single.
    const config = (state: GameState) => getGameView(state);
    const first = config(play(newGame(20, ['B']), S(20)));
    expect(first.winner).toBe('A');
    const second = config(play(newGame(20, ['B']), S(1), S(1), S(1), S(20)));
    expect(second.winner).toBeNull();
    expect(second.visits[1]).toMatchObject({ player: 'B', bust: true });
    expect(second.currentPlayer).toBe('A');
  });
});

describe('undo', () => {
  it('does nothing on an empty game', () => {
    expect(undoDart(newGame()).darts).toHaveLength(0);
  });

  it('undoes a dart within a visit', () => {
    const view = getGameView(undoDart(play(newGame(), T(20), T(20))));
    expect(view.remaining.A).toBe(441);
    expect(view.dartsLeft).toBe(2);
  });

  it('undoes across a visit boundary', () => {
    const state = play(newGame(), T(20), T(20), T(20), S(5));
    const back = undoDart(undoDart(state));
    const view = getGameView(back);
    expect(view.currentPlayer).toBe('A');
    expect(view.dartsLeft).toBe(1);
    expect(view.remaining).toEqual({ A: 381, B: 501 });
    expect(view.visits).toHaveLength(1);
  });

  it('undoes a bust and restores the visit', () => {
    const busted = play(newGame(40), S(20), S(20));
    expect(getGameView(busted).currentPlayer).toBe('B');
    const view = getGameView(undoDart(busted));
    expect(view.currentPlayer).toBe('A');
    expect(view.remaining.A).toBe(20);
    expect(view.dartsLeft).toBe(2);
    expect(view.visits[0]?.bust).toBe(false);
  });

  it('undoes a winning dart', () => {
    const view = getGameView(undoDart(play(newGame(40), D(20))));
    expect(view.winner).toBeNull();
    expect(view.remaining.A).toBe(40);
  });
});

describe('legs and sets', () => {
  const t20: Dart = { sector: 20, multiplier: 3 };
  const miss: Dart = { sector: 0, multiplier: 1 };
  const one: Dart = { sector: 1, multiplier: 1 };
  /** 301 simple out in two visits: 180, then T20 T20 1. */
  const checkout = [t20, t20, t20];
  const finish = [t20, t20, one];
  const pass = [miss, miss, miss];
  const view = (darts: Dart[], legs = 1, sets = 1, players = ['A', 'B']) =>
    getGameView({ config: { startScore: 301, players, legs, sets }, darts });

  it('needs a majority of legs: best of 3 = first to 2', () => {
    expect(majorityOf(1)).toBe(1);
    expect(majorityOf(3)).toBe(2);
    expect(majorityOf(5)).toBe(3);
    expect(majorityOf(7)).toBe(4);
  });

  it('a checkout wins the leg; scores reset and the next player opens the next leg', () => {
    const v = view([...checkout, ...pass, ...finish], 3);
    expect(v.winner).toBeNull();
    expect(v.legsWon).toEqual({ A: 1, B: 0 });
    expect(v.leg).toBe(2);
    expect(v.remaining).toEqual({ A: 301, B: 301 });
    expect(v.currentPlayer).toBe('B'); // B opens leg 2
    expect(v.round).toBe(1);
    expect(v.visits.at(-1)).toMatchObject({ finished: true, leg: 1, set: 1 });
  });

  it('wins the game with the majority of legs', () => {
    // Leg 1: A wins. Leg 2 (B opens): B passes, A wins again.
    const v = view([...checkout, ...pass, ...finish, ...pass, ...checkout, ...pass, ...finish], 3);
    expect(v.winner).toBe('A');
    expect(v.currentPlayer).toBeNull();
    expect(v.legsWon.A).toBe(2);
    expect(v.setsWon.A).toBe(1);
  });

  it('sets: legs start again from 0 at each new set, the majority of sets wins', () => {
    const legA = [...checkout, ...pass, ...finish]; // when A opens
    const legAWhenBOpens = [...pass, ...checkout, ...pass, ...finish];
    // Best of 3 sets of 1 leg: A wins leg 1 (set 1), leg 2 (set 2).
    let v = view(legA, 1, 3);
    expect(v.setsWon).toEqual({ A: 1, B: 0 });
    expect(v.legsWon).toEqual({ A: 0, B: 0 });
    expect(v.set).toBe(2);
    v = view([...legA, ...legAWhenBOpens], 1, 3);
    expect(v.winner).toBe('A');
    // Best of 3 sets of 3 legs: after two legs A has the first set.
    v = view([...legA, ...legAWhenBOpens], 3, 3);
    expect(v.winner).toBeNull();
    expect(v.setsWon.A).toBe(1);
    expect(v.legsWon.A).toBe(0);
    expect(v.set).toBe(2);
    expect(v.leg).toBe(3);
    expect(v.currentPlayer).toBe('A'); // the opener moves on at every leg
  });

  it('counts the rounds inside the current leg', () => {
    expect(view([...checkout, ...pass], 3).round).toBe(2);
    expect(view([...checkout, ...pass, ...finish], 3).round).toBe(1);
  });

  it('refuses an even best-of count', () => {
    expect(() => createGame({ startScore: 301, players: ['A'], legs: 2 })).toThrow();
  });
});
