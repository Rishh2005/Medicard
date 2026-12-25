import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { getSupabaseUser } from "@/lib/supabase/server";
import {
  predictWithModel,
  trainSoftmax,
  type ModelMetrics,
  type ModelParams,
  type TrainingSample,
} from "./model";
import { buildSeedSamples } from "./seed";
import {
  FEATURE_NAMES,
  LABEL_META,
  LABEL_RANK,
  PRIORITY_BY_LABEL,
  RED_FLAG_IDS,
  TRIAGE_LABELS,
  SYMPTOM_BY_ID,
  isTriageLabel,
  type TriageInput,
  type TriageLabel,
} from "./taxonomy";

export const RETRAIN_FEEDBACK_THRESHOLD = 5;
export const FEEDBACK_ROLES = ["clinician", "coordinator", "admin"];
const FEEDBACK_RATE_LIMIT = 15;
const FEEDBACK_RATE_WINDOW_MINUTES = 15;

import type {
  CareHandoff,
  ModelOverview,
  ModelRow,
  TriagePrediction,
  TriageSession,
} from "./types";

export type { CareHandoff, ModelOverview, ModelRow, TriagePrediction, TriageSession } from "./types";

export class TriageError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "TriageError";
    this.status = status;
  }
}

interface SampleRow {
  symptoms: string[];
  age_years: number;
  duration_days: number;
  severity: number;
  label: string;
}

function admin(): SupabaseClient {
  try {
    return createSupabaseAdminClient();
  } catch (error) {
    throw new TriageError(error instanceof Error ? error.message : "Supabase is not configured.", 503);
  }
}

function rowToSample(row: SampleRow): TrainingSample | null {
  if (!isTriageLabel(row.label)) return null;
  const symptoms = Array.isArray(row.symptoms) ? row.symptoms.filter((id) => Boolean(SYMPTOM_BY_ID[id])) : [];
  if (symptoms.length === 0) return null;
  return {
    symptoms,
    ageYears: Number(row.age_years) || 0,
    durationDays: Number(row.duration_days) || 0,
    severity: Number(row.severity) || 1,
    label: row.label,
  };
}

async function loadSamples(supabase: SupabaseClient): Promise<TrainingSample[]> {
  const { data, error } = await supabase
    .from("triage_training_samples")
    .select("symptoms, age_years, duration_days, severity, label")
    .order("created_at", { ascending: true })
    .limit(5000);
  if (error) throw new TriageError(`Could not read training samples: ${error.message}`, 502);
  const samples: TrainingSample[] = [];
  for (const row of (data || []) as SampleRow[]) {
    const sample = rowToSample(row);
    if (sample) samples.push(sample);
  }
  return samples;
}

function sampleFingerprint(sample: TrainingSample): string {
  return [sample.symptoms.join("+"), sample.ageYears, sample.durationDays, sample.severity, sample.label].join("|");
}

let seedInFlight: Promise<void> | null = null;

async function ensureSeedSamples(supabase: SupabaseClient): Promise<void> {
  if (!seedInFlight) {
    seedInFlight = insertMissingSeedSamples(supabase).finally(() => {
      seedInFlight = null;
    });
  }
  return seedInFlight;
}

async function insertMissingSeedSamples(supabase: SupabaseClient): Promise<void> {
  const { data: existingRows, error } = await supabase
    .from("triage_training_samples")
    .select("symptoms, age_years, duration_days, severity, label")
    .eq("source", "seed")
    .limit(5000);
  if (error) throw new TriageError(`Could not inspect seed samples: ${error.message}`, 502);

  const existing = new Set<string>();
  for (const row of (existingRows || []) as SampleRow[]) {
    const sample = rowToSample(row);
    if (sample) existing.add(sampleFingerprint(sample));
  }

  const rows = buildSeedSamples()
    .filter((sample) => !existing.has(sampleFingerprint(sample)))
    .map((sample) => ({
      symptoms: sample.symptoms,
      age_years: sample.ageYears,
      duration_days: sample.durationDays,
      severity: sample.severity,
      label: sample.label,
      source: "seed",
    }));
  if (rows.length === 0) return;

  for (let offset = 0; offset < rows.length; offset += 100) {
    const chunk = rows.slice(offset, offset + 100);
    const { error: insertError } = await supabase.from("triage_training_samples").insert(chunk);
    if (insertError) throw new TriageError(`Could not seed training samples: ${insertError.message}`, 502);
  }
}

let trainingInFlight: Promise<ModelRow> | null = null;

/** Fits a fresh model and makes it the only active version. Single-flight per instance. */
export async function trainAndActivateModel(reason: string): Promise<ModelRow> {
  if (!trainingInFlight) {
    trainingInFlight = fitAndStoreModel(reason).finally(() => {
      trainingInFlight = null;
    });
  }
  return trainingInFlight;
}

