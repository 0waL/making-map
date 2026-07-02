// Three procedural map generators: Cellular Automata caves, Perlin-noise terrain, BSP dungeons.
// Grids are row-major arrays (grid[y][x]) of 0 = floor (walkable) / 1 = wall (blocked).

import { mulberry32, PerlinNoise2D } from './noise.js';

export const FLOOR = 0;
export const WALL = 1;

function makeGrid(width, height, fill) {
  const grid = new Array(height);
  for (let y = 0; y < height; y++) grid[y] = new Uint8Array(width).fill(fill);
  return grid;
}

function makeFloatGrid(width, height) {
  const grid = new Array(height);
  for (let y = 0; y < height; y++) grid[y] = new Float32Array(width);
  return grid;
}

// --- Cellular Automata ------------------------------------------------
// Classic cave-generation rule (asymmetric birth/death, Moore neighborhood):
// a wall cell survives if it has >= deathLimit wall neighbors, a floor cell
// is born into a wall if it has > birthLimit wall neighbors. Asymmetry
// prevents the automaton from collapsing to all-wall/all-floor, unlike a
// single-threshold majority filter. The initial wall probability p is the
// percolation control parameter.
export function generateCellularAutomata(width, height, opts = {}) {
  const { fillProb = 0.45, steps = 5, birthLimit = 4, deathLimit = 3, seed = Date.now() } = opts;
  const rand = mulberry32(seed);
  let grid = makeGrid(width, height, WALL);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        grid[y][x] = WALL;
      } else {
        grid[y][x] = rand() < fillProb ? WALL : FLOOR;
      }
    }
  }

  const countWallNeighbors = (g, x, y) => {
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          count++;
        } else if (g[ny][nx] === WALL) {
          count++;
        }
      }
    }
    return count;
  };

  for (let s = 0; s < steps; s++) {
    const next = makeGrid(width, height, WALL);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          next[y][x] = WALL;
          continue;
        }
        const walls = countWallNeighbors(grid, x, y);
        if (grid[y][x] === WALL) {
          next[y][x] = walls >= deathLimit ? WALL : FLOOR;
        } else {
          next[y][x] = walls > birthLimit ? WALL : FLOOR;
        }
      }
    }
    grid = next;
  }

  return { grid, type: 'cellular', params: { fillProb, steps, birthLimit, deathLimit, seed } };
}

// --- Perlin Noise terrain ----------------------------------------------
// f(x,y) = sum_i amplitude_i * noise(freq_i*x, freq_i*y), thresholded at
// waterLevel to derive a walkable/blocked grid for topological metrics.
export function generatePerlinTerrain(width, height, opts = {}) {
  const {
    octaves = 4,
    persistence = 0.5,
    lacunarity = 2,
    scale = 0.08,
    waterLevel = 0.4,
    seed = Date.now(),
  } = opts;

  const perlin = new PerlinNoise2D(seed);
  const heightMap = makeFloatGrid(width, height);
  let min = Infinity;
  let max = -Infinity;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = perlin.fbm(x, y, { octaves, persistence, lacunarity, scale });
      heightMap[y][x] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }

  const grid = makeGrid(width, height, FLOOR);
  const range = max - min || 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const norm = (heightMap[y][x] - min) / range;
      heightMap[y][x] = norm;
      grid[y][x] = norm < waterLevel ? WALL : FLOOR;
    }
  }

  return { grid, heightMap, type: 'perlin', params: { octaves, persistence, lacunarity, scale, waterLevel, seed } };
}

// --- Binary Space Partitioning dungeon ----------------------------------
class BSPNode {
  constructor(x, y, w, h) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.left = null;
    this.right = null;
    this.room = null;
  }
  isLeaf() {
    return !this.left && !this.right;
  }
}

