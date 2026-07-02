import { GENERATORS } from './algorithms.js';
import { computeAllMetrics } from './metrics.js';
import { drawGrid, drawBarChart } from './render.js';
import { exportTilemapJSON, exportPNG, exportExperimentCSV } from './export.js';
import { runExperiment } from './experiment.js';
import { createPlayer, createVisitedMask, revealAround, attachPlayerControls, drawPlayerOverlay } from './play.js';

// --- Parameter schema per algorithm -------------------------------------
const PARAM_SCHEMA = {
  cellular: [
    { key: 'fillProb', label: '초기 벽 확률 p', min: 0.1, max: 0.9, step: 0.01, default: 0.42 },
    { key: 'steps', label: '반복 횟수 (steps)', min: 0, max: 10, step: 1, default: 5 },
    { key: 'birthLimit', label: '벽 생성 임계 이웃 수', min: 1, max: 8, step: 1, default: 4 },
    { key: 'deathLimit', label: '벽 유지 임계 이웃 수', min: 1, max: 8, step: 1, default: 3 },
  ],
  perlin: [
    { key: 'octaves', label: '옥타브 수', min: 1, max: 6, step: 1, default: 4 },
    { key: 'persistence', label: '지속성 (persistence)', min: 0.1, max: 0.9, step: 0.05, default: 0.5 },
    { key: 'lacunarity', label: '결핍도 (lacunarity)', min: 1.5, max: 3, step: 0.1, default: 2 },
    { key: 'scale', label: '노이즈 스케일', min: 0.02, max: 0.2, step: 0.01, default: 0.08 },
    { key: 'waterLevel', label: '해수면 (waterLevel)', min: 0.1, max: 0.9, step: 0.05, default: 0.4 },
  ],
  bsp: [
    { key: 'minRoomSize', label: '최소 방 크기', min: 3, max: 15, step: 1, default: 6 },
    { key: 'maxDepth', label: '최대 분할 깊이', min: 2, max: 8, step: 1, default: 6 },
    { key: 'padding', label: '방 여백 (padding)', min: 0, max: 3, step: 1, default: 1 },
  ],
};

const PRIMARY_PARAM = { cellular: 'fillProb', perlin: 'octaves', bsp: 'minRoomSize' };
const DEFAULT_EXPERIMENT_VALUES = {
  cellular: '0.3,0.4,0.5,0.6',
  perlin: '1,2,3,4,5,6',
  bsp: '4,6,8,10',
};

const TYPE_LABEL = {
  cellular: '동굴 지형 (Cellular Automata)',
  perlin: '자연 지형 (Perlin Noise)',
  bsp: '던전 (BSP)',
};

// --- DOM references ------------------------------------------------------
const el = (id) => document.getElementById(id);
const algorithmSelect = el('algorithmSelect');
const widthInput = el('widthInput');
const heightInput = el('heightInput');
const paramContainer = el('paramContainer');
const cellSizeInput = el('cellSizeInput');
const showGridInput = el('showGridInput');
const regenerateBtn = el('regenerateBtn');
const randomSeedBtn = el('randomSeedBtn');
const seedDisplay = el('seedDisplay');
const exportJsonBtn = el('exportJsonBtn');
const exportPngBtn = el('exportPngBtn');
const playModeBtn = el('playModeBtn');
const canvasTitle = el('canvasTitle');
const mapCanvas = el('mapCanvas');

const experimentParamSelect = el('experimentParamSelect');
const experimentValuesInput = el('experimentValuesInput');
const experimentRepeatsInput = el('experimentRepeatsInput');
const runExperimentBtn = el('runExperimentBtn');
const exportCsvBtn = el('exportCsvBtn');
const experimentProgress = el('experimentProgress');
const experimentResults = el('experimentResults');
const experimentTable = el('experimentTable');