async function fitAndStoreModel(reason: string): Promise<ModelRow> {
  const supabase = admin();
  const samples = await loadSamples(supabase);
  if (samples.length < 8) {
    throw new TriageError("Not enough training samples to fit the triage model.", 409);
  }
  const { params, metrics } = trainSoftmax(samples, FEATURE_NAMES);

  let modelRow: ModelRow | null = null;
  let lastError: string | null = null;

  // Version numbers are allocated after reading the current max, so another
  // instance can win the same number; retry with the next free version.
  for (let attempt = 0; attempt < 4 && !modelRow; attempt += 1) {
    const { data: latest, error: latestError } = await supabase
      .from("triage_models")
      .select("version")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw new TriageError(`Could not read model version: ${latestError.message}`, 502);
    const version = ((latest?.version as number) || 0) + 1;

    const { data: inserted, error: insertError } = await supabase
      .from("triage_models")
      .insert({
        version,
        algorithm: "softmax_regression",
        labels: params.labels,
        feature_names: params.featureNames,
        weights: params.weights,
        bias: params.bias,
        metrics,
        sample_count: samples.length,
        is_active: true,
      })
      .select("*")
      .single();

    if (!insertError && inserted) {
      modelRow = inserted as ModelRow;
      break;
    }
    lastError = insertError?.message || "unknown error";
    if ((insertError as { code?: string } | null)?.code !== "23505") break;
  }

  if (!modelRow) {
    throw new TriageError(`Could not store the trained model: ${lastError}`, 502);
  }

  const { error: deactivateError } = await supabase
    .from("triage_models")
    .update({ is_active: false })
    .neq("id", modelRow.id)
    .eq("is_active", true);
  if (deactivateError) {
    throw new TriageError(`Could not retire the previous model: ${deactivateError.message}`, 502);
  }

  activeModelCache = { row: modelRow, expiresAt: Date.now() + ACTIVE_MODEL_TTL_MS };

  await supabase.from("audit_logs").insert({
    action: "triage.model_trained",
    entity: `triage_models:${modelRow.version}`,
    metadata: {
      version: modelRow.version,
      reason,
      sampleCount: samples.length,
      accuracy: metrics.accuracy,
      macroF1: metrics.macroF1,
    },
  });

  return modelRow;
}

let activeModelCache: { row: ModelRow; expiresAt: number } | null = null;
const ACTIVE_MODEL_TTL_MS = 30_000;

