import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import { WebSocket, WebSocketServer } from "ws";
import { GameManager } from "./Service/GameManager";
import { GameService } from "./Service/GameService";
import { Player } from "./Models/Player";
import url from "url";
import { IncomingMessage } from "http";
import authRouter from "./routes/auth";
import gamesRouter from "./routes/games";
import pool from "./config/db";

const appPort = process.env.APP_PORT || 3000;
const wsPort: number = Number(process.env.WS_PORT) || 8080;
const wss = new WebSocketServer({ port: wsPort });
const app = express();
app.use(cors());
app.use(express.json());

app.use("/api/auth", authRouter);
app.use("/api", gamesRouter);

const mockPlayers: Player[] = [
  { username: "Albus_D", elo: 2450, online: true },
  { username: "Voldemort", elo: 2380, online: false },
  { username: "Severus_S", elo: 2200, online: true },
  { username: "Minerva_M", elo: 2100, online: false },
  { username: "Harry_P", elo: 1850, online: true }
];

app.get("/api/leaderboard", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT username, rating AS elo, online_status AS online FROM users ORDER BY rating DESC LIMIT 10"
    );
    if (result.rows.length === 0) {
      // If there are no users registered yet, return mock list so the app looks populated
      res.json(mockPlayers);
    } else {
      res.json(result.rows);
    }
  } catch (error) {
    console.error("Error fetching leaderboard from database, falling back to mock players:", error);
    res.json(mockPlayers);
  }
});

const games = [];
const gameService = new GameService();
const lobbyClients = new Set<WebSocket>();
const gameChatClients = new Map<string, Set<WebSocket>>();
const matchmakingQueue = new Map<string, { ws: WebSocket; username: string }[]>();

wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  // Parse parameters from query URL
  const parsedUrl = url.parse(req.url || "", true);
  const purpose = (parsedUrl.query.purpose as string) || "game";
  const username = (parsedUrl.query.username as string) || "Anonymous";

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
            if (client.readyState === WebSocket.OPEN) {
              client.send(broadcastMsg);
            }
          });
        }
      } catch (err) {
        console.error("Error parsing lobby chat message:", err);
      }
    });

    ws.on("close", () => {
      lobbyClients.delete(ws);
      console.log(`User "${username}" left lobby chat`);
    });

    ws.on("error", console.error);
  } else if (purpose === "game_chat") {
    const gameId = (parsedUrl.query.gameId as string) || "lobby";
    if (!gameChatClients.has(gameId)) {
      gameChatClients.set(gameId, new Set<WebSocket>());
    }
    const clients = gameChatClients.get(gameId)!;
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
            if (client.readyState === WebSocket.OPEN) {
              client.send(broadcastMsg);
            }
          });
        }
      } catch (err) {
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
  } else if (purpose === "matchmaking") {
    const mode = (parsedUrl.query.mode as string) || "Classic";
    if (!matchmakingQueue.has(mode)) {
      matchmakingQueue.set(mode, []);
    }
    const queue = matchmakingQueue.get(mode)!;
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
      const p1 = queue.shift()!;
      const p2 = queue.shift()!;
      const gameId = Math.random().toString(36).substring(2, 10);
      
      const p1Color = Math.random() < 0.5 ? "w" : "b";
      const p2Color = p1Color === "w" ? "b" : "w";

      // Send match_found messages
      if (p1.ws.readyState === WebSocket.OPEN) {
        p1.ws.send(JSON.stringify({
          type: "match_found",
          gameId,
          color: p1Color === "w" ? "white" : "black",
          opponent: p2.username,
          mode
        }));
      }
      if (p2.ws.readyState === WebSocket.OPEN) {
        p2.ws.send(JSON.stringify({
          type: "match_found",
          gameId,
          color: p2Color === "w" ? "white" : "black",
          opponent: p1.username,
          mode
        }));
      }
    }
  } else if (purpose === "game") {
    const gameId = (parsedUrl.query.gameId as string) || "lobby";
    const mode = (parsedUrl.query.mode as string) || "Classic";
    const newGame = new GameManager(gameService);
    newGame.addPlayerToGameById(ws, gameId, mode, username);
    ws.on("error", console.error);
  } else {
    // Default matchmaking and game play connection fallback
    const mode = (parsedUrl.query.mode as string) || "Classic";
    const newGame = new GameManager(gameService);
    newGame.addPlayer(ws, mode, username);
    ws.on("error", console.error);
  }
});

app.listen(appPort, () => {
  console.log(`Application is running on PORT : ${appPort}`);
});

