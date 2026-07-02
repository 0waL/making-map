// Canvas rendering: map tiles per algorithm, and lightweight bar charts
// for experiment results (no external chart library / CDN dependency).

const PALETTE = {
  cellular: { floor: '#e8e4d8', wall: '#3a3a3a' },
  bsp: { floor: '#dce6f0', wall: '#1f2937' },
};

function elevationColor(h, tile) {
  if (tile === 1) {
    const t = Math.max(0, Math.min(1, h));
    return `rgb(${30 + t * 40},${80 + t * 60},${160 + t * 60})`;
  }
  if (h < 0.55) {
    const t = (h - 0.4) / 0.15;
    return `rgb(${120 - t * 60},${150 - t * 20},${70 - t * 20})`;
  }
  if (h < 0.75) {
    const t = (h - 0.55) / 0.2;
    return `rgb(${100 + t * 30},${90 + t * 20},${75 + t * 10})`;
  }
  return '#f0f0f5';
}

export function drawGrid(canvas, grid, opts = {}) {
  const { type = 'cellular', heightMap = null, cellSize = 8, showGrid = false } = opts;
  const height = grid.length;
  const width = grid[0].length;
  canvas.width = width * cellSize;
  canvas.height = height * cellSize;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let color;
      if (type === 'perlin' && heightMap) {
        color = elevationColor(heightMap[y][x], grid[y][x]);
      } else {
        const pal = PALETTE[type] || PALETTE.cellular;
        color = grid[y][x] === 0 ? pal.floor : pal.wall;
      }
      ctx.fillStyle = color;
      ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    }
  }

  if (showGrid && cellSize >= 4) {
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      ctx.moveTo(x * cellSize + 0.5, 0);
      ctx.lineTo(x * cellSize + 0.5, canvas.height);
    }
    for (let y = 0; y <= height; y++) {
      ctx.moveTo(0, y * cellSize + 0.5);
      ctx.lineTo(canvas.width, y * cellSize + 0.5);
    }
    ctx.stroke();
  }
}

export function drawBarChart(canvas, { labels, series }, opts = {}) {
  const { title = '', color = '#3b82f6', valueFormat = (v) => v.toFixed(3) } = opts;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const padding = { left: 46, right: 16, top: 28, bottom: 34 };
  const plotW = w - padding.left - padding.right;
  const plotH = h - padding.top - padding.bottom;
  const maxVal = Math.max(...series.map((s) => s.mean + s.std), 1e-6);
  const gap = plotW / labels.length;
  const barW = gap * 0.55;

  ctx.fillStyle = '#111827';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(title, padding.left, 18);

  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top);
  ctx.lineTo(padding.left, padding.top + plotH);
  ctx.lineTo(padding.left + plotW, padding.top + plotH);
  ctx.stroke();

  ctx.fillStyle = '#6b7280';
  ctx.font = '10px system-ui, sans-serif';
  for (let i = 0; i <= 4; i++) {
    const v = (maxVal * i) / 4;
    const y = padding.top + plotH - (v / maxVal) * plotH;
    ctx.fillText(v.toFixed(2), 4, y + 3);
    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + plotW, y);
    ctx.stroke();
  }

  series.forEach((s, i) => {
    const x = padding.left + i * gap + (gap - barW) / 2;
    const barH = (s.mean / maxVal) * plotH;
    const y = padding.top + plotH - barH;

    ctx.fillStyle = color;
    ctx.fillRect(x, y, barW, barH);

    const stdH = (s.std / maxVal) * plotH;
    ctx.strokeStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(x + barW / 2, Math.max(padding.top, y - stdH));
    ctx.lineTo(x + barW / 2, y + stdH);
    ctx.stroke();

    ctx.fillStyle = '#374151';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(labels[i]), x + barW / 2, padding.top + plotH + 16);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(valueFormat(s.mean), x + barW / 2, Math.max(padding.top - 2, y - stdH - 4));
  });
  ctx.textAlign = 'left';
}
