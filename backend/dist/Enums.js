"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChessPieces = exports.GameStatus = void 0;
var GameStatus;
(function (GameStatus) {
    GameStatus[GameStatus["PENDING"] = 0] = "PENDING";
    GameStatus[GameStatus["ACTIVE"] = 1] = "ACTIVE";
    GameStatus[GameStatus["COMPLETED"] = 2] = "COMPLETED";
    GameStatus[GameStatus["ABANDONED"] = 3] = "ABANDONED";
})(GameStatus || (exports.GameStatus = GameStatus = {}));
var ChessPieces;
(function (ChessPieces) {
    ChessPieces["KING"] = "KING";
    ChessPieces["QUEEN"] = "QUEEN";
    ChessPieces["ROOK"] = "ROOK";
    ChessPieces["BISHOP"] = "BISHOP";
    ChessPieces["KNIGHT"] = "KNIGHT";
    ChessPieces["PAWN"] = "PAWN";
})(ChessPieces || (exports.ChessPieces = ChessPieces = {}));
