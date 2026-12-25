"use client";

import { Check } from "lucide-react";
import { SYMPTOMS, SYMPTOM_GROUPS, type SymptomGroup } from "@/lib/triage/taxonomy";

interface SymptomPickerProps {
  selected: string[];
  onToggle: (symptomId: string) => void;
  disabled?: boolean;
}

export function SymptomPicker({ selected, onToggle, disabled }: SymptomPickerProps) {
  const byGroup: Record<SymptomGroup, typeof SYMPTOMS> = {
    "Breathing & chest": [],
    "Head & nerves": [],
    "Fever, urine & general": [],
    Digestive: [],
    "Skin, joints & injury": [],
    "Mood & safety": [],
  };
  for (const symptom of SYMPTOMS) byGroup[symptom.group].push(symptom);

  return (
    <div className="triage-picker">
      {SYMPTOM_GROUPS.map((group) => (
        <fieldset key={group} className="triage-group">
          <legend className="triage-group-title">{group}</legend>
          <div className="triage-chip-grid">
            {byGroup[group].map((symptom) => {
              const active = selected.includes(symptom.id);
              return (
                <button
                  key={symptom.id}
                  type="button"
                  className="triage-chip"
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => onToggle(symptom.id)}
                >
                  {active ? (
                    <Check size={13} aria-hidden="true" />
                  ) : symptom.redFlag ? (
                    <span className="triage-flag-dot" aria-hidden="true" />
                  ) : null}
                  <span>{symptom.label}</span>
                  {symptom.redFlag && (
                    <span className="sr-only"> (red-flag symptom)</span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
