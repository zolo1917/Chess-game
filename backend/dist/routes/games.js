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
const express_1 = require("express");
const db_1 = __importDefault(require("../config/db"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const router = (0, express_1.Router)();
const JWT_SECRET = process.env.JWT_SECRET || "wizard_secret_key";
// Middleware to authenticate JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    if (!token)
        return res.status(401).json({ error: "Access token required" });
    jsonwebtoken_1.default.verify(token, JWT_SECRET, (err, user) => {
        if (err)
            return res.status(403).json({ error: "Invalid or expired token" });
        req.user = user;
        next();
    });
};
// GET /api/games/history?username=XYZ
router.get("/games/history", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { username } = req.query;
        if (!username) {
            return res.status(400).json({ error: "Username query parameter is required" });
        }
        // Resolve user ID first
        const userResult = yield db_1.default.query("SELECT id FROM users WHERE username = $1", [username]);
        if (userResult.rows.length === 0) {
            return res.json([]);
        }
        const userId = userResult.rows[0].id;
        const result = yield db_1.default.query(`SELECT 
        g.id,
        g.mode,
        g.state,
        g.finished_at,
        u1.username AS player1_name,
        u2.username AS player2_name
       FROM games g
       LEFT JOIN users u1 ON g.player1_id = u1.id
       LEFT JOIN users u2 ON g.player2_id = u2.id
       WHERE g.player1_id = $1 OR g.player2_id = $1
       ORDER BY g.created_at DESC`, [userId]);
        const history = result.rows.map((row) => {
            const isPlayer1 = row.player1_name === username;
            const opponent = isPlayer1 ? (row.player2_name || "Anonymous") : (row.player1_name || "Anonymous");
            let whoWon = "draw";
            if (row.state === "player1_won") {
                whoWon = row.player1_name || "Player 1";
            }
            else if (row.state === "player2_won") {
                whoWon = row.player2_name || "Player 2";
            }
            else if (row.state === "draw") {
                whoWon = "draw";
            }
            else {
                whoWon = row.state;
            }
            return {
                id: row.id,
                opponent,
                whoWon,
                mode: row.mode,
                finished_at: row.finished_at,
            };
        });
        return res.json(history);
    }
    catch (error) {
        console.error("Error fetching games history:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// GET /api/games/:gameId/moves
router.get("/games/:gameId/moves", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { gameId } = req.params;
        const result = yield db_1.default.query(`SELECT m.*, u.username
       FROM moves m
       LEFT JOIN users u ON m.player_id = u.id
       WHERE m.game_id = $1
       ORDER BY m.move_number ASC, m.id ASC`, [gameId]);
        return res.json(result.rows);
    }
    catch (error) {
        console.error("Error fetching game moves:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// PUT /api/users/profile
router.put("/users/profile", authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userId = req.user.id;
        const { email, password } = req.body;
        if (!email && !password) {
            return res.status(400).json({ error: "Email or password is required to update profile" });
        }
        if (email && password) {
            const salt = yield bcryptjs_1.default.genSalt(10);
            const passwordHash = yield bcryptjs_1.default.hash(password, salt);
            yield db_1.default.query("UPDATE users SET email = $1, password_hash = $2 WHERE id = $3", [email, passwordHash, userId]);
        }
        else if (email) {
            yield db_1.default.query("UPDATE users SET email = $1 WHERE id = $2", [email, userId]);
        }
        else if (password) {
            const salt = yield bcryptjs_1.default.genSalt(10);
            const passwordHash = yield bcryptjs_1.default.hash(password, salt);
            yield db_1.default.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, userId]);
        }
        return res.json({ message: "Profile updated successfully" });
    }
    catch (error) {
        console.error("Profile update error:", error);
        if (error.code === "23505") {
            return res.status(409).json({ error: "Email already exists" });
        }
        return res.status(500).json({ error: "Internal server error" });
    }
}));
exports.default = router;