// --- Application state ----------------------------------------------------
const state = {
  algorithm: 'cellular',
  params: {},
  seed: Date.now() % 1e9,
  grid: null,
  heightMap: null,
  meta: null,
  metrics: null,
  playMode: false,
  player: null,
  visited: null,
  detachControls: null,
  lastExperiment: null,
};

function currentParamDefaults(algorithm) {
  const defaults = {};
  for (const p of PARAM_SCHEMA[algorithm]) defaults[p.key] = p.default;
  return defaults;
}

function buildParamControls(algorithm) {
  paramContainer.innerHTML = '';
  state.params = currentParamDefaults(algorithm);
  for (const p of PARAM_SCHEMA[algorithm]) {
    const row = document.createElement('div');
    row.className = 'param-row';

    const labelRow = document.createElement('div');
    labelRow.className = 'param-label';
    const labelText = document.createElement('span');
    labelText.textContent = p.label;
    const valueText = document.createElement('b');
    valueText.textContent = formatParamValue(p, p.default);
    labelRow.appendChild(labelText);
    labelRow.appendChild(valueText);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = p.min;
    slider.max = p.max;
    slider.step = p.step;
    slider.value = p.default;
    slider.addEventListener('input', () => {
      const value = Number(slider.value);
      state.params[p.key] = value;
      valueText.textContent = formatParamValue(p, value);
      regenerate();
    });

    row.appendChild(labelRow);
    row.appendChild(slider);
    paramContainer.appendChild(row);
  }
}

function formatParamValue(schema, value) {
  return Number.isInteger(schema.step) ? String(value) : Number(value).toFixed(2);
}

function buildExperimentParamOptions(algorithm) {
  experimentParamSelect.innerHTML = '';
  for (const p of PARAM_SCHEMA[algorithm]) {
    const opt = document.createElement('option');
    opt.value = p.key;
    opt.textContent = p.label;
    experimentParamSelect.appendChild(opt);
  }
  experimentParamSelect.value = PRIMARY_PARAM[algorithm];
  experimentValuesInput.value = DEFAULT_EXPERIMENT_VALUES[algorithm];
}

// --- Core generation / rendering ------------------------------------------
function regenerate() {
  const width = clampInt(widthInput.value, 20, 200);
  const height = clampInt(heightInput.value, 20, 150);
  widthInput.value = width;
  heightInput.value = height;

  const gen = GENERATORS[state.algorithm];
  const result = gen(width, height, { ...state.params, seed: state.seed });
  state.grid = result.grid;
  state.heightMap = result.heightMap || null;
  state.meta = result;
  state.metrics = computeAllMetrics(result.grid);

  seedDisplay.textContent = String(state.seed);
  canvasTitle.textContent = TYPE_LABEL[state.algorithm];

  renderCanvas();
  renderMetrics();

  if (state.playMode) {
    resetPlayState();
  }
}

function clampInt(v, min, max) {
  const n = Math.round(Number(v) || min);
  return Math.max(min, Math.min(max, n));
}

function renderCanvas() {
  drawGrid(mapCanvas, state.grid, {
    type: state.algorithm,
    heightMap: state.heightMap,
    cellSize: Number(cellSizeInput.value),
    showGrid: showGridInput.checked,
  });
  if (state.playMode && state.player) {
    drawPlayerOverlay(mapCanvas, state.player, Number(cellSizeInput.value), state.visited);
  }
}

function renderMetrics() {
  const m = state.metrics;
  el('metricOpenRatio').textContent = `${(m.openRatio * 100).toFixed(1)}%`;
  el('metricConnectivity').textContent =
    `${m.connectivity.componentCount}개 컴포넌트 / 최대 ${(m.connectivity.largestComponentRatio * 100).toFixed(1)}%`;
  el('metricFractal').textContent = Number.isNaN(m.fractalDimension.dimension)
    ? '계산 불가 (맵이 너무 작음)'
    : m.fractalDimension.dimension.toFixed(3);
  el('metricEntropy').textContent = `${m.entropy.toFixed(3)} bit`;
  el('metricBlockEntropy').textContent = `${m.blockEntropy.normalized.toFixed(3)} (패턴 ${m.blockEntropy.patternCount}종)`;
  el('metricDifficulty').textContent = estimateDifficulty(m);
}

