// Per-session series for the progress charts (#37). Pure and unit-tested:
// pages pass in sets they already read for the signed-in user.

export type TrendSet = {
  workoutId: string;
  date: Date;
  reps: number;
  weight: number | null; // null = bodyweight
};

export type SessionPoint = {
  workoutId: string;
  date: Date;
  /** Heaviest weight this session; null when every set was bodyweight. */
  topWeight: number | null;
  /** Reps of the best set at the top weight (or best bodyweight reps). */
  topReps: number;
  /** Best Epley estimate this session: weight × (1 + reps / 30). */
  estimatedOneRepMax: number | null;
  /** Σ weight × reps over weighted sets. */
  volume: number | null;
  /** First session to beat every earlier session's best (weight, or reps when bodyweight-only). */
  isPersonalRecord: boolean;
};

export type ExerciseTrend = {
  /** True when no session has a weighted set: charts show reps instead. */
  bodyweightOnly: boolean;
  sessions: SessionPoint[]; // oldest first
};

const round1 = (value: number) => Math.round(value * 10) / 10;

export function estimateOneRepMax(weight: number, reps: number): number {
  // Epley. A single rep is the lift itself.
  return reps <= 1 ? weight : round1(weight * (1 + reps / 30));
}

export function buildExerciseTrend(sets: TrendSet[]): ExerciseTrend {
  const byWorkout = new Map<string, TrendSet[]>();
  for (const set of sets) {
    const group = byWorkout.get(set.workoutId);
    if (group) group.push(set);
    else byWorkout.set(set.workoutId, [set]);
  }

  const bodyweightOnly = sets.every((set) => set.weight === null);
  const sessions = [...byWorkout.values()]
    .map((group): SessionPoint => {
      const weighted = group.filter((set) => set.weight !== null) as Array<TrendSet & { weight: number }>;
      if (weighted.length === 0) {
        return {
          workoutId: group[0].workoutId,
          date: group[0].date,
          topWeight: null,
          topReps: Math.max(...group.map((set) => set.reps)),
          estimatedOneRepMax: null,
          volume: null,
          isPersonalRecord: false,
        };
      }
      const topWeight = Math.max(...weighted.map((set) => set.weight));
      return {
        workoutId: group[0].workoutId,
        date: group[0].date,
        topWeight,
        topReps: Math.max(...weighted.filter((set) => set.weight === topWeight).map((set) => set.reps)),
        estimatedOneRepMax: Math.max(...weighted.map((set) => estimateOneRepMax(set.weight, set.reps))),
        volume: round1(weighted.reduce((sum, set) => sum + set.weight * set.reps, 0)),
        isPersonalRecord: false,
      };
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.workoutId.localeCompare(b.workoutId));

  // The first session sets the baseline; a later session is a PR only when it
  // beats everything before it.
  let best: number | null = null;
  for (const session of sessions) {
    const value = bodyweightOnly ? session.topReps : session.topWeight;
    if (value === null) continue;
    if (best !== null && value > best) session.isPersonalRecord = true;
    best = best === null ? value : Math.max(best, value);
  }

  return { bodyweightOnly, sessions };
}

/** The value a sparkline or main line plots for a session. */
export function primaryValue(trend: ExerciseTrend, session: SessionPoint): number | null {
  return trend.bodyweightOnly ? session.topReps : session.topWeight;
}
