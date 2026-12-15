export interface BiomechanicsSummary {
  landmark_count: number;
  normalized_path_length: number;
  interpretation: "geometry_only_not_a_clinical_assessment";
}

export interface ClinicalRouteResult {
  route: string;
  priority: string;
  reasons: string[];
  decision_support_only: true;
  diagnosis: null;
  requires_clinician_review: true;
  biomechanics?: BiomechanicsSummary;
}

export function summarizeLandmarks(observations: unknown): BiomechanicsSummary {
  if (!Array.isArray(observations) || observations.length < 3 || observations.length > 100) {
    throw new Error("mobility_observations must contain 3 to 100 landmarks");
  }
  const points: Array<[number, number]> = [];
  for (const point of observations) {
    if (!point || typeof point !== "object" || Array.isArray(point)) {
      throw new Error("Each landmark must contain only x and y");
    }
    const keys = Object.keys(point as Record<string, unknown>).sort();
    if (keys.length !== 2 || keys[0] !== "x" || keys[1] !== "y") {
      throw new Error("Each landmark must contain only x and y");
    }
    const { x, y } = point as { x: unknown; y: unknown };
    if (typeof x !== "number" || typeof y !== "number") {
      throw new Error("Landmark coordinates must be numeric");
    }
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) {
      throw new Error("Landmark coordinates must be finite values from 0 to 1");
    }
    points.push([x, y]);
  }
  let totalDistance = 0;
  for (let i = 0; i < points.length - 1; i++) {
    totalDistance += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
  }
  return {
    landmark_count: points.length,
    normalized_path_length: Number(totalDistance.toFixed(5)),
    interpretation: "geometry_only_not_a_clinical_assessment",
  };
}

const ALLOWED_ROUTING_FIELDS = new Set([
  "red_flag",
  "urgent_review",
  "routine_review",
  "mobility_observations",
]);

export function routeClinicalInput(payload: Record<string, unknown>): ClinicalRouteResult {
  const unknown = Object.keys(payload).filter((k) => !ALLOWED_ROUTING_FIELDS.has(k)).sort();
  if (unknown.length > 0) {
    throw new Error(`Unsupported clinical routing fields: ${unknown.join(", ")}`);
  }
  const redFlag = payload.red_flag ?? false;
  const urgentReview = payload.urgent_review ?? false;
  const routineReview = payload.routine_review ?? false;

  if (
    typeof redFlag !== "boolean" ||
    typeof urgentReview !== "boolean" ||
    typeof routineReview !== "boolean"
  ) {
    throw new Error("Routing flags must be booleans");
  }

  let route: string;
  let priority: string;
  let reasons: string[];

  if (redFlag) {
    route = "immediate_clinician_review";
    priority = "immediate";
    reasons = ["red_flag_submitted_by_clinician"];
  } else if (urgentReview) {
    route = "urgent_clinician_review";
    priority = "urgent";
    reasons = ["urgent_review_submitted_by_clinician"];
  } else {
    route = "routine_clinician_review";
    priority = "routine";
    reasons = routineReview ? ["routine_review_requested"] : ["no_urgency_flag_submitted"];
  }

  const result: ClinicalRouteResult = {
    route,
    priority,
    reasons,
    decision_support_only: true,
    diagnosis: null,
    requires_clinician_review: true,
  };

  if (payload.mobility_observations !== undefined && payload.mobility_observations !== null) {
    result.biomechanics = summarizeLandmarks(payload.mobility_observations);
  }

  return result;
}
