// Batch experiment runner: regenerate a map N times per parameter value and
// aggregate mean/variance of the four mathematical metrics.

import { GENERATORS } from './algorithms.js';
import { computeAllMetrics } from './metrics.js';

function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr, m) {
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
}

function summarize(arr) {
  const m = mean(arr);
  return { mean: m, std: std(arr, m), values: arr };
}

export async function runExperiment({
  algorithm,
  width,
  height,
  paramName,
  paramValues,
  baseParams,
  repeats = 100,
  onProgress,
}) {
  const gen = GENERATORS[algorithm];
  const results = [];

  for (const value of paramValues) {
    const collected = {
      openRatio: [],
      componentCount: [],
      largestRatio: [],
      fractalDimension: [],
      entropy: [],
      blockEntropy: [],
    };

    for (let i = 0; i < repeats; i++) {
      const params = { ...baseParams, [paramName]: value, seed: Math.floor(Math.random() * 1e9) };
      const { grid } = gen(width, height, params);
      const m = computeAllMetrics(grid);

      collected.openRatio.push(m.openRatio);
      collected.componentCount.push(m.connectivity.componentCount);
      collected.largestRatio.push(m.connectivity.largestComponentRatio);
      collected.fractalDimension.push(Number.isNaN(m.fractalDimension.dimension) ? 0 : m.fractalDimension.dimension);
      collected.entropy.push(m.entropy);
      collected.blockEntropy.push(m.blockEntropy.normalized);

      if (onProgress && i % 10 === 0) {
        onProgress({ paramValue: value, iteration: i, repeats });
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    results.push({
      value,
      openRatio: summarize(collected.openRatio),
      componentCount: summarize(collected.componentCount),
      largestRatio: summarize(collected.largestRatio),
      fractalDimension: summarize(collected.fractalDimension),
      entropy: summarize(collected.entropy),
      blockEntropy: summarize(collected.blockEntropy),
    });
  }

  return results;
}
