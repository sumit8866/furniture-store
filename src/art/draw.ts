/**
 * Draws sample product pictures as SVG, so the demo store needs no photos.
 * Real photos replace these: any other image address in product_images works.
 */

export type Shape = {
  /** Main colour: fabric, shade or door colour. */
  c: string;
  /** Wood or metal colour. */
  w: string;
  /** Seats, bed size or similar count. */
  n: number;
  /** Layout or style. Each drawing explains its own values. */
  m: string;
  /** Width and height in picture units, for cabinets. */
  x: number;
  y: number;
};

const FLOOR = 640;

function channel(hex: string, at: number) {
  return parseInt(hex.slice(at, at + 2), 16);
}

/** Moves a colour towards white (amount above 0) or black (below 0). */
export function shade(hex: string, amount: number) {
  const target = amount > 0 ? 255 : 0;
  const k = Math.min(1, Math.abs(amount));
  const mix = (v: number) => Math.round(v + (target - v) * k).toString(16).padStart(2, "0");
  const h = hex.replace("#", "");
  return `#${mix(channel(h, 0))}${mix(channel(h, 2))}${mix(channel(h, 4))}`;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

function rect(x: number, y: number, w: number, h: number, r: number, fill: string, extra = "") {
  return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(r)}" fill="${fill}" ${extra}/>`;
}

/** A soft, padded shape. */
function pad(x: number, y: number, w: number, h: number, r: number, color: string) {
  return rect(x, y, w, h, r, color) + rect(x, y, w, h, r, "url(#soft)");
}

/** A flat wooden panel with grain. */
function wood(x: number, y: number, w: number, h: number, r: number, color: string) {
  return rect(x, y, w, h, r, color) + rect(x, y, w, h, r, "url(#grain)") + rect(x, y, w, h, r, "url(#flat)");
}

function leg(x: number, y: number, h: number, color: string, lean = 0) {
  return `<path d="M${x - 8} ${y}h16l${lean - 4} ${h}h-8z" fill="${color}"/>`;
}

function shadow(cx: number, w: number, y = FLOOR) {
  return `<ellipse cx="${cx}" cy="${y + 2}" rx="${w / 2}" ry="13" fill="#000" opacity=".28" filter="url(#blur)"/>`;
}

function cushion(cx: number, cy: number, size: number, color: string, turn: number) {
  const s = size / 2;
  return `<g transform="translate(${cx} ${cy}) rotate(${turn})">${pad(-s, -s, size, size, 14, color)}<path d="M${-s + 9} ${-s + 9}L${s - 9} ${s - 9}M${s - 9} ${-s + 9}L${-s + 9} ${s - 9}" stroke="#000" stroke-opacity=".07" stroke-width="2"/></g>`;
}

