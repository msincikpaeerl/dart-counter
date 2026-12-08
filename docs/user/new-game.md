# Starting a game

The home page of Dart Counter is the game setup screen. You choose the type of game and who plays, then the app draws the order of play at random, or lets you choose who starts.

## Choose the game

1. Under **Type de partie**, choose the kind of game: **X01** (selected at first), **Tour du monde** or **Bataille** (two teams, see [Bataille](#bataille-by-teams) below). The options below always belong to the type chosen.
2. Under **Options**, set the options of the type:
   - **Bataille** has one option, **Points de vie**: **500** (selected at first), **1000** or **2000**.
   - **Tour du monde** has one option, **Niveau**: **Débutant** (selected at first) or **Professionnel**. See [Playing a game](playing.md#around-the-world-tour-du-monde) for the rules.
   - **X01** has these options:
     - **Score de départ**: **301**, **501** or **701**. 501 is selected at first.
     - **Finish**: **Simple out** (selected at first) or **Double out**. With simple out, a player finishes by reaching exactly 0 with any dart. With double out, every player must finish on a double or on the bull; any other last dart is a bust and the turn is cancelled.
     - **Legs par set · au meilleur de**: **1** (selected at first), **3**, **5** or **7**. A leg is one game from the starting score down to 0; a set is won by the first player to win the majority of its legs (2 legs out of 3, 3 out of 5, 4 out of 7).
     - **Sets · au meilleur de**: **1** (selected at first), **3** or **5**. The game is won by the first player to win the majority of the sets. With 1 and 1, the game is a single leg, as before. See [Legs and sets](playing.md#legs-and-sets).

   The finish you choose applies to all players of the game. A player who has the option **Double out forcé** on their profile (see [Managing players](players.md)) always has to double out, even when the game is set to simple out.

3. Under **Qui commence ?**, choose **Tirage au sort** (selected at first: the order of play is drawn at random) or **Au choix** (you choose who starts, see below).
4. In the **Joueurs** list, tap each person who plays. A red tick appears and the row gets a cream border. Tap again to untick. You can play alone: one player is enough.
5. The counter at the top right of the list shows how many players are selected.

Archived players are not in the list. If someone is missing, press **Créer un joueur** to add them (see [Managing players](players.md)).

## Draw the order

Press the big launch button at the bottom of the options. Its label names the type of game chosen: **Start X01**, **Start Tour du monde** or **Start Bataille**, and it changes as soon as you pick another type. The button stays grey until at least one player is selected. A window **Ordre de passage** shows the order of play. The first player has a **Commence** label.

- With **Tirage au sort**, the order is drawn by chance. **Relancer** draws a new order; the "Tirage n°" counter goes up each time.
- With **Au choix**, the players are listed in the order you ticked them. Tap a player to make them start: they move to the top, the others keep their order. There is no **Relancer**.
- **Modifier la sélection**: closes the window and brings you back to the selection, to add or remove players.
- **C’est parti**: creates the game with this order and opens the game page.

If the game cannot be created (for example the network is down), a red message appears in the window and you can press **C’est parti** again.

## Bataille (by teams)

Bataille is played by two teams. Each team starts with the same number of hit points (**points de vie**, PV). The points scored by a player in a turn are taken off the hit points of the **other** team. The first team to be brought down to 0 loses.

1. Choose **Bataille** under **Type de partie**. Under **Options**, pick the **Points de vie** of each team: **500** (selected at first), **1000** or **2000**.
2. Tick the players who take part: at least **two** are needed, so that each team has one.
3. Press **Start Bataille**. The window **Équipes** splits the players into **Équipe 1** and **Équipe 2** at random, with as many players on each side as possible. Tap a player to move them to the other team. **Relancer** draws a new split. Team 1 throws first, starting with its first player. With **Au choix**, a row **Qui commence ?** lists every player: tap the one who starts. Their team becomes **Équipe 1** and they move to the top of it.
4. Each team must have at least one player: if not, a red message asks you to fix it when you press **C’est parti**.
5. **C’est parti** creates the game. **Modifier la sélection** closes the window.

Players of the two teams throw one after the other: a player of team 1, then one of team 2, and so on. Inside a team the players take turns in the order shown. **Rejouer** at the end of a game always draws a new order at random, whatever you chose for the first game. How the game is played and won is described in [Playing a game](playing.md#bataille).

## The game page

It shows the game in progress: see [Playing a game](playing.md).
