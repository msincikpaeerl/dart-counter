/* Game setup screen: mode, players, random draw, start. French UI. */
(function () {
  'use strict';

  var RING_COLOURS = ['#efdcb0', '#d9261c', '#0b8a3c'];

  function $(id) {
    return document.getElementById(id);
  }

  var players = [];
  var selected = []; // player ids, in the order they were ticked
  var gameType = 'x01'; // 'x01', 'around_the_world' or 'battle'; its options are shown below it
  var level = 'beginner'; // Around the world option: 'beginner' or 'pro'
  var mode = 501; // X01 option: starting score
  var doubleOut = false; // X01 option: finish (simple out by default)
  var legs = 1; // X01 option: legs per set, "best of"
  var sets = 1; // X01 option: sets, "best of"
  var hitPoints = 500; // Battle option: hit points of each team
  var teams = null; // Battle: [[players of team 1], [players of team 2]], or null when closed
  var drawn = null; // array of players in play order, or null when the overlay is closed
  var drawCount = 0;
  var startChoice = 'random'; // who starts: 'random' (draw) or 'choice' (picked by hand)

  var playerList = $('players');
  var drawButton = $('draw');
  var overlay = $('overlay');
  var startButton = $('start');
  var startError = $('start-error');

  function ringColour(name) {
    var sum = 0;
    for (var i = 0; i < name.length; i++) sum += name.charCodeAt(i);
    return RING_COLOURS[sum % RING_COLOURS.length];
  }

  function buildAvatar(player) {
    var avatar = document.createElement('span');
    avatar.className = 'avatar';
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

  /** Uniform random integer in [0, max), from the browser's secure generator. */
  function randomBelow(max) {
    var buffer = new Uint32Array(1);
    var limit = Math.floor(4294967296 / max) * max;
    do {
      window.crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % max;
  }

  /** Fisher-Yates shuffle of a copy of the list. */
  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = randomBelow(i + 1);
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /** "Tour du monde · Débutant", or "X01 · 501 · Double out" for the options of a game. */
  function optionsLabel(game) {
    if (game.type === 'around_the_world') {
      return 'Tour du monde · ' + (game.level === 'pro' ? 'Professionnel' : 'Débutant');
    }
    if (game.type === 'battle') return 'Bataille · ' + game.mode + ' PV';
    var format = formatLabel(game.legs || 1, game.sets || 1);
    return (
      'X01 · ' +
      game.mode +
      (game.doubleOut ? ' · Double out' : ' · Simple out') +
      (format ? ' · ' + format : '')
    );
  }

  /** X01 match format in words, e.g. "Au meilleur de 3 sets de 5 legs"; '' for a single leg. */
  function formatLabel(legCount, setCount) {
    if (setCount > 1 && legCount > 1) {
      return 'Au meilleur de ' + setCount + ' sets de ' + legCount + ' legs';
    }
    if (setCount > 1) return 'Au meilleur de ' + setCount + ' sets';
    if (legCount > 1) return 'Au meilleur de ' + legCount + ' legs';
    return '';
  }

  function renderModes() {
    var atw = gameType === 'around_the_world';
    var battle = gameType === 'battle';
    $('x01-options').hidden = atw || battle;
    $('atw-options').hidden = !atw;
    document.querySelectorAll('#game-types .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.type === gameType));
    });
    document.querySelectorAll('#levels .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.level === level));
    });
    document.querySelectorAll('#modes .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.mode) === mode));
    });
    document.querySelectorAll('#finishes .mode').forEach(function (button) {
      button.setAttribute(
        'aria-pressed',
        String((button.dataset.doubleOut === 'true') === doubleOut),
      );
    });
    document.querySelectorAll('#hit-points .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.hp) === hitPoints));
    });
    document.querySelectorAll('#legs .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.legs) === legs));
    });
    document.querySelectorAll('#sets .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.sets) === sets));
    });
    document.querySelectorAll('#starts .mode').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.start === startChoice));
    });
    $('launch-hint').textContent =
      startChoice === 'choice'
        ? 'Vous choisirez qui commence au lancement'
        : 'L’ordre de passage est tiré au sort au lancement';
    $('battle-options').hidden = !battle;
    $('draw-label').textContent = 'Start ' + (battle ? 'Bataille' : atw ? 'Tour du monde' : 'X01');
    renderCount();
  }

  function renderCount() {
    var n = selected.length;
    $('sel-count').textContent = n + (n > 1 ? ' sélectionnés' : ' sélectionné');
    drawButton.disabled = n < (gameType === 'battle' ? 2 : 1);
  }

  function renderPlayers() {
    var rows = players.map(function (player) {
      var item = document.createElement('li');
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'player';
      button.setAttribute('aria-pressed', String(selected.indexOf(player.id) >= 0));
      button.appendChild(buildAvatar(player));

      var names = document.createElement('span');
      names.className = 'names';
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = player.name;
      names.appendChild(name);
      if (player.nickname) {
        var nick = document.createElement('span');
        nick.className = 'nick';
        nick.textContent = '« ' + player.nickname + ' »';
        names.appendChild(nick);
      }
      button.appendChild(names);

      var check = document.createElement('span');
      check.className = 'check';
      check.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
      button.appendChild(check);

      button.addEventListener('click', function () {
        var index = selected.indexOf(player.id);
        if (index >= 0) selected.splice(index, 1);
        else selected.push(player.id);
        button.setAttribute('aria-pressed', String(index < 0));
        renderCount();
      });
      item.appendChild(button);
      return item;
    });
    playerList.replaceChildren.apply(playerList, rows);
    $('empty').hidden = players.length > 0;
    renderCount();
  }

  async function loadPlayers() {
    try {
      var response = await fetch('/api/players');
      players = await response.json();
      // Forget ticked players that were archived since.
      selected = selected.filter(function (id) {
        return players.some(function (p) {
          return p.id === id;
        });
      });
      renderPlayers();
    } catch {
      $('empty').textContent = 'Impossible de charger les joueurs.';
      $('empty').hidden = false;
    }
  }

  // ---------- Draw overlay ----------

  function renderOrder() {
    var order = $('order');
    var choosing = startChoice === 'choice';
    var rows = drawn.map(function (player, index) {
      var row = document.createElement('li');
      if (index === 0) row.className = 'first';
      // "Au choix": each row is a button that makes the player start.
      var box = row;
      if (choosing) {
        box = document.createElement('button');
        box.type = 'button';
        box.setAttribute('aria-label', 'Faire commencer ' + player.name);
        box.setAttribute('aria-pressed', String(index === 0));
        box.addEventListener('click', function () {
          drawn = window.PlayOrder.makeFirst(drawn, player);
          renderOrder();
          // The rows are rebuilt: keep the focus inside the dialog, on the player who starts.
          $('order').querySelector('button').focus();
        });
        row.appendChild(box);
      }
      var rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = String(index + 1);
      box.appendChild(rank);
      box.appendChild(buildAvatar(player));
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = player.name;
      box.appendChild(name);
      if (index === 0) {
        var badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'Commence';
        box.appendChild(badge);
      }
      return row;
    });
    order.replaceChildren.apply(order, rows);
    $('draw-count').textContent = choosing
      ? 'Touchez un joueur pour le faire commencer'
      : 'Tirage n° ' + drawCount;
    $('redraw').hidden = choosing;
    $('redraw').parentNode.classList.toggle('single', choosing);
  }

  // ---------- Battle: split the players into two teams ----------

  function chosenPlayers() {
    return players.filter(function (p) {
      return selected.indexOf(p.id) >= 0;
    });
  }

  /** Random split of the chosen players into two teams that differ by at most one player. */
  function splitTeams() {
    var mixed = shuffle(chosenPlayers());
    var half = Math.ceil(mixed.length / 2);
    teams = [mixed.slice(0, half), mixed.slice(half)];
    renderTeams();
  }

  function renderTeams() {
    var columns = teams.map(function (members, index) {
      var column = document.createElement('div');
      column.className = 'team';
      var title = document.createElement('h3');
      title.textContent = 'Équipe ' + (index + 1);
      column.appendChild(title);
      var list = document.createElement('ol');
      list.className = 'order';
      members.forEach(function (player) {
        var row = document.createElement('li');
        var button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', player.name + ' : changer d’équipe');
        button.appendChild(buildAvatar(player));
        var name = document.createElement('span');
        name.className = 'name';
        name.textContent = player.name;
        button.appendChild(name);
        button.addEventListener('click', function () {
          teams[index].splice(teams[index].indexOf(player), 1);
          teams[1 - index].push(player);
          renderTeams();
        });
        row.appendChild(button);
        list.appendChild(row);
      });
      column.appendChild(list);
      return column;
    });
    $('teams').replaceChildren.apply($('teams'), columns);
    $('teams-hp').textContent = hitPoints + ' PV chacune';
    $('teams-error').hidden = true;
    renderStarter();
  }

  /**
   * Bataille, "Au choix": the player picked starts. Team 1 always throws first, so the player's
   * team becomes team 1 and the player moves to the front of it.
   */
  function renderStarter() {
    var block = $('starter-block');
    block.hidden = startChoice !== 'choice';
    if (block.hidden) return;
    var first = teams[0][0];
    var chips = teams[0].concat(teams[1]).map(function (player) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = player.name;
      chip.setAttribute('aria-pressed', String(player === first));
      chip.setAttribute('aria-label', 'Faire commencer ' + player.name);
      chip.addEventListener('click', function () {
        teams = window.PlayOrder.battleStarter(teams, player);
        renderTeams();
        $('starter').querySelector('[aria-pressed="true"]').focus();
      });
      return chip;
    });
    $('starter').replaceChildren.apply($('starter'), chips);
  }

  function openTeams() {
    if (chosenPlayers().length < 2) return;
    splitTeams();
    $('teams-overlay').hidden = false;
    $('start-battle').focus();
  }

  function closeTeams() {
    teams = null;
    $('teams-overlay').hidden = true;
    drawButton.focus();
  }

  async function startBattle() {
    if (!teams) return;
    var error = $('teams-error');
    if (teams[0].length < 1 || teams[1].length < 1) {
      error.textContent = 'Chaque équipe doit avoir au moins un joueur.';
      error.hidden = false;
      return;
    }
    error.hidden = true;
    $('start-battle').disabled = true;
    try {
      var response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'battle',
          mode: hitPoints,
          teams: teams.map(function (members) {
            return members.map(function (p) {
              return p.id;
            });
          }),
        }),
      });
      var body = await response.json().catch(function () {
        return {};
      });
      if (response.ok) {
        window.location.href = '/partie/' + body.id;
        return;
      }
      error.textContent = body.error || 'La partie n’a pas pu être créée. Réessayez.';
    } catch {
      error.textContent = 'Impossible de joindre le serveur. Vérifiez la connexion et réessayez.';
    }
    error.hidden = false;
    $('start-battle').disabled = false;
  }

  function draw() {
    if (gameType === 'battle') {
      openTeams();
      return;
    }
    var chosen = chosenPlayers();
    if (chosen.length < 1) return;
    drawn = window.PlayOrder.initialOrder(chosen, selected, startChoice, shuffle);
    if (startChoice !== 'choice') drawCount += 1; // only real draws are counted
    startError.hidden = true;
    renderOrder();
    overlay.hidden = false;
    startButton.focus();
  }

  function closeOverlay() {
    drawn = null;
    overlay.hidden = true;
    drawButton.focus();
  }

  async function start() {
    if (!drawn) return;
    startError.hidden = true;
    startButton.disabled = true;
    try {
      var response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          Object.assign(
            { type: gameType },
            gameType === 'around_the_world'
              ? { level: level }
              : { mode: mode, doubleOut: doubleOut, legs: legs, sets: sets },
            {
              playerIds: drawn.map(function (p) {
                return p.id;
              }),
            },
          ),
        ),
      });
      var body = await response.json().catch(function () {
        return {};
      });
      if (response.ok) {
        window.location.href = '/partie/' + body.id;
        return;
      }
      startError.textContent = body.error || 'La partie n’a pas pu être créée. Réessayez.';
    } catch {
      startError.textContent =
        'Impossible de joindre le serveur. Vérifiez la connexion et réessayez.';
    }
    startError.hidden = false;
    startButton.disabled = false;
  }

  document.querySelectorAll('#game-types .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      gameType = button.dataset.type;
      renderModes();
    });
  });
  document.querySelectorAll('#levels .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      level = button.dataset.level;
      renderModes();
    });
  });
  document.querySelectorAll('#hit-points .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      hitPoints = Number(button.dataset.hp);
      renderModes();
    });
  });
  $('reteam').addEventListener('click', splitTeams);
  $('close-teams').addEventListener('click', closeTeams);
  $('start-battle').addEventListener('click', startBattle);
  document.querySelectorAll('#modes .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      mode = Number(button.dataset.mode);
      renderModes();
    });
  });
  document.querySelectorAll('#finishes .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      doubleOut = button.dataset.doubleOut === 'true';
      renderModes();
    });
  });
  document.querySelectorAll('#starts .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      startChoice = button.dataset.start;
      renderModes();
    });
  });
  document.querySelectorAll('#legs .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      legs = Number(button.dataset.legs);
      renderModes();
    });
  });
  document.querySelectorAll('#sets .mode').forEach(function (button) {
    button.addEventListener('click', function () {
      sets = Number(button.dataset.sets);
      renderModes();
    });
  });
  drawButton.addEventListener('click', draw);
  $('redraw').addEventListener('click', draw);
  $('close').addEventListener('click', closeOverlay);
  startButton.addEventListener('click', start);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && drawn) closeOverlay();
    if (event.key === 'Escape' && teams) closeTeams();
  });
  // Coming back with the browser's back button must not keep a stale disabled state.
  window.addEventListener('pageshow', function () {
    startButton.disabled = false;
    $('start-battle').disabled = false;
    loadPlayers();
  });

  // ---------- Unfinished game: resume or abandon ----------

  var unfinishedId = null;

  function showUnfinished(game) {
    unfinishedId = game.id;
    $('resume-mode').textContent = optionsLabel(game);
    if (game.type === 'battle') {
      $('resume-summary').textContent =
        game.teams
          .map(function (team) {
            return 'Équipe ' + team.number + ' : ' + team.hitPoints + ' PV';
          })
          .join(' · ') + '.';
    } else {
      $('resume-summary').textContent =
        game.players
          .map(function (p) {
            return game.type === 'around_the_world'
              ? p.name + ' : ' + game.progress[p.id].done + '/' + game.progress[p.id].total
              : p.name + ' : ' + game.remaining[p.id];
          })
          .join(' · ') + '.';
    }
    $('resume-error').hidden = true;
    $('resume-overlay').hidden = false;
    $('resume').focus();
  }

  async function checkUnfinished() {
    try {
      var response = await fetch('/api/games/unfinished');
      var body = await response.json();
      if (body && body.game) showUnfinished(body.game);
      else $('resume-overlay').hidden = true;
    } catch {
      // Offline: the setup screen stays usable.
    }
  }

  $('resume').addEventListener('click', function () {
    if (unfinishedId !== null) window.location.href = '/partie/' + unfinishedId;
  });
  $('abandon').addEventListener('click', async function () {
    if (unfinishedId === null) return;
    var button = $('abandon');
    button.disabled = true;
    try {
      var response = await fetch('/api/games/' + unfinishedId + '/abandon', { method: 'POST' });
      // 409: the game was finished elsewhere meanwhile; either way it is no longer pending.
      if (response.ok || response.status === 409) {
        unfinishedId = null;
        $('resume-overlay').hidden = true;
        button.disabled = false;
        return;
      }
    } catch {
      // handled below
    }
    $('resume-error').textContent = 'L’abandon a échoué. Réessayez.';
    $('resume-error').hidden = false;
    button.disabled = false;
  });
  window.addEventListener('pageshow', checkUnfinished);

  renderModes();
  renderCount();
})();
