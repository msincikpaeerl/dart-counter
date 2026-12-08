/* Game screen: clickable dartboard, scores, undo, winner overlay. French UI.
   All scoring is done by the server (scoring engine); this page sends each dart and shows the state. */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var RING_COLOURS = ['#efdcb0', '#d9261c', '#0b8a3c'];
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  // Radii of the rings, from the centre: bull, single (inner), triple, single (outer), double.
  var R_BULL = 25;
  var R_INNER = 96;
  var R_TRIPLE = 118;
  var R_OUTER = 146;
  var R_DOUBLE = 168;
  var DARK = '#151515';
  var CREAM = '#EFDCB0';
  var RED = '#D9261C';
  var GREEN = '#0B8A3C';

  var id = window.location.pathname.split('/').pop();
  var state = null;
  var queue = Promise.resolve();

  function $(name) {
    return document.getElementById(name);
  }

  function svg(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (key) {
      el.setAttribute(key, attrs[key]);
    });
    return el;
  }

  // ---- Board ----

  function point(radius, angle) {
    var rad = (angle * Math.PI) / 180;
    return (radius * Math.sin(rad)).toFixed(2) + ' ' + (-radius * Math.cos(rad)).toFixed(2);
  }

  function ringPath(r1, r2, a1, a2) {
    return (
      'M' +
      point(r1, a1) +
      ' L' +
      point(r2, a1) +
      ' A' +
      r2 +
      ' ' +
      r2 +
      ' 0 0 1 ' +
      point(r2, a2) +
      ' L' +
      point(r1, a2) +
      ' A' +
      r1 +
      ' ' +
      r1 +
      ' 0 0 0 ' +
      point(r1, a1) +
      'Z'
    );
  }

  /** Key of a board zone, used to highlight the checkout targets. */
  function zoneKey(sector, multiplier, ring) {
    if (sector === 25) return multiplier === 2 ? 'db' : 'sb';
    if (multiplier === 3) return 't' + sector;
    if (multiplier === 2) return 'd' + sector;
    return 's' + sector + (ring || 'i');
  }

  var WORDS = { 1: 'Simple', 2: 'Double', 3: 'Triple' };

  function zone(key, sector, multiplier, fill, shape) {
    shape.setAttribute('fill', fill);
    shape.setAttribute('stroke', '#7a7a7a');
    shape.setAttribute('stroke-width', '0.6');
    shape.setAttribute('class', 'seg');
    shape.setAttribute('data-key', key);
    shape.setAttribute('data-sector', String(sector));
    shape.setAttribute('data-multiplier', String(multiplier));
    shape.setAttribute(
      'aria-label',
      sector === 25 ? (multiplier === 2 ? 'Bull 50' : 'Bull 25') : WORDS[multiplier] + ' ' + sector,
    );
    shape.setAttribute('role', 'button');
    return shape;
  }

  function buildBoard() {
    var board = $('board');
    board.appendChild(
      svg('circle', { r: 192, fill: '#111111', stroke: '#3A3A3A', 'stroke-width': 2 }),
    );
    ORDER.forEach(function (sector, index) {
      var a1 = index * 18 - 9;
      var a2 = index * 18 + 9;
      var light = index % 2 === 1;
      var single = light ? CREAM : DARK;
      var ring = light ? GREEN : RED;
      var parts = [
        [zoneKey(sector, 1, 'i'), 1, single, R_BULL, R_INNER],
        [zoneKey(sector, 3), 3, ring, R_INNER, R_TRIPLE],
        [zoneKey(sector, 1, 'o'), 1, single, R_TRIPLE, R_OUTER],
        [zoneKey(sector, 2), 2, ring, R_OUTER, R_DOUBLE],
      ];
      parts.forEach(function (part) {
        board.appendChild(
          zone(
            part[0],
            sector,
            part[1],
            part[2],
            svg('path', { d: ringPath(part[3], part[4], a1, a2) }),
          ),
        );
      });
    });
    board.appendChild(zone('sb', 25, 1, GREEN, svg('circle', { r: R_BULL })));
    board.appendChild(zone('db', 25, 2, RED, svg('circle', { r: 11 })));
    ORDER.forEach(function (sector, index) {
      var text = svg('text', {
        x: (181 * Math.sin((index * 18 * Math.PI) / 180)).toFixed(1),
        y: (-181 * Math.cos((index * 18 * Math.PI) / 180)).toFixed(1),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: '#E8E8E8',
        'font-family': 'Barlow, sans-serif',
        'font-weight': '500',
        'font-size': '16',
        'aria-hidden': 'true',
        'pointer-events': 'none',
      });
      text.textContent = String(sector);
      board.appendChild(text);
    });
    board.addEventListener('click', function (event) {
      var target = event.target.closest ? event.target.closest('[data-key]') : null;
      if (!target || locked()) return;
      // The zone tapped is sent as is; in around the world the server judges it against the
      // real target (the dimmed zones can only be a miss).
      send('POST', '/darts', {
        sector: Number(target.getAttribute('data-sector')),
        multiplier: Number(target.getAttribute('data-multiplier')),
      });
    });
  }

  // ---- Players ----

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

  function playerById(playerId) {
    return state.players.filter(function (p) {
      return p.id === playerId;
    })[0];
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---- Rendering ----

  /** X01 match format in words, e.g. "Au meilleur de 3 sets de 5 legs"; '' for a single leg. */
  function formatLabel(legs, sets) {
    if (sets > 1 && legs > 1) return 'Au meilleur de ' + sets + ' sets de ' + legs + ' legs';
    if (sets > 1) return 'Au meilleur de ' + sets + ' sets';
    if (legs > 1) return 'Au meilleur de ' + legs + ' legs';
    return '';
  }

  /** Whether the X01 game is played over several legs or sets. */
  function isMatch() {
    return state.type === 'x01' && (state.legs > 1 || state.sets > 1);
  }

  /** Legs and sets won by a player: "Sets 1 · Legs 2" (long) or "S1 L2" (short). */
  function matchText(player, short) {
    var legs = state.legsWon[player.id] || 0;
    var sets = state.setsWon[player.id] || 0;
    if (state.sets > 1) {
      return short ? 'S' + sets + ' L' + legs : 'Sets ' + sets + ' · Legs ' + legs;
    }
    return short ? 'L' + legs : 'Legs ' + legs;
  }

  function renderStatus(current, remaining) {
    var box = $('status');
    var node;
    if (atw) {
      node = !endShown()
        ? el(
            'div',
            'hint',
            'Cible : ' + targetText(current) + ' · Progression : ' + progressText(current),
          )
        : null;
    } else if (state.legWon) {
      // A leg (or a set) just won, the game going on.
      var legWinner = playerById(state.legWon.playerId);
      node = el('div', 'finish');
      node.appendChild(el('span', 'finish-label', state.legWon.set ? 'Set gagné' : 'Leg gagné'));
      // After a set the legs start again from 0: only the sets are worth showing.
      var won = state.legWon.set ? 'Sets ' + state.setsWon[legWinner.id] : matchText(legWinner);
      node.appendChild(el('span', 'finish-combo', legWinner.name + ' · ' + won));
    } else if (state.bust) {
      var busted = playerById(state.bust.playerId);
      node = el('div', 'bust', 'Bust ! ' + busted.name + ' reste à ' + state.bust.remaining);
    } else if (state.checkout && state.winnerId === null) {
      node = el('div', 'finish');
      node.appendChild(el('span', 'finish-label', 'Finish'));
      var combo = el('div', 'finish-combo');
      state.checkout.forEach(function (dart, index) {
        combo.appendChild(el('span', index === 0 ? 'chip first' : 'chip', dart.label));
      });
      node.appendChild(combo);
    } else if (state.winnerId === null) {
      node = el(
        'div',
        'hint',
        remaining <= (current.doubleOut ? 170 : 180)
          ? 'Pas de finish possible avec ' +
              state.dartsLeft +
              ' fléchette' +
              (state.dartsLeft > 1 ? 's' : '')
          : view === 'pad'
            ? 'Choisissez une touche pour marquer'
            : 'Touchez la cible pour marquer',
      );
    }
    box.replaceChildren.apply(box, node ? [node] : []);
  }

  // ---- Keypad ----

  var view = 'board';
  var modifier = 1;
  var MOD_PREFIX = { 1: '', 2: 'D', 3: 'T' };

  function buildPad() {
    var keys = $('pad-keys');
    for (var n = 1; n <= 20; n++) {
      var key = el('button', 'key', String(n));
      key.type = 'button';
      key.setAttribute('data-key', String(n));
      keys.appendChild(key);
    }
    keys.addEventListener('click', function (event) {
      var target = event.target.closest ? event.target.closest('[data-key]') : null;
      if (target) pressKey(Number(target.getAttribute('data-key')));
    });
    $('key-25').addEventListener('click', function () {
      pressKey(25);
    });
    $('key-bull').addEventListener('click', function () {
      pressKey('bull');
    });
    var mods = document.querySelectorAll('.mod');
    for (var i = 0; i < mods.length; i++) {
      mods[i].addEventListener('click', function (event) {
        var value = Number(event.currentTarget.getAttribute('data-mod'));
        // Tapping the active Double or Triple again goes back to Simple.
        modifier = modifier === value && value > 1 ? 1 : value;
        renderPad();
      });
    }
    $('view-board').addEventListener('click', function () {
      setView('board');
    });
    $('view-pad').addEventListener('click', function () {
      setView('pad');
    });
    // Around the world keypad: the target, or a miss.
    $('atw-hit').addEventListener('click', function () {
      if (!state || !state.target || locked()) return;
      // The server hits whatever target is current when this dart arrives.
      send('POST', '/darts', { target: true });
    });
    $('atw-miss').addEventListener('click', function () {
      if (!locked()) send('POST', '/darts', { sector: 0, multiplier: 0 });
    });
  }

  function setView(next) {
    view = next;
    modifier = 1;
    renderView();
    if (state) render();
  }

  function pressKey(key) {
    var dart = window.Keypad.dartFor(key, modifier);
    modifier = 1;
    renderPad();
    if (!dart || locked()) return;
    send('POST', '/darts', dart);
  }

  function renderView() {
    var onPad = view === 'pad';
    $('pad').hidden = !onPad || atw;
    $('atw-pad').hidden = !onPad || !atw;
    $('board-wrap').hidden = onPad;
    $('view-board').setAttribute('aria-pressed', String(!onPad));
    $('view-pad').setAttribute('aria-pressed', String(onPad));
    renderPad();
  }

  /** Labels and tints of the keys for the modifier, and the blinking checkout target. */
  function renderPad() {
    var first =
      state && state.checkout && state.winnerId === null && !state.bust && state.checkout[0]
        ? window.Keypad.keyFor(state.checkout[0])
        : null;
    var pad = $('pad');
    pad.className = 'pad' + (modifier === 2 ? ' is-double' : modifier === 3 ? ' is-triple' : '');
    var mods = pad.querySelectorAll('.mod');
    for (var m = 0; m < mods.length; m++) {
      var value = Number(mods[m].getAttribute('data-mod'));
      mods[m].setAttribute('aria-pressed', String(value === modifier));
      mods[m].classList.toggle(
        'padnext',
        !!first && value > 1 && value === first.modifier && value !== modifier,
      );
    }
    var keys = pad.querySelectorAll('#pad-keys .key');
    for (var k = 0; k < keys.length; k++) {
      var n = Number(keys[k].getAttribute('data-key'));
      keys[k].textContent = MOD_PREFIX[modifier] + n;
      keys[k].setAttribute('aria-label', WORDS[modifier] + ' ' + n);
      keys[k].classList.toggle('padnext', !!first && first.key === n);
    }
    var k25 = $('key-25');
    k25.textContent = modifier === 2 ? 'D25 = Bull' : '25';
    k25.setAttribute('aria-label', modifier === 2 ? 'Bull 50' : 'Bull 25');
    k25.disabled = modifier === 3;
    k25.classList.toggle('padnext', !!first && first.key === 25);
    $('key-bull').classList.toggle('padnext', !!first && first.key === 'bull');
  }

  function renderBoard() {
    var classes = atw ? atwZones() : {};
    if (!atw && state.checkout && state.winnerId === null && !state.bust) {
      state.checkout.forEach(function (dart, index) {
        var keys =
          dart.multiplier === 1 && dart.sector !== 25
            ? [zoneKey(dart.sector, 1, 'i'), zoneKey(dart.sector, 1, 'o')]
            : [zoneKey(dart.sector, dart.multiplier)];
        keys.forEach(function (key) {
          classes[key] = index === 0 ? 'seg blink' : 'seg tgt';
        });
      });
    }
    // Around the world: the zones that are not the target are dimmed (a tap there is a miss).
    var rest = atw && state.target && !locked() ? 'seg off' : 'seg';
    var zones = $('board').querySelectorAll('[data-key]');
    for (var i = 0; i < zones.length; i++) {
      zones[i].setAttribute('class', classes[zones[i].getAttribute('data-key')] || rest);
    }
  }

  /** Bataille: both teams' hit points, the team to hit is the one the current player attacks. */
  function renderBattle() {
    var current = playerById(
      state.currentPlayerId !== null ? state.currentPlayerId : state.winnerId,
    );
    $('mode').textContent = 'Bataille · ' + state.mode + ' PV';
    $('round').textContent = 'Manche ' + state.round;
    $('undo').disabled = !state.canUndo;

    var box = $('battle-teams');
    var cards = state.teams.map(function (team) {
      var card = el('div', 'battle-team');
      if (team.number === state.currentTeam) card.classList.add('playing');
      if (state.winnerTeam === team.number) card.classList.add('won');
      if (team.hitPoints === 0) card.classList.add('down');
      card.appendChild(el('span', 'battle-team-name', 'Équipe ' + team.number));
      card.appendChild(el('span', 'battle-hp', String(team.hitPoints)));
      var bar = el('span', 'battle-bar');
      var fill = el('span', 'battle-bar-fill');
      fill.style.width = Math.round((100 * team.hitPoints) / state.mode) + '%';
      bar.appendChild(fill);
      card.appendChild(bar);
      card.appendChild(
        el(
          'span',
          'battle-members',
          team.playerIds
            .map(function (playerId) {
              return playerById(playerId).name;
            })
            .join(', '),
        ),
      );
      return card;
    });
    box.replaceChildren.apply(box, cards);
    box.hidden = false;

    var avatar = buildAvatar(current);
    avatar.id = 'cur-avatar';
    $('cur-avatar').replaceWith(avatar);
    $('cur-name').textContent = current.name;
    var attackedTeam = state.currentTeam === null ? null : 3 - state.currentTeam;
    $('cur-score').textContent =
      attackedTeam === null ? '' : String(state.teams[attackedTeam - 1].hitPoints);

    var visit =
      state.currentVisit && state.currentVisit.playerId === current.id ? state.currentVisit : null;
    var thrown = visit ? visit.darts : [];
    for (var i = 0; i < 3; i++) {
      var slot = $('slot-' + i);
      if (thrown[i]) {
        slot.className = 'slot';
        slot.textContent = thrown[i].label;
      } else {
        slot.className = 'slot empty';
        slot.textContent = i === thrown.length ? '▸' : '·';
      }
    }
    $('total').textContent = '= ' + (visit ? visit.scored : 0);

    document.querySelector('.others').hidden = true;
    var status = $('status');
    status.replaceChildren(
      state.winnerId === null
        ? el(
            'div',
            'hint',
            'Chaque point marqué retire des points de vie à l’équipe ' + attackedTeam,
          )
        : el('div', 'hint', ''),
    );
    var zones = $('board').querySelectorAll('[data-key]');
    for (var z = 0; z < zones.length; z++) zones[z].setAttribute('class', 'seg');
    renderPad();

    var won = state.winnerId !== null;
    $('winner').hidden = !won;
    if (won) {
      $('winner-name').textContent =
        'Équipe ' +
        state.winnerTeam +
        ' gagne · ' +
        state.teams[state.winnerTeam - 1].playerIds
          .map(function (playerId) {
            return playerById(playerId).name;
          })
          .join(', ');
    }
    $('miss').disabled = won;
  }

  var atw = false; // the game is an around the world game
  /** Around the world: the "Continuer" pressed for this finish (player and darts thrown). */
  var continuedKey = null;

  /** Key of the finish shown by the end window, so "Continuer" closes it for good. */
  function finishKey() {
    if (!atw || !state.justFinished) return null;
    var total = 0;
    Object.keys(state.dartsThrown).forEach(function (playerId) {
      total += state.dartsThrown[playerId];
    });
    return state.justFinished.playerId + ':' + total;
  }

  /** Whether the end window is shown. */
  function endShown() {
    if (!atw) return state.winnerId !== null;
    var key = finishKey();
    return state.currentPlayerId === null || (key !== null && key !== continuedKey);
  }

  /** Whether darts can be entered now (nobody to throw, or the end window is open). */
  function locked() {
    return !state || state.currentPlayerId === null || endShown();
  }

  /** "1er", "2e", "3e" ... */
  function ordinal(rank) {
    return rank === 1 ? '1er' : rank + 'e';
  }

  /** Rank of a player who finished around the world, or null. */
  function rankOf(player) {
    var entry = (state.ranking || []).filter(function (r) {
      return r.playerId === player.id;
    })[0];
    return entry ? entry.rank : null;
  }

  /** Progress of a player in around the world, e.g. "3 / 21". */
  function progressText(player) {
    var progress = state.progress[player.id];
    return progress.done + ' / ' + progress.total;
  }

  /** Darts thrown by a player since the start, e.g. "12 fléchettes". */
  function dartsText(count) {
    count = count || 0;
    return count + (count > 1 ? ' fléchettes' : ' fléchette');
  }

  /** The target to hit now, shown instead of the score. */
  function targetText(player) {
    var progress = state.progress[player.id];
    return progress.target === null ? '✓' : progress.target;
  }

  /** Lights up the zones of the current target on the board. */
  function atwZones() {
    var t = state.target;
    var classes = {};
    if (!t || locked()) return classes;
    var keys;
    if (t.sector === 25) keys = ['sb', 'db'];
    else if (t.multiplier === 1) keys = [zoneKey(t.sector, 1, 'i'), zoneKey(t.sector, 1, 'o')];
    else if (t.multiplier === 2 || t.multiplier === 3) keys = [zoneKey(t.sector, t.multiplier)];
    else
      keys = [
        zoneKey(t.sector, 1, 'i'),
        zoneKey(t.sector, 1, 'o'),
        zoneKey(t.sector, 2),
        zoneKey(t.sector, 3),
      ];
    keys.forEach(function (key) {
      classes[key] = 'seg blink';
    });
    return classes;
  }

  function render() {
    atw = state.type === 'around_the_world';
    if (state.type === 'battle') {
      renderBattle();
      return;
    }
    var ended = endShown();
    var ranking = state.ranking || [];
    // Around the world: the card shows who just finished while the end window is open.
    var current = playerById(
      atw && state.justFinished && ended
        ? state.justFinished.playerId
        : state.currentPlayerId !== null
          ? state.currentPlayerId
          : atw && ranking.length > 0
            ? ranking[ranking.length - 1].playerId
            : state.winnerId,
    );
    var remaining = state.remaining[current.id];

    // The finish shown is the game's; a player forced to double out is mentioned by name.
    var forced = state.players.filter(function (p) {
      return p.doubleOut;
    });
    $('mode').textContent = atw
      ? 'Tour du monde · ' + (state.level === 'pro' ? 'Professionnel' : 'Débutant')
      : 'X01 · ' +
        state.mode +
        (state.doubleOut
          ? ' · Double out'
          : ' · Simple out' +
            (forced.length > 0
              ? ' (double out : ' +
                forced
                  .map(function (p) {
                    return p.name;
                  })
                  .join(', ') +
                ')'
              : ''));
    var match = isMatch();
    if (match) {
      // Where we are, with the "best of" counts: "Set 2/3 · Leg 1/5 · Manche 3"
      // (the leg is counted inside the set).
      // Legs already played in the set, plus the one in progress (none once the game is won).
      var legInSet = state.winnerId === null ? 1 : 0;
      Object.keys(state.legsWon).forEach(function (playerId) {
        legInSet += state.legsWon[playerId];
      });
      $('round').textContent =
        (state.sets > 1 ? 'Set ' + state.set + '/' + state.sets + ' · ' : '') +
        (state.legs > 1 ? 'Leg ' + legInSet + '/' + state.legs + ' · ' : '') +
        'Manche ' +
        state.round;
      $('round').title = formatLabel(state.legs, state.sets);
    } else {
      $('round').textContent = 'Manche ' + state.round;
    }
    $('undo').disabled = !state.canUndo;

    var avatar = buildAvatar(current);
    avatar.id = 'cur-avatar';
    $('cur-avatar').replaceWith(avatar);
    $('cur-name').textContent = current.name;
    $('cur-match').hidden = !match;
    $('cur-match').textContent = match ? matchText(current) : '';
    $('cur-score').textContent = atw ? targetText(current) : String(remaining);

    var visit =
      state.currentVisit && state.currentVisit.playerId === current.id ? state.currentVisit : null;
    var thrown = visit ? visit.darts : [];
    for (var i = 0; i < 3; i++) {
      var slot = $('slot-' + i);
      if (thrown[i]) {
        slot.className = 'slot';
        slot.textContent = thrown[i].label;
      } else {
        slot.className = 'slot empty';
        slot.textContent = i === thrown.length ? '▸' : '·';
      }
    }
    $('total').textContent = atw
      ? dartsText(state.dartsThrown[current.id])
      : '= ' + (visit ? visit.scored : 0);

    var position = state.players.indexOf(current);
    var others = $('others');
    var rows = [];
    for (var k = 1; k < state.players.length; k++) {
      var player = state.players[(position + k) % state.players.length];
      var last = state.lastScores[player.id];
      var lastText = last === null || last === undefined ? '–' : String(last);
      var row = el('div', 'other');
      row.appendChild(buildAvatar(player));
      var text = el('div', 'other-text');
      text.appendChild(el('span', 'other-name', player.name));
      var lastLine = el('span', 'other-last');
      if (atw && rankOf(player) !== null) {
        lastLine.appendChild(el('span', 'short', 'Terminé'));
        lastLine.appendChild(
          el('span', 'long', 'Terminé · ' + dartsText(state.dartsThrown[player.id])),
        );
      } else if (atw) {
        lastLine.appendChild(el('span', 'short', progressText(player)));
        lastLine.appendChild(el('span', 'long', 'Progression : ' + progressText(player)));
      } else {
        var longPrefix = match ? matchText(player) + ' · ' : '';
        // On a phone the match score replaces the last visit.
        lastLine.appendChild(
          el('span', 'short', match ? matchText(player, true) : 'Dern. ' + lastText),
        );
        lastLine.appendChild(el('span', 'long', longPrefix + 'Dernière volée : ' + lastText));
      }
      text.appendChild(lastLine);
      row.appendChild(text);
      row.appendChild(
        el(
          'span',
          'other-score',
          atw
            ? rankOf(player) !== null
              ? ordinal(rankOf(player))
              : targetText(player)
            : String(state.remaining[player.id]),
        ),
      );
      rows.push(row);
    }
    others.replaceChildren.apply(others, rows);
    document.querySelector('.others').hidden = rows.length === 0;

    renderStatus(current, remaining);
    renderBoard();
    renderView();
    if (atw) {
      $('atw-hit').textContent = state.target ? state.target.label : '–';
      $('atw-hit').setAttribute(
        'aria-label',
        state.target ? 'Cible touchée : ' + state.target.label : 'Cible touchée',
      );
      $('atw-hit').disabled = !state.target || locked();
      $('atw-miss').disabled = locked();
    }

    $('winner').hidden = !ended;
    $('continue').hidden = true;
    $('ranking').hidden = true;
    $('shot').textContent = 'Game shot !';
    if (ended && atw) {
      // The winner gets "Game shot !"; the next ones their rank ("Bob 2e").
      var rank = rankOf(current) || 1;
      var over = state.currentPlayerId === null && ranking.length > 1;
      $('shot').textContent = over ? 'Classement' : rank === 1 ? 'Game shot !' : 'Terminé';
      if (rank === 1) {
        $('winner-name').textContent = current.name + ' gagne';
      } else {
        // The place keeps its lower case ("2e"), the name is upper case like the winner's.
        $('winner-name').replaceChildren(
          document.createTextNode(current.name + ' '),
          el('span', 'place', ordinal(rank)),
        );
      }
      $('continue').hidden = state.currentPlayerId === null;
      // Everybody has finished: the final ranking with the darts each player needed.
      if (state.currentPlayerId === null && ranking.length > 1) {
        var items = ranking.map(function (entry) {
          var item = el('li', 'ranking-row');
          item.appendChild(el('span', 'ranking-rank', ordinal(entry.rank)));
          item.appendChild(el('span', 'ranking-name', playerById(entry.playerId).name));
          item.appendChild(el('span', 'ranking-darts', dartsText(entry.darts)));
          return item;
        });
        $('ranking').replaceChildren.apply($('ranking'), items);
        $('ranking').hidden = false;
      }
    } else if (ended) {
      $('winner-name').textContent = current.name + ' gagne';
    }
    $('miss').disabled = locked();
  }

  // ---- Server ----

  function showError(message) {
    var box = $('status');
    box.replaceChildren(el('div', 'bust', message));
  }

  /** Sends one action to the server; actions are queued so quick taps are saved in order. */
  function send(method, path, body) {
    queue = queue.then(function () {
      return fetch('/api/games/' + encodeURIComponent(id) + path, {
        method: method,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
      })
        .then(function (response) {
          if (!response.ok) throw new Error('refused');
          return response.json();
        })
        .then(function (next) {
          state = next;
          // A finish undone and thrown again must show its window again.
          if (!state.justFinished) continuedKey = null;
          render();
        })
        .catch(function () {
          showError('Connexion perdue : la fléchette n’a pas été enregistrée.');
        });
    });
    return queue;
  }

  $('undo').addEventListener('click', function () {
    send('DELETE', '/darts/last');
  });
  $('miss').addEventListener('click', function () {
    if (!locked()) send('POST', '/darts', { sector: 0, multiplier: 0 });
  });
  // Around the world: closes the end window so the other players can finish.
  $('continue').addEventListener('click', function () {
    continuedKey = finishKey();
    render();
  });
  $('replay').addEventListener('click', function () {
    fetch('/api/games/' + encodeURIComponent(id) + '/rematch', { method: 'POST' })
      .then(function (response) {
        if (!response.ok) throw new Error('refused');
        return response.json();
      })
      .then(function (game) {
        window.location.href = '/partie/' + game.id;
      })
      .catch(function () {
        showError('Impossible de relancer la partie. Réessayez.');
      });
  });

  buildBoard();
  buildPad();
  fetch('/api/games/' + encodeURIComponent(id))
    .then(function (response) {
      if (!response.ok) throw new Error('not found');
      return response.json();
    })
    .then(function (game) {
      state = game;
      $('error').hidden = true;
      $('game').hidden = false;
      render();
    })
    .catch(function () {
      $('error').textContent = 'Partie introuvable.';
    });
})();
