// Mathematical analysis of generated maps: connectivity (graph theory),
// open ratio (probability), fractal dimension (box-counting), and
// information entropy of the tile distribution / local block patterns.

export function computeOpenRatio(grid) {
  let floor = 0;
  let total = 0;
  for (const row of grid) {
    for (const v of row) {
      total++;
      if (v === 0) floor++;
    }
  }
  return total ? floor / total : 0;
}

// Connected components of floor tiles under 4-connectivity (flood fill / union-find equivalent).
export function computeConnectivity(grid) {
  const height = grid.length;
  const width = grid[0].length;
  const visited = Array.from({ length: height }, () => new Uint8Array(width));
  const componentSizes = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y][x] !== 0 || visited[y][x]) continue;
      let size = 0;
      const stack = [[x, y]];
      visited[y][x] = 1;
      while (stack.length) {
        const [cx, cy] = stack.pop();
        size++;
        const neighbors = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (visited[ny][nx] || grid[ny][nx] !== 0) continue;
          visited[ny][nx] = 1;
          stack.push([nx, ny]);
        }
      }
      componentSizes.push(size);
    }
  }

  const totalFloor = componentSizes.reduce((a, b) => a + b, 0);
  const largest = componentSizes.length ? Math.max(...componentSizes) : 0;

  return {
    componentCount: componentSizes.length,
    largestComponentSize: largest,
    largestComponentRatio: totalFloor ? largest / totalFloor : 0,
    componentSizes,
  };
}

// Box-counting fractal dimension of the floor pattern:
// D = slope of log(N(s)) vs log(1/s), s = box side length, N(s) = boxes containing floor tiles.
export function computeFractalDimension(grid) {
  const height = grid.length;
  const width = grid[0].length;
  const maxSize = Math.floor(Math.min(width, height) / 2);
  const sizes = [];
  for (let s = 2; s <= maxSize; s *= 2) sizes.push(s);
  if (sizes.length < 2) return { dimension: NaN, points: [] };

  const points = [];
  for (const s of sizes) {
    let count = 0;
    for (let by = 0; by < height; by += s) {
      for (let bx = 0; bx < width; bx += s) {
        let has = false;
        for (let y = by; y < Math.min(by + s, height) && !has; y++) {
          for (let x = bx; x < Math.min(bx + s, width) && !has; x++) {
            if (grid[y][x] === 0) has = true;
          }
        }
        if (has) count++;
      }
    }
    points.push([Math.log(1 / s), Math.log(Math.max(count, 1))]);
  }

  const n = points.length;
  const sumX = points.reduce((a, p) => a + p[0], 0);
  const sumY = points.reduce((a, p) => a + p[1], 0);
  const sumXY = points.reduce((a, p) => a + p[0] * p[1], 0);
  const sumXX = points.reduce((a, p) => a + p[0] * p[0], 0);
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;

  return { dimension: slope, points };
}

// Global two-state Shannon entropy H = -sum(p_i * log2(p_i)) over {floor, wall}.
export function computeEntropy(grid) {
  const p = computeOpenRatio(grid);
  const q = 1 - p;
  const term = (x) => (x <= 0 ? 0 : -x * Math.log2(x));
  return term(p) + term(q);
}

// Structural entropy over NxN block patterns, normalized to [0, 1] by the
// maximum possible entropy log2(2^(blockSize^2)). Captures local complexity
// beyond the simple floor/wall ratio.
export function computeBlockEntropy(grid, blockSize = 2) {
  const height = grid.length;
  const width = grid[0].length;
  const counts = new Map();
  let total = 0;

  for (let y = 0; y + blockSize <= height; y++) {
    for (let x = 0; x + blockSize <= width; x++) {
      let key = 0;
      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          key = (key << 1) | (grid[y + dy][x + dx] === 0 ? 1 : 0);
        }
      }
      counts.set(key, (counts.get(key) || 0) + 1);
      total++;
    }
  }

  let h = 0;
  for (const c of counts.values()) {
    const p = c / total;
    h -= p * Math.log2(p);
  }
  const maxH = blockSize * blockSize;

  return { entropy: h, normalized: total ? h / maxH : 0, patternCount: counts.size };
}

export function computeAllMetrics(grid) {
  return {
    openRatio: computeOpenRatio(grid),
    connectivity: computeConnectivity(grid),
    fractalDimension: computeFractalDimension(grid),
    entropy: computeEntropy(grid),
    blockEntropy: computeBlockEntropy(grid, 2),
  };
}
