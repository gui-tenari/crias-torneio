import type { Team } from "../types";

const COLORS = ["#225657", "#c2410c", "#1d4ed8", "#7c3aed", "#b91c1c", "#0f766e", "#a16207", "#be185d"];

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [name.trim().slice(0, 2)];
  return letters.join("").toUpperCase();
}

function colorFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

type Props = { team: Pick<Team, "id" | "name">; crests: Record<string, string>; size?: "sm" | "md" | "lg" | "xl" };

export function Crest({ team, crests, size = "md" }: Props) {
  const src = crests[team.id];
  if (src) return <img className={`crest crest--${size}`} src={src} alt="" />;
  return (
    <span className={`crest crest--${size} crest--initials`} style={{ background: colorFor(team.id) }} aria-hidden="true">
      {initials(team.name)}
    </span>
  );
}
