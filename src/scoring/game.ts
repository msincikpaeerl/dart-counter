import { dartValue, isBust, type Dart } from './x01.js';

export const DARTS_PER_VISIT = 3;

export interface GameConfig {
  /** Starting score, usually 301 or 501. */
  startScore: number;
  /** Player ids in throwing order. */
  players: readonly string[];
  /** Ids of the players who must finish on a double. Everyone else finishes with any dart. */
  doubleOutPlayers?: readonly string[];
  /** Legs per set, "best of": 1 (default), 3, 5 or 7. A set is won with a majority of legs. */
  legs?: number;
  /** Sets in the game, "best of": 1 (default), 3 or 5. The game is won with a majority of sets. */
  sets?: number;
}

/** A game is its configuration plus every dart thrown so far, in order. */
export interface GameState {
  config: GameConfig;
  darts: readonly Dart[];
}

export interface Visit {
  player: string;
  darts: Dart[];
  bust: boolean;
  /** Points scored by the visit: 0 for a bust. */
  scored: number;
  /** X01: the visit checked out (won the leg). Other types: see their own view. */
  finished: boolean;
}

/** An X01 visit also tells which leg (counted over the whole game) and set it belongs to. */
export interface X01Visit extends Visit {
  leg: number;
  set: number;
}

export interface GameView {
  remaining: Record<string, number>;
  /** Completed visits followed by the visit in progress (if it has darts). */
  visits: Visit[];
  /** Player who throws next, or null when the game is won. */
  currentPlayer: string | null;
  /** Darts left in the current visit (0 when the game is won). */
  dartsLeft: number;
  /** First player to have checked out, or null. */
  winner: string | null;
}

/** The X01 view: scores of the current leg, plus legs and sets. */
export interface X01View extends GameView {
  visits: X01Visit[];
  /** Legs won by each player in the current set. */
  legsWon: Record<string, number>;
  /** Sets won by each player. */
  setsWon: Record<string, number>;
  /** Current leg, counted over the whole game (1, 2, 3 ...), and current set. */
  leg: number;
  set: number;
  /** Round of the current leg (a round = one visit of every player). */
  round: number;
}

/** Wins needed in a "best of" count: a majority (best of 5 = first to 3). */
export function majorityOf(bestOf: number): number {
  return Math.floor(bestOf / 2) + 1;
}

export function createGame(config: GameConfig): GameState {
  if (config.players.length === 0) throw new Error('A game needs at least one player');
  if (!Number.isInteger(config.startScore) || config.startScore < 2) {
    throw new Error('The starting score must be an integer of at least 2');
  }
  for (const bestOf of [config.legs ?? 1, config.sets ?? 1]) {
    if (!Number.isInteger(bestOf) || bestOf < 1 || bestOf % 2 === 0) {
      throw new Error('Legs and sets are an odd "best of" count');
    }
  }
  return { config, darts: [] };
}

/**
 * Rebuilds scores, visits and turn order from the darts thrown.
 * A checkout wins the leg: every score goes back to the start and the next leg is opened by
 * the next player in the order (the opener moves on at each leg, over the whole game).
 * A majority of legs wins the set (the legs start again from 0), a majority of sets the game.
 */
export function getGameView(state: GameState): X01View {
  const { startScore, players } = state.config;
  const legsToWin = majorityOf(state.config.legs ?? 1);
  const setsToWin = majorityOf(state.config.sets ?? 1);
  const remaining: Record<string, number> = {};
  const legsWon: Record<string, number> = {};
  const setsWon: Record<string, number> = {};
  for (const p of players) {
    remaining[p] = startScore;
    legsWon[p] = 0;
    setsWon[p] = 0;
  }

  const visits: X01Visit[] = [];
  let leg = 1;
  let set = 1;
  let visitsInLeg = 0;
  let current: X01Visit | null = null;
  let winner: string | null = null;

  for (const dart of state.darts) {
    if (winner) break;
    const player = players[(leg - 1 + visitsInLeg) % players.length] as string;
    current ??= { player, darts: [], bust: false, scored: 0, finished: false, leg, set };
    current.darts.push(dart);
    const before = remaining[player] as number;
    const after = before - current.darts.reduce((sum, d) => sum + dartValue(d), 0);

    if (isBust(after, dart, state.config.doubleOutPlayers?.includes(player) ?? false)) {
      current.bust = true;
    } else if (after === 0) {
      current.finished = true;
    }

    if (current.bust) {
      current.scored = 0;
    } else {
      current.scored = current.darts.reduce((sum, d) => sum + dartValue(d), 0);
    }

    if (current.bust || current.finished || current.darts.length === DARTS_PER_VISIT) {
      remaining[player] = current.bust ? before : before - current.scored;
      visits.push(current);
      visitsInLeg++;
      if (current.finished) {
        legsWon[player] = (legsWon[player] as number) + 1;
        if (legsWon[player] === legsToWin) {
          setsWon[player] = (setsWon[player] as number) + 1;
          if (setsWon[player] === setsToWin) winner = player;
        }
        if (!winner) {
          if (legsWon[player] === legsToWin) {
            for (const p of players) legsWon[p] = 0;
            set++;
          }
          for (const p of players) remaining[p] = startScore;
          leg++;
          visitsInLeg = 0;
        }
      }
      current = null;
    }
  }

  if (current) visits.push(current);
  const open = current as X01Visit | null;
  return {
    remaining: open
      ? { ...remaining, [open.player]: (remaining[open.player] as number) - open.scored }
      : remaining,
    visits,
    currentPlayer: winner
      ? null
      : (open?.player ?? (players[(leg - 1 + visitsInLeg) % players.length] as string)),
    dartsLeft: winner ? 0 : DARTS_PER_VISIT - (open?.darts.length ?? 0),
    winner,
    legsWon,
    setsWon,
    leg,
    set,
    round: Math.floor(visitsInLeg / players.length) + 1,
  };
}

/** Records one dart. Throws when the game is already won. */
export function throwDart(state: GameState, dart: Dart): GameState {
  if (getGameView(state).winner) throw new Error('The game is already won');
  return { ...state, darts: [...state.darts, dart] };
}

/** Removes the last dart, across visit boundaries and including a bust. No-op on an empty game. */
export function undoDart(state: GameState): GameState {
  return { ...state, darts: state.darts.slice(0, -1) };
}
