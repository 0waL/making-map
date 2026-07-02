// Minimal playable exploration demo: place the player on a random floor
// tile and let arrow/WASD keys move them, revealing a fog-of-war trail.
// Demonstrates how the same grid feeds a roguelike-style application.

export function createPlayer(grid) {
  const height = grid.length;
  const width = grid[0].length;
  const floors = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y][x] === 0) floors.push([x, y]);
    }
  }
  if (!floors.length) return null;
  const [x, y] = floors[Math.floor(Math.random() * floors.length)];
  return { x, y };
}

export function createVisitedMask(grid) {
  return Array.from({ length: grid.length }, () => new Uint8Array(grid[0].length));
}

export function revealAround(visited, x, y, radius = 3) {
  const height = visited.length;
  const width = visited[0].length;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (dx * dx + dy * dy <= radius * radius) visited[ny][nx] = 1;
    }
  }
}

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  W: [0, -1],
  S: [0, 1],
  A: [-1, 0],
  D: [1, 0],
};

export function attachPlayerControls(getGrid, getPlayer, onMove) {
  function handler(e) {
    const delta = MOVE_KEYS[e.key];
    if (!delta) return;
    const grid = getGrid();
    const player = getPlayer();
    if (!grid || !player) return;
    const x = player.x + delta[0];
    const y = player.y + delta[1];
    if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return;
    if (grid[y][x] !== 0) return;
    e.preventDefault();
    onMove({ x, y });
  }
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}

export function drawPlayerOverlay(canvas, player, cellSize, visited) {
  const ctx = canvas.getContext('2d');
  if (visited) {
    ctx.fillStyle = 'rgba(10,10,15,0.55)';
    for (let y = 0; y < visited.length; y++) {
      for (let x = 0; x < visited[0].length; x++) {
        if (!visited[y][x]) ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(player.x * cellSize + cellSize / 2, player.y * cellSize + cellSize / 2, cellSize * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1;
  ctx.stroke();
}
