"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameService = void 0;
const Game_1 = require("./../Models/Game");
const Enums_1 = require("../Enums");
const ws_1 = require("ws");
const messages_1 = require("../messages");
const dbHelpers_1 = require("../config/dbHelpers");
class GameService {
    constructor() {
        this.gameList = [];
    }
    createGame(player1, mode = "Classic", username = "Anonymous") {
        let game = new Game_1.Game(player1, username, undefined, mode);
        this.gameList.push(game);
        player1.send(JSON.stringify({ type: "game_created", message: "Game Created Successfully" }));
        return game;
    }
    // returns all open games.
    getOpenGames() {
        const openGameList = this.gameList.filter((game) => game.getState() === Enums_1.GameStatus.PENDING);
        return openGameList;
    }
    // returns open games by mode.
    getOpenGamesByMode(mode) {
        const openGameList = this.gameList.filter((game) => game.getState() === Enums_1.GameStatus.PENDING && game.getMode() === mode);
        return openGameList;
    }
    // get games by ID
    getGamesById(id) {
        return this.gameList.find((game) => game.getId() === id);
    }
    addPlayerToExistingGame(player, gameId, username = "Anonymous") {
        const game = this.getGamesById(gameId);
        console.log(`Attempting to add player "${username}" to game ${gameId}. Game found:`, !!game, "Player readyState:", player.readyState);
        if (!game)
            return;
        // Check for reconnection
        if (game.getPlayer1Username() === username) {
            console.log(`Player 1 ("${username}") reconnected to game ${gameId}`);
            game.setPlayer1(player);
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({
                    type: messages_1.INIT_GAME,
                    payload: { gameId: game.getId(), color: "w" },
                }));
            }
            return;
        }
        if (game.getPlayer2Username() === username) {
            console.log(`Player 2 ("${username}") reconnected to game ${gameId}`);
            game.setPlayer2(player);
            if (player.readyState === ws_1.WebSocket.OPEN) {
                player.send(JSON.stringify({
                    type: messages_1.INIT_GAME,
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
                console.log(`Before sending Opponent Found. P1 readyState: ${p1 === null || p1 === void 0 ? void 0 : p1.readyState}, P2 readyState: ${p2 === null || p2 === void 0 ? void 0 : p2.readyState}`);
                if (p1 && p1.readyState === ws_1.WebSocket.OPEN) {
                    p1.send(JSON.stringify({ type: "opponent_found", message: "Opponent Found" }));
                    console.log("Opponent Found sent to Player 1");
                }
                if (p2 && p2.readyState === ws_1.WebSocket.OPEN) {
                    p2.send(JSON.stringify({ type: "opponent_found", message: "Opponent Found" }));
                    console.log("Opponent Found sent to Player 2");
                }
                else {
                    console.log(`Player 2 not ready to receive Opponent Found. Exists: ${!!p2}, ReadyState: ${p2 === null || p2 === void 0 ? void 0 : p2.readyState}`);
                }
            }
            catch (err) {
                console.error("Error sending Opponent Found message:", err);
            }
            console.log(`Setting game state to ACTIVE for game ${gameId}`);
            game.setState(Enums_1.GameStatus.ACTIVE);
            console.log(`Calling startGame for game ${gameId}`);
            this.startGame(game);
        }
        else {
            console.log(`Could not add player "${username}" to game ${gameId}. Game exists: ${!!game}, Player2 is null: ${(game === null || game === void 0 ? void 0 : game.getPlayer2()) == null}`);
        }
    }
    handleDisconnectedPlayer(player) {
        // find games
        const games = this.gameList.filter((game) => game.getPlayer1() === player || game.getPlayer2() === player);
        games.forEach((game) => {
            // 5-second grace period to allow reconnection
            setTimeout(() => {
                const isPlayer1 = game.getPlayer1() === player;
                const isPlayer2 = game.getPlayer2() === player;
                // If the player's socket is still the closed one and hasn't been updated via reconnection
                if ((isPlayer1 && game.getPlayer1().readyState !== ws_1.WebSocket.OPEN) ||
                    (isPlayer2 && game.getPlayer2() && game.getPlayer2().readyState !== ws_1.WebSocket.OPEN)) {
                    game.setState(Enums_1.GameStatus.ABANDONED);
                    const dbGameId = game.getDbGameId();
                    const p1Username = game.getPlayer1Username();
                    const p2Username = game.getPlayer2Username();
                    if (isPlayer1) {
                        console.log(`Player 1 disconnected from game ${game.getId()} permanently. Removing game from list.`);
                        if (dbGameId) {
                            (0, dbHelpers_1.finishGameInDb)(dbGameId, "player2_won").catch(console.error);
                            (0, dbHelpers_1.updateRatings)(p1Username, p2Username, "player2_won").catch(console.error);
                        }
                        const p2 = game.getPlayer2();
                        if (p2 && p2.readyState === ws_1.WebSocket.OPEN) {
                            p2.send(JSON.stringify({
                                type: "error",
                                message: "Your opponent has left the game",
                            }));
                            p2.close();
                        }
                    }
                    else if (isPlayer2) {
                        console.log(`Player 2 disconnected from game ${game.getId()} permanently. Removing game from list.`);
                        if (dbGameId) {
                            (0, dbHelpers_1.finishGameInDb)(dbGameId, "player1_won").catch(console.error);
                            (0, dbHelpers_1.updateRatings)(p1Username, p2Username, "player1_won").catch(console.error);
                        }
                        const p1 = game.getPlayer1();
                        if (p1 && p1.readyState === ws_1.WebSocket.OPEN) {
                            p1.send(JSON.stringify({
                                type: "error",
                                message: "Your opponent has left the game",
                            }));
                            p1.close();
                        }
                    }
                    // Remove the game from the list
                    const gameIndex = this.gameList.indexOf(game);
                    if (gameIndex > -1) {
                        this.gameList.splice(gameIndex, 1);
                        console.log(`Game ${game.getId()} removed from game list. Total games: ${this.gameList.length}`);
                    }
                }
                else {
                    console.log(`Player reconnected during grace period, preserving game ${game.getId()}`);
                }
            }, 5000);
        });
    }
    // update existing games
    updateExistingGame(gameId) { }
    //startGameById
    startGame(game) {
        // Insert game record into PostgreSQL and save the dbGameId
        (0, dbHelpers_1.createGameInDb)(game.getPlayer1Username(), game.getPlayer2Username(), game.getMode(), "active")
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
            console.log(`startGame: Sending init messages. P1 ready: ${(p1 === null || p1 === void 0 ? void 0 : p1.readyState) === ws_1.WebSocket.OPEN}, P2 ready: ${(p2 === null || p2 === void 0 ? void 0 : p2.readyState) === ws_1.WebSocket.OPEN}`);
            if (p1 && p1.readyState === ws_1.WebSocket.OPEN) {
                const p1Msg = JSON.stringify({
                    type: messages_1.INIT_GAME,
                    payload: { gameId: game.getId(), color: "w" },
                });
                p1.send(p1Msg);
                console.log("INIT_GAME sent to Player 1");
            }
            if (p2 && p2.readyState === ws_1.WebSocket.OPEN) {
                const p2Msg = JSON.stringify({
                    type: messages_1.INIT_GAME,
                    payload: { gameId: game.getId(), color: "b" },
                });
                p2.send(p2Msg);
                console.log("INIT_GAME sent to Player 2");
            }
        }
        catch (err) {
            console.error("Error in startGame:", err);
            try {
                const p1 = game.getPlayer1();
                const p2 = game.getPlayer2();
                if (p1 && p1.readyState === ws_1.WebSocket.OPEN)
                    p1.send(JSON.stringify({ type: "game_started", message: "Game Started" }));
                if (p2 && p2.readyState === ws_1.WebSocket.OPEN)
                    p2.send(JSON.stringify({ type: "game_started", message: "Game Started" }));
            }
            catch (fallbackErr) {
                console.error("Error sending fallback Game Started message:", fallbackErr);
            }
        }
    }
    // end Game
    endGame(id) { }
}
exports.GameService = GameService;