/* m: "" plain, "l" L-shape, "t" buttoned, "w" wooden frame, "r" recliner, "b" sofa bed */
function sofa({ c, w, n, m }: Shape) {
  const chunky = m.includes("r");
  const framed = m.includes("w");
  const width = Math.min(m.includes("l") ? 660 : 640, 170 + n * 150);
  const arm = framed ? 24 : chunky ? 62 : 46;
  const x0 = 400 - width / 2;
  const inner = width - arm * 2;
  const seat = inner / n;
  const top = chunky ? 366 : framed ? 414 : 396;
  let s = shadow(400, width * 1.02);
  for (const x of [x0 + 26, x0 + width - 26]) s += leg(x, 606, 34, shade(w, -0.15));
  if (framed) s += wood(x0 + 6, top - 12, width - 12, 26, 10, w);
  else s += pad(x0 + 12, top - 10, width - 24, 200, 34, shade(c, -0.16));
  for (let i = 0; i < n; i++) {
    const x = x0 + arm + seat * i;
    s += pad(x + 3, top, seat - 6, 150, 26, shade(c, 0.04));
    if (chunky) s += `<path d="M${x + 22} ${top + 62}q${seat / 2 - 22} 14 ${seat - 44} 0" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3"/>`;
    if (m.includes("t"))
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 2; b++)
          s += `<circle cx="${r1(x + (seat * (a + 1)) / 4)}" cy="${top + 42 + b * 42}" r="4" fill="${shade(c, -0.35)}"/>`;
  }
  const accent = shade(c, 0.42);
  s += cushion(x0 + arm + 50, 480, 82, accent, -9);
  if (n > 1) s += cushion(x0 + width - arm - 52, 482, 78, shade(w, 0.32), 8);
  for (let i = 0; i < n; i++) s += pad(x0 + arm + seat * i + 2, 516, seat - 4, 56, 18, shade(c, 0.1));
  s += framed ? wood(x0 + 8, 568, width - 16, 26, 6, w) : pad(x0 + 10, 564, width - 20, 48, 12, shade(c, -0.07));
  if (chunky) for (let i = 0; i < n; i++) s += pad(x0 + arm + seat * i + 8, 570, seat - 16, 40, 12, shade(c, -0.02));
  if (m.includes("b")) s += `<path d="M${x0 + arm} 590h${inner}" stroke="#000" stroke-opacity=".3" stroke-width="3"/>` + rect(390, 586, 20, 8, 4, shade(c, -0.5));
  for (const x of [x0, x0 + width - arm]) {
    s += framed
      ? wood(x, 470, arm, 150, 8, w) + wood(x - 8, 456, arm + 16, 20, 9, shade(w, 0.08))
      : pad(x, chunky ? 450 : 462, arm, chunky ? 164 : 150, chunky ? 26 : 20, shade(c, -0.03));
  }
  if (m.includes("l")) s += pad(x0 + width - seat - arm + 4, 528, seat + arm - 2, 60, 20, shade(c, 0.13)) + pad(x0 + width - seat - arm + 6, 574, seat + arm - 6, 46, 14, shade(c, -0.1));
  return s;
}

/* m: "wing", "wood", "round" */
function armchair({ c, w, m }: Shape) {
  let s = shadow(400, 330);
  if (m === "wood") {
    s += `<path d="M262 640l22-196h18l-14 196zM538 640l-22-196h-18l14 196z" fill="${shade(w, -0.12)}"/>`;
    s += pad(296, 330, 208, 210, 30, c) + pad(284, 506, 232, 58, 20, shade(c, 0.09));
    s += wood(284, 562, 232, 18, 6, w);
    for (const x of [244, 500]) s += wood(x, 458, 56, 18, 9, shade(w, 0.06));
    return s + cushion(400, 462, 84, shade(c, 0.42), 6);
  }
  for (const [x, lean] of [[300, -8], [500, 8]] as const) s += leg(x, 594, 46, w, lean);
  if (m === "wing") {
    s += pad(276, 262, 248, 310, 54, shade(c, -0.08));
    s += `<path d="M276 330q-34 40-18 150l34-10 6-150zM524 330q34 40 18 150l-34-10-6-150z" fill="${shade(c, -0.16)}"/>`;
    s += pad(304, 288, 192, 236, 38, shade(c, 0.05));
    for (const y of [342, 396]) for (const x of [350, 400, 450]) s += `<circle cx="${x}" cy="${y}" r="4" fill="${shade(c, -0.35)}"/>`;
  } else {
    s += `<path d="M236 470q0-140 164-140t164 140v96H236z" fill="${shade(c, -0.1)}"/><path d="M236 470q0-140 164-140t164 140v96H236z" fill="url(#soft)"/>`;
    s += pad(296, 380, 208, 140, 48, shade(c, 0.03));
  }
  s += pad(290, 506, 220, 58, 22, shade(c, 0.12)) + pad(262, 556, 276, 48, 16, shade(c, -0.05));
  for (const x of [240, 502]) s += pad(x, 456, 58, 146, 26, shade(c, -0.02));
  return s + cushion(400, 470, 84, shade(w, 0.35), -7);
}

const BOOKS = ["#8c3b2e", "#2f5d62", "#d8a23a", "#e6e0d4", "#44546a", "#b56b45", "#6d7f5c"];

