import type { ModelMetrics } from "./model";
import type { TriageInput, TriageLabel } from "./taxonomy";

export interface ModelRow {
  id: string;
  version: number;
  algorithm: string;
  labels: string[];
  feature_names: string[];
  weights: number[][];
  bias: number[];
  metrics: ModelMetrics;
  sample_count: number;
  is_active: boolean;
  trained_at: string;
}

export interface TriagePrediction {
  label: TriageLabel;
  probabilities: Record<TriageLabel, number>;
  confidence: number;
  drivers: { label: string; contribution: number }[];
  overridden: boolean;
  redFlags: string[];
  model: { version: number; trainedAt: string; sampleCount: number; accuracy: number; macroF1: number };
}

export interface TriageSession {
  configured: boolean;
  user: {
    id: string;
    email: string;
    displayName: string;
    role: string;
    accountType: string;
    emailVerified: boolean;
    canReview: boolean;
  } | null;
}

export interface CareHandoff {
  id: string;
  title: string;
  priority: string;
  route: string;
  status: string;
  facilityName: string | null;
  createdAt: string;
}

export interface ModelOverview {
  configured: boolean;
  active: {
    version: number;
    trainedAt: string;
    algorithm: string;
    sampleCount: number;
    featureCount: number;
    labelCount: number;
    metrics: ModelMetrics;
  } | null;
  counts: { total: number; seed: number; feedback: number; pendingFeedback: number };
  history: { version: number; trainedAt: string; sampleCount: number; accuracy: number; macroF1: number; isActive: boolean }[];
  recentFeedback: { label: TriageLabel; symptoms: string[]; severity: number; createdAt: string }[];
  retrainAfter: number;
}

export interface TriageRequestInput extends TriageInput {
  symptoms: string[];
}
