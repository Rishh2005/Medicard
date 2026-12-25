import {
  FEATURE_NAMES,
  TRIAGE_LABELS,
  describeFeature,
  type TriageInput,
  type TriageLabel,
} from "./taxonomy";

export interface TrainingSample extends TriageInput {
  label: TriageLabel;
}

export interface ModelParams {
  labels: TriageLabel[];
  featureNames: string[];
  weights: number[][];
  bias: number[];
}

export interface LabelMetric {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ModelMetrics {
  accuracy: number;
  macroF1: number;
  logLoss: number;
  trainCount: number;
  validationCount: number;
  perLabel: Record<string, LabelMetric>;
  confusion: number[][];
}

export interface TrainResult {
  params: ModelParams;
  metrics: ModelMetrics;
}

export interface PredictionDriver {
  feature: string;
  label: string;
  contribution: number;
}

export interface ModelPrediction {
  label: TriageLabel;
  probabilities: Record<TriageLabel, number>;
  confidence: number;
  drivers: PredictionDriver[];
}

const MAX_AGE_SCALE = 100;
const MAX_DURATION_DAYS = 3650;
const EPOCHS = 700;
const LEARNING_RATE = 0.6;
const L2 = 0.0015;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function featurize(input: TriageInput): Record<string, number> {
  const features: Record<string, number> = {};
  for (const symptom of input.symptoms) features[`symptom:${symptom}`] = 1;
  features.age_years = clamp(input.ageYears, 0, MAX_AGE_SCALE) / MAX_AGE_SCALE;
  features.duration_days =
    Math.log1p(clamp(input.durationDays, 0, MAX_DURATION_DAYS)) / Math.log1p(MAX_DURATION_DAYS);
  features.severity = clamp(input.severity, 1, 10) / 10;
  return features;
}

export function vectorize(input: TriageInput, featureNames: string[]): number[] {
  const features = featurize(input);
  return featureNames.map((name) => features[name] ?? 0);
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((logit) => Math.exp(logit - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return exps.map((value) => value / total);
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function roundMatrix(matrix: number[][]): number[][] {
  return matrix.map((row) => row.map((value) => round(value, 5)));
}

/**
 * Stratified hold-out: every fifth sample of each class becomes validation data
 * (classes with fewer than five samples stay in training only).
 */
function stratifiedSplit(samples: TrainingSample[]): { train: TrainingSample[]; validation: TrainingSample[] } {
  const byLabel = new Map<TriageLabel, TrainingSample[]>();
  for (const sample of samples) {
    const bucket = byLabel.get(sample.label) || [];
    bucket.push(sample);
    byLabel.set(sample.label, bucket);
  }

  const train: TrainingSample[] = [];
  const validation: TrainingSample[] = [];
  for (const label of TRIAGE_LABELS) {
    const bucket = byLabel.get(label) || [];
    if (bucket.length < 5) {
      train.push(...bucket);
      continue;
    }
    bucket.forEach((sample, index) => {
      if (index % 5 === 0) validation.push(sample);
      else train.push(sample);
    });
  }
  return { train, validation };
}

function evaluate(params: ModelParams, samples: TrainingSample[], trainCount: number): ModelMetrics {
  const labelIndex = new Map(params.labels.map((label, index) => [label, index]));
  const confusion = params.labels.map(() => params.labels.map(() => 0));
  const counts: Record<string, { tp: number; fp: number; fn: number; support: number }> = {};
  for (const label of params.labels) counts[label] = { tp: 0, fp: 0, fn: 0, support: 0 };

  let correct = 0;
  let logLoss = 0;

  for (const sample of samples) {
    const vector = vectorize(sample, params.featureNames);
    const probabilities = softmax(
      params.labels.map((_, labelIdx) => {
        const row = params.weights[labelIdx] || [];
        let logit = params.bias[labelIdx] || 0;
        for (let i = 0; i < vector.length; i += 1) logit += (row[i] || 0) * vector[i];
        return logit;
      }),
    );

    let bestIdx = 0;
    for (let i = 1; i < probabilities.length; i += 1) {
      if (probabilities[i] > probabilities[bestIdx]) bestIdx = i;
    }
    const truthIdx = labelIndex.get(sample.label) ?? 0;
    confusion[truthIdx][bestIdx] += 1;
    if (bestIdx === truthIdx) correct += 1;

    logLoss -= Math.log(Math.max(probabilities[truthIdx], 1e-9));

    for (let idx = 0; idx < params.labels.length; idx += 1) {
      const label = params.labels[idx];
      if (idx === truthIdx) {
        counts[label].support += 1;
        if (idx === bestIdx) counts[label].tp += 1;
        else counts[label].fn += 1;
      } else if (idx === bestIdx) {
        counts[label].fp += 1;
      }
    }
  }

  const perLabel: Record<string, LabelMetric> = {};
  let macroF1 = 0;
  for (const label of params.labels) {
    const { tp, fp, fn, support } = counts[label];
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    macroF1 += f1;
    perLabel[label] = {
      precision: round(precision, 3),
      recall: round(recall, 3),
      f1: round(f1, 3),
      support,
    };
  }
  macroF1 = params.labels.length === 0 ? 0 : macroF1 / params.labels.length;

  const total = samples.length || 1;
  return {
    accuracy: round(correct / total, 3),
    macroF1: round(macroF1, 3),
    logLoss: round(logLoss / total, 3),
    trainCount,
    validationCount: samples.length,
    perLabel,
    confusion,
  };
}

/** Fits an L2-regularised multinomial logistic regression on the training rows. */
export function trainSoftmax(samples: TrainingSample[], featureNames: string[] = FEATURE_NAMES): TrainResult {
  if (samples.length < 8) {
    throw new Error("Not enough training samples to fit the triage model.");
  }

  const { train, validation } = stratifiedSplit(samples);
  const labels = [...TRIAGE_LABELS];
  const featureCount = featureNames.length;
  const weights: number[][] = labels.map(() => new Array<number>(featureCount).fill(0));
  const bias: number[] = labels.map(() => 0);

  const vectors = train.map((sample) => vectorize(sample, featureNames));
  const targets = train.map((sample) => labels.indexOf(sample.label));

  for (let epoch = 0; epoch < EPOCHS; epoch += 1) {
    const gradW: number[][] = labels.map(() => new Array<number>(featureCount).fill(0));
    const gradB: number[] = labels.map(() => 0);

    for (let n = 0; n < vectors.length; n += 1) {
      const vector = vectors[n];
      const probabilities = softmax(
        labels.map((_, labelIdx) => {
          const row = weights[labelIdx];
          let logit = bias[labelIdx];
          for (let i = 0; i < featureCount; i += 1) logit += row[i] * vector[i];
          return logit;
        }),
      );
      for (let labelIdx = 0; labelIdx < labels.length; labelIdx += 1) {
        const error = probabilities[labelIdx] - (labelIdx === targets[n] ? 1 : 0);
        gradB[labelIdx] += error;
        const row = gradW[labelIdx];
        for (let i = 0; i < featureCount; i += 1) row[i] += error * vector[i];
      }
    }

    for (let labelIdx = 0; labelIdx < labels.length; labelIdx += 1) {
      const row = weights[labelIdx];
      const rowGrad = gradW[labelIdx];
      for (let i = 0; i < featureCount; i += 1) {
        row[i] -= LEARNING_RATE * (rowGrad[i] / vectors.length + L2 * row[i]);
      }
      bias[labelIdx] -= LEARNING_RATE * (gradB[labelIdx] / vectors.length);
    }
  }

  const params: ModelParams = {
    labels,
    featureNames,
    weights: roundMatrix(weights),
    bias: bias.map((value) => round(value, 5)),
  };

  const evaluationSet = validation.length > 0 ? validation : train;
  const metrics = evaluate(params, evaluationSet, train.length);

  return { params, metrics };
}

export function predictWithModel(params: ModelParams, input: TriageInput): ModelPrediction {
  const vector = vectorize(input, params.featureNames);
  const probabilitiesArray = softmax(
    params.labels.map((_, labelIdx) => {
      const row = params.weights[labelIdx] || [];
      let logit = params.bias[labelIdx] || 0;
      for (let i = 0; i < vector.length; i += 1) logit += (row[i] || 0) * vector[i];
      return logit;
    }),
  );

  let bestIdx = 0;
  for (let i = 1; i < probabilitiesArray.length; i += 1) {
    if (probabilitiesArray[i] > probabilitiesArray[bestIdx]) bestIdx = i;
  }

  const probabilities = {} as Record<TriageLabel, number>;
  params.labels.forEach((label, idx) => {
    probabilities[label] = round(probabilitiesArray[idx], 4);
  });

  const winnerRow = params.weights[bestIdx] || [];
  const drivers: PredictionDriver[] = [];
  for (let i = 0; i < vector.length; i += 1) {
    const contribution = (winnerRow[i] || 0) * vector[i];
    if (contribution > 0.05) {
      drivers.push({
        feature: params.featureNames[i],
        label: describeFeature(params.featureNames[i]),
        contribution: round(contribution, 3),
      });
    }
  }
  drivers.sort((a, b) => b.contribution - a.contribution);

  return {
    label: params.labels[bestIdx],
    probabilities,
    confidence: round(probabilitiesArray[bestIdx], 4),
    drivers: drivers.slice(0, 4),
  };
}
