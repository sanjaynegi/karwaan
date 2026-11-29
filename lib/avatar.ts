// Deterministic avatar colour + initials, so a member looks the same everywhere.

const COLORS = [
  "#0E6E78", // teal
  "#EF6461", // coral
  "#B9852A", // amber
  "#2E9E6B", // green
  "#5B6CF0", // indigo
  "#C0559B", // magenta
  "#0A8FA6", // cyan
  "#D2712A", // orange
];

export function colorFor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + second).toUpperCase() || "?";
}
