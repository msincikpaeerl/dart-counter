import type { FastifyInstance } from 'fastify';
import {
  BATTLE_HIT_POINTS,
  DARTS_PER_VISIT,
  aroundTheWorldTargets,
  createBattle,
  createGame,
  dartValue,
  formatDart,
  getAroundTheWorldView,
  getBattleView,
  getGameView,
  suggestCheckout,
  type AroundTheWorldView,
  type BattleState,
  type Dart,
  type GameState,
  type GameView,
  type Visit,
} from '../scoring/index.js';
import type { DartRecord, Database, Game } from './db.js';
import { present } from './players.js';

/** Players who must finish on a double: the whole game when it is set so, else those who force it. */
export function doubleOutPlayerIds(game: Game): string[] {
  if (game.type !== 'x01') return [];
  return game.players.filter((p) => game.doubleOut || p.doubleOut).map((p) => String(p.id));
}

function presentGame(game: Game) {
  return {
    id: game.id,
    type: game.type,
    mode: game.mode,
    doubleOut: game.doubleOut,
    teams: game.teams,
    level: game.level,
    legs: game.legs,
    sets: game.sets,
    status: game.status,
    // `doubleOut` of a player is the finish that really applies to them in this game.
    players: game.players.map((p) => ({
      ...present(p),
      doubleOut: game.type === 'x01' && (game.doubleOut || p.doubleOut),
    })),
  };
}

function aroundTheWorldViewOf(game: Game, records: DartRecord[]): AroundTheWorldView {
  return getAroundTheWorldView({
    config: { level: game.level ?? 'beginner', players: game.players.map((p) => String(p.id)) },
    darts: records.map(toEngineDart),
  });
}

/** The scoring engine's view of a game, whatever its type (see `getAroundTheWorldView`). */
function viewOf(game: Game, records: DartRecord[]): GameView {
  if (game.type === 'around_the_world') return aroundTheWorldViewOf(game, records);
  if (game.type === 'battle') {
    const view = getBattleView(battleStateOf(game, records));
    return {
      remaining: {},
      visits: view.visits.map((visit) => ({ ...visit, bust: false })),
      currentPlayer: view.currentPlayer,
      dartsLeft: view.dartsLeft,
      winner: view.winner,
    };
  }
  return getGameView(stateOf(game, records));
}

/** A stored dart as the scoring engine sees it (a miss is sector 0, multiplier 1). */
export function toEngineDart(record: Pick<DartRecord, 'segment' | 'multiplier'>): Dart {
  return record.segment === 0
    ? { sector: 0, multiplier: 1 }
    : { sector: record.segment, multiplier: record.multiplier as 1 | 2 | 3 };
}

export function dartLabel(dart: Dart): string {
  return dart.sector === 0 ? '0' : formatDart(dart);
}

function stateOf(game: Game, records: DartRecord[]): GameState {
  return {
    ...createGame({
      startScore: game.mode ?? 501,
      players: game.players.map((p) => String(p.id)),
      doubleOutPlayers: doubleOutPlayerIds(game),
      legs: game.legs,
      sets: game.sets,
    }),
    darts: records.map(toEngineDart),
  };
}

function battleStateOf(game: Game, records: DartRecord[]): BattleState {
  const [one, two] = game.teams ?? [[], []];
  return {
    ...createBattle({
      hitPoints: game.mode ?? 500,
      teams: [one.map(String), two.map(String)],
    }),
    darts: records.map(toEngineDart),
  };
}

function isComplete(visit: Pick<Visit, 'finished' | 'darts'> & { bust?: boolean }): boolean {
  return visit.bust === true || visit.finished || visit.darts.length === DARTS_PER_VISIT;
}

