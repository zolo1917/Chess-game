"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Position = void 0;
class Position {
    constructor(row, column) {
        this.row = row;
        this.column = column;
    }
    getRow() {
        return this.row;
    }
    setRow(row) {
        this.row = row;
    }
    getColumn() {
        return this.column;
    }
    setColumn(column) {
        this.column = column;
    }
}
exports.Position = Position;
