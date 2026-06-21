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
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = __importDefault(require("../config/db"));
const router = (0, express_1.Router)();
const JWT_SECRET = process.env.JWT_SECRET || "wizard_secret_key";
// POST /api/auth/register
router.post("/register", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            return res.status(400).json({ error: "Username, email, and password are required" });
        }
        // Hash the password with bcryptjs (salt: 10)
        const salt = yield bcryptjs_1.default.genSalt(10);
        const passwordHash = yield bcryptjs_1.default.hash(password, salt);
        // Insert user into users table
        const result = yield db_1.default.query("INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email, rating", [username, email, passwordHash]);
        const newUser = result.rows[0];
        return res.status(201).json({
            message: "User registered successfully",
            user: {
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                elo: newUser.rating,
            },
        });
    }
    catch (error) {
        console.error("Registration error:", error);
        // Handle unique constraint conflicts (PostgreSQL error code '23505')
        if (error.code === "23505") {
            let field = "Username or email";
            if (error.detail) {
                if (error.detail.includes("username")) {
                    field = "Username";
                }
                else if (error.detail.includes("email")) {
                    field = "Email";
                }
            }
            return res.status(409).json({ error: `${field} already exists` });
        }
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// POST /api/auth/login
router.post("/login", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: "Email and password are required" });
        }
        // Fetch the user record from Postgres
        const result = yield db_1.default.query("SELECT * FROM users WHERE email = $1", [email]);
        if (result.rows.length === 0) {
            return res.status(401).json({ error: "Invalid email or password" });
        }
        const user = result.rows[0];
        // Verify password using bcryptjs.compare
        const isMatch = yield bcryptjs_1.default.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: "Invalid email or password" });
        }
        // Generate signed JWT token containing id and username
        const token = jsonwebtoken_1.default.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: "24h" });
        // Update online status to true
        yield db_1.default.query("UPDATE users SET online_status = true WHERE id = $1", [user.id]);
        // Return { token, username, elo }
        return res.json({
            token,
            username: user.username,
            elo: user.rating,
        });
    }
    catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// POST /api/auth/logout
router.post("/logout", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { username } = req.body;
        if (username) {
            yield db_1.default.query("UPDATE users SET online_status = false WHERE username = $1", [username]);
        }
        return res.json({ message: "Logged out successfully" });
    }
    catch (error) {
        console.error("Logout error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// Middleware to authenticate JWT token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];
    if (!token) {
        return res.status(401).json({ error: "Access token is required" });
    }
    jsonwebtoken_1.default.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: "Invalid or expired token" });
        }
        req.user = user;
        next();
    });
};
// GET /api/auth/profile - Fetch profile information
router.get("/profile", authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userId = req.user.id;
        const userResult = yield db_1.default.query("SELECT id, username, email, rating AS elo, created_at FROM users WHERE id = $1", [userId]);
        if (userResult.rows.length === 0) {
            return res.status(404).json({ error: "User not found" });
        }
        const user = userResult.rows[0];
        // Get Win/Loss stats from games table
        // For games, state can be player1_won, player2_won, draw, playing, abandoned, etc.
        const statsResult = yield db_1.default.query(`SELECT
        COUNT(*) FILTER (WHERE (player1_id = $1 AND state = 'player1_won') OR (player2_id = $1 AND state = 'player2_won')) AS wins,
        COUNT(*) FILTER (WHERE (player1_id = $1 AND state = 'player2_won') OR (player2_id = $1 AND state = 'player1_won')) AS losses,
        COUNT(*) FILTER (WHERE state = 'draw') AS draws
       FROM games
       WHERE player1_id = $1 OR player2_id = $1`, [userId]);
        const stats = statsResult.rows[0];
        return res.json({
            id: user.id,
            username: user.username,
            email: user.email,
            elo: user.elo,
            createdAt: user.created_at,
            wins: parseInt(stats.wins || "0"),
            losses: parseInt(stats.losses || "0"),
            draws: parseInt(stats.draws || "0")
        });
    }
    catch (error) {
        console.error("Fetch profile error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// PUT /api/auth/profile - Edit email and/or password
router.put("/profile", authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userId = req.user.id;
        const { email, password } = req.body;
        if (!email && !password) {
            return res.status(400).json({ error: "Provide email or password to update" });
        }
        if (email) {
            // Check if email already exists for another user
            const emailCheck = yield db_1.default.query("SELECT id FROM users WHERE email = $1 AND id != $2", [email, userId]);
            if (emailCheck.rows.length > 0) {
                return res.status(409).json({ error: "Email already in use" });
            }
            yield db_1.default.query("UPDATE users SET email = $1 WHERE id = $2", [email, userId]);
        }
        if (password) {
            const salt = yield bcryptjs_1.default.genSalt(10);
            const passwordHash = yield bcryptjs_1.default.hash(password, salt);
            yield db_1.default.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, userId]);
        }
        return res.json({ message: "Profile updated successfully" });
    }
    catch (error) {
        console.error("Update profile error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
// GET /api/auth/history - Fetch game history with moves
router.get("/history", authenticateToken, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userId = req.user.id;
        // Fetch games played by user
        const gamesResult = yield db_1.default.query(`SELECT
        g.id,
        g.mode,
        g.state,
        g.created_at,
        g.finished_at,
        u1.username AS player1_username,
        u2.username AS player2_username,
        u1.rating AS player1_elo,
        u2.rating AS player2_elo
       FROM games g
       LEFT JOIN users u1 ON g.player1_id = u1.id
       LEFT JOIN users u2 ON g.player2_id = u2.id
       WHERE g.player1_id = $1 OR g.player2_id = $1
       ORDER BY g.created_at DESC`, [userId]);
        const gamesList = [];
        for (const game of gamesResult.rows) {
            // Fetch moves for this game
            const movesResult = yield db_1.default.query(`SELECT move_number, player_id, piece, from_square, to_square, san
         FROM moves
         WHERE game_id = $1
         ORDER BY move_number ASC, id ASC`, [game.id]);
            const isPlayer1 = game.player1_username === req.user.username;
            const opponent = isPlayer1 ? (game.player2_username || "Computer") : game.player1_username;
            let outcome = "Draw";
            if (game.state === "player1_won") {
                outcome = isPlayer1 ? "Won" : "Lost";
            }
            else if (game.state === "player2_won") {
                outcome = isPlayer1 ? "Lost" : "Won";
            }
            else if (game.state === "abandoned") {
                outcome = "Abandoned";
            }
            else if (game.state === "playing" || game.state === "active") {
                outcome = "In Progress";
            }
            gamesList.push({
                id: game.id,
                mode: game.mode,
                state: game.state,
                date: game.created_at,
                opponent: opponent,
                outcome: outcome,
                moves: movesResult.rows.map((m) => ({
                    moveNumber: m.move_number,
                    piece: m.piece,
                    from: m.from_square,
                    to: m.to_square,
                    san: m.san
                }))
            });
        }
        return res.json(gamesList);
    }
    catch (error) {
        console.error("Fetch history error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}));
exports.default = router;