/** The state of a Bataille game: hit points of both teams, whose turn it is, the winning team. */
function presentBattleState(game: Game, records: DartRecord[]) {
  const view = getBattleView(battleStateOf(game, records));
  const lastVisit = view.visits[view.visits.length - 1];
  const open = lastVisit && !isComplete(lastVisit) ? lastVisit : null;
  const winnerId = view.winner ? Number(view.winner) : null;
  const shownVisit = open ?? (winnerId !== null ? (lastVisit ?? null) : null);
  const lastScores: Record<string, number | null> = {};
  for (const player of game.players) lastScores[player.id] = null;
  for (const visit of view.visits.filter((v) => isComplete(v))) {
    lastScores[visit.player] = visit.scored;
  }
  const [one, two] = game.teams ?? [[], []];
  return {
    ...presentGame(game),
    status:
      game.status === 'abandoned' ? 'abandoned' : winnerId !== null ? 'finished' : 'in_progress',
    teams: [one, two].map((playerIds, index) => ({
      number: index + 1,
      playerIds,
      hitPoints: view.hitPoints[index] as number,
    })),
    round: Math.floor((open ? view.visits.length - 1 : view.visits.length) / 2) + 1,
    currentPlayerId: view.currentPlayer ? Number(view.currentPlayer) : null,
    currentTeam: view.currentTeam === null ? null : view.currentTeam + 1,
    winnerId,
    winnerTeam: view.winnerTeam === null ? null : view.winnerTeam + 1,
    dartsLeft: view.dartsLeft,
    canUndo: records.length > 0,
    currentVisit: shownVisit
      ? {
          playerId: Number(shownVisit.player),
          darts: shownVisit.darts.map((dart) => ({
            label: dartLabel(dart),
            score: dartValue(dart),
          })),
          bust: false,
          scored: shownVisit.scored,
        }
      : null,
    lastScores,
    bust: null,
  };
}

/** The whole state of a game, computed by the scoring engine, as sent to the game page. */
function presentState(game: Game, records: DartRecord[]) {
  if (game.type === 'battle') return presentBattleState(game, records);
  if (game.type === 'around_the_world') return presentAroundTheWorldState(game, records);
  const view = getGameView(stateOf(game, records));
  const lastVisit = view.visits[view.visits.length - 1];
  const open = lastVisit && !isComplete(lastVisit) ? lastVisit : null;
  const winnerId = view.winner ? Number(view.winner) : null;
  const currentPlayerId = view.currentPlayer ? Number(view.currentPlayer) : null;

  const shownVisit = open ?? (winnerId !== null ? (lastVisit ?? null) : null);
  const completed = view.visits.filter((visit) => isComplete(visit));
  const lastScores: Record<string, number | null> = {};
  for (const player of game.players) lastScores[player.id] = null;
  for (const visit of completed) lastScores[visit.player] = visit.scored;

  const remaining: Record<string, number> = {};
  for (const [id, value] of Object.entries(view.remaining)) remaining[id] = value;

  const checkout =
    currentPlayerId !== null
      ? suggestCheckout(
          remaining[String(currentPlayerId)] as number,
          view.dartsLeft,
          doubleOutPlayerIds(game).includes(String(currentPlayerId)),
        )
      : null;
  const justBust = !open && lastVisit?.bust ? lastVisit : null;
  // A leg (and maybe a set) just won, the game going on: the page announces it until next dart.
  const justLeg =
    !open && winnerId === null && lastVisit?.finished
      ? { playerId: Number(lastVisit.player), set: lastVisit.set !== view.set }
      : null;

  return {
    ...presentGame(game),
    // The game was loaded before this dart: the status follows the darts.
    status:
      game.status === 'abandoned' ? 'abandoned' : winnerId !== null ? 'finished' : 'in_progress',
    remaining,
    round: view.round,
    leg: view.leg,
    set: view.set,
    legsWon: view.legsWon,
    setsWon: view.setsWon,
    legWon: justLeg,
    currentPlayerId,
    winnerId,
    dartsLeft: view.dartsLeft,
    canUndo: records.length > 0,
    currentVisit: shownVisit
      ? {
          playerId: Number(shownVisit.player),
          darts: shownVisit.darts.map((dart) => ({
            label: dartLabel(dart),
            score: dartValue(dart),
          })),
          bust: shownVisit.bust,
          scored: shownVisit.scored,
        }
      : null,
    lastScores,
    checkout: checkout?.map((dart) => ({
      sector: dart.sector,
      multiplier: dart.multiplier,
      label: formatDart(dart).toUpperCase(),
    })),
    bust: justBust
      ? {
          playerId: Number(justBust.player),
          remaining: remaining[justBust.player] as number,
        }
      : null,
  };
}

/**
 * The state of an around the world game as sent to the game page: every player's progress
 * (targets hit out of the total) and current target; `remaining` is the number of targets hit.
 */
