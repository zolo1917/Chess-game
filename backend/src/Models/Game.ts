import { WebSocket } from "ws";
import { GameStatus } from "../Enums";
import { Move } from "./Move";
import { Chess } from "chess.js";
import { GAME_OVER } from "../messages";
import pool from "../config/db";
import { getUserIdByUsername, finishGameInDb, updateRatings } from "../config/dbHelpers";

export class Game {
  private _id: string;
  private player1: WebSocket;
  private player2: WebSocket | null;
  private player1Username: string;
  private player2Username: string | null;
  private state: GameStatus;
  private spectators: WebSocket[];
  private board: Chess;
  private moves: Move[];
  private timer: number;
  private mode: string;
  private dbGameId: number | null;
  private drawOfferFrom: WebSocket | null;

  constructor(player1: WebSocket, player1Username: string = "Anonymous", time?: number, mode: string = "Classic") {
    this._id = Math.random().toString(36);
    this.player1 = player1;
    this.player2 = null;
    this.player1Username = player1Username;
    this.player2Username = null;
    this.state = GameStatus.PENDING;
    this.moves = [];
    this.board = new Chess();
    this.timer = time ? time : 360;
    this.spectators = [];
    this.mode = mode;
    this.dbGameId = null;
    this.drawOfferFrom = null;
  }
  getDbGameId(): number | null {
    return this.dbGameId;
  }
  setDbGameId(dbGameId: number | null) {
    this.dbGameId = dbGameId;
  }
  getMode(): string {
    return this.mode;
  }
  getId() {
    return this._id;
  }
  setId(id: string) {
    this._id = id;
  }
  getPlayer1() {
    return this.player1;
  }
  setPlayer1(player1: WebSocket | null) {
    this.player1 = player1 as WebSocket;
  }
  getPlayer2() {
    return this.player2;
  }
  setPlayer2(player2: WebSocket | null) {
    this.player2 = player2;
  }
  getPlayer1Username() {
    return this.player1Username;
  }
  setPlayer1Username(username: string) {
    this.player1Username = username;
  }
  getPlayer2Username() {
    return this.player2Username;
  }
  setPlayer2Username(username: string | null) {
    this.player2Username = username;
  }
  getSpectators() {
    return this.spectators;
  }
  setSpectators(spectators: WebSocket[]) {
    this.spectators = spectators;
  }
  addSpectators(spectator: WebSocket) {
    this.spectators = [...this.spectators, spectator];
  }
  getMoves() {
    return this.moves;
  }
  getState() {
    return this.state;
  }
  setState(state: GameStatus) {
    this.state = state;
  }
  setMoves(moves: Move[]) {
    this.moves = moves;
  }
  getTimer() {
    return this.timer;
  }
  setTimer(timer: number) {
    this.timer = timer;
  }