function shelfItems(x: number, y: number, w: number, h: number, seed: number, shoes: boolean) {
  let s = "";
  if (shoes) {
    const pairs = Math.max(1, Math.floor(w / 62));
    for (let i = 0; i < pairs; i++) {
      const px = x + 10 + i * ((w - 10) / pairs);
      const color = BOOKS[(seed + i * 2) % BOOKS.length]!;
      for (const o of [0, 20]) s += `<path d="M${r1(px + o)} ${y + h - 3}v-13q5-5 9 0l12 7q5 2 5 6z" fill="${o ? shade(color, -0.2) : color}"/>`;
    }
    return s;
  }
  if (seed % 3 === 2) {
    const cx = x + w * 0.62;
    s += `<path d="M${r1(cx - 13)} ${y + h - 3}q-9-26 7-38v-9h12v9q16 12 7 38z" fill="${BOOKS[(seed + 3) % 7]}"/>`;
  }
  let bx = x + 8;
  for (let i = 0; bx < x + w * (seed % 3 === 2 ? 0.4 : 0.72); i++) {
    const bw = 9 + ((seed * 7 + i * 5) % 8);
    const bh = Math.min(h - 8, h * (0.56 + ((seed * 3 + i * 11) % 30) / 100));
    s += rect(bx, y + h - 3 - bh, bw, bh, 1.5, BOOKS[(seed + i) % BOOKS.length]!);
    bx += bw + 1.5;
  }
  return s;
}

/*
 * m: columns joined by "-". d door, l louvred door, g glass door, c cane door, r3 three drawers, o4 four open shelves.
 * Extras after ".": s shoes on open shelves, t television on top, b bench seat on top, p plinth instead of legs.
 */
function cabinet({ c, w, m, x: width, y: height }: Shape) {
  const [layout = "d-d", extra = ""] = m.split(".");
  const cols = layout.split("-");
  const plinth = extra.includes("p");
  const foot = plinth ? 14 : height < 200 ? 34 : 28;
  const x0 = 400 - width / 2;
  const y0 = FLOOR - foot - height;
  const cw = (width - 16) / cols.length;
  let s = shadow(400, width * 1.04);
  if (plinth) s += rect(x0 + 10, FLOOR - foot - 2, width - 20, foot + 2, 2, shade(w, -0.35));
  else for (const [x, lean] of [[x0 + 26, -5], [x0 + width - 26, 5]] as const) s += leg(x, FLOOR - foot - 2, foot + 2, shade(w, -0.25), lean);
  s += wood(x0, y0, width, height, 5, shade(w, -0.06));
  s += wood(x0 - 6, y0 - 8, width + 12, 14, 4, shade(w, 0.07));
  cols.forEach((col, i) => {
    const x = x0 + 8 + cw * i;
    const y = y0 + 12;
    const h = height - 22;
    const kind = col[0];
    const count = Number(col.slice(1)) || 1;
    if (kind === "o") {
      s += rect(x + 2, y, cw - 4, h, 2, shade(w, -0.45));
      const gap = h / count;
      for (let k = 0; k < count; k++) {
        s += shelfItems(x + 4, y + gap * k + 4, cw - 8, gap - 8, i * 3 + k + count, extra.includes("s"));
        s += rect(x + 2, y + gap * (k + 1) - 5, cw - 4, 6, 1, shade(w, 0.05));
      }
    } else if (kind === "r") {
      const gap = h / count;
      for (let k = 0; k < count; k++) {
        s += wood(x + 3, y + gap * k + 2, cw - 6, gap - 5, 3, c);
        s += rect(x + cw / 2 - 17, y + gap * k + gap / 2 - 4, 34, 6, 3, "#c9a765");
      }
    } else {
      s += wood(x + 3, y + 2, cw - 6, h - 5, 3, c);
      if (kind === "l") for (let k = 0; k < Math.floor((h - 34) / 13); k++) s += rect(x + 16, y + 18 + k * 13, cw - 32, 7, 2, shade(c, -0.2)) + rect(x + 16, y + 23 + k * 13, cw - 32, 2, 1, shade(c, 0.22));
      if (kind === "g") s += rect(x + 14, y + 14, cw - 28, h - 30, 2, "#dfe9ea", 'opacity=".55"') + shelfItems(x + 18, y + h * 0.3, cw - 40, h * 0.2, i + 4, false) + shelfItems(x + 18, y + h * 0.68, cw - 40, h * 0.2, i + 2, false);
      if (kind === "c") s += rect(x + 14, y + 14, cw - 28, h - 30, 2, "#d9b985") + rect(x + 14, y + 14, cw - 28, h - 30, 2, "url(#cane)");
      s += rect(i % 2 ? x + 10 : x + cw - 15, y + h / 2 - 19, 5, 38, 2.5, "#c9a765");
    }
  });
  if (extra.includes("b")) s += pad(x0 - 2, y0 - 30, width + 4, 28, 12, "#b98d68");
  if (extra.includes("t")) s += rect(400 - width * 0.31, y0 - 10 - width * 0.37, width * 0.62, width * 0.35, 6, "#17191c") + rect(400 - width * 0.31 + 6, y0 - 4 - width * 0.37, width * 0.62 - 12, width * 0.35 - 12, 3, "url(#screen)") + rect(370, y0 - 18, 60, 12, 3, "#17191c");
  return s;
}

