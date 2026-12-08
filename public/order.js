/* Order of play on the setup screen ("Qui commence ?"), kept free of the page so that it can be
   tested. Players are objects with an `id`; nothing here changes the lists it is given. */
(function (root) {
  'use strict';

  /**
   * The first order shown: drawn at random ('random'), or the players in the order they were
   * ticked ('choice': the first one ticked starts until another one is picked).
   */
  function initialOrder(chosen, selectedIds, startChoice, shuffle) {
    if (startChoice !== 'choice') return shuffle(chosen);
    return selectedIds
      .map(function (id) {
        return chosen.filter(function (p) {
          return p.id === id;
        })[0];
      })
      .filter(Boolean);
  }

  /** "Au choix": the player starts, the others keep their order. */
  function makeFirst(order, player) {
    return [player].concat(
      order.filter(function (p) {
        return p !== player;
      }),
    );
  }

  /**
   * Bataille, "Au choix": team 1 always throws first, so the player's team becomes team 1 and the
   * player moves to its front; the other team and the other players keep their order.
   */
  function battleStarter(teams, player) {
    var own = teams[0].indexOf(player) >= 0 ? 0 : 1;
    return [makeFirst(teams[own], player), teams[1 - own].slice()];
  }

  root.PlayOrder = {
    initialOrder: initialOrder,
    makeFirst: makeFirst,
    battleStarter: battleStarter,
  };
})(typeof window !== 'undefined' ? window : globalThis);
