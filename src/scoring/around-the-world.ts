import { DARTS_PER_VISIT, type GameView, type Visit } from './game.js';
import type { Dart } from './x01.js';

/** Beginner: 1 to 20 then the bull, any ring counts. Pro: S1, D1, T1 ... T20, exact ring only. */
export type AroundTheWorldLevel = 'beginner' | 'pro';

export interface AroundTheWorldConfig {
  level: AroundTheWorldLevel;
  /** Player ids in throwing order. */
  players: readonly string[];
}

export interface AroundTheWorldState {
  config: AroundTheWorldConfig;
  darts: readonly Dart[];
}

export interface Target {
  sector: number;
  /** Ring that must be hit, or null when any ring of the sector counts. */
  multiplier: 1 | 2 | 3 | null;
  /** Short label: "7" or "Bull" (beginner), "S7", "D7", "T7" (pro). */
  label: string;
}

const PREFIX = { 1: 'S', 2: 'D', 3: 'T' } as const;

/** The ordered targets a player has to hit. */
export function aroundTheWorldTargets(level: AroundTheWorldLevel): Target[] {
  const targets: Target[] = [];
  for (let sector = 1; sector <= 20; sector++) {
    if (level === 'beginner') {
      targets.push({ sector, multiplier: null, label: String(sector) });
    } else {
      for (const multiplier of [1, 2, 3] as const) {
        targets.push({ sector, multiplier, label: `${PREFIX[multiplier]}${sector}` });
      }
    }
  }
  if (level === 'beginner') targets.push({ sector: 25, multiplier: null, label: 'Bull' });
  return targets;
}

/** Whether the dart hits the target (a miss is sector 0 and never hits). */
export function hitsTarget(dart: Dart, target: Target): boolean {
  if (dart.sector !== target.sector) return false;
  return target.multiplier === null || dart.multiplier === target.multiplier;
}

/** A visit of around the world: also tells, for each dart, the target it hit (null for a miss). */
export interface AroundTheWorldVisit extends Visit {
  hits: (string | null)[];
}

/**
 * The shape of an X01 `GameView`, plus the darts each player has thrown since the start.
 * The game goes on after the winner (the first to finish) so the others can finish too:
 * `currentPlayer` is null only once every player has finished.
 */
export interface AroundTheWorldView extends GameView {
  visits: AroundTheWorldVisit[];
  dartsThrown: Record<string, number>;
  /** Players who hit their last target, in the order they did (the first one is the winner). */
  finishers: string[];
  /** Current round: it goes up each time play comes back round to the start of the order. */
  round: number;
}

/**
 * Rebuilds the game from the darts thrown, in the shape of an X01 `GameView`:
 * `remaining[player]` is the number of targets the player has already hit
 * (their progress), and `Visit.scored` is the number of targets hit in the visit.
 * Each visit also lists the target every dart hit (`hits`), and `dartsThrown` counts the
 * darts of each player since the start.
 */
export function getAroundTheWorldView(state: AroundTheWorldState): AroundTheWorldView {
  const { level, players } = state.config;
  if (players.length === 0) throw new Error('A game needs at least one player');
  const targets = aroundTheWorldTargets(level);
  const progress: Record<string, number> = {};
  const dartsThrown: Record<string, number> = {};
  for (const p of players) {
    progress[p] = 0;
    dartsThrown[p] = 0;
  }

  const visits: AroundTheWorldVisit[] = [];
  const finishers: string[] = [];
  let turn = 0; // index in `players` of who throws
  let round = 1;
  let current: AroundTheWorldVisit | null = null;

  for (const dart of state.darts) {
    if (finishers.length === players.length) break;
    const player = players[turn] as string;
    current ??= { player, darts: [], hits: [], bust: false, scored: 0, finished: false };
    current.darts.push(dart);
    dartsThrown[player] = (dartsThrown[player] as number) + 1;
    const target = targets[progress[player] as number] as Target;
    const hit = hitsTarget(dart, target);
    current.hits.push(hit ? target.label : null);
    if (hit) {
      progress[player] = (progress[player] as number) + 1;
      current.scored += 1;
      if (progress[player] === targets.length) {
        current.finished = true;
        finishers.push(player);
      }
    }
    if (current.finished || current.darts.length === DARTS_PER_VISIT) {
      visits.push(current);
      current = null;
      // Next player in the order who has not finished yet.
      for (let step = 1; step <= players.length; step++) {
        const next = (turn + step) % players.length;
        if (finishers.includes(players[next] as string)) continue;
        if (next <= turn) round++;
        turn = next;
        break;
      }
    }
  }

  if (current) visits.push(current);
  const open = current as AroundTheWorldVisit | null;
  const over = finishers.length === players.length;
  return {
    remaining: progress,
    dartsThrown,
    finishers,
    round,
    visits,
    currentPlayer: over ? null : (open?.player ?? (players[turn] as string)),
    dartsLeft: over ? 0 : DARTS_PER_VISIT - (open?.darts.length ?? 0),
    winner: finishers[0] ?? null,
  };
}