function presentAroundTheWorldState(game: Game, records: DartRecord[]) {
  const view = aroundTheWorldViewOf(game, records);
  const targets = aroundTheWorldTargets(game.level ?? 'beginner');
  const lastVisit = view.visits[view.visits.length - 1];
  const open = lastVisit && !isComplete(lastVisit) ? lastVisit : null;
  const winnerId = view.winner ? Number(view.winner) : null;
  // The player who just hit their last target (no dart thrown since): the page shows
  // "Game shot !" for the winner, "Bob 2e" for the next ones, with "Continuer" if others remain.
  const justFinished =
    !open && lastVisit?.finished
      ? {
          playerId: Number(lastVisit.player),
          rank: view.finishers.indexOf(lastVisit.player) + 1,
        }
      : null;
  const shownVisit = open ?? (justFinished ? (lastVisit ?? null) : null);

  const lastScores: Record<string, number | null> = {};
  for (const player of game.players) lastScores[player.id] = null;
  for (const visit of view.visits.filter((v) => isComplete(v)))
    lastScores[visit.player] = visit.scored;

  const progress: Record<string, { done: number; total: number; target: string | null }> = {};
  for (const player of game.players) {
    const done = view.remaining[String(player.id)] as number;
    progress[player.id] = { done, total: targets.length, target: targets[done]?.label ?? null };
  }
  const currentPlayerId = view.currentPlayer ? Number(view.currentPlayer) : null;
  const current = currentPlayerId === null ? null : progress[currentPlayerId];
  const target = current ? (targets[current.done] ?? null) : null;

  return {
    ...presentGame(game),
    status:
      game.status === 'abandoned' ? 'abandoned' : winnerId !== null ? 'finished' : 'in_progress',
    remaining: view.remaining,
    progress,
    // Darts thrown by each player since the start of the game.
    dartsThrown: view.dartsThrown,
    // The target the current player aims at; the page lights it up on the board.
    target: target
      ? { sector: target.sector, multiplier: target.multiplier, label: target.label }
      : null,
    round: view.round,
    currentPlayerId,
    winnerId,
    // Players who finished, in order: rank 1 is the winner.
    ranking: view.finishers.map((id, index) => ({
      playerId: Number(id),
      rank: index + 1,
      darts: view.dartsThrown[id] as number,
    })),
    justFinished,
    dartsLeft: view.dartsLeft,
    canUndo: records.length > 0,
    currentVisit: shownVisit
      ? {
          playerId: Number(shownVisit.player),
          // The target hit, or "M" (miss) when the dart did not hit the target.
          darts: shownVisit.hits.map((hit) => ({ label: hit ?? 'M', score: 0 })),
          bust: false,
          scored: shownVisit.scored,
        }
      : null,
    lastScores,
    checkout: undefined,
    bust: null,
  };
}

/** Where the next dart goes (player, visit number, dart number) for the current state. */
function nextSlot(game: Game, records: DartRecord[]) {
  const view = viewOf(game, records);
  const used = DARTS_PER_VISIT - view.dartsLeft;
  const last = view.visits[view.visits.length - 1];
  const open = last && !isComplete(last);
  return {
    // Nobody throws any more. Around the world goes on after the winner until all have finished.
    over: view.currentPlayer === null,
    playerId: Number(view.currentPlayer),
    visitNumber: open ? view.visits.length : view.visits.length + 1,
    dartNumber: open ? used + 1 : 1,
  };
}

/** Around the world: the dart that hits the current player's target (multiplier 1 if any ring). */
function currentTarget(game: Game, records: DartRecord[]): Dart {
  const view = aroundTheWorldViewOf(game, records);
  const done = view.currentPlayer === null ? 0 : (view.remaining[view.currentPlayer] ?? 0);
  const target = aroundTheWorldTargets(game.level ?? 'beginner')[done];
  return target
    ? { sector: target.sector, multiplier: target.multiplier ?? 1 }
    : { sector: 0, multiplier: 1 };
}

/** Saves one dart and updates the game status; returns the new state. */
async function recordDart(db: Database, game: Game, dart: Dart): Promise<DartRecord[]> {
  const records = await db.listDarts(game.id);
  const slot = nextSlot(game, records);
  const record: DartRecord = {
    playerId: slot.playerId,
    visitNumber: slot.visitNumber,
    dartNumber: slot.dartNumber,
    segment: dart.sector,
    multiplier: dart.sector === 0 ? 0 : dart.multiplier,
    score: dartValue(dart),
    bust: false,
  };
  const after = viewOf(game, [...records, record]);
  const visit = after.visits[after.visits.length - 1];
  record.bust = visit?.bust === true && visit.darts.length === slot.dartNumber;
  await db.addDart(game.id, record);
  // The game is finished (and counts in the statistics) from the winner's last dart on.
  if (after.winner && !viewOf(game, records).winner) {
    await db.setWinner(game.id, Number(after.winner));
  }
  return [...records, record];
}

