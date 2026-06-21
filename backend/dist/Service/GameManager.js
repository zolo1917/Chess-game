"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameManager = void 0;
const messages_1 = require("../messages");
/**
 * The point of the game manager class is to manage game instances
 */
class GameManager {
    constructor(gameService) {
        this.game = null;
        this.gameService = gameService;
    }
    addPlayer(player, mode, username = "Anonymous") {
        var _a, _b;
        console.log(`GameManager: Adding player "${username}" to mode "${mode}"`);
        // if Game exists then we add player to existing game else we create a game and push to list
        let openGamesList = this.gameService.getOpenGamesByMode(mode);
        console.log(`GameManager: Found ${openGamesList.length} open games for mode "${mode}"`);
        if (openGamesList.length == 0) {
            // create new Game
            this.game = this.gameService.createGame(player, mode, username);
            console.log(`GameManager: Created new game ${(_a = this.game) === null || _a === void 0 ? void 0 : _a.getId()}`);
        }
        else {
            // add player to existing game
            this.game = openGamesList[0];
            console.log(`GameManager: Joining existing game ${(_b = this.game) === null || _b === void 0 ? void 0 : _b.getId()}`);
            this.gameService.addPlayerToExistingGame(player, this.game.getId(), username);
        }
        this.addHandler(player);
        this.disconnectHandler(player);
    }
    addPlayerToGameById(player, gameId, mode, username = "Anonymous") {
        console.log(`GameManager: Adding player "${username}" to game ID "${gameId}", mode "${mode}"`);
        let game = this.gameService.getGamesById(gameId);
        if (!game) {
            // Create new Game and override its ID to gameId
            console.log(`GameManager: Game ${gameId} not found, creating new game`);
            game = this.gameService.createGame(player, mode, username);
            game.setId(gameId);
            this.game = game;
        }
        else {
            console.log(`GameManager: Game ${gameId} found, joining existing game`);
            this.game = game;
            this.gameService.addPlayerToExistingGame(player, gameId, username);
        }
        this.addHandler(player);
        this.disconnectHandler(player);
    }
    disconnectHandler(player) {
        // if Game exists then we remove player from existing game else we do nothing
        // end the game if the player has disconnected (we may need to add reconnection logic also here)
        // first we need to fetch the game
        player.on("error", (err) => {
            console.error("Game socket error (event) - readyState:", player.readyState, "Error:", err instanceof Error ? err.message : "Unknown error");
        });
        player.on("close", () => {
            console.log("Game socket close event - readyState was:", player.readyState, "- handling disconnected player");
            this.gameService.handleDisconnectedPlayer(player);
        });
    }
    addHandler(player) {
        console.log("GameManager: Message handler attached to player");
        player.on("message", (data) => {
            console.log("GameManager: Message received from player:", data.toString().substring(0, 100));
            try {
                let message = JSON.parse(data.toString());
                console.log(`GameManager: Parsed message type: ${message.type}`);
                if (message.type === messages_1.MOVE) {
                    console.log(`GameManager: Move message received. Game exists: ${!!this.game}`);
                    if (this.game &&
                        (this.game.getPlayer1() == player ||
                            this.game.getPlayer2() == player)) {
                        if (this.game.getPlayer1() == player) {
                            const move = {
                                color: message.color,
                                from: message.from,
                                to: message.to,
                                piece: message.piece,
                            };
                            console.log("GameManager: Player 1 move:", move);
                            this.game.OnMove(player, move);
                            console.log("GameManager: Player 1 move processed");
                        }
                        else if (this.game.getPlayer2() == player) {
                            const move = {
                                color: message.color,
                                from: message.from,
                                to: message.to,
                                piece: message.piece,
                            };
                            console.log("GameManager: Player 2 move:", move);
                            this.game.OnMove(player, move);
                            console.log("GameManager: Player 2 move processed");
                        }
                    }
                    else {
                        console.log(`GameManager: Move rejected - game exists: ${!!this.game}, player in game: ${this.game
                            ? this.game.getPlayer1() == player ||
                                this.game.getPlayer2() == player
                            : false}`);
                    }
                }
                else if (message.type === messages_1.RESIGN) {
                    console.log(`GameManager: Resign message received. Game exists: ${!!this.game}`);
                    if (this.game && (this.game.getPlayer1() === player || this.game.getPlayer2() === player)) {
                        this.game.handleResign(player);
                    }
                }
                else if (message.type === messages_1.OFFER_DRAW) {
                    console.log(`GameManager: Offer draw message received. Game exists: ${!!this.game}`);
                    if (this.game && (this.game.getPlayer1() === player || this.game.getPlayer2() === player)) {
                        this.game.handleOfferDraw(player);
                    }
                }
                else if (message.type === messages_1.ACCEPT_DRAW) {
                    console.log(`GameManager: Accept draw message received. Game exists: ${!!this.game}`);
                    if (this.game && (this.game.getPlayer1() === player || this.game.getPlayer2() === player)) {
                        this.game.handleAcceptDraw(player);
                    }
                }
                else if (message.type === messages_1.DECLINE_DRAW) {
                    console.log(`GameManager: Decline draw message received. Game exists: ${!!this.game}`);
                    if (this.game && (this.game.getPlayer1() === player || this.game.getPlayer2() === player)) {
                        this.game.handleDeclineDraw(player);
                    }
                }
            }
            catch (err) {
                console.error("GameManager: Error handling game message:", err, "Raw data:", data.toString());
            }
        });
    }
}
exports.GameManager = GameManager;