/* n: 1 single, 2 queen, 3 king. m: "u" padded, "s" slats, "c" cane, plus "h" for storage */
function bed({ c, w, n, m }: Shape) {
  const width = [0, 390, 540, 630][n] ?? 540;
  const x0 = 400 - width / 2;
  let s = shadow(400, width * 1.04);
  if (m.includes("u")) {
    s += pad(x0, 300, width, 260, 26, c);
    const cells = n * 2 + 1;
    for (let i = 1; i < cells; i++) s += `<path d="M${r1(x0 + (width * i) / cells)} 312v150" stroke="#000" stroke-opacity=".14" stroke-width="3"/>`;
  } else {
    s += wood(x0, 316, width, 40, 8, w) + wood(x0, 316, 24, 260, 6, w) + wood(x0 + width - 24, 316, 24, 260, 6, w);
    if (m.includes("c")) s += rect(x0 + 24, 352, width - 48, 150, 0, "#d9b985") + rect(x0 + 24, 352, width - 48, 150, 0, "url(#cane)") + wood(392, 352, 16, 150, 0, w);
    else for (let i = 0; i < n * 5 + 3; i++) s += wood(x0 + 36 + (i * (width - 88)) / (n * 5 + 2), 352, 14, 150, 2, shade(w, -0.08));
  }
  const pillows = n === 1 ? 1 : 2;
  const pw = pillows === 1 ? 190 : width * 0.36;
  for (let i = 0; i < pillows; i++) s += pad(pillows === 1 ? 400 - pw / 2 : x0 + width * 0.1 + i * width * 0.44, 414, pw, 78, 30, "#f6f3ec");
  if (n > 1) s += pad(400 - 78, 440, 156, 58, 24, shade(m.includes("u") ? c : "#c98b5e", 0.18));
  s += pad(x0 + 10, 474, width - 20, 78, 26, "#fbf9f4");
  const throwColor = m.includes("u") ? shade(c, 0.32) : "#8fa39a";
  s += pad(x0 + 4, 506, width - 8, 84, 22, throwColor) + `<path d="M${x0 + 30} 530q${width / 4} 14 ${width / 2 - 30} 0t${width / 2 - 30} 0" fill="none" stroke="#000" stroke-opacity=".1" stroke-width="3"/>`;
  s += m.includes("u") ? pad(x0, 574, width, 52, 10, shade(c, -0.08)) : wood(x0, 574, width, 52, 6, w);
  if (m.includes("h")) for (const x of [x0 + 18, 406]) s += rect(x, 584, width / 2 - 24, 32, 3, "none", 'stroke="#000" stroke-opacity=".28" stroke-width="2"') + rect(x + width / 4 - 28, 597, 32, 5, 2.5, "#c9a765");
  for (const x of [x0 + 24, x0 + width - 24]) s += rect(x - 8, 624, 16, 17, 2, shade(w, -0.3));
  return s;
}

