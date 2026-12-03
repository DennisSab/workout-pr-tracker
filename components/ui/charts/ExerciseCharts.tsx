import TrendChart, { type ChartPoint } from "@/components/ui/charts/TrendChart";
import type { ExerciseTrend, SessionPoint } from "@/lib/exercise-trend";
import { workoutDateFormatter } from "@/lib/formatters";

// Records are about weight (or reps for bodyweight), so charts of other
// measures, like volume, don't mark them.
function toPoints(
  sessions: SessionPoint[],
  values: (s: SessionPoint) => Array<number | null>,
  { markRecords = true } = {}
): ChartPoint[] {
  return sessions.map((session) => ({
    key: session.workoutId,
    time: session.date.getTime(),
    label: workoutDateFormatter.format(session.date),
    isPersonalRecord: markRecords && session.isPersonalRecord,
    values: values(session),
  }));
}

export default function ExerciseCharts({ trend }: { trend: ExerciseTrend }) {
  if (trend.sessions.length === 0) return null;

  if (trend.bodyweightOnly) {
    return (
      <TrendChart title="Best reps per session" unit="reps" series={["Reps"]} points={toPoints(trend.sessions, (s) => [s.topReps])} />
    );
  }

  // Bodyweight-only sessions of a mixed exercise have no weight to plot.
  const weighted = trend.sessions.filter((s) => s.topWeight !== null);
  return (
    <div className="grid gap-4">
      <TrendChart
        title="Strength"
        unit="kg"
        series={["Top set", "Estimated 1RM"]}
        points={toPoints(weighted, (s) => [s.topWeight, s.estimatedOneRepMax])}
      />
      {/* A different scale, so its own chart rather than a second axis. */}
      <TrendChart title="Volume per session" unit="kg" series={["Volume"]} points={toPoints(weighted, (s) => [s.volume], { markRecords: false })} />
    </div>
  );
}
