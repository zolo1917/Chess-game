export class Position {
  private row: number;
  private column: string;
  constructor(row: number, column: string) {
    this.row = row;
    this.column = column;
  }
  getRow() {
    return this.row;
  }
  setRow(row: number) {
    this.row = row;
  }
  getColumn() {
    return this.column;
  }
  setColumn(column: string) {
    this.column = column;
  }
}
