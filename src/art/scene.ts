import { drawings, helpers, shade, type DrawingName, type Shape } from "./draw";

const { rect } = helpers;

export type View = "room" | "plain" | "size" | "detail";

const WALLS = ["#c7d2c6", "#dccabb", "#bfcdd6", "#e2d9c6", "#cdc6d2", "#d9dcd8", "#a9bcb4", "#e5cfae"];
const FLOORS = ["#c4a27c", "#a47a55", "#cfc9bf", "#b98f68"];

const DEFS = `<defs>
<linearGradient id="soft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
<linearGradient id="flat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
<linearGradient id="screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b6d7c"/><stop offset="1" stop-color="#1f2f38"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef4f5"/><stop offset="1" stop-color="#b9c9cf"/></linearGradient>
<linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe3a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe3a3" stop-opacity="0"/></linearGradient>
<linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<pattern id="grain" width="160" height="26" patternUnits="userSpaceOnUse"><path d="M0 5q40 5 80 0t80 0M0 14q50-5 90 1t70-1M0 22q30 3 70 0t90 0" fill="none" stroke="#000" stroke-opacity=".1" stroke-width="1.6"/></pattern>
<pattern id="cane" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0l14 14M14 0L0 14M7 0v14M0 7h14" stroke="#8b6536" stroke-opacity=".55" stroke-width="1.4"/></pattern>
<pattern id="mesh" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.8" fill="#000" opacity=".3"/></pattern>
<filter id="blur" x="-20%" y="-150%" width="140%" height="400%"><feGaussianBlur stdDeviation="8"/></filter>
</defs>`;

function plant(x: number, y: number, k: number) {
  const leaf = (turn: number, len: number, color: string) => `<path transform="rotate(${turn})" d="M0 0q-20-${len / 2} 0-${len}q20 ${len / 2} 0 ${len}z" fill="${color}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k})"><g transform="translate(0 -66)">${leaf(-52, 120, "#4f6b4c")}${leaf(50, 126, "#587653")}${leaf(-26, 158, "#66855f")}${leaf(24, 164, "#4f6b4c")}${leaf(0, 180, "#74936c")}</g><path d="M-36-70h72l-10 70h-52z" fill="#e4ddd0"/><path d="M-36-70h72l-10 70h-52z" fill="url(#soft)"/></g>`;
}