/* m: "round", "rect", "nest" */
function coffeeTable({ c, w, m }: Shape) {
  let s = shadow(400, 440);
  const vase = (x: number, y: number) =>
    `<path d="M${x - 13} ${y}q-10-24 6-38v-10h14v10q16 14 6 38z" fill="#e9e3d6"/><path d="M${x} ${y - 46}q-6-40-26-56M${x} ${y - 46}q2-44 16-66M${x} ${y - 46}q8-28 30-36" stroke="#66785b" stroke-width="3.5" fill="none"/><circle cx="${x - 26}" cy="${y - 104}" r="8" fill="#d98f4e"/><circle cx="${x + 16}" cy="${y - 114}" r="9" fill="#e2a868"/><circle cx="${x + 31}" cy="${y - 84}" r="7" fill="#d98f4e"/>`;
  if (m === "rect") {
    for (const x of [214, 586]) s += leg(x, 512, 128, shade(w, -0.15), x < 400 ? -6 : 6);
    s += wood(222, 584, 356, 14, 3, shade(w, -0.1)) + wood(200, 494, 400, 28, 6, c);
    return s + rect(300, 482, 92, 12, 2, "#2f5d62") + rect(306, 471, 80, 11, 2, "#e6e0d4") + vase(480, 494);
  }
  if (m === "nest") {
    for (const x of [420, 590]) s += leg(x, 560, 80, w);
    s += `<ellipse cx="506" cy="556" rx="112" ry="22" fill="${shade(c, -0.2)}"/><ellipse cx="506" cy="548" rx="112" ry="22" fill="${shade(c, 0.05)}"/>`;
    for (const x of [214, 420]) s += leg(x, 500, 140, shade(w, -0.1));
    return s + `<ellipse cx="318" cy="498" rx="144" ry="28" fill="${shade(c, -0.22)}"/><ellipse cx="318" cy="488" rx="144" ry="28" fill="${c}"/><ellipse cx="318" cy="488" rx="144" ry="28" fill="url(#soft)"/>` + vase(330, 486);
  }
  s += `<path d="M352 516h96l22 118h-140z" fill="${shade(w, -0.12)}"/><path d="M352 516h96l22 118h-140z" fill="url(#grain)"/>`;
  s += `<ellipse cx="400" cy="516" rx="206" ry="36" fill="${shade(c, -0.24)}"/><ellipse cx="400" cy="502" rx="206" ry="36" fill="${c}"/><ellipse cx="400" cy="502" rx="206" ry="36" fill="url(#soft)"/>`;
  return s + `<ellipse cx="330" cy="497" rx="50" ry="10" fill="#e6e0d4"/><ellipse cx="330" cy="492" rx="38" ry="7" fill="#c9a765"/>` + vase(462, 500);
}

function diningChair(x: number, c: string, w: string, scale = 1) {
  return `<g transform="translate(${x} 640) scale(${scale})">${wood(-44, -250, 11, 250, 4, shade(w, -0.12))}${wood(33, -250, 11, 250, 4, shade(w, -0.12))}${pad(-42, -252, 84, 92, 14, c)}${pad(-48, -136, 96, 24, 10, shade(c, 0.1))}</g>`;
}

