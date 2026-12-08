/* Statistics and history screen: players, one player's figures, finished games, one game's visits. French UI. */
(function () {
  'use strict';

  var RING_COLOURS = ['#efdcb0', '#d9261c', '#0b8a3c'];

  function $(id) {
    return document.getElementById(id);
  }

  var title = $('title');
  var message = $('message');
  var playersList = $('players');
  var playerView = $('player-view');
  var gamesList = $('games');
  var gameView = $('game-view');
  var tabs = $('tabs');
  var tabPlayers = $('tab-players');
  var tabHistory = $('tab-history');

  /** What "back" does from the current view. */
  var goBack = function () {
    window.location.href = '/';
  };

  function ringColour(name) {
    var sum = 0;
    for (var i = 0; i < name.length; i++) sum += name.charCodeAt(i);
    return RING_COLOURS[sum % RING_COLOURS.length];
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildAvatar(player, big) {
    var avatar = el('div', big ? 'avatar big' : 'avatar');
    avatar.style.setProperty('--ring', ringColour(player.name));
    if (player.photoUrl) {
      var img = document.createElement('img');
      img.src = player.photoUrl;
      img.alt = '';
      avatar.appendChild(img);
    } else {
      avatar.textContent = (player.name.trim().charAt(0) || '?').toUpperCase();
    }
    return avatar;
  }

  function number(value, decimals) {
    return value.toFixed(decimals).replace('.', ',');
  }

  function formatDate(iso) {
    var date = new Date(iso);
    return (
      date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) +
      ' · ' +
      date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    );
  }

  async function getJson(url) {
    var response = await fetch(url);
    if (!response.ok) throw new Error('request failed');
    return response.json();
  }

  function showMessage(text) {
    message.textContent = text || '';
    message.hidden = !text;
  }

  /** Hides every view; each show* function then reveals its own. */
  function reset() {
    showMessage('');
    playersList.hidden = true;
    playerView.hidden = true;
    gamesList.hidden = true;
    gameView.hidden = true;
    tabs.hidden = true;
    typeFilter.hidden = true;
  }

  var typeFilter = $('type-filter');
  /** The game type the screen is filtered on ('' = all types). */
  var currentType = '';
  /** Reloads the current list when the filter changes. */
  var reloadList = function () {};

  function typeQuery(prefix) {
    return currentType ? prefix + 'type=' + currentType : '';
  }

  function showFilter(reload) {
    reloadList = reload;
    typeFilter.hidden = false;
    Array.prototype.forEach.call(typeFilter.querySelectorAll('.tab'), function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-type') === currentType));
    });
  }

  Array.prototype.forEach.call(typeFilter.querySelectorAll('.tab'), function (button) {
    button.addEventListener('click', function () {
      currentType = button.getAttribute('data-type') || '';
      reloadList();
    });
  });

  function setTab(name) {
    tabs.hidden = false;
    tabPlayers.setAttribute('aria-pressed', String(name === 'players'));
    tabHistory.setAttribute('aria-pressed', String(name === 'history'));
  }

  // ---------- Players ----------

  async function showPlayers() {
    reset();
    setTab('players');
    showFilter(showPlayers);
    title.textContent = 'Statistiques';
    goBack = function () {
      window.location.href = '/';
    };
    try {
      var entries = await getJson('/api/stats/players' + typeQuery('?'));
      playersList.replaceChildren.apply(playersList, entries.map(buildPlayerRow));
      playersList.hidden = false;
      if (entries.length === 0) {
        showMessage('Aucune partie terminée pour l’instant. Les statistiques apparaîtront ici.');
      }
    } catch {
      showMessage('Impossible de charger les statistiques.');
    }
  }

  function buildPlayerRow(entry) {
    var item = el('li');
    var row = el('button', 'row');
    row.type = 'button';
    row.appendChild(buildAvatar(entry.player));
    var text = el('div', 'row-text');
    text.appendChild(el('div', 'row-title', entry.player.name));
    if (entry.player.archived) text.appendChild(el('div', 'row-sub', 'archivé'));
    row.appendChild(text);
    var figure = el('div', 'row-figure', String(entry.gamesPlayed));
    figure.appendChild(el('small', null, entry.gamesPlayed > 1 ? 'Parties' : 'Partie'));
    row.appendChild(figure);
    row.addEventListener('click', function () {
      showPlayer(entry.player.id);
    });
    item.appendChild(row);
    return item;
  }

  // ---------- One player ----------

  function addStat(grid, label, value, wide) {
    var box = el('div', wide ? 'stat wide' : 'stat');
    box.appendChild(el('dt', null, label));
    box.appendChild(el('dd', null, value));
    grid.appendChild(box);
  }

  async function showPlayer(id) {
    reset();
    title.textContent = 'Joueur';
    goBack = showPlayers;
    showFilter(function () {
      showPlayer(id);
    });
    try {
      var data = await getJson('/api/stats/players/' + id + typeQuery('?'));
      var player = data.player;
      $('player-avatar').replaceChildren(buildAvatar(player, true));
      $('player-name').textContent = player.name;
      $('player-nickname').textContent = player.nickname ? '« ' + player.nickname + ' »' : '';
      $('player-archived').hidden = !player.archived;

      // One block per type and combination of options: they are never added together.
      var groupsBox = $('stat-groups');
      groupsBox.replaceChildren();
      data.groups.forEach(function (group) {
        var stats = group.stats;
        groupsBox.appendChild(el('h2', 'group-title', group.label));
        var grid = el('dl', 'stat-grid');
        addStat(grid, 'Parties jouées', String(stats.gamesPlayed));
        addStat(grid, 'Parties gagnées', String(stats.gamesWon));
        addStat(grid, '% de victoires', number(stats.winPercent, 1) + ' %');
        if (group.type === 'x01') {
          addStat(
            grid,
            'Moyenne 3 fléchettes',
            stats.threeDartAverage === null ? '–' : number(stats.threeDartAverage, 1),
          );
          addStat(grid, 'Meilleure volée', String(stats.bestVisit));
          addStat(grid, '180', String(stats.count180));
          addStat(grid, 'Volées à 100+', String(stats.visits100Plus));
          addStat(
            grid,
            'Plus haut checkout',
            stats.highestCheckout === null ? '–' : String(stats.highestCheckout),
          );
        }
        if (group.type === 'around_the_world') {
          // Darts needed to hit every target, over the games the player finished.
          addStat(
            grid,
            'Meilleur résultat',
            stats.bestDarts === null ? '–' : stats.bestDarts + ' fl.',
          );
          addStat(
            grid,
            'Moyenne pour finir',
            stats.averageDarts === null ? '–' : number(stats.averageDarts, 1) + ' fl.',
          );
          addStat(grid, 'Parties finies', String(stats.gamesFinished));
        }
        groupsBox.appendChild(grid);
      });
      if (data.groups.length === 0) {
        groupsBox.appendChild(
          el('p', 'muted', 'Aucune partie terminée de ce type pour ce joueur.'),
        );
      }
      playerView.hidden = false;

      var games = await getJson('/api/history?playerId=' + id + typeQuery('&'));
      gamesList.replaceChildren.apply(
        gamesList,
        games.map(function (game) {
          return buildGameRow(game, function () {
            showPlayer(id);
          });
        }),
      );
      gamesList.hidden = false;
      if (games.length === 0 && !currentType) {
        showMessage('Aucune partie terminée pour ce joueur.');
      }
    } catch {
      showMessage('Impossible de charger ce joueur.');
    }
  }

  // ---------- History ----------

  /** The type and options of a game, e.g. "X01 · 701 · Double out". */
  function optionsLabel(game) {
    return game.typeLabel + ' · ' + game.options;
  }

  var TYPE_CHIPS = { x01: null, around_the_world: 'TdM', battle: 'Bat.' };

  function chipText(game) {
    return TYPE_CHIPS[game.type] || String(game.mode);
  }

  function buildGameRow(game, back) {
    var item = el('li');
    var row = el('button', 'row');
    row.type = 'button';
    row.appendChild(el('div', 'mode-chip', chipText(game)));
    var text = el('div', 'row-text');
    text.appendChild(
      el('div', 'row-title', optionsLabel(game) + ' · ' + formatDate(game.finishedAt)),
    );
    text.appendChild(
      el(
        'div',
        'row-sub',
        game.players
          .map(function (p) {
            return p.name;
          })
          .join(', '),
      ),
    );
    row.appendChild(text);
    var winnerText = game.winner ? game.winner.name : '–';
    if (game.winnerTeam) winnerText = 'Équipe ' + game.winnerTeam;
    var winner = el('div', 'row-figure', winnerText);
    winner.appendChild(el('small', null, 'Vainqueur'));
    row.appendChild(winner);
    row.addEventListener('click', function () {
      showGame(game.id, back);
    });
    item.appendChild(row);
    return item;
  }

  async function showHistory() {
    reset();
    setTab('history');
    showFilter(showHistory);
    title.textContent = 'Historique';
    goBack = function () {
      window.location.href = '/';
    };
    try {
      var games = await getJson('/api/history' + typeQuery('?'));
      gamesList.replaceChildren.apply(
        gamesList,
        games.map(function (game) {
          return buildGameRow(game, showHistory);
        }),
      );
      gamesList.hidden = false;
      if (games.length === 0) showMessage('Aucune partie terminée pour l’instant.');
    } catch {
      showMessage('Impossible de charger l’historique.');
    }
  }

  // ---------- One game ----------

  /** `back` returns to the screen the game was opened from (history, or a player's page). */
  async function showGame(id, back) {
    reset();
    title.textContent = 'Partie';
    goBack = back;
    try {
      var game = await getJson('/api/history/' + id);
      var names = {};
      game.players.forEach(function (p) {
        names[p.id] = p.name;
      });

      var summary = $('game-summary');
      summary.replaceChildren();
      summary.appendChild(
        el('div', 'row-title', optionsLabel(game) + ' · ' + formatDate(game.finishedAt)),
      );
      summary.appendChild(
        el(
          'div',
          'row-sub',
          game.players
            .map(function (p) {
              return p.name;
            })
            .join(', '),
        ),
      );
      if (game.winnerTeam) {
        summary.appendChild(el('div', 'winner-banner', 'Vainqueur : équipe ' + game.winnerTeam));
      } else if (game.winner) {
        summary.appendChild(el('div', 'winner-banner', 'Vainqueur : ' + game.winner.name));
      }

      var list = $('visits');
      // Over several legs, a title opens each leg: "Leg 2", or "Set 1 · Leg 2".
      var matchGame = game.type === 'x01' && (game.legs > 1 || game.sets > 1);
      var shownLeg = null;
      var legInSet = 0;
      var shownSet = null;
      var items = [];
      game.visits.forEach(function (visit) {
        if (matchGame && visit.leg !== shownLeg) {
          if (visit.set !== shownSet) legInSet = 0;
          shownLeg = visit.leg;
          shownSet = visit.set;
          legInSet++;
          items.push(
            el(
              'li',
              'leg-title',
              (game.sets > 1 ? 'Set ' + visit.set + ' · ' : '') + 'Leg ' + legInSet,
            ),
          );
        }
        items.push(buildVisit(visit));
      });
      list.replaceChildren.apply(list, items);

      function buildVisit(visit) {
        var item = el('li', 'visit' + (visit.bust ? ' bust' : visit.finished ? ' finish' : ''));
        item.appendChild(el('span', 'visit-no', String(visit.round)));
        var who = el('div');
        who.appendChild(el('div', 'visit-who', names[visit.playerId] || ''));
        var darts = visit.darts
          .map(function (d) {
            return d.label;
          })
          .join(' · ');
        if (visit.bust) darts += ' — Bust';
        who.appendChild(el('div', 'visit-darts', darts));
        item.appendChild(who);
        var score = el('div', 'visit-score', String(visit.scored));
        score.appendChild(el('small', null, 'reste ' + visit.remaining));
        item.appendChild(score);
        return item;
      }
      gameView.hidden = false;
      $('delete-game').onclick = function () {
        deleteGame(game, back);
      };
    } catch {
      showMessage('Impossible de charger cette partie.');
    }
  }

  /** Deletes the game for good after a confirmation, then goes back to the list. */
  async function deleteGame(game, back) {
    var ok = window.confirm(
      'Supprimer la partie du ' +
        formatDate(game.finishedAt) +
        ' ? Elle disparaîtra de l’historique et des statistiques. C’est définitif.',
    );
    if (!ok) return;
    var button = $('delete-game');
    button.disabled = true; // one request only, even on a slow network
    try {
      var response = await fetch('/api/games/' + game.id, { method: 'DELETE' });
      if (!response.ok) throw new Error('refused');
      back();
    } catch {
      showMessage('Impossible de supprimer cette partie. Réessayez.');
    } finally {
      button.disabled = false;
    }
  }

  tabPlayers.addEventListener('click', showPlayers);
  tabHistory.addEventListener('click', showHistory);
  $('back').addEventListener('click', function () {
    goBack();
  });

  showPlayers();
})();
