import { Line, LineChart, ResponsiveContainer } from "recharts";

export function Sparkline({
  values,
  color,
  height = 40,
}: {
  values: (number | null)[];
  color: string;
  height?: number;
}) {
  const data = values
    .filter((value): value is number => value !== null && Number.isFinite(value))
    .map((value, index) => ({ index, value }));
  if (data.length < 2) return <div style={{ height }} aria-hidden="true" />;
  return (
    <div style={{ height }} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
