// JSON (tilemap) and PNG export, structured for external game-engine import
// (e.g. Unity Tilemap / Godot TileMap loaders that consume a flat int array).

function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTilemapJSON(grid, meta) {
  const height = grid.length;
  const width = grid[0].length;
  const data = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.push(grid[y][x]);
  }

  const tilemap = {
    width,
    height,
    tileSize: 1,
    legend: { 0: 'floor', 1: 'wall' },
    layers: [{ name: 'ground', data }],
    algorithm: meta.type,
    params: meta.params,
    metrics: meta.metrics,
    rooms: meta.rooms || undefined,
    generatedAt: new Date().toISOString(),
  };

  downloadBlob(`map_${meta.type}_${Date.now()}.json`, JSON.stringify(tilemap, null, 2), 'application/json');
}

export function exportPNG(canvas, meta) {
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `map_${meta.type}_${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

export function exportExperimentCSV(rows, columns) {
  const header = columns.map((c) => c.label).join(',');
  const lines = rows.map((row) => columns.map((c) => c.value(row)).join(','));
  downloadBlob(`experiment_${Date.now()}.csv`, [header, ...lines].join('\n'), 'text/csv');
}
