import { scale } from "@/lib/chart-scale";
import { primaryValue, type ExerciseTrend } from "@/lib/exercise-trend";

const WIDTH = 120;
const HEIGHT = 32;

/** Tiny trend of the top set (or reps for bodyweight) for a progress card. */
export default function Sparkline({ trend }: { trend: ExerciseTrend }) {
  const values = trend.sessions
    .map((session) => primaryValue(trend, session))
    .filter((value): value is number => value !== null)
    .slice(-12);
  if (values.length < 2) return null;

  const domain: [number, number] = [Math.min(...values), Math.max(...values)];
  const x = (i: number) => scale(i, [0, values.length - 1], [4, WIDTH - 4]);
  const y = (value: number) => scale(value, domain, [HEIGHT - 4, 4]);
  const unit = trend.bodyweightOnly ? "reps" : "kg";

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      role="img"
      aria-label={`Last ${values.length} sessions: from ${values[0]} to ${values[values.length - 1]} ${unit}`}
      className="shrink-0"
    >
      <polyline
        fill="none"
        stroke="#338ced"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={values.map((value, i) => `${x(i)},${y(value)}`).join(" ")}
      />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="3.5" fill="#338ced" />
    </svg>
  );
}