/* n: seats. m: "round" or "rect", plus "b" for a bench in front */
function dining({ c, w, n, m }: Shape) {
  const width = n <= 2 ? 300 : n <= 4 ? 430 : n <= 6 ? 540 : 600;
  const x0 = 400 - width / 2;
  const behind = Math.max(1, Math.floor(n / 2) - (n >= 6 ? 1 : 0));
  let s = shadow(400, width * 1.2);
  for (let i = 0; i < behind; i++) s += diningChair(x0 + (width * (i + 0.5)) / behind, c, w, 0.98);
  if (n >= 4) s += diningChair(x0 - 34, shade(c, -0.05), w) + diningChair(x0 + width + 34, shade(c, -0.05), w);
  if (m.includes("round")) s += `<path d="M380 484h40l10 120 50 34H320l50-34z" fill="${shade(w, -0.1)}"/><ellipse cx="400" cy="486" rx="${width / 2}" ry="30" fill="${shade(w, -0.2)}"/><ellipse cx="400" cy="474" rx="${width / 2}" ry="30" fill="${shade(w, 0.06)}"/>`;
  else {
    for (const x of [x0 + 26, x0 + width - 26]) s += wood(x - 11, 480, 22, 160, 3, shade(w, -0.12));
    s += wood(x0, 462, width, 26, 5, shade(w, 0.05));
  }
  if (m.includes("b")) s += wood(x0 + 60, 556, width - 120, 18, 5, shade(w, 0.02)) + leg(x0 + 84, 574, 66, shade(w, -0.2)) + leg(x0 + width - 84, 574, 66, shade(w, -0.2));
  const y = m.includes("round") ? 470 : 462;
  return s + `<path d="M368 ${y}q4-26 32-26t32 26z" fill="#e9e3d6"/><circle cx="388" cy="${y - 28}" r="11" fill="#d98f4e"/><circle cx="410" cy="${y - 30}" r="12" fill="#b9553a"/><circle cx="399" cy="${y - 40}" r="10" fill="#e2a868"/>`;
}

/* m: "r" drawers, "s" shelf above, "f" folding legs */
function desk({ c, w, m }: Shape) {
  const x0 = 180;
  let s = shadow(400, 470);
  if (m.includes("s")) s += wood(x0 + 14, 330, 12, 136, 2, shade(w, -0.1)) + wood(x0 + 414, 330, 12, 136, 2, shade(w, -0.1)) + wood(x0 + 8, 322, 424, 14, 3, w) + shelfItems(x0 + 30, 262, 180, 62, 4, false);
  if (m.includes("f")) s += `<path d="M206 486l64 154h16l-62-154zM594 486l-64 154h-16l62-154z" fill="${shade(w, -0.2)}"/>`;
  else for (const x of [x0 + 18, x0 + 422]) s += leg(x, 486, 154, shade(w, -0.15), x < 400 ? -4 : 4);
  s += wood(x0, 464, 440, 24, 5, w);
  if (m.includes("r")) for (let i = 0; i < 2; i++) s += wood(x0 + 292, 490 + i * 46, 126, 43, 3, c) + rect(x0 + 340, 508 + i * 46, 30, 6, 3, "#c9a765");
  s += `<path d="M312 464l10-74h122l10 74z" fill="#2a2d31"/><path d="M328 396h110l8 58H320z" fill="url(#screen)"/>` + rect(292, 458, 182, 8, 3, "#9aa0a6");
  return s + `<path d="M544 464h40M564 464l-20-70 34-34" stroke="#22262a" stroke-width="6" fill="none"/><path d="M560 342l44 20-14 24-46-26z" fill="#d8a23a"/>` + rect(226, 432, 26, 32, 5, "#e9e3d6");
}

function officeChair({ c, w, m }: Shape) {
  let s = shadow(400, 270);
  s += `<path d="M400 566v36M400 600l-96 26M400 600l96 26M400 600l-34 34M400 600l34 34" stroke="${shade(w, -0.2)}" stroke-width="13" stroke-linecap="round"/>`;
  for (const x of [304, 366, 434, 496]) s += `<circle cx="${x}" cy="630" r="10" fill="#1d1f22"/>`;
  if (m.includes("h")) s += pad(346, 212, 108, 52, 22, shade(c, -0.05)) + rect(392, 262, 16, 18, 2, "#3a3d42");
  s += pad(306, 276, 188, 206, 40, c) + (m.includes("n") ? rect(320, 290, 160, 176, 30, "url(#mesh)") : `<path d="M322 350h156M322 406h156" stroke="#000" stroke-opacity=".14" stroke-width="3"/>`);
  s += `<path d="M296 500v-66h-18v-14h52v14h-18v66zM504 500v-66h18v-14h-52v14h18v66z" fill="#303338"/>`;
  return s + pad(288, 494, 224, 50, 24, shade(c, 0.07)) + rect(340, 542, 120, 14, 5, "#303338") + rect(390, 552, 20, 40, 3, "#53575d");
}

