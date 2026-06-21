import { Game } from "./../Models/Game";
import { GameStatus } from "../Enums";
import { WebSocket } from "ws";
import { INIT_GAME } from "../messages";
import { createGameInDb, finishGameInDb, updateRatings } from "../config/dbHelpers";

export class GameService {
  private gameList: Game[] = [];
  public createGame(player1: WebSocket, mode: string = "Classic", username: string = "Anonymous") {
    let game: Game = new Game(player1, username, undefined, mode);
    this.gameList.push(game);
    player1.send(JSON.stringify({ type: "game_created", message: "Game Created Successfully" }));
    return game;
  }
  // returns all open games.
  public getOpenGames(): Game[] {
    const openGameList: Game[] = this.gameList.filter(
      (game) => game.getState() === GameStatus.PENDING,
    );
    return openGameList;
  }
  // returns open games by mode.
  public getOpenGamesByMode(mode: string): Game[] {
    const openGameList: Game[] = this.gameList.filter(
      (game) =>
        game.getState() === GameStatus.PENDING && game.getMode() === mode,
    );
    return openGameList;
  }
  // get games by ID
  public getGamesById(id: string) {
    return this.gameList.find((game) => game.getId() === id);
  }

  public addPlayerToExistingGame(player: WebSocket, gameId: string, username: string = "Anonymous") {
    const game = this.getGamesById(gameId);
    console.log(
      `Attempting to add player "${username}" to game ${gameId}. Game found:`,
      !!game,
      "Player readyState:",
      player.readyState,
    );
    if (!game) return;

    // Check for reconnection
    if (game.getPlayer1Username() === username) {
      console.log(`Player 1 ("${username}") reconnected to game ${gameId}`);
      game.setPlayer1(player);
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({
          type: INIT_GAME,
          payload: { gameId: game.getId(), color: "w" },
        }));
      }
      return;
    }

    if (game.getPlayer2Username() === username) {
      console.log(`Player 2 ("${username}") reconnected to game ${gameId}`);
      game.setPlayer2(player);
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({
          type: INIT_GAME,
          payload: { gameId: game.getId(), color: "b" },
        }));
      }
      return;
    }

    // Set Player 2 if not set yet
    if (game.getPlayer2() == null) {
      console.log(`Setting Player 2 ("${username}") on game ${gameId}`);
      game.setPlayer2(player);
      game.setPlayer2Username(username);
      console.log(`Player 2 added to game ${gameId}`);
      try {
        const p1 = game.getPlayer1();
        const p2 = game.getPlayer2();
        console.log(
          `Before sending Opponent Found. P1 readyState: ${p1?.readyState}, P2 readyState: ${p2?.readyState}`,
        );
        if (p1 && p1.readyState === WebSocket.OPEN) {
          p1.send(JSON.stringify({ type: "opponent_found", message: "Opponent Found" }));
          console.log("Opponent Found sent to Player 1");
        }
        if (p2 && p2.readyState === WebSocket.OPEN) {
          p2.send(JSON.stringify({ type: "opponent_found", message: "Opponent Found" }));
          console.log("Opponent Found sent to Player 2");
        } else {
          console.log(
            `Player 2 not ready to receive Opponent Found. Exists: ${!!p2}, ReadyState: ${p2?.readyState}`,
          );
        }
      } catch (err) {
        console.error("Error sending Opponent Found message:", err);
      }
      console.log(`Setting game state to ACTIVE for game ${gameId}`);
      game.setState(GameStatus.ACTIVE);
      console.log(`Calling startGame for game ${gameId}`);
      this.startGame(game);
    } else {
      console.log(
        `Could not add player "${username}" to game ${gameId}. Game exists: ${!!game}, Player2 is null: ${game?.getPlayer2() == null}`,
      );
    }
  }

  public handleDisconnectedPlayer(player: WebSocket) {
    // find games
    const games: Game[] = this.gameList.filter(
      (game) => game.getPlayer1() === player || game.getPlayer2() === player,
    );
    games.forEach((game) => {
      // 5-second grace period to allow reconnection
      setTimeout(() => {
        const isPlayer1 = game.getPlayer1() === player;
        const isPlayer2 = game.getPlayer2() === player;

        // If the player's socket is still the closed one and hasn't been updated via reconnection
        if (
          (isPlayer1 && game.getPlayer1().readyState !== WebSocket.OPEN) ||
          (isPlayer2 && game.getPlayer2() && game.getPlayer2()!.readyState !== WebSocket.OPEN)
        ) {
          game.setState(GameStatus.ABANDONED);
          
          const dbGameId = game.getDbGameId();
          const p1Username = game.getPlayer1Username();
          const p2Username = game.getPlayer2Username();

          if (isPlayer1) {
            console.log(
              `Player 1 disconnected from game ${game.getId()} permanently. Removing game from list.`,
            );
            if (dbGameId) {
              finishGameInDb(dbGameId, "player2_won").catch(console.error);
              updateRatings(p1Username, p2Username, "player2_won").catch(console.error);
            }
            const p2 = game.getPlayer2();
            if (p2 && p2.readyState === WebSocket.OPEN) {
              p2.send(
                JSON.stringify({
                  type: "error",
                  message: "Your opponent has left the game",
                }),
              );
              p2.close();
            }
          } else if (isPlayer2) {
            console.log(
              `Player 2 disconnected from game ${game.getId()} permanently. Removing game from list.`,
            );
            if (dbGameId) {
              finishGameInDb(dbGameId, "player1_won").catch(console.error);
              updateRatings(p1Username, p2Username, "player1_won").catch(console.error);
            }
            const p1 = game.getPlayer1();
            if (p1 && p1.readyState === WebSocket.OPEN) {
              p1.send(
                JSON.stringify({
                  type: "error",
                  message: "Your opponent has left the game",
                }),
              );
              p1.close();
            }
          }
          // Remove the game from the list
          const gameIndex = this.gameList.indexOf(game);
          if (gameIndex > -1) {
            this.gameList.splice(gameIndex, 1);
            console.log(
              `Game ${game.getId()} removed from game list. Total games: ${this.gameList.length}`,
            );
          }
        } else {
          console.log(`Player reconnected during grace period, preserving game ${game.getId()}`);
        }
      }, 5000);
    });
  }

  // update existing games
  public updateExistingGame(gameId: string) {}

  //startGameById
  private startGame(game: Game) {
    // Insert game record into PostgreSQL and save the dbGameId
    createGameInDb(game.getPlayer1Username(), game.getPlayer2Username(), game.getMode(), "active")
      .then((id) => {
        if (id) {
          game.setDbGameId(id);
          console.log(`Successfully created game record in database with ID: ${id}`);
        }
      })
      .catch((err) => {
        console.error("Failed to create game record in database:", err);
      });

    // Notify players that the game has started and their assigned colors
    try {
      const p1 = game.getPlayer1();
      const p2 = game.getPlayer2();
      console.log(
        `startGame: Sending init messages. P1 ready: ${p1?.readyState === WebSocket.OPEN}, P2 ready: ${p2?.readyState === WebSocket.OPEN}`,
      );

      if (p1 && p1.readyState === WebSocket.OPEN) {
        const p1Msg = JSON.stringify({
          type: INIT_GAME,
          payload: { gameId: game.getId(), color: "w" },
        });
        p1.send(p1Msg);
        console.log("INIT_GAME sent to Player 1");
      }

      if (p2 && p2.readyState === WebSocket.OPEN) {
        const p2Msg = JSON.stringify({
          type: INIT_GAME,
          payload: { gameId: game.getId(), color: "b" },
        });
        p2.send(p2Msg);
        console.log("INIT_GAME sent to Player 2");
      }
    } catch (err) {
      console.error("Error in startGame:", err);
      try {
        const p1 = game.getPlayer1();
        const p2 = game.getPlayer2();
        if (p1 && p1.readyState === WebSocket.OPEN) p1.send(JSON.stringify({ type: "game_started", message: "Game Started" }));
        if (p2 && p2.readyState === WebSocket.OPEN) p2.send(JSON.stringify({ type: "game_started", message: "Game Started" }));
      } catch (fallbackErr) {
        console.error(
          "Error sending fallback Game Started message:",
          fallbackErr,
        );
      }
    }
  }
  // end Game
  private endGame(id: string) {}
}
