import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

interface Player {
  id: number;
}
interface PlayOrderApi {
  initialOrder(
    chosen: Player[],
    selectedIds: number[],
    startChoice: string,
    shuffle: (list: Player[]) => Player[],
  ): Player[];
  makeFirst(order: Player[], player: Player): Player[];
  battleStarter(teams: [Player[], Player[]], player: Player): [Player[], Player[]];
}

// public/order.js is a plain browser script: run it in a sandbox, as the browser does.
const sandbox: { PlayOrder?: PlayOrderApi } = {};
runInNewContext(readFileSync(new URL('../../public/order.js', import.meta.url), 'utf8'), sandbox);
const order = sandbox.PlayOrder as PlayOrderApi;

const [a, b, c, d] = [1, 2, 3, 4].map((id) => ({ id })) as [Player, Player, Player, Player];
const reversed = (list: Player[]) => [...list].reverse();

describe('who starts ("Qui commence ?")', () => {
  it('"Tirage au sort" draws the order at random', () => {
    expect(order.initialOrder([a, b, c], [3, 1, 2], 'random', reversed)).toEqual([c, b, a]);
  });

  it('"Au choix" starts from the order the players were ticked in', () => {
    const never = () => {
      throw new Error('no draw');
    };
    expect(order.initialOrder([a, b, c], [3, 1, 2], 'choice', never)).toEqual([c, a, b]);
  });

  it('a tapped player starts, the others keep their order', () => {
    expect(order.makeFirst([a, b, c, d], c)).toEqual([c, a, b, d]);
    expect(order.makeFirst([a, b], a)).toEqual([a, b]);
  });

  it('Bataille: the player’s team becomes team 1 and the player throws first', () => {
    expect(
      order.battleStarter(
        [
          [a, b],
          [c, d],
        ],
        d,
      ),
    ).toEqual([
      [d, c],
      [a, b],
    ]);
    expect(
      order.battleStarter(
        [
          [a, b],
          [c, d],
        ],
        b,
      ),
    ).toEqual([
      [b, a],
      [c, d],
    ]);
  });
});