/* m: "arc", "tripod", "cone" */
function floorLamp({ c, w, m }: Shape) {
  let s = shadow(m === "arc" ? 330 : 400, 210);
  if (m === "arc") return s + `<ellipse cx="312" cy="632" rx="66" ry="11" fill="${shade(w, -0.2)}"/><path d="M312 628V300q0-130 120-130 84 0 84 84" fill="none" stroke="${w}" stroke-width="9"/><path d="M452 330a64 64 0 01128 0z" fill="${c}"/><path d="M452 330a64 64 0 01128 0z" fill="url(#soft)"/><path d="M452 332h128l70 300H382z" fill="url(#glow)"/>`;
  if (m === "tripod") s += `<path d="M396 336l-74 302M404 336l74 302M400 336v302" stroke="${w}" stroke-width="11" stroke-linecap="round"/><path d="M352 510h96" stroke="${shade(w, -0.15)}" stroke-width="6"/>`;
  else s += `<ellipse cx="400" cy="632" rx="70" ry="11" fill="${shade(w, -0.2)}"/><path d="M400 630V330" stroke="${w}" stroke-width="9"/>`;
  const d = m === "tripod" ? "M308 340l16-150h152l16 150z" : "M300 340l58-140h84l58 140z";
  return s + `<path d="M260 340h280l70 260H190z" fill="url(#glow)"/><path d="${d}" fill="${c}"/><path d="${d}" fill="url(#soft)"/>`;
}

function tableLamp({ c, w, m }: Shape) {
  let s = shadow(400, 330) + leg(276, 540, 100, "#6d4a33", -6) + leg(524, 540, 100, "#6d4a33", 6) + wood(246, 520, 308, 24, 6, "#8a6040");
  s += m === "ball" ? `<circle cx="400" cy="462" r="58" fill="${w}"/><circle cx="400" cy="462" r="58" fill="url(#soft)"/>` : `<path d="M362 520q-22-60 22-100v-30h32v30q44 40 22 100z" fill="${w}"/><path d="M362 520q-22-60 22-100v-30h32v30q44 40 22 100z" fill="url(#soft)"/>`;
  s += `<path d="M300 396h200l50 126H250z" fill="url(#glow)"/><path d="M290 400l34-132h152l34 132z" fill="${c}"/><path d="M290 400l34-132h152l34 132z" fill="url(#soft)"/>`;
  return s + rect(282, 508, 66, 12, 2, "#2f5d62");
}

/* m: "round", "arch", "rect" */
function mirror({ w, m }: Shape) {
  const d = m === "round" ? "M400 170a170 170 0 100 340 170 170 0 100-340z" : m === "arch" ? "M270 560V300a130 130 0 01260 0v260z" : "M270 180h260v380H270z";
  return `<path d="${d}" fill="#000" opacity=".2" transform="translate(7 10)" filter="url(#blur)"/><path d="${d}" fill="url(#glass)" stroke="${w}" stroke-width="18" stroke-linejoin="round"/><path d="M330 430l130-170M362 458l110-144" stroke="#fff" stroke-opacity=".5" stroke-width="9" stroke-linecap="round"/>`;
}

export const drawings = {
  sofa,
  armchair,
  cabinet,
  bed,
  "coffee-table": coffeeTable,
  dining,
  desk,
  "office-chair": officeChair,
  "floor-lamp": floorLamp,
  "table-lamp": tableLamp,
  mirror,
};

export type DrawingName = keyof typeof drawings;

export const helpers = { rect, pad, wood, shadow, FLOOR };