function frame(x: number, y: number, w: number, h: number, seed: number) {
  const ink = ["#b9553a", "#2f5d62", "#d8a23a", "#6d7f5c"][seed % 4]!;
  const art =
    seed % 2
      ? `<circle cx="${x + w / 2}" cy="${y + h * 0.42}" r="${w * 0.2}" fill="${ink}"/><path d="M${x + 12} ${y + h * 0.78}q${w / 4}-${h * 0.2} ${w / 2 - 12} 0t${w / 2 - 12} 0V${y + h - 12}H${x + 12}z" fill="${shade(ink, 0.45)}"/>`
      : `<path d="M${x + w * 0.5} ${y + h * 0.84}V${y + h * 0.3}M${x + w * 0.5} ${y + h * 0.6}q-${w * 0.26}-4-${w * 0.26}-${h * 0.24}M${x + w * 0.5} ${y + h * 0.5}q${w * 0.26}-4 ${w * 0.26}-${h * 0.24}" stroke="${ink}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  return rect(x, y, w, h, 2, "#fbf8f1", `stroke="#5b3f2c" stroke-width="7"`) + art;
}

function room(seed: number, width = 800, floorY = 588) {
  const wall = WALLS[seed % WALLS.length]!;
  const floor = FLOORS[(seed >> 1) % FLOORS.length]!;
  let s = rect(0, 0, width, 800, 0, wall);
  if (seed % 3 === 0) for (let x = 40; x < width; x += 80) s += `<path d="M${x} 0v${floorY}" stroke="#000" stroke-opacity=".045" stroke-width="3"/>`;
  s += `<path d="M${width * 0.05} 0h${width * 0.24}l${width * 0.18} ${floorY}h-${width * 0.24}z" fill="url(#light)" opacity=".55"/>`;
  s += rect(0, floorY - 14, width, 14, 0, shade(wall, 0.4)) + rect(0, floorY, width, 800 - floorY, 0, floor) + rect(0, floorY, width, 800 - floorY, 0, "url(#grain)");
  return s + rect(0, floorY, width, 10, 0, "#000", 'opacity=".07"');
}

const wrap = (body: string, width = 800, height = 800, y = 0, x = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${width}" height="${height}">${DEFS}${body}</svg>`;

const HANGS: DrawingName[] = ["mirror"];
const TALL: DrawingName[] = ["mirror", "floor-lamp", "table-lamp", "desk", "bed", "dining"];

export function renderProduct(name: DrawingName, shape: Shape, view: View, seed: number, size?: { w: number; d: number; h: number }) {
  const item = drawings[name](shape);
  if (view === "plain") return wrap(rect(0, 0, 800, 800, 0, "#f1f2f0") + `<g transform="translate(0 40)">${item}</g>`);

  if (view === "size" && size) {
    const box = bounds(name, shape);
    const line = 'stroke="#23423f" stroke-width="2.5"';
    const text = 'font-family="Arial, sans-serif" font-size="25" font-weight="700" fill="#23423f"';
    const bottom = HANGS.includes(name) ? box.bottom + 34 : 692;
    return wrap(
      rect(0, 0, 800, 800, 0, "#ffffff") + item +
        `<path d="M${box.left} ${bottom}H${box.right}M${box.left} ${bottom - 9}v18M${box.right} ${bottom - 9}v18" ${line}/><text x="${(box.left + box.right) / 2}" y="${bottom + 36}" text-anchor="middle" ${text}>Width ${size.w} cm</text>` +
        `<path d="M${box.right + 34} ${box.top}V${box.bottom}M${box.right + 25} ${box.top}h18M${box.right + 25} ${box.bottom}h18" ${line}/><text transform="translate(${box.right + 64} ${(box.top + box.bottom) / 2}) rotate(-90)" text-anchor="middle" ${text}>Height ${size.h} cm</text>` +
        `<text x="400" y="86" text-anchor="middle" ${text}>Depth ${size.d} cm</text>`,
    );
  }

  if (view === "detail") {
    const fabric = ["sofa", "armchair", "office-chair"].includes(name) || (name === "bed" && shape.m.includes("u"));
    if (fabric) {
      let weave = "";
      for (let y = 0; y < 800; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < 800; x += 16) weave += `<path d="M${x} ${y + 8}l8-8 8 8-8 8z"/>`;
      return wrap(rect(0, 0, 800, 800, 0, shape.c) + `<g fill="${shade(shape.c, 0.14)}">${weave}</g><path d="M0 560q220-90 430-30t370-70v340H0z" fill="${shade(shape.c, -0.14)}" opacity=".75"/><path d="M0 560q220-90 430-30t370-70" fill="none" stroke="${shade(shape.c, 0.5)}" stroke-width="5" stroke-dasharray="20 13"/>` + rect(0, 0, 800, 800, 0, "url(#light)", 'opacity=".45"'));
    }
    let rings = "";
    for (let i = 0; i < 17; i++) rings += `<path d="M0 ${i * 50 - 10}q200 ${24 + (i % 4) * 14} 400 0t400 ${i % 3 ? 8 : -14}" fill="none" stroke="#000" stroke-opacity="${0.07 + (i % 4) * 0.035}" stroke-width="${3 + (i % 3) * 3}"/>`;
    const base = shape.w;
    return wrap(rect(0, 0, 800, 800, 0, base) + rings + `<ellipse cx="560" cy="250" rx="66" ry="30" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="7"/><ellipse cx="560" cy="250" rx="30" ry="12" fill="#000" opacity=".16"/>` + rect(0, 0, 800, 800, 0, "url(#light)", 'opacity=".5"') + rect(150, 556, 210, 26, 13, "#c9a765") + rect(150, 556, 210, 26, 13, "url(#soft)"));
  }

  let props = "";
  const side = seed % 2 ? 1 : -1;
  if (!TALL.includes(name) && !(name === "cabinet" && (shape.y > 340 || shape.m.includes("t")))) props += frame(400 + side * 60 - 62, 130, 124, 156, seed) + (seed % 3 ? frame(400 + side * 60 + (side > 0 ? -206 : 84), 160, 100, 122, seed + 1) : "");
  if (name === "bed" || name === "desk") props += frame(350, 92, 110, 136, seed);
  if (name === "dining") props += `<path d="M400 0v150" stroke="#2a2d31" stroke-width="4"/><path d="M326 214q8-66 74-66t74 66z" fill="#2f3b3a"/><path d="M326 214h148l60 210H266z" fill="url(#glow)" opacity=".7"/>`;
  const wide = bounds(name, shape);
  const plantX = side > 0 ? Math.min(748, wide.right + 74) : Math.max(52, wide.left - 74);
  const behind = plant(plantX, 632, 0.92);
  const rug = ["sofa", "armchair", "coffee-table", "dining", "bed"].includes(name) ? `<ellipse cx="400" cy="668" rx="390" ry="44" fill="${shade(shape.c, 0.55)}" opacity=".8"/><ellipse cx="400" cy="668" rx="352" ry="35" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4"/>` : "";
  return wrap(room(seed) + props + rug + behind + item);
}

function bounds(name: DrawingName, s: Shape) {
  const centred = (w: number, top: number, bottom = 640) => ({ left: 400 - w / 2, right: 400 + w / 2, top, bottom });
  switch (name) {
    case "sofa": return centred(Math.min(s.m.includes("l") ? 660 : 640, 170 + s.n * 150), s.m.includes("r") ? 356 : 386);
    case "armchair": return centred(s.m === "wood" ? 312 : 328, s.m === "wing" ? 262 : 330);
    case "cabinet": return centred(s.x + 12, 640 - s.y - (s.m.includes("p") ? 22 : 36));
    case "bed": return centred([0, 390, 540, 630][s.n] ?? 540, s.m.includes("u") ? 300 : 316);
    case "coffee-table": return centred(s.m === "nest" ? 450 : 412, 466);
    case "dining": return centred((s.n <= 2 ? 300 : s.n <= 4 ? 430 : s.n <= 6 ? 540 : 600) + (s.n >= 4 ? 156 : 0), 388);
    case "desk": return centred(440, s.m.includes("s") ? 322 : 464);
    case "office-chair": return centred(236, s.m.includes("h") ? 212 : 276);
    case "floor-lamp": return s.m === "arc" ? { left: 246, right: 580, top: 170, bottom: 640 } : centred(200, 190);
    case "table-lamp": return centred(220, 268, 520);
    case "mirror": return s.m === "round" ? centred(358, 161, 519) : centred(278, 171, 569);
  }
}

type Placed = [DrawingName, Partial<Shape>, x: number, scale: number, y?: number];

const base: Shape = { c: "#5e7f78", w: "#7a4a2b", n: 3, m: "", x: 420, y: 320 };

/** Wide pictures for the home page and collections. */
const WIDE: Record<string, { seed: number; items: Placed[]; frames?: number[]; rug?: string; wall?: string; left?: number }> = {
  hero: { seed: 6, left: 640, wall: "#1f4a45", rug: "#e8dcc2", frames: [560, 700], items: [["floor-lamp", { c: "#f0d9a0", w: "#c9a765", m: "arc" }, -10, 1.08], ["sofa", { c: "#d59a3a", w: "#5a3a26", n: 3 }, 430, 1.05], ["armchair", { c: "#eee6d6", w: "#5a3a26", m: "round" }, 1010, 0.98], ["coffee-table", { c: "#8a5a38", w: "#5a3a26", m: "nest" }, 690, 0.72, 64]] },
  bedroom: { seed: 2, wall: "#8fa8b3", rug: "#eae3d6", frames: [610, 750], items: [["cabinet", { c: "#8a5a38", w: "#7a4a2b", m: "r2", x: 170, y: 170 }, 60, 1], ["bed", { c: "#c9775a", w: "#7a4a2b", n: 3, m: "uh" }, 400, 1.08], ["cabinet", { c: "#8a5a38", w: "#7a4a2b", m: "r2", x: 170, y: 170 }, 770, 1], ["armchair", { c: "#e9dfcb", w: "#7a4a2b", m: "wood" }, 1080, 0.98]] },
  dining: { seed: 7, wall: "#c99a5b", rug: "#f0e4cd", items: [["cabinet", { c: "#47695f", w: "#6b4429", m: "d-r3-d", x: 420, y: 250 }, 20, 1], ["dining", { c: "#2f5d62", w: "#7a4a2b", n: 6, m: "rect" }, 600, 1.12], ["cabinet", { c: "#6b4429", w: "#6b4429", m: "o5", x: 230, y: 440 }, 1080, 0.98]] },
  storage: { seed: 0, wall: "#b7c4b1", items: [["cabinet", { c: "#efece5", w: "#a87a4f", m: "l-l-l", x: 430, y: 300 }, 20, 1.02], ["cabinet", { c: "#8a5a38", w: "#6b4429", m: "o5", x: 260, y: 470 }, 480, 1], ["cabinet", { c: "#d9b985", w: "#a87a4f", m: "c-c", x: 380, y: 280 }, 900, 1.02], ["mirror", { w: "#c9a765", m: "round" }, 920, 0.62, -270]] },
  study: { seed: 4, wall: "#6f7fa0", rug: "#e6dfd2", items: [["cabinet", { c: "#a87a4f", w: "#a87a4f", m: "o5", x: 250, y: 450 }, 10, 1], ["desk", { c: "#efece5", w: "#a87a4f", m: "rs" }, 470, 1.08], ["office-chair", { c: "#e0a23c", w: "#55595f", m: "h" }, 820, 0.98], ["floor-lamp", { c: "#f4ead2", w: "#6b4429", m: "tripod" }, 1090, 1]] },
};

export function renderWide(name: string) {
  const scene = WIDE[name];
  if (!scene) return null;
  let s = room(scene.seed, 1600);
  // Extra empty wall on the left, for text on top of the picture.
  const left = scene.left ?? 0;
  const full = 1600 + left;
  if (scene.wall) s = rect(-left, 0, full, 800, 0, scene.wall) + `<path d="M900 0h300l240 588h-300z" fill="url(#light)" opacity=".3"/>` + rect(-left, 574, full, 14, 0, shade(scene.wall, 0.3)) + rect(-left, 588, full, 212, 0, "#b98f68") + rect(-left, 588, full, 212, 0, "url(#grain)");
  scene.frames?.forEach((x, i) => (s += frame(x, 150, 118, 148, scene.seed + i)));
  if (scene.rug) s += `<ellipse cx="800" cy="690" rx="640" ry="66" fill="${scene.rug}"/><ellipse cx="800" cy="690" rx="592" ry="55" fill="none" stroke="${shade(scene.rug, -0.18)}" stroke-width="5"/>`;
  s += plant(1535, 640, 1.15);
  for (const [item, shape, x, k, y = 0] of scene.items) s += `<g transform="translate(${x + 400 * (1 - k)} ${640 * (1 - k) + y}) scale(${k})">${drawings[item]({ ...base, ...shape })}</g>`;
  return wrap(s, full, 700, 60, -left);
}
