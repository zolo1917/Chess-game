export class Move {
  public piece: string;
  public from: string;
  public to: string;
  public color: string;
  constructor(piece: string, from: string, to: string, color: string) {
    this.piece = piece;
    this.from = from;
    this.to = to;
    this.color = color;
  }
}