function estimateDifficulty(m) {
  const fragmented = m.connectivity.componentCount > 3 || m.connectivity.largestComponentRatio < 0.6;
  const openLow = m.openRatio < 0.4;
  const complex = m.fractalDimension.dimension > 1.5;
  const unpredictable = m.entropy > 0.9;

  if (fragmented && openLow) return '미로형 고난이도 (연결성·개방률 낮음)';
  if (complex) return '탐색 난이도 상승 (프랙탈 차원 높음 → 복잡 지형)';
  if (unpredictable) return '고숙련자용 맵 (엔트로피 높음 → 예측 불가)';
  return '표준 난이도';
}

// --- Play mode --------------------------------------------------------
function resetPlayState() {
  state.player = createPlayer(state.grid);
  state.visited = createVisitedMask(state.grid);
  if (state.player) revealAround(state.visited, state.player.x, state.player.y);
  renderCanvas();
}

function togglePlayMode() {
  state.playMode = !state.playMode;
  playModeBtn.classList.toggle('active', state.playMode);
  playModeBtn.textContent = state.playMode ? '🎮 플레이 모드 종료' : '🎮 플레이 모드';

  if (state.playMode) {
    resetPlayState();
    state.detachControls = attachPlayerControls(
      () => state.grid,
      () => state.player,
      (pos) => {
        state.player = pos;
        revealAround(state.visited, pos.x, pos.y);
        renderCanvas();
      }
    );
  } else {
    if (state.detachControls) state.detachControls();
    state.detachControls = null;
    state.player = null;
    state.visited = null;
    renderCanvas();
  }
}

// --- Experiment panel ---------------------------------------------------
function parseValueList(text, algorithm, paramKey) {
  const schema = PARAM_SCHEMA[algorithm].find((p) => p.key === paramKey);
  const isInt = Number.isInteger(schema.step);
  return text
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length)
    .map((v) => (isInt ? parseInt(v, 10) : parseFloat(v)));
}

async function runExperimentHandler() {
  const algorithm = state.algorithm;
  const paramName = experimentParamSelect.value;
  const paramValues = parseValueList(experimentValuesInput.value, algorithm, paramName);
  const repeats = clampInt(experimentRepeatsInput.value, 10, 500);
  const width = clampInt(widthInput.value, 20, 200);
  const height = clampInt(heightInput.value, 20, 150);
  const baseParams = { ...currentParamDefaults(algorithm), ...state.params };

  if (!paramValues.length) return;

  runExperimentBtn.disabled = true;
  experimentProgress.style.display = 'block';
  experimentProgress.value = 0;
  experimentResults.style.display = 'none';

  const totalSteps = paramValues.length * repeats;
  let doneSteps = 0;

  const results = await runExperiment({
    algorithm,
    width,
    height,
    paramName,
    paramValues,
    baseParams,
    repeats,
    onProgress: ({ iteration }) => {
      doneSteps += 10;
      experimentProgress.value = Math.min(100, (doneSteps / totalSteps) * 100);
    },
  });

  experimentProgress.value = 100;

  state.lastExperiment = { algorithm, paramName, results, repeats };
  renderExperimentResults(algorithm, paramName, results);

  runExperimentBtn.disabled = false;
  experimentResults.style.display = 'block';
}

