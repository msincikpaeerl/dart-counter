import { getAroundTheWorldView, type AroundTheWorldLevel } from './around-the-world.js';
import { getGameView } from './game.js';
import type { Dart } from './x01.js';

/** A finished game, as the statistics need it. Player ids are strings, as in the engine. */
export interface FinishedGameInput {
  startScore: number;
  /** Player ids in throwing order. */
  players: readonly string[];
  /** Ids of the players who must finish on a double (simple out for the others). */
  doubleOutPlayers?: readonly string[];
  /** Match format, "best of" legs per set and sets (1 and 1 when left out). */
  legs?: number;
  sets?: number;
  /** Every dart of the game, in throwing order. */
  darts: readonly Dart[];
  winner: string | null;
}

export interface PlayerStats {
  gamesPlayed: number;
  gamesWon: number;
  /** Share of games won, 0-100, rounded to one decimal; 0 without any game. */
  winPercent: number;
  /** Points ÷ darts × 3, bust darts counted with 0 points; null without any dart. */
  threeDartAverage: number | null;
  bestVisit: number;
  /** Visits of exactly 180. */
  count180: number;
  /** Visits of 100 points or more (the 180s included). */
  visits100Plus: number;
  /** Points of the best finishing visit; null when the player never won. */
  highestCheckout: number | null;
}

/** A finished game of any type, for the figures every type shares. */
export interface FinishedResultInput {
  /** Every player who took part. */
  players: readonly string[];
  /** Players who won: one for a solo game, the whole winning team for Bataille. */
  winners: readonly string[];
}

/** Figures shared by every game type. */
export interface WinStats {
  gamesPlayed: number;
  gamesWon: number;
  /** Share of games won, 0-100, rounded to one decimal; 0 without any game. */
  winPercent: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Games played and won by one player (all type-agnostic: callers pass one type and options). */
export function computeWinStats(playerId: string, games: readonly FinishedResultInput[]): WinStats {
  const played = games.filter((game) => game.players.includes(playerId));
  const gamesWon = played.filter((game) => game.winners.includes(playerId)).length;
  return {
    gamesPlayed: played.length,
    gamesWon,
    winPercent: played.length === 0 ? 0 : round1((gamesWon / played.length) * 100),
  };
}

/** Statistics of one player over the finished games he or she took part in. */
export function computePlayerStats(
  playerId: string,
  games: readonly FinishedGameInput[],
): PlayerStats {
  let gamesPlayed = 0;
  let gamesWon = 0;
  let points = 0;
  let darts = 0;
  let bestVisit = 0;
  let count180 = 0;
  let visits100Plus = 0;
  let highestCheckout: number | null = null;

  for (const game of games) {
    if (!game.players.includes(playerId)) continue;
    gamesPlayed++;
    if (game.winner === playerId) gamesWon++;
    const view = getGameView({
      config: {
        startScore: game.startScore,
        players: game.players,
        ...(game.doubleOutPlayers ? { doubleOutPlayers: game.doubleOutPlayers } : {}),
        legs: game.legs ?? 1,
        sets: game.sets ?? 1,
      },
      darts: game.darts,
    });
    for (const visit of view.visits) {
      if (visit.player !== playerId) continue;
      darts += visit.darts.length;
      points += visit.scored;
      bestVisit = Math.max(bestVisit, visit.scored);
      if (visit.scored === 180) count180++;
      if (visit.scored >= 100) visits100Plus++;
      if (visit.finished) highestCheckout = Math.max(highestCheckout ?? 0, visit.scored);
    }
  }

  return {
    gamesPlayed,
    gamesWon,
    winPercent: gamesPlayed === 0 ? 0 : round1((gamesWon / gamesPlayed) * 100),
    threeDartAverage: darts === 0 ? null : round1((points / darts) * 3),
    bestVisit,
    count180,
    visits100Plus,
    highestCheckout,
  };
}

/** A finished around the world game, as its statistics need it. */
export interface FinishedAroundTheWorldInput extends FinishedResultInput {
  level: AroundTheWorldLevel;
  /** Every dart of the game, in throwing order. */
  darts: readonly Dart[];
}

/** Around the world figures: the shared ones plus the darts needed to finish. */
export interface AroundTheWorldStats extends WinStats {
  /** Games in which the player hit every target (not only the ones they won). */
  gamesFinished: number;
  /** Fewest darts the player needed to finish a game; null when they never finished. */
  bestDarts: number | null;
  /** Average darts needed to finish, rounded to one decimal; null when they never finished. */
  averageDarts: number | null;
}

/**
 * Statistics of one player over finished around the world games (callers pass one level).
 * Only the games the player finished count for the darts: a game left before the player
 * hit every target (after the winner) has no result for them.
 */
export function computeAroundTheWorldStats(
  playerId: string,
  games: readonly FinishedAroundTheWorldInput[],
): AroundTheWorldStats {
  const results: number[] = [];
  for (const game of games) {
    if (!game.players.includes(playerId)) continue;
    const view = getAroundTheWorldView({
      config: { level: game.level, players: game.players },
      darts: game.darts,
    });
    if (view.finishers.includes(playerId)) results.push(view.dartsThrown[playerId] as number);
  }
  const total = results.reduce((sum, darts) => sum + darts, 0);
  return {
    ...computeWinStats(playerId, games),
    gamesFinished: results.length,
    bestDarts: results.length === 0 ? null : Math.min(...results),
    averageDarts: results.length === 0 ? null : round1(total / results.length),
  };
}
