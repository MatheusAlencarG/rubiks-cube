declare module 'cubejs/lib/cube' {
  export default class Cube {
    constructor();
    static fromString(facelets: string): Cube;
    asString(): string;
    move(moves: string): Cube;
    isSolved(): boolean;
    static initSolver(): void;
    solve(): string;
  }
}

declare module 'cubejs' {
  import Cube from 'cubejs/lib/cube';
  export default Cube;
}
