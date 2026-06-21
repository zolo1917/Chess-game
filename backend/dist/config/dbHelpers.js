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
exports.getUserIdByUsername = getUserIdByUsername;
exports.createGameInDb = createGameInDb;
exports.finishGameInDb = finishGameInDb;
exports.updateRatings = updateRatings;
const db_1 = __importDefault(require("./db"));
function getUserIdByUsername(username) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!username || username === "Anonymous")
            return null;
        try {
            const res = yield db_1.default.query("SELECT id FROM users WHERE username = $1", [username]);
            if (res.rows.length > 0) {
                return res.rows[0].id;
            }
        }
        catch (error) {
            console.error(`Error fetching user ID for username ${username}:`, error);
        }
        return null;
    });
}
function createGameInDb(player1Username_1, player2Username_1, mode_1) {
    return __awaiter(this, arguments, void 0, function* (player1Username, player2Username, mode, state = "active") {
        try {
            const player1Id = yield getUserIdByUsername(player1Username);
            const player2Id = yield getUserIdByUsername(player2Username);
            const res = yield db_1.default.query(`INSERT INTO games (player1_id, player2_id, mode, state)
       VALUES ($1, $2, $3, $4)
       RETURNING id`, [player1Id, player2Id, mode, state]);
            if (res.rows.length > 0) {
                return res.rows[0].id;
            }
        }
        catch (error) {
            console.error("Error creating game record in DB:", error);
        }
        return null;
    });
}
function finishGameInDb(dbGameId, state) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!dbGameId)
            return;
        try {
            yield db_1.default.query("UPDATE games SET state = $1, finished_at = NOW() WHERE id = $2", [state, dbGameId]);
        }
        catch (error) {
            console.error(`Error finishing game ${dbGameId} in DB:`, error);
        }
    });
}
function updateRatings(player1Username, player2Username, state) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            if (state === "player1_won") {
                if (player1Username && player1Username !== "Anonymous") {
                    yield db_1.default.query("UPDATE users SET rating = rating + 15 WHERE username = $1", [player1Username]);
                }
                if (player2Username && player2Username !== "Anonymous") {
                    yield db_1.default.query("UPDATE users SET rating = GREATEST(0, rating - 10) WHERE username = $1", [player2Username]);
                }
            }
            else if (state === "player2_won") {
                if (player2Username && player2Username !== "Anonymous") {
                    yield db_1.default.query("UPDATE users SET rating = rating + 15 WHERE username = $1", [player2Username]);
                }
                if (player1Username && player1Username !== "Anonymous") {
                    yield db_1.default.query("UPDATE users SET rating = GREATEST(0, rating - 10) WHERE username = $1", [player1Username]);
                }
            }
        }
        catch (error) {
            console.error("Error updating player ratings:", error);
        }
    });
}
