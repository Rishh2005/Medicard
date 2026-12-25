"use client";

import { AGE_RANGE, DURATION_RANGE, SEVERITY_RANGE } from "@/lib/triage/taxonomy";

interface IntakeFieldsProps {
  ageYears: string;
  durationDays: string;
  severity: number;
  onAgeChange: (value: string) => void;
  onDurationChange: (value: string) => void;
  onSeverityChange: (value: number) => void;
  disabled?: boolean;
}

function severityWord(severity: number): string {
  if (severity <= 3) return "Mild";
  if (severity <= 6) return "Moderate";
  if (severity <= 8) return "Severe";
  return "Extreme";
}

export function IntakeFields({
  ageYears,
  durationDays,
  severity,
  onAgeChange,
  onDurationChange,
  onSeverityChange,
  disabled,
}: IntakeFieldsProps) {
  return (
    <div className="triage-fields">
      <div className="triage-field">
        <label htmlFor="triage-age">Age in years</label>
        <input
          id="triage-age"
          type="number"
          inputMode="numeric"
          min={AGE_RANGE.min}
          max={AGE_RANGE.max}
          value={ageYears}
          disabled={disabled}
          onChange={(event) => onAgeChange(event.target.value)}
        />
      </div>

      <div className="triage-field">
        <label htmlFor="triage-duration">How many days has this lasted?</label>
        <input
          id="triage-duration"
          type="number"
          inputMode="numeric"
          min={DURATION_RANGE.min}
          max={DURATION_RANGE.max}
          value={durationDays}
          disabled={disabled}
          onChange={(event) => onDurationChange(event.target.value)}
        />
      </div>

      <div className="triage-field">
        <label htmlFor="triage-severity">How bad does it feel right now?</label>
        <div className="triage-slider-row">
          <input
            id="triage-severity"
            type="range"
            min={SEVERITY_RANGE.min}
            max={SEVERITY_RANGE.max}
            step={1}
            value={severity}
            disabled={disabled}
            aria-valuetext={`${severity} out of 10, ${severityWord(severity).toLowerCase()}`}
            onChange={(event) => onSeverityChange(Number(event.target.value))}
          />
          <output htmlFor="triage-severity" className="triage-slider-output">
            {severity}/10 <small>{severityWord(severity)}</small>
          </output>
        </div>
      </div>
    </div>
  );
}
