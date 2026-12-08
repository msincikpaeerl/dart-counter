# Changelog

User-facing changes, newest first. One entry per merged ticket with a user-visible effect, written for users.

## Unreleased

- New option **Qui commence ?** on the setup screen: **Tirage au sort** (the order of play is drawn at random, as before) or **Au choix**: the window **Ordre de passage** then lists the players in the order they were ticked and you tap the one who starts. In Bataille, a **Qui commence ?** row in the teams window does the same (their team becomes Équipe 1); see [Starting a game](docs/user/new-game.md).

- **X01 legs and sets**: two new options, **Legs par set · au meilleur de** (1, 3, 5 or 7) and **Sets · au meilleur de** (1, 3 or 5). A checkout wins the leg, the majority of legs wins the set, the majority of sets wins the game; the opener changes at each leg. The game screen shows the set, leg and round, the sets and legs won by each player and a **Leg gagné** / **Set gagné** banner. **Rejouer**, the history (one title per leg) and the statistics (a block per format) follow. Games already saved are single-leg games, unchanged; see [Starting a game](docs/user/new-game.md) and [Legs and sets](docs/user/playing.md#legs-and-sets).

- **Historique**: a finished game can now be deleted with **Supprimer la partie** at the bottom of its page, after a confirmation. It disappears for good from the history and the statistics; see [Statistics and game history](docs/user/statistics.md#deleting-a-game).

- **Statistiques**, Tour du monde: each player's block now shows the darts needed to finish a game, **Meilleur résultat** (fewest darts) and **Moyenne pour finir**, over the games the player finished (won or finished after the winner), with the number of games they are based on (**Parties finies**); see [Statistics and game history](docs/user/statistics.md).

- **Tour du monde**: the game no longer stops at the winner. The end window has a **Continuer** button that lets the other players finish; each one who finishes is announced with their place (for example _Bob 2e_), finished players show their place in the list, and when everybody is done the window shows the final ranking with the darts each player needed. The game counts as won by the first player as soon as they finish; see [Playing a game](docs/user/playing.md#around-the-world-tour-du-monde).

- **Tour du monde**: entering a dart is now a simple choice between the target and a miss. On the board, the target blinks and the rest is dimmed and counts as **raté**; the keypad shows only two buttons, the target and **Raté**. The player card shows the number of darts thrown since the start of the game instead of the targets hit in the turn, and each dart box shows the target hit or **M** for a miss; see [Playing a game](docs/user/playing.md#around-the-world-tour-du-monde).

- Game screen, every type of game: the **Joueur suivant** button is gone (press **Raté · 0** for each dart not thrown to end a turn early) and **Annuler** moves from the top right corner down to the bottom of the screen, next to **Raté · 0**. At the end of a game, a **Quitter** button next to **Rejouer** goes back to the menu; see [Playing a game](docs/user/playing.md).

- Fixed: on the game screen, the name of the game at the top (for example _X01 · 301 · Simple out_) is no longer drawn inside a large empty box.

- The launch button of the game setup screen now names the chosen type of game (**Start X01**, **Start Tour du monde**, **Start Bataille**) and changes as soon as you pick another type; it launches the game as before; see [Starting a game](docs/user/new-game.md).

- Fixed: on the game type screen, the title **Bataille** no longer sticks out of its square, on a phone or a large screen. The titles of **X01** and **Tour du monde** stay inside their squares too.

- **Statistiques** and **Historique** now cover every type of game. A row of buttons (**Tous**, **X01**, **Tour du monde**, **Bataille**) filters the screen by type. On a player's page the figures are split by type and by options, never added together: X01 501 double out apart from X01 501 simple out, Tour du monde Débutant apart from Professionnel, Bataille by points de vie. Every type shows games played, won and win %; X01 also shows the average, best visit, 180s, 100+ visits and highest checkout. The history shows the type and options of each game. Abandoned games stay excluded and older X01 games are filed under their own options; see [Statistics and game history](docs/user/statistics.md).

- New type of game: **Bataille**, played by two teams. Pick **Bataille** and the **points de vie** (500, 1000 or 2000), tick at least two players and split them into two teams (random split you can adjust). Teams throw in turn, the score of a turn is taken off the other team's hit points, both teams' hit points are always visible, and the first team down to zero loses; the game can be resumed or abandoned like any other. Bataille games are not counted in the X01 statistics; see [Starting a game](docs/user/new-game.md) and [Playing a game](docs/user/playing.md).

- New type of game **Tour du monde**: choose it in **Type de partie** with the level **Débutant** (targets 1 to 20 then the bull, any ring counts) or **Professionnel** (S1, D1, T1 … S20, D20, T20, exact ring only). Each player has three darts per turn; a dart on the current target moves to the next one. The game screen shows each player's target and progression, the first to hit the last target wins, and the game can be resumed, abandoned and replayed like the others. These games are not in the statistics and history yet; see [Playing a game](docs/user/playing.md#around-the-world-tour-du-monde) and [Starting a game](docs/user/new-game.md).

- New game setup in two steps: choose the **type de partie** (X01 for now), then its options: starting score **301, 501 or 701** and the **finish**, simple out (default) or double out. The finish applies to every player, except those with **Double out forcé** on their profile. The type and options are shown on the game screen, in the history and when resuming a game; games already saved are unchanged (simple out) and stay playable; see [Starting a game](docs/user/new-game.md) and [Resuming or abandoning a game](docs/user/resume-game.md).

- Games are now **simple out** by default: any dart that brings the score exactly to zero wins. A new **Double out forcé** option on the player create/edit screen makes a player finish on a double or the bull only (leaving 1 or reaching zero otherwise is a bust). Each player is judged by their own option and checkout suggestions follow it; existing players are simple out; see [Managing players](docs/user/players.md) and [Playing a game](docs/user/playing.md).

- The numbers 1 to 20 around the dartboard on the game screen are now lighter (no longer bold), slightly larger and brighter, so they are easier to read on a phone or tablet; see [Playing a game](docs/user/playing.md).

- New **Statistiques** screen: per-player games played and won, win %, 3-dart average (bust darts count 0 points), best visit, 180s, visits of 100+ and highest checkout, plus a history of finished games where each visit can be opened; abandoned and unfinished games are left out and archived players keep their figures; see [Statistics and game history](docs/user/statistics.md).

- Unfinished games: opening the app now offers **Reprendre la partie** (scores, player and current turn restored, on any device) or **Abandonner** (the game is kept but left out of statistics); see [Resuming or abandoning a game](docs/user/resume-game.md).

- Keypad input on the game screen: switch between **Cible** and **Pavé numérique** during a game and enter darts with Simple / Double / Triple and 1–20, 25, Bull; the first checkout target now also blinks on the keypad; see [Playing a game](docs/user/playing.md).

- New game screen with a clickable dartboard: tap where each dart landed, miss, end a turn, undo as many times as needed, checkout hints, bust handling, and a winner window with **Rejouer**; every dart is saved as it is thrown; see [Playing a game](docs/user/playing.md).

- New game setup screen (home page): choose 301 or 501, select the players, draw the play order at random and start the game; see [Starting a game](docs/user/new-game.md).
- New **Joueurs** screen: create players (name, nickname, photo from the camera or the gallery), edit them and archive them; see [Managing players](docs/user/players.md).
- The app can now be started with Docker Compose (app and database); see [Getting started](docs/user/getting-started.md).
- Docker Compose packaging finished: settings (port, database password) come from a `.env` file, the app waits for its database and prepares the tables by itself, and players and photos are kept across `docker compose down` and `up`.
