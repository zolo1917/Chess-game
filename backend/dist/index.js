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
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const ws_1 = require("ws");
const GameManager_1 = require("./Service/GameManager");
const GameService_1 = require("./Service/GameService");
const url_1 = __importDefault(require("url"));
const auth_1 = __importDefault(require("./routes/auth"));
const games_1 = __importDefault(require("./routes/games"));
const db_1 = __importDefault(require("./config/db"));
const appPort = process.env.APP_PORT || 3000;
const wsPort = Number(process.env.WS_PORT) || 8080;
const wss = new ws_1.WebSocketServer({ port: wsPort });
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use("/api/auth", auth_1.default);
app.use("/api", games_1.default);
const mockPlayers = [
    { username: "Albus_D", elo: 2450, online: true },
    { username: "Voldemort", elo: 2380, online: false },
    { username: "Severus_S", elo: 2200, online: true },
    { username: "Minerva_M", elo: 2100, online: false },
    { username: "Harry_P", elo: 1850, online: true }
];
app.get("/api/leaderboard", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const result = yield db_1.default.query("SELECT username, rating AS elo, online_status AS online FROM users ORDER BY rating DESC LIMIT 10");
        if (result.rows.length === 0) {
            // If there are no users registered yet, return mock list so the app looks populated
            res.json(mockPlayers);
        }
        else {
            res.json(result.rows);
        }
    }
    catch (error) {
        console.error("Error fetching leaderboard from database, falling back to mock players:", error);
        res.json(mockPlayers);
    }
}));
const games = [];
const gameService = new GameService_1.GameService();
const lobbyClients = new Set();
const gameChatClients = new Map();
const matchmakingQueue = new Map();
wss.on("connection", (ws, req) => {
    // Parse parameters from query URL
    const parsedUrl = url_1.default.parse(req.url || "", true);
    const purpose = parsedUrl.query.purpose || "game";
    const username = parsedUrl.query.username || "Anonymous";
    if (purpose === "lobby_chat") {
        lobbyClients.add(ws);
        console.log(`User "${username}" joined lobby chat`);
        ws.on("message", (data) => {
            try {
                const msg = JSON.parse(data.toString());
                if (msg.type === "chat") {
                    const broadcastMsg = JSON.stringify({
                        type: "chat",
                        username: username,
                        message: msg.message,
                        timestamp: Date.now(),
                    });
                    lobbyClients.forEach((client) => {
                        if (client.readyState === ws_1.WebSocket.OPEN) {
                            client.send(broadcastMsg);
                        }
                    });
                }
            }
            catch (err) {
                console.error("Error parsing lobby chat message:", err);
            }
        });
        ws.on("close", () => {
            lobbyClients.delete(ws);
            console.log(`User "${username}" left lobby chat`);
        });
        ws.on("error", console.error);
    }
    else if (purpose === "game_chat") {
        const gameId = parsedUrl.query.gameId || "lobby";
        if (!gameChatClients.has(gameId)) {
            gameChatClients.set(gameId, new Set());
        }
        const clients = gameChatClients.get(gameId);
        clients.add(ws);
        console.log(`User "${username}" joined game chat for game ${gameId}`);
        ws.on("message", (data) => {
            try {
                const msg = JSON.parse(data.toString());
                if (msg.type === "chat") {
                    const broadcastMsg = JSON.stringify({
                        type: "chat",
                        username: username,
                        message: msg.message,
                        timestamp: Date.now(),
                    });
                    clients.forEach((client) => {
                        if (client.readyState === ws_1.WebSocket.OPEN) {
                            client.send(broadcastMsg);
                        }
                    });
                }
            }
            catch (err) {
                console.error("Error parsing game chat message:", err);
            }
        });
        ws.on("close", () => {
            clients.delete(ws);
            if (clients.size === 0) {
                gameChatClients.delete(gameId);
            }
            console.log(`User "${username}" left game chat for game ${gameId}`);
        });
        ws.on("error", console.error);
    }
    else if (purpose === "matchmaking") {
        const mode = parsedUrl.query.mode || "Classic";
        if (!matchmakingQueue.has(mode)) {
            matchmakingQueue.set(mode, []);
        }
        const queue = matchmakingQueue.get(mode);
        const playerItem = { ws, username };
        queue.push(playerItem);
        console.log(`User "${username}" entered matchmaking for mode "${mode}". Queue size: ${queue.length}`);
        ws.on("close", () => {
            const idx = queue.findIndex(item => item.ws === ws);
            if (idx !== -1) {
                queue.splice(idx, 1);
                console.log(`User "${username}" left matchmaking for mode "${mode}". Queue size: ${queue.length}`);
            }
        });
        ws.on("error", console.error);
        // If we have 2 players in the queue, match them!
        if (queue.length >= 2) {
            const p1 = queue.shift();
            const p2 = queue.shift();
            const gameId = Math.random().toString(36).substring(2, 10);
            const p1Color = Math.random() < 0.5 ? "w" : "b";
            const p2Color = p1Color === "w" ? "b" : "w";
            // Send match_found messages
            if (p1.ws.readyState === ws_1.WebSocket.OPEN) {
                p1.ws.send(JSON.stringify({
                    type: "match_found",
                    gameId,
                    color: p1Color === "w" ? "white" : "black",
                    opponent: p2.username,
                    mode
                }));
            }
            if (p2.ws.readyState === ws_1.WebSocket.OPEN) {
                p2.ws.send(JSON.stringify({
                    type: "match_found",
                    gameId,
                    color: p2Color === "w" ? "white" : "black",
                    opponent: p1.username,
                    mode
                }));
            }
        }
    }
    else if (purpose === "game") {
        const gameId = parsedUrl.query.gameId || "lobby";
        const mode = parsedUrl.query.mode || "Classic";
        const newGame = new GameManager_1.GameManager(gameService);
        newGame.addPlayerToGameById(ws, gameId, mode, username);
        ws.on("error", console.error);
    }
    else {
        // Default matchmaking and game play connection fallback
        const mode = parsedUrl.query.mode || "Classic";
        const newGame = new GameManager_1.GameManager(gameService);
        newGame.addPlayer(ws, mode, username);
        ws.on("error", console.error);
    }
});
app.listen(appPort, () => {
    console.log(`Application is running on PORT : ${appPort}`);
});