export function generateBSP(width, height, opts = {}) {
  const { minRoomSize = 6, maxDepth = 6, padding = 1, seed = Date.now() } = opts;
  const rand = mulberry32(seed);
  const root = new BSPNode(1, 1, width - 2, height - 2);
  const minSplit = minRoomSize + padding * 2 + 1;

  function split(node, depth) {
    if (depth >= maxDepth) return;
    if (node.w < minSplit * 2 && node.h < minSplit * 2) return;

    const splitHoriz = node.w < node.h ? true : node.h < node.w ? false : rand() < 0.5;
    if (splitHoriz) {
      if (node.h < minSplit * 2) return;
      const cut = Math.floor(node.h * (0.3 + rand() * 0.4));
      node.left = new BSPNode(node.x, node.y, node.w, cut);
      node.right = new BSPNode(node.x, node.y + cut, node.w, node.h - cut);
    } else {
      if (node.w < minSplit * 2) return;
      const cut = Math.floor(node.w * (0.3 + rand() * 0.4));
      node.left = new BSPNode(node.x, node.y, cut, node.h);
      node.right = new BSPNode(node.x + cut, node.y, node.w - cut, node.h);
    }
    split(node.left, depth + 1);
    split(node.right, depth + 1);
  }
  split(root, 0);

  const rooms = [];
  function createRooms(node) {
    if (node.isLeaf()) {
      const maxW = node.w - padding * 2;
      const maxH = node.h - padding * 2;
      if (maxW < minRoomSize || maxH < minRoomSize) return null;
      const rw = minRoomSize + Math.floor(rand() * Math.max(1, maxW - minRoomSize + 1));
      const rh = minRoomSize + Math.floor(rand() * Math.max(1, maxH - minRoomSize + 1));
      const rx = node.x + padding + Math.floor(rand() * Math.max(1, node.w - padding * 2 - rw + 1));
      const ry = node.y + padding + Math.floor(rand() * Math.max(1, node.h - padding * 2 - rh + 1));
      node.room = { x: rx, y: ry, w: rw, h: rh };
      rooms.push(node.room);
      return node.room;
    }
    const leftRoom = node.left ? createRooms(node.left) : null;
    const rightRoom = node.right ? createRooms(node.right) : null;
    node.room = leftRoom || rightRoom;
    return node.room;
  }
  createRooms(root);

  const grid = makeGrid(width, height, WALL);
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (x > 0 && y > 0 && x < width - 1 && y < height - 1) grid[y][x] = FLOOR;
      }
    }
  }

  function carveCorridor(p1, p2) {
    let [x, y] = p1;
    const [tx, ty] = p2;
    const horizFirst = rand() < 0.5;
    if (horizFirst) {
      while (x !== tx) {
        grid[y][x] = FLOOR;
        x += x < tx ? 1 : -1;
      }
      while (y !== ty) {
        grid[y][x] = FLOOR;
        y += y < ty ? 1 : -1;
      }
    } else {
      while (y !== ty) {
        grid[y][x] = FLOOR;
        y += y < ty ? 1 : -1;
      }
      while (x !== tx) {
        grid[y][x] = FLOOR;
        x += x < tx ? 1 : -1;
      }
    }
    grid[ty][tx] = FLOOR;
  }

  function connect(node) {
    if (!node || node.isLeaf()) return;
    connect(node.left);
    connect(node.right);
    const r1 = node.left && node.left.room;
    const r2 = node.right && node.right.room;
    if (r1 && r2) {
      const c1 = [Math.floor(r1.x + r1.w / 2), Math.floor(r1.y + r1.h / 2)];
      const c2 = [Math.floor(r2.x + r2.w / 2), Math.floor(r2.y + r2.h / 2)];
      carveCorridor(c1, c2);
    }
  }
  connect(root);

  return { grid, rooms, type: 'bsp', params: { minRoomSize, maxDepth, padding, seed } };
}

export const GENERATORS = {
  cellular: generateCellularAutomata,
  perlin: generatePerlinTerrain,
  bsp: generateBSP,
};