async function getActiveModelRow(): Promise<ModelRow> {
  if (activeModelCache && activeModelCache.expiresAt > Date.now()) return activeModelCache.row;

  const supabase = admin();
  const { data, error } = await supabase
    .from("triage_models")
    .select("*")
    .eq("is_active", true)
    .order("trained_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new TriageError(`Could not load the active triage model: ${error.message}`, 502);
  if (data) {
    const row = data as ModelRow;
    activeModelCache = { row, expiresAt: Date.now() + ACTIVE_MODEL_TTL_MS };
    return row;
  }

  await ensureSeedSamples(supabase);
  return trainAndActivateModel("bootstrap");
}

function toParams(model: ModelRow): ModelParams {
  const labels = (model.labels || []).filter(isTriageLabel);
  return {
    labels: labels.length ? labels : [...TRIAGE_LABELS],
    featureNames: Array.isArray(model.feature_names) && model.feature_names.length ? model.feature_names : FEATURE_NAMES,
    weights: model.weights || [],
    bias: model.bias || [],
  };
}

export async function predictTriage(input: TriageInput): Promise<TriagePrediction> {
  const model = await getActiveModelRow();
  const prediction = predictWithModel(toParams(model), input);

  const redFlags = input.symptoms.filter((id) => RED_FLAG_IDS.includes(id));
  const overridden = redFlags.length > 0 && LABEL_RANK[prediction.label] < LABEL_RANK.emergency;

  return {
    label: overridden ? "emergency" : prediction.label,
    probabilities: prediction.probabilities,
    // When a safety rule overrides the model, report the emergency probability
    // and drop the model's feature drivers, which belonged to another class.
    confidence: overridden ? prediction.probabilities.emergency : prediction.confidence,
    drivers: overridden
      ? []
      : prediction.drivers.map((driver) => ({ label: driver.label, contribution: driver.contribution })),
    overridden,
    redFlags,
    model: {
      version: model.version,
      trainedAt: model.trained_at,
      sampleCount: model.sample_count,
      accuracy: model.metrics?.accuracy ?? 0,
      macroF1: model.metrics?.macroF1 ?? 0,
    },
  };
}

async function countSamples(
  supabase: SupabaseClient,
  filters: { source?: string; createdAfter?: string } = {},
): Promise<number> {
  let query = supabase.from("triage_training_samples").select("id", { count: "exact", head: true });
  if (filters.source) query = query.eq("source", filters.source);
  if (filters.createdAfter) query = query.gt("created_at", filters.createdAfter);
  const { count, error } = await query;
  if (error) throw new TriageError(`Could not count training samples: ${error.message}`, 502);
  return count || 0;
}

export async function getModelOverview(): Promise<ModelOverview> {
  const supabase = admin();
  const model = await getActiveModelRow();

  const totalCount = await countSamples(supabase);
  const seedCount = await countSamples(supabase, { source: "seed" });
  const feedbackCount = await countSamples(supabase, { source: "feedback" });
  const pendingFeedback = await countSamples(supabase, {
    source: "feedback",
    createdAfter: model.trained_at,
  });

  const { data: historyRows } = await supabase
    .from("triage_models")
    .select("version, trained_at, sample_count, metrics, is_active")
    .order("version", { ascending: false })
    .limit(8);

  const { data: feedbackRows } = await supabase
    .from("triage_training_samples")
    .select("label, symptoms, severity, created_at")
    .eq("source", "feedback")
    .order("created_at", { ascending: false })
    .limit(5);

  return {
    configured: true,
    active: {
      version: model.version,
      trainedAt: model.trained_at,
      algorithm: model.algorithm,
      sampleCount: model.sample_count,
      featureCount: (model.feature_names || []).length,
      labelCount: (model.labels || []).length,
      metrics: model.metrics,
    },
    counts: {
      total: totalCount || model.sample_count,
      seed: seedCount,
      feedback: feedbackCount,
      pendingFeedback,
    },
    history: ((historyRows || []) as Array<{
      version: number;
      trained_at: string;
      sample_count: number;
      metrics: ModelMetrics;
      is_active: boolean;
    }>).map((row) => ({
      version: row.version,
      trainedAt: row.trained_at,
      sampleCount: row.sample_count,
      accuracy: row.metrics?.accuracy ?? 0,
      macroF1: row.metrics?.macroF1 ?? 0,
      isActive: row.is_active,
    })),
    recentFeedback: ((feedbackRows || []) as Array<{
      label: string;
      symptoms: string[];
      severity: number;
      created_at: string;
    }>)
      .filter((row) => isTriageLabel(row.label))
      .map((row) => ({
        label: row.label as TriageLabel,
        symptoms: row.symptoms || [],
        severity: row.severity,
        createdAt: row.created_at,
      })),
    retrainAfter: RETRAIN_FEEDBACK_THRESHOLD,
  };
}

function userIsVerified(user: User): boolean {
  return Boolean(
    (user as User & { email_confirmed_at?: string | null }).email_confirmed_at ||
      (user as User & { confirmed_at?: string | null }).confirmed_at,
  );
}

export async function getTriageSession(): Promise<TriageSession> {
  if (!hasSupabaseConfig()) return { configured: false, user: null };
  let user: User | null = null;
  let supabase: SupabaseClient | null = null;
  try {
    const session = await getSupabaseUser();
    user = session.user;
    supabase = session.supabase;
  } catch {
    return { configured: false, user: null };
  }
  if (!user || !supabase) return { configured: true, user: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, role, account_type, email_verified")
    .eq("id", user.id)
    .maybeSingle();

  const role = (profile?.role as string) || "patient";
  const emailVerified = userIsVerified(user) || Boolean(profile?.email_verified);

  return {
    configured: true,
    user: {
      id: user.id,
      email: user.email || "",
      displayName: (profile?.display_name as string) || user.email || "",
      role,
      accountType: (profile?.account_type as string) || "patient",
      emailVerified,
      canReview: FEEDBACK_ROLES.includes(role),
    },
  };
}

export async function submitFeedback(params: {
  user: User;
  supabase: SupabaseClient;
  input: TriageInput;
  label: TriageLabel;
  note?: string;
}): Promise<{ retrained: boolean; model: ModelOverview }> {
  const { user, supabase, input, label } = params;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, email_verified")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new TriageError("Could not verify your reviewer profile.", 502);

  const role = (profile?.role as string) || "patient";
  if (!FEEDBACK_ROLES.includes(role)) {
    throw new TriageError("Only verified clinicians and care coordinators can submit triage corrections.", 403);
  }
  if (!userIsVerified(user)) {
    throw new TriageError("Confirm your email address before submitting clinical feedback.", 403);
  }

  const supabaseAdmin = admin();
  const windowStart = new Date(Date.now() - FEEDBACK_RATE_WINDOW_MINUTES * 60_000).toISOString();
  const { count: recentCount } = await supabaseAdmin
    .from("audit_logs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("action", "triage.feedback")
    .gte("created_at", windowStart);
  if ((recentCount || 0) >= FEEDBACK_RATE_LIMIT) {
    throw new TriageError("Too many corrections submitted. Try again in a few minutes.", 429);
  }

  const { error: insertError } = await supabase.from("triage_training_samples").insert({
    user_id: user.id,
    symptoms: input.symptoms,
    age_years: input.ageYears,
    duration_days: input.durationDays,
    severity: input.severity,
    label,
    source: "feedback",
  });
  if (insertError) {
    throw new TriageError(`Could not record the correction: ${insertError.message}`, 502);
  }

  await supabase.from("audit_logs").insert({
    user_id: user.id,
    action: "triage.feedback",
    entity: "triage_training_samples",
    metadata: { label, symptomCount: input.symptoms.length, severity: input.severity },
  });

  const { data: activeRow } = await supabaseAdmin
    .from("triage_models")
    .select("version, trained_at")
    .eq("is_active", true)
    .order("trained_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let retrained = false;
  if (activeRow) {
    const pending = await countSamples(supabaseAdmin, {
      source: "feedback",
      createdAfter: activeRow.trained_at as string,
    });
    if (pending >= RETRAIN_FEEDBACK_THRESHOLD) {
      await trainAndActivateModel(`collective feedback: ${pending} new corrections`);
      retrained = true;
    }
  }

  return { retrained, model: await getModelOverview() };
}

const ROUTE_BY_LABEL: Record<TriageLabel, string> = {
  self_care: "Self-care guidance",
  routine: "Primary care appointment",
  urgent: "Urgent care clinic",
  emergency: "Emergency department",
};

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed || null;
}

export async function createCareHandoff(params: {
  user: User;
  supabase: SupabaseClient;
  input: TriageInput;
  facilityName?: unknown;
  notes?: unknown;
}): Promise<{ handoff: CareHandoff; prediction: TriagePrediction }> {
  const { user, supabase, input } = params;
  const prediction = await predictTriage(input);

  const symptomText = input.symptoms
    .map((id) => SYMPTOM_BY_ID[id]?.label || id)
    .join(", ")
    .slice(0, 600);
  const extraNotes = cleanText(params.notes, 500);
  const noteText = [
    `Triage model v${prediction.model.version}: ${LABEL_META[prediction.label].title} (${Math.round(
      prediction.confidence * 100,
    )}% confidence${prediction.overridden ? ", safety override" : ""}).`,
    `Symptoms: ${symptomText}. Severity ${input.severity}/10, duration ${input.durationDays} day(s), age ${input.ageYears}.`,
    extraNotes ? `Patient note: ${extraNotes}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const { data, error } = await supabase
    .from("care_workflows")
    .insert({
      owner_id: user.id,
      title: `Triage handoff: ${LABEL_META[prediction.label].title}`,
      priority: PRIORITY_BY_LABEL[prediction.label],
      route: ROUTE_BY_LABEL[prediction.label],
      facility_name: cleanText(params.facilityName, 160),
      notes: noteText,
      status: "open",
    })
    .select("id, title, priority, route, status, facility_name, created_at")
    .single();
  if (error || !data) {
    throw new TriageError(`Could not create the care handoff: ${error?.message || "unknown error"}`, 502);
  }

  await supabase.from("audit_logs").insert({
    user_id: user.id,
    action: "triage.handoff",
    entity: `care_workflows:${data.id}`,
    metadata: { label: prediction.label, priority: PRIORITY_BY_LABEL[prediction.label], modelVersion: prediction.model.version },
  });

  return {
    prediction,
    handoff: {
      id: data.id,
      title: data.title,
      priority: data.priority,
      route: data.route,
      status: data.status,
      facilityName: data.facility_name,
      createdAt: data.created_at,
    },
  };
}

export async function listCareHandoffs(user: User, supabase: SupabaseClient): Promise<CareHandoff[]> {
  const { data, error } = await supabase
    .from("care_workflows")
    .select("id, title, priority, route, status, facility_name, created_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(6);
  if (error) throw new TriageError(`Could not load your care handoffs: ${error.message}`, 502);
  return ((data || []) as Array<{
    id: string;
    title: string;
    priority: string;
    route: string;
    status: string;
    facility_name: string | null;
    created_at: string;
  }>).map((row) => ({
    id: row.id,
    title: row.title,
    priority: row.priority,
    route: row.route,
    status: row.status,
    facilityName: row.facility_name,
    createdAt: row.created_at,
  }));
}