  OnMove(player: WebSocket, move: Move) {
    // check if the move is valid
    // make the move
    // document the move
    // update the board for both players

    try {
      if (move.color !== this.board.turn()) {
        if (player.readyState === WebSocket.OPEN) {
          player.send(
            JSON.stringify({
              type: "error",
              message: "Please wait for opponents move",
            }),
          );
        }
        return;
      }
      // make the move using chess.js
      const result = this.board.move({
        from: move.from,
        to: move.to,
        promotion: "q",
      });
      if (!result) {
        if (player.readyState === WebSocket.OPEN) {
          player.send(
            JSON.stringify({ type: "error", message: "Invalid move" }),
          );
        }
        return;
      }

      console.log(this.board.ascii());

      // document the move
      const moveNumber = this.moves.length + 1;
      this.moves.push(move);

      // insert into PostgreSQL moves table
      if (this.dbGameId) {
        const playerUsername = player === this.player1 ? this.player1Username : this.player2Username;
        getUserIdByUsername(playerUsername).then(async (playerId) => {
          try {
            await pool.query(
              `INSERT INTO moves (game_id, move_number, player_id, piece, from_square, to_square, san)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                this.dbGameId,
                moveNumber,
                playerId,
                move.piece,
                move.from,
                move.to,
                result.san
              ]
            );
          } catch (dbErr) {
            console.error("Failed to insert move into DB:", dbErr);
          }
        });
      }

      // send move_played message to players
      const movePlayedMsg = JSON.stringify({
        type: "move_played",
        from: move.from,
        to: move.to,
        piece: move.piece,
        color: move.color,
        san: result.san,
      });

      if (this.player1.readyState === WebSocket.OPEN) {
        this.player1.send(movePlayedMsg);
      }
      if (this.player2 && this.player2.readyState === WebSocket.OPEN) {
        this.player2.send(movePlayedMsg);
      }
    } catch (err) {
      console.error("Error in OnMove:", err);
      if (player.readyState === WebSocket.OPEN) {
        player.send(
          JSON.stringify({ type: "error", message: "Invalid move execution" }),
        );
      }
      return;
    }
    // check if game is over
    if (this.board.isGameOver()) {
      let winner = "draw";
      let dbState = "draw";
      if (this.board.isCheckmate()) {
        const turn = this.board.turn();
        if (turn === "w") {
          winner = "black";
          dbState = "player2_won";
        } else {
          winner = "white";
          dbState = "player1_won";
        }
      } else {
        dbState = "draw";
      }

      this.setState(GameStatus.COMPLETED);
      if (this.dbGameId) {
        finishGameInDb(this.dbGameId, dbState)
          .then(() => updateRatings(this.player1Username, this.player2Username, dbState))
          .catch(console.error);
      }

      const gameOverMsg = JSON.stringify({
        type: GAME_OVER,
        payload: {
          winner: winner,
        },
      });
      const p1 = this.getPlayer1();
      if (p1 && p1.readyState === WebSocket.OPEN) {
        p1.send(gameOverMsg);
      }
      const p2 = this.getPlayer2();
      if (p2 && p2.readyState === WebSocket.OPEN) {
        p2.send(gameOverMsg);
      }
    }
  }

  public handleResign(player: WebSocket) {
    if (this.state !== GameStatus.ACTIVE) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
      }
      return;
    }

    let winner: "white" | "black";
    let dbState: "player1_won" | "player2_won";

    if (player === this.player1) {
      winner = "black";
      dbState = "player2_won";
    } else {
      winner = "white";
      dbState = "player1_won";
    }

    this.setState(GameStatus.COMPLETED);

    if (this.dbGameId) {
      finishGameInDb(this.dbGameId, dbState)
        .then(() => updateRatings(this.player1Username, this.player2Username, dbState))
        .catch(console.error);
    }

    const gameOverMsg = JSON.stringify({
      type: GAME_OVER,
      payload: {
        winner: winner,
        reason: "resignation",
      },
    });

    if (this.player1.readyState === WebSocket.OPEN) {
      this.player1.send(gameOverMsg);
    }
    if (this.player2 && this.player2.readyState === WebSocket.OPEN) {
      this.player2.send(gameOverMsg);
    }
  }

  public handleOfferDraw(player: WebSocket) {
    if (this.state !== GameStatus.ACTIVE) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
      }
      return;
    }

    const opponent = player === this.player1 ? this.player2 : this.player1;
    if (!opponent || opponent.readyState !== WebSocket.OPEN) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "Opponent is not connected" }));
      }
      return;
    }

    this.drawOfferFrom = player;

    opponent.send(JSON.stringify({ type: "draw_offer" }));
  }

  public handleAcceptDraw(player: WebSocket) {
    if (this.state !== GameStatus.ACTIVE) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
      }
      return;
    }

    if (!this.drawOfferFrom || this.drawOfferFrom === player) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "No active draw offer to accept" }));
      }
      return;
    }

    this.setState(GameStatus.COMPLETED);

    if (this.dbGameId) {
      finishGameInDb(this.dbGameId, "draw")
        .then(() => updateRatings(this.player1Username, this.player2Username, "draw"))
        .catch(console.error);
    }

    const gameOverMsg = JSON.stringify({
      type: GAME_OVER,
      payload: {
        winner: "draw",
        reason: "agreement",
      },
    });

    this.drawOfferFrom = null;

    if (this.player1.readyState === WebSocket.OPEN) {
      this.player1.send(gameOverMsg);
    }
    if (this.player2 && this.player2.readyState === WebSocket.OPEN) {
      this.player2.send(gameOverMsg);
    }
  }

  public handleDeclineDraw(player: WebSocket) {
    if (this.state !== GameStatus.ACTIVE) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
      }
      return;
    }

    if (!this.drawOfferFrom || this.drawOfferFrom === player) {
      if (player.readyState === WebSocket.OPEN) {
        player.send(JSON.stringify({ type: "error", message: "No active draw offer to decline" }));
      }
      return;
    }

    const offeringPlayer = this.drawOfferFrom;
    this.drawOfferFrom = null;

    if (offeringPlayer.readyState === WebSocket.OPEN) {
      offeringPlayer.send(JSON.stringify({ type: "draw_declined" }));
    }
  }
}

