"use client";

import { Brain, RefreshCw } from "lucide-react";
import { LABEL_META, TRIAGE_LABELS, type TriageLabel } from "@/lib/triage/taxonomy";
import type { ModelOverview } from "@/lib/triage/types";

interface ModelCardProps {
  overview: ModelOverview | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function ModelCard({ overview, loading, error, onRetry }: ModelCardProps) {
  const active = overview?.active || null;
  const pending = overview?.counts.pendingFeedback ?? 0;
  const threshold = overview?.retrainAfter ?? 5;

  return (
    <section className="panel">
      <div className="panel-heading">
        <div className="icon-tile">
          <Brain size={17} aria-hidden="true" />
        </div>
        <div>
          <h3>How the disposition is scored</h3>
          <p>
            A softmax regression trained on clinician-authored vignettes plus reviewer corrections collected here. Every
            retrain is versioned and kept in the audit trail.
          </p>
        </div>
      </div>

      {loading && !overview && <p className="triage-feedback-caption">Loading model card…</p>}

      {error && !overview && (
        <div className="triage-model-error">
          <p className="triage-inline-error" role="alert">
            {error}
          </p>
          <button type="button" className="secondary-button" onClick={onRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {active && overview && (
        <>
          <div className="engine-summary-strip triage-model-strip">
            <div className="engine-stat-pill">
              <b>Active model</b>
              <span>v{active.version}</span>
              <small>{formatDate(active.trainedAt)}</small>
            </div>
            <div className="engine-stat-pill">
              <b>Training cases</b>
              <span>{overview.counts.total}</span>
              <small>
                {overview.counts.seed} seed · {overview.counts.feedback} reviewer
              </small>
            </div>
            <div className="engine-stat-pill">
              <b>Validation accuracy</b>
              <span>{pct(active.metrics.accuracy)}</span>
              <small>{active.metrics.validationCount} held-out cases</small>
            </div>
            <div className="engine-stat-pill">
              <b>Macro F1</b>
              <span>{active.metrics.macroF1.toFixed(2)}</span>
              <small>{active.featureCount} input features</small>
            </div>
          </div>

          <div className="triage-retrain">
            <div className="triage-retrain-head">
              <span>Next automatic retrain</span>
              <b>
                {pending} / {threshold} corrections
              </b>
            </div>
            <div
              className="triage-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={threshold}
              aria-valuenow={Math.min(pending, threshold)}
              aria-label="Reviewer corrections collected toward the next retrain"
            >
              <span style={{ width: `${Math.min(100, (pending / threshold) * 100)}%` }} />
            </div>
          </div>

          <div className="triage-metrics-wrap">
            <table className="triage-metrics-table">
              <caption className="sr-only">Validation precision, recall and F1 for each disposition</caption>
              <thead>
                <tr>
                  <th scope="col">Disposition</th>
                  <th scope="col">Precision</th>
                  <th scope="col">Recall</th>
                  <th scope="col">F1</th>
                  <th scope="col">n</th>
                </tr>
              </thead>
              <tbody>
                {TRIAGE_LABELS.map((label) => {
                  const metric = active.metrics.perLabel?.[label];
                  return (
                    <tr key={label}>
                      <th scope="row">
                        <span className="triage-metric-name">
                          <span className={`triage-legend-dot tone-${LABEL_META[label].tone}`} aria-hidden="true" />
                          {LABEL_META[label].title}
                        </span>
                      </th>
                      <td>{metric ? metric.precision.toFixed(2) : "–"}</td>
                      <td>{metric ? metric.recall.toFixed(2) : "–"}</td>
                      <td>{metric ? metric.f1.toFixed(2) : "–"}</td>
                      <td>{metric ? metric.support : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {overview.history.length > 0 && (
            <div className="triage-model-section">
              <h4>Version history</h4>
              <ul className="triage-history">
                {overview.history.map((entry) => (
                  <li key={entry.version} className={entry.isActive ? "is-active" : undefined}>
                    <b>v{entry.version}</b>
                    <span>{pct(entry.accuracy)} acc</span>
                    <span>{entry.sampleCount} cases</span>
                    <small>{formatDate(entry.trainedAt)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {overview.recentFeedback.length > 0 && (
            <div className="triage-model-section">
              <h4>Latest reviewer corrections</h4>
              <ul className="triage-history">
                {overview.recentFeedback.map((item, index) => (
                  <li key={`${item.createdAt}-${index}`}>
                    <span className={`triage-priority-pill tone-${LABEL_META[item.label as TriageLabel].tone}`}>
                      {LABEL_META[item.label as TriageLabel].title}
                    </span>
                    <span>
                      {item.symptoms.length} symptom{item.symptoms.length === 1 ? "" : "s"} · severity {item.severity}/10
                    </span>
                    <small>{formatDate(item.createdAt)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
