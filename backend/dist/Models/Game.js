"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Game = void 0;
const ws_1 = require("ws");
const Enums_1 = require("../Enums");
const chess_js_1 = require("chess.js");
const messages_1 = require("../messages");
const db_1 = __importDefault(require("../config/db"));
const dbHelpers_1 = require("../config/dbHelpers");
class Game {
    constructor(player1, player1Username = "Anonymous", time, mode = "Classic") {
        this._id = Math.random().toString(36);
        this.player1 = player1;
        this.player2 = null;
        this.player1Username = player1Username;
        this.player2Username = null;
        this.state = Enums_1.GameStatus.PENDING;
        this.moves = [];
        this.board = new chess_js_1.Chess();
        this.timer = time ? time : 360;
        this.spectators = [];
        this.mode = mode;
        this.dbGameId = null;
        this.drawOfferFrom = null;
    }
    getDbGameId() {
        return this.dbGameId;
    }
    setDbGameId(dbGameId) {
        this.dbGameId = dbGameId;
    }
    getMode() {
        return this.mode;
    }
    getId() {
        return this._id;
    }
    setId(id) {
        this._id = id;
    }
    getPlayer1() {
        return this.player1;
    }
    setPlayer1(player1) {
        this.player1 = player1;
    }
    getPlayer2() {
        return this.player2;
    }
    setPlayer2(player2) {
        this.player2 = player2;
    }
    getPlayer1Username() {
        return this.player1Username;
    }
    setPlayer1Username(username) {
        this.player1Username = username;
    }
    getPlayer2Username() {
        return this.player2Username;
    }
    setPlayer2Username(username) {
        this.player2Username = username;
    }
    getSpectators() {
        return this.spectators;
    }
    setSpectators(spectators) {
        this.spectators = spectators;
    }
    addSpectators(spectator) {
        this.spectators = [...this.spectators, spectator];
    }
    getMoves() {
        return this.moves;
    }
    getState() {
        return this.state;
    }
    setState(state) {
        this.state = state;
    }
    setMoves(moves) {
        this.moves = moves;
    }
    getTimer() {
        return this.timer;
    }
    setTimer(timer) {
        this.timer = timer;
    }
    OnMove(player, move) {
        // check if the move is valid
        // make the move
        // document the move
        // update the board for both players
        try {
            if (move.color !== this.board.turn()) {
                if (player.readyState === ws_1.WebSocket.OPEN) {
                    player.send(JSON.stringify({
                        type: "error",
                        message: "Please wait for opponents move",
                    }));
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
                if (player.readyState === ws_1.WebSocket.OPEN) {
                    player.send(JSON.stringify({ type: "error", message: "Invalid move" }));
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
                (0, dbHelpers_1.getUserIdByUsername)(playerUsername).then((playerId) => __awaiter(this, void 0, void 0, function* () {
                    try {
                        yield db_1.default.query(`INSERT INTO moves (game_id, move_number, player_id, piece, from_square, to_square, san)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
                            this.dbGameId,
                            moveNumber,
                            playerId,
                            move.piece,
                            move.from,
                            move.to,
                            result.san
                        ]);
                    }
                    catch (dbErr) {
                        console.error("Failed to insert move into DB:", dbErr);
                    }
                }));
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
            if (this.player1.readyState === ws_1.WebSocket.OPEN) {
                this.player1.send(movePlayedMsg);
            }
            if (this.player2 && this.player2.readyState === ws_1.WebSocket.OPEN) {
                this.player2.send(movePlayedMsg);
            }
        }
        catch (err) {
            console.error("Error in OnMove:", err);
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Invalid move execution" }));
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
                }
                else {
                    winner = "white";
                    dbState = "player1_won";
                }
            }
            else {
                dbState = "draw";
            }
            this.setState(Enums_1.GameStatus.COMPLETED);
            if (this.dbGameId) {
                (0, dbHelpers_1.finishGameInDb)(this.dbGameId, dbState)
                    .then(() => (0, dbHelpers_1.updateRatings)(this.player1Username, this.player2Username, dbState))
                    .catch(console.error);
            }
            const gameOverMsg = JSON.stringify({
                type: messages_1.GAME_OVER,
                payload: {
                    winner: winner,
                },
            });
            const p1 = this.getPlayer1();
            if (p1 && p1.readyState === ws_1.WebSocket.OPEN) {
                p1.send(gameOverMsg);
            }
            const p2 = this.getPlayer2();
            if (p2 && p2.readyState === ws_1.WebSocket.OPEN) {
                p2.send(gameOverMsg);
            }
        }
    }
    handleResign(player) {
        if (this.state !== Enums_1.GameStatus.ACTIVE) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
            }
            return;
        }
        let winner;
        let dbState;
        if (player === this.player1) {
            winner = "black";
            dbState = "player2_won";
        }
        else {
            winner = "white";
            dbState = "player1_won";
        }
        this.setState(Enums_1.GameStatus.COMPLETED);
        if (this.dbGameId) {
            (0, dbHelpers_1.finishGameInDb)(this.dbGameId, dbState)
                .then(() => (0, dbHelpers_1.updateRatings)(this.player1Username, this.player2Username, dbState))
                .catch(console.error);
        }
        const gameOverMsg = JSON.stringify({
            type: messages_1.GAME_OVER,
            payload: {
                winner: winner,
                reason: "resignation",
            },
        });
        if (this.player1.readyState === ws_1.WebSocket.OPEN) {
            this.player1.send(gameOverMsg);
        }
        if (this.player2 && this.player2.readyState === ws_1.WebSocket.OPEN) {
            this.player2.send(gameOverMsg);
        }
    }
    handleOfferDraw(player) {
        if (this.state !== Enums_1.GameStatus.ACTIVE) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
            }
            return;
        }
        const opponent = player === this.player1 ? this.player2 : this.player1;
        if (!opponent || opponent.readyState !== ws_1.WebSocket.OPEN) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Opponent is not connected" }));
            }
            return;
        }
        this.drawOfferFrom = player;
        opponent.send(JSON.stringify({ type: "draw_offer" }));
    }
    handleAcceptDraw(player) {
        if (this.state !== Enums_1.GameStatus.ACTIVE) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
            }
            return;
        }
        if (!this.drawOfferFrom || this.drawOfferFrom === player) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "No active draw offer to accept" }));
            }
            return;
        }
        this.setState(Enums_1.GameStatus.COMPLETED);
        if (this.dbGameId) {
            (0, dbHelpers_1.finishGameInDb)(this.dbGameId, "draw")
                .then(() => (0, dbHelpers_1.updateRatings)(this.player1Username, this.player2Username, "draw"))
                .catch(console.error);
        }
        const gameOverMsg = JSON.stringify({
            type: messages_1.GAME_OVER,
            payload: {
                winner: "draw",
                reason: "agreement",
            },
        });
        this.drawOfferFrom = null;
        if (this.player1.readyState === ws_1.WebSocket.OPEN) {
            this.player1.send(gameOverMsg);
        }
        if (this.player2 && this.player2.readyState === ws_1.WebSocket.OPEN) {
            this.player2.send(gameOverMsg);
        }
    }
    handleDeclineDraw(player) {
        if (this.state !== Enums_1.GameStatus.ACTIVE) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "Game is not active" }));
            }
            return;
        }
        if (!this.drawOfferFrom || this.drawOfferFrom === player) {
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({ type: "error", message: "No active draw offer to decline" }));
            }
            return;
        }
        const offeringPlayer = this.drawOfferFrom;
        this.drawOfferFrom = null;
        if (offeringPlayer.readyState === ws_1.WebSocket.OPEN) {
            offeringPlayer.send(JSON.stringify({ type: "draw_declined" }));
        }
    }
}
exports.Game = Game;