function parseDart(body: { sector?: unknown; multiplier?: unknown } | undefined): Dart | null {
  const sector = body?.sector;
  const multiplier = body?.multiplier;
  if (sector === 0) return { sector: 0, multiplier: 1 };
  if (typeof sector !== 'number' || typeof multiplier !== 'number') return null;
  if (multiplier !== 1 && multiplier !== 2 && multiplier !== 3) return null;
  if (Number.isInteger(sector) && sector >= 1 && sector <= 20) return { sector, multiplier };
  if (sector === 25 && multiplier !== 3) return { sector, multiplier };
  return null;
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** X01 match format: "best of" legs per set, and sets. */
export const X01_LEGS = [1, 3, 5, 7] as const;
export const X01_SETS = [1, 3, 5] as const;

interface CreateBody {
  type?: unknown;
  /** X01 options. */
  mode?: unknown;
  doubleOut?: unknown;
  legs?: unknown;
  sets?: unknown;
  /** Around the world option. */
  level?: unknown;
  playerIds?: unknown;
  /** Battle: the player ids of team 1 and of team 2. */
  teams?: unknown;
}

/** Two non-empty lists of distinct player ids, or null. */
function parseTeams(value: unknown): [number[], number[]] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [one, two] = value as unknown[];
  if (!Array.isArray(one) || !Array.isArray(two) || one.length === 0 || two.length === 0) {
    return null;
  }
  const all = [...one, ...two];
  if (!all.every((id) => Number.isSafeInteger(id)) || new Set(all).size !== all.length) {
    return null;
  }
  return [one as number[], two as number[]];
}

