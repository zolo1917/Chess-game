"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Move = void 0;
class Move {
    constructor(piece, from, to, color) {
        this.piece = piece;
        this.from = from;
        this.to = to;
        this.color = color;
    }
}
exports.Move = Move;
