// The snow inside the snow globe: it falls gently when it is calm, and swirls up and
// around when there is a storm. All positions are in stage cells.

export const GLOBE_CX = 45;
export const GLOBE_CY = 69;
export const GLOBE_R = 35;
/** The top of the snowy ground inside the globe. */
export const GROUND_Y = 96;

export interface GlobeFlake {
  x: number;
  y: number;
  phase: number;
  fall: number;
  size: number;
}

/** A point is inside the glass when it is closer to the centre than the radius, less a margin. */
export function insideGlobe(x: number, y: number, margin = 1.5): boolean {
  const dx = x - GLOBE_CX;
  const dy = y - GLOBE_CY;
  return Math.sqrt(dx * dx + dy * dy) <= GLOBE_R - margin;
}

function spawn(rand: () => number): { x: number; y: number } {
  for (let i = 0; i < 20; i += 1) {
    const x = GLOBE_CX - GLOBE_R + rand() * GLOBE_R * 2;
    const y = GLOBE_CY - GLOBE_R + rand() * (GROUND_Y - (GLOBE_CY - GLOBE_R));
    if (insideGlobe(x, y, 3)) return { x, y };
  }
  return { x: GLOBE_CX, y: GLOBE_CY - GLOBE_R + 6 };
}

export function makeGlobeSnow(count: number, rand: () => number): GlobeFlake[] {
  return Array.from({ length: count }, () => ({ ...spawn(rand), phase: rand() * Math.PI * 2, fall: 3 + rand() * 4, size: rand() < 0.25 ? 2 : 1 }));
}

/** How many flakes are drifting: a few when calm, many in a storm. */
export function activeFlakes(storm: number, total: number): number {
  return Math.min(total, 30 + Math.round(Math.min(1, Math.max(0, storm)) * 230));
}

/** Moves every flake. A flake that leaves the glass or lands on the ground starts again near the top. */
export function stepGlobe(flakes: GlobeFlake[], dt: number, t: number, storm: number, rand: () => number): void {
  for (const f of flakes) {
    f.x += (Math.sin(t * 1.3 + f.phase) * 2 + storm * Math.cos(t * 3 + f.phase) * 45) * dt;
    f.y += (f.fall * (1 - storm * 0.9) + storm * Math.sin(t * 2.7 + f.phase * 2) * 36) * dt;
    if (!insideGlobe(f.x, f.y) || f.y >= GROUND_Y) {
      const p = spawn(rand);
      f.x = p.x;
      f.y = Math.min(p.y, GROUND_Y - 20);
    }
  }
}