export function registerGameRoutes(app: FastifyInstance, db: Database): void {
  app.post<{ Body: CreateBody }>('/api/games', async (request, reply) => {
    const {
      type = 'x01',
      mode,
      doubleOut = false,
      level,
      playerIds,
      teams,
      legs = 1,
      sets = 1,
    } = request.body ?? {};
    if (type === 'battle') {
      if (!(BATTLE_HIT_POINTS as readonly unknown[]).includes(mode)) {
        return reply.code(400).send({ error: 'Choisissez 500, 1000 ou 2000 points de vie.' });
      }
      const parsed = parseTeams(teams);
      if (!parsed) {
        return reply
          .code(400)
          .send({ error: 'Répartissez les joueurs en deux équipes d’au moins un joueur.' });
      }
      for (const id of parsed.flat()) {
        const player = await db.getPlayer(id);
        if (!player || player.archived) {
          return reply.code(400).send({ error: 'Un des joueurs choisis n’est plus disponible.' });
        }
      }
      const game = await db.createBattleGame(mode as 500 | 1000 | 2000, parsed);
      return reply.code(201).send(presentGame(game));
    }
    if (type !== 'x01' && type !== 'around_the_world') {
      return reply.code(400).send({ error: 'Type de partie inconnu.' });
    }
    if (type === 'x01') {
      if (mode !== 301 && mode !== 501 && mode !== 701) {
        return reply.code(400).send({ error: 'Choisissez 301, 501 ou 701.' });
      }
      if (typeof doubleOut !== 'boolean') {
        return reply.code(400).send({ error: 'Choisissez simple out ou double out.' });
      }
      if (!(X01_LEGS as readonly unknown[]).includes(legs)) {
        return reply.code(400).send({ error: 'Legs : au meilleur de 1, 3, 5 ou 7.' });
      }
      if (!(X01_SETS as readonly unknown[]).includes(sets)) {
        return reply.code(400).send({ error: 'Sets : au meilleur de 1, 3 ou 5.' });
      }
    } else if (level !== 'beginner' && level !== 'pro') {
      return reply.code(400).send({ error: 'Choisissez le niveau : débutant ou professionnel.' });
    }
    if (
      !Array.isArray(playerIds) ||
      playerIds.length === 0 ||
      !playerIds.every((id) => Number.isSafeInteger(id)) ||
      new Set(playerIds).size !== playerIds.length
    ) {
      return reply.code(400).send({ error: 'Sélectionnez au moins un joueur.' });
    }
    const ids = playerIds as number[];
    for (const id of ids) {
      const player = await db.getPlayer(id);
      if (!player || player.archived) {
        return reply.code(400).send({ error: 'Un des joueurs choisis n’est plus disponible.' });
      }
    }
    const game =
      type === 'around_the_world'
        ? await db.createAroundTheWorldGame(level as 'beginner' | 'pro', ids)
        : await db.createGame(mode as 301 | 501 | 701, ids, {
            doubleOut: doubleOut as boolean,
            legs: legs as number,
            sets: sets as number,
          });
    return reply.code(201).send(presentGame(game));
  });

  async function load(idParam: string) {
    const id = Number(idParam);
    const game = Number.isSafeInteger(id) ? await db.getGame(id) : null;
    return game;
  }

  const ABANDONED = { error: 'La partie a été abandonnée.' };

  // The game to offer on opening the app: "Reprendre la partie" or "Abandonner".
  app.get('/api/games/unfinished', async () => {
    const game = await db.getUnfinishedGame();
    return { game: game ? presentState(game, await db.listDarts(game.id)) : null };
  });

  app.post<{ Params: { id: string } }>('/api/games/:id/abandon', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    const records = await db.listDarts(game.id);
    if (game.status === 'finished' || nextSlot(game, records).over) {
      return reply.code(409).send({ error: 'La partie est terminée.' });
    }
    await db.abandonGame(game.id);
    return presentState({ ...game, status: 'abandoned' }, records);
  });

  // Statistiques: deletes a finished (or abandoned) game for good, with its darts.
  app.delete<{ Params: { id: string } }>('/api/games/:id', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    if (game.status === 'in_progress') {
      return reply.code(409).send({ error: 'Une partie en cours ne peut pas être supprimée.' });
    }
    // The status is checked again by the DELETE itself: a game reopened meanwhile is kept.
    if (!(await db.deleteGame(game.id))) {
      return reply.code(409).send({ error: 'Une partie en cours ne peut pas être supprimée.' });
    }
    return reply.code(204).send();
  });

  app.get<{ Params: { id: string } }>('/api/games/:id', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    return presentState(game, await db.listDarts(game.id));
  });

  app.post<{
    Params: { id: string };
    Body: { sector?: unknown; multiplier?: unknown; target?: unknown };
  }>('/api/games/:id/darts', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    // Around the world: `{target: true}` means "hit the current target". The server picks the
    // target, so two quick taps on the keypad both count even before the page is refreshed.
    const aimed = game.type === 'around_the_world' && request.body?.target === true;
    const dart = aimed ? { sector: 0, multiplier: 1 as const } : parseDart(request.body);
    if (!dart) return reply.code(400).send({ error: 'Fléchette invalide.' });
    if (game.status === 'abandoned') return reply.code(409).send(ABANDONED);
    const records = await db.listDarts(game.id);
    if (nextSlot(game, records).over) {
      return reply.code(409).send({ error: 'La partie est terminée.' });
    }
    return presentState(
      game,
      await recordDart(db, game, aimed ? currentTarget(game, records) : dart),
    );
  });

  // Undo: removes the last dart, across visits.
  app.delete<{ Params: { id: string } }>('/api/games/:id/darts/last', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    if (game.status === 'abandoned') return reply.code(409).send(ABANDONED);
    const records = await db.listDarts(game.id);
    if (records.length === 0) return presentState(game, records);
    await db.removeLastDart(game.id);
    const remaining = records.slice(0, -1);
    if (viewOf(game, records).winner && !viewOf(game, remaining).winner) {
      await db.setWinner(game.id, null);
    }
    return presentState(game, remaining);
  });

  // "Rejouer": same players and mode, new random order.
  app.post<{ Params: { id: string } }>('/api/games/:id/rematch', async (request, reply) => {
    const game = await load(request.params.id);
    if (!game) return reply.code(404).send({ error: 'Partie introuvable.' });
    if (game.type === 'battle' && game.teams) {
      // A Bataille rematch keeps the teams and shuffles the order inside each team.
      const again = await db.createBattleGame(game.mode as 500 | 1000 | 2000, [
        shuffled(game.teams[0]),
        shuffled(game.teams[1]),
      ]);
      return reply.code(201).send(presentGame(again));
    }
    const order = shuffled(game.players.map((player) => player.id));
    const next =
      game.type === 'around_the_world'
        ? await db.createAroundTheWorldGame(game.level ?? 'beginner', order)
        : await db.createGame((game.mode ?? 501) as 301 | 501 | 701, order, {
            doubleOut: game.doubleOut,
            legs: game.legs,
            sets: game.sets,
          });
    return reply.code(201).send(presentGame(next));
  });
}
