/* The floor plan. One cell is one square meter; x runs along the front, z from the back wall (0) to the stations.

   docks    a place for every robot, along the back wall and both sides, with a charger
   slots    places for shelves, in blocks two wide and five long
   aisles   one cell wide, between the blocks, from the back lanes to the front lanes
   lanes    two cells wide, across the whole floor
   stations three places for a shelf in front of each person */
export const W = 33, D = 19, CELLS = W * D;
export const FLOOR = 1, SLOT = 2, DOCK = 3, STATION = 4;
export const cell = (x: number, z: number) => z * W + x;
export const xOf = (c: number) => c % W, zOf = (c: number) => (c / W) | 0;

const LANES = [1, 2, 8, 9, 15, 16, 17];
export const STATIONS = 5, PLACES = 3;
export const stationX = (s: number) => 4 + 6 * s;
/* the aisles a person can walk into: the front of each one lies between two stations */
export const AISLES = [7, 13, 19, 25], AISLE_FROM = 3, AISLE_TO = 14, CROSSING = [15, 16, 17];

export const KIND = new Uint8Array(CELLS);
export const SLOTS: number[] = [], DOCKS: number[] = [], PLACE_CELLS: number[] = [];
for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
  const c = cell(x, z), inner = x > 0 && x < W - 1;
  if (inner && LANES.includes(z)) KIND[c] = FLOOR;
  else if (z === 0 && inner) KIND[c] = DOCK;
  else if (z > 2 && z < 15 && z !== 8 && z !== 9) KIND[c] = !inner ? DOCK : (x - 1) % 3 ? SLOT : FLOOR;
}
for (let s = 0; s < STATIONS; s++) for (let p = 0; p < PLACES; p++) { const c = cell(stationX(s) - 1 + p, D - 1); KIND[c] = STATION; PLACE_CELLS.push(c); }
for (let c = 0; c < CELLS; c++) { if (KIND[c] === SLOT) SLOTS.push(c); if (KIND[c] === DOCK) DOCKS.push(c); }
/* robots come out of the docks nearest to the middle first */
DOCKS.sort((a, b) => Math.abs(xOf(a) - 16) + zOf(a) * .4 - Math.abs(xOf(b) - 16) - zOf(b) * .4 || a - b);

export const aisleCells = (i: number) => Array.from({ length: AISLE_TO - AISLE_FROM + 1 }, (_, k) => cell(AISLES[i]!, AISLE_FROM + k));
export const crossingCells = (i: number) => CROSSING.map(z => cell(AISLES[i]!, z));
/* three zones of the storage area, from left to right */
export const ZONES = ['west', 'middle', 'east'] as const;
export type Zone = typeof ZONES[number];
export const zoneOf = (c: number): Zone => ZONES[Math.min(2, Math.floor((xOf(c) - 1) / 10.4))]!;
/* every shelf place has a name: the column letter pair and the row */
export const slotName = (c: number) => { const x = xOf(c) - 1, col = Math.floor(x / 3) * 2 + (x % 3) - 1; return `${String.fromCharCode(65 + col)}${zOf(c) < 8 ? zOf(c) - 2 : zOf(c) - 4}`; };
