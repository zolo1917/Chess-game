"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Piece = void 0;
class Piece {
    constructor(name, color) {
        this.name = name;
        this.color = color;
    }
    getName() {
        this.name;
    }
    setName(name) {
        this.name = name;
    }
    getColor() {
        return this.color;
    }
    setColor(color) {
        this.color = color;
    }
}
exports.Piece = Piece;