function renderExperimentResults(algorithm, paramName, results) {
  const schema = PARAM_SCHEMA[algorithm].find((p) => p.key === paramName);
  const rows = [
    ['값 (' + schema.label + ')', ...results.map((r) => r.value)],
    ['개방률 평균', ...results.map((r) => r.openRatio.mean.toFixed(3))],
    ['개방률 표준편차', ...results.map((r) => r.openRatio.std.toFixed(3))],
    ['연결 컴포넌트 수 평균', ...results.map((r) => r.componentCount.mean.toFixed(2))],
    ['최대 컴포넌트 비율 평균', ...results.map((r) => r.largestRatio.mean.toFixed(3))],
    ['프랙탈 차원 평균', ...results.map((r) => r.fractalDimension.mean.toFixed(3))],
    ['엔트로피 평균', ...results.map((r) => r.entropy.mean.toFixed(3))],
    ['구조적 엔트로피 평균', ...results.map((r) => r.blockEntropy.mean.toFixed(3))],
  ];

  experimentTable.innerHTML = '';
  for (const row of rows) {
    const tr = document.createElement('tr');
    row.forEach((cell, i) => {
      const cellEl = document.createElement(i === 0 ? 'th' : 'td');
      cellEl.textContent = cell;
      tr.appendChild(cellEl);
    });
    experimentTable.appendChild(tr);
  }

  const labels = results.map((r) => r.value);
  drawBarChart(el('chartOpenRatio'), { labels, series: results.map((r) => r.openRatio) }, { title: '개방률', color: '#3b82f6' });
  drawBarChart(
    el('chartConnectivity'),
    { labels, series: results.map((r) => r.componentCount) },
    { title: '연결 컴포넌트 수', color: '#ef4444', valueFormat: (v) => v.toFixed(1) }
  );
  drawBarChart(el('chartFractal'), { labels, series: results.map((r) => r.fractalDimension) }, { title: '프랙탈 차원 D', color: '#10b981' });
  drawBarChart(el('chartEntropy'), { labels, series: results.map((r) => r.entropy) }, { title: '정보 엔트로피 H', color: '#f59e0b' });
}

function exportExperimentToCSV() {
  if (!state.lastExperiment) return;
  const { results } = state.lastExperiment;
  exportExperimentCSV(results, [
    { label: 'value', value: (r) => r.value },
    { label: 'openRatio_mean', value: (r) => r.openRatio.mean },
    { label: 'openRatio_std', value: (r) => r.openRatio.std },
    { label: 'componentCount_mean', value: (r) => r.componentCount.mean },
    { label: 'largestRatio_mean', value: (r) => r.largestRatio.mean },
    { label: 'fractalDimension_mean', value: (r) => r.fractalDimension.mean },
    { label: 'entropy_mean', value: (r) => r.entropy.mean },
    { label: 'blockEntropy_mean', value: (r) => r.blockEntropy.mean },
  ]);
}

// --- Event wiring ---------------------------------------------------------
algorithmSelect.addEventListener('change', () => {
  state.algorithm = algorithmSelect.value;
  buildParamControls(state.algorithm);
  buildExperimentParamOptions(state.algorithm);
  regenerate();
});

widthInput.addEventListener('change', regenerate);
heightInput.addEventListener('change', regenerate);
cellSizeInput.addEventListener('input', renderCanvas);
showGridInput.addEventListener('change', renderCanvas);
regenerateBtn.addEventListener('click', regenerate);
randomSeedBtn.addEventListener('click', () => {
  state.seed = Math.floor(Math.random() * 1e9);
  regenerate();
});

exportJsonBtn.addEventListener('click', () => {
  exportTilemapJSON(state.grid, { type: state.algorithm, params: state.meta.params, metrics: state.metrics, rooms: state.meta.rooms });
});
exportPngBtn.addEventListener('click', () => {
  exportPNG(mapCanvas, { type: state.algorithm });
});

playModeBtn.addEventListener('click', togglePlayMode);

runExperimentBtn.addEventListener('click', runExperimentHandler);
exportCsvBtn.addEventListener('click', exportExperimentToCSV);

// --- Init -------------------------------------------------------------
buildParamControls(state.algorithm);
buildExperimentParamOptions(state.algorithm);
regenerate();
