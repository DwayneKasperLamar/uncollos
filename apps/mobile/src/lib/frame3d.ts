// The 3D frame: our own small 3D maths, drawn as flat shapes (SVG). A frame is a handful of flat pieces, so no 3D engine is needed.
// It does NOT use the phone's 3D chip (expo-gl): that crashes the app in our Android release build.
// The moulding cross-sections come from the browser drawing (docs/artifacts/frame3d/frame3d.js). Units are centimetres.
// A picture that already has its frame is shown as a thick board with the picture on its face: nothing is ever added to it.
// Edges stay parallel (no perspective narrowing), which is what lets the picture sit on its face exactly.
// The Atelier's 3D page runs this same file (services/api/scripts/build_atelier_3d.js turns it into JavaScript).

type RGB = [number, number, number];
export type Scene = {
  /** The picture's shape (width over height). */
  ratio: number;
  /** The sold size in centimetres: the longer side, and the shorter one when known. */
  longCm: number;
  shortCm?: number;
  /** A frame to add, or null when the picture already has one. */
  frame: { style: string; hex: string } | null;
};
export type View = { yaw: number; pitch: number; zoom: number };

// Each point: [how far out from the opening, how far forward from the wall], in cm.
const PROFILES: Record<string, [number, number][]> = {
  slim: [[2.0, 0], [2.0, 2.45], [1.85, 2.6], [0.15, 2.6], [0, 2.45], [0, 1.5]],
  classic: [[4.0, 0], [4.0, 2.5], [3.7, 2.8], [3.3, 2.8], [3.0, 2.4], [2.2, 2.4], [1.9, 2.9], [1.5, 3.4], [0.6, 3.4], [0, 3.0], [0, 2.2]],
  gallery: [[3.0, 0], [3.0, 4.85], [2.85, 5.0], [0.15, 5.0], [0, 4.85], [0, 4.1]],
};
const MAT_HEX = '#F1ECE0'; // the ivory mount board round an unframed print
const SIDE_HEX = '#2B2B2E'; // the edges of a picture that already has its frame
const BACK_HEX = '#4D463F'; // the back: plain board
const LABEL_HEX = '#CFC8BB'; // a paper label on it, so the back reads as a back

export function hexRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16);
  return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [0.1, 0.1, 0.1];
}

type Pt = [number, number, number];
type Face = { pts: Pt[]; colour: RGB };
export type Model = {
  /** The mount board: always behind the moulding, so it is drawn first. */
  mat: Face[];
  /** The picture's corners: top left, top right, bottom left. */
  picture: [Pt, Pt, Pt];
  /** Moulding and sides, drawn back to front. */
  faces: Face[];
  /** The back of the piece: seen only when it is turned round. */
  back: Face[];
  /** Half the outside width and height. */
  halfWidth: number;
  halfHeight: number;
};

// The four corners of a rectangle at depth z, anticlockwise seen from the front: bottom left, bottom right, top right, top left.
const rect = (hw: number, hh: number, z: number): Pt[] => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]];

/** Joins two rectangles into four sloped sides: with several in a row this is a moulding with true mitred corners. */
function band(out: Face[], a: Pt[], b: Pt[], colour: RGB) {
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    out.push({ pts: [a[i], a[j], b[j], b[i]], colour });
  }
}

export function buildModel(s: Scene): Model {
  const mat: Face[] = [], faces: Face[] = [], back: Face[] = [];
  const wide = s.ratio >= 1;
  // The picture itself, never stretched or cropped: its own shape, fitted inside the sold size.
  // A framed picture is the object itself, so only its longer side comes from the size.
  const short = s.frame && s.shortCm ? s.shortCm : s.longCm / (wide ? s.ratio : 1 / s.ratio);
  const sheetW = wide ? s.longCm : short, sheetH = wide ? short : s.longCm;
  const w = Math.min(sheetW, sheetH * s.ratio), h = w / s.ratio;
  let hw = w / 2, hh = h / 2, front: number, depth: number;
  if (s.frame) {
    const profile = PROFILES[s.frame.style] ?? PROFILES.classic;
    const wood = hexRgb(s.frame.hex);
    const border = Math.max(3, s.longCm * 0.08);
    front = profile[profile.length - 1][1]; // how far forward the print sits
    // The mount runs from the sold size plus its border down to the picture's edge, so any difference in shape is mount too.
    const inW = sheetW / 2 + border, inH = sheetH / 2 + border;
    band(mat, rect(inW, inH, front), rect(hw, hh, front), hexRgb(MAT_HEX));
    const rings = profile.map(([r, z]) => rect(inW + r, inH + r, z));
    for (let i = 0; i + 1 < rings.length; i++) band(faces, rings[i], rings[i + 1], wood);
    hw = inW + profile[0][0]; hh = inH + profile[0][0]; depth = Math.max(...profile.map((p) => p[1]));
  } else {
    front = depth = 3;
    band(faces, rect(hw, hh, 0), rect(hw, hh, depth), hexRgb(SIDE_HEX));
  }
  // The back is the same outline at depth 0, written the other way round so it faces backwards, with a small paper label low down.
  const behind = (p: Pt[]): Pt[] => [p[3], p[2], p[1], p[0]];
  back.push({ pts: behind(rect(hw, hh, 0)), colour: hexRgb(BACK_HEX) });
  back.push({ pts: behind([[-0.2 * hw, -0.78 * hh, -0.02], [0.2 * hw, -0.78 * hh, -0.02], [0.2 * hw, -0.6 * hh, -0.02], [-0.2 * hw, -0.6 * hh, -0.02]]), colour: hexRgb(LABEL_HEX) });
  // Centre it front to back, so it turns about its own middle.
  const z = front - depth / 2;
  const centre = (list: Face[]) => list.map((f) => ({ ...f, pts: f.pts.map(([x, y, d]): Pt => [x, y, d - depth / 2]) }));
  return { mat: centre(mat), faces: centre(faces), back: centre(back), picture: [[-w / 2, h / 2, z], [w / 2, h / 2, z], [-w / 2, -h / 2, z]], halfWidth: hw, halfHeight: hh };
}

export type Shape = { points: string; fill: string };
export type Drawing = {
  mat: Shape[];
  /** Maps a picture PICTURE_UNITS wide and PICTURE_UNITS / ratio high onto its place: an SVG "matrix(a b c d e f)". */
  picture: [number, number, number, number, number, number];
  /** The picture's outline, and how much to darken it as it turns away from the light (0 to 1). */
  outline: string;
  shade: number;
  faces: Shape[];
  /** False once the piece is turned so that its back faces us: then there is no picture to show, only sides and the back. */
  facing: boolean;
};
export const PICTURE_UNITS = 1000;

const normalise = ([x, y, z]: Pt): Pt => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const KEY = normalise([-0.45, 0.6, 0.66]), FILL = normalise([0.7, 0.1, 0.7]);
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lightOn = (n: Pt) => 0.42 + 0.5 * Math.max(dot(n, KEY), 0) + 0.16 * Math.abs(dot(n, FILL));

/** One view of the model, fitted into a box `width` by `height`. */
export function draw(model: Model, view: View, width: number, height: number, ratio: number): Drawing {
  const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cx = Math.cos(view.pitch), sx = Math.sin(view.pitch);
  // Turn about the upright axis, then tip towards or away.
  const turn = ([x, y, z]: Pt): Pt => [cy * x + sy * z, sx * sy * x + cx * y - sx * cy * z, -cx * sy * x + sx * y + cx * cy * z];
  const scale = Math.min(width / (2 * model.halfWidth), height / (2 * model.halfHeight)) * 0.8 * view.zoom;
  const screen = (p: Pt): [number, number] => [width / 2 + p[0] * scale, height / 2 - p[1] * scale];
  const points = (pts: Pt[]) => pts.map((p) => screen(p).map((v) => v.toFixed(2)).join(',')).join(' ');

  const shaded = (f: Face) => {
    const t = f.pts.map(turn);
    const [a, b, c, d] = t;
    // The way the face looks, from its two diagonals.
    const u: Pt = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v: Pt = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = normalise([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    const light = lightOn(n);
    const fill = `rgb(${f.colour.map((k) => Math.round(Math.min(1, k * light) * 255)).join(',')})`;
    return { n, depth: (a[2] + b[2] + c[2] + d[2]) / 4, shape: { points: points(t), fill } };
  };

  const faces = model.faces.map(shaded).filter((f) => f.n[2] > 0.001).sort((a, b) => a.depth - b.depth).map((f) => f.shape);
  if (turn([0, 0, 1])[2] <= 0) {
    // Seen from behind: the sides, then the back on top (the label after the board).
    const rear = model.back.map(shaded).filter((f) => f.n[2] > 0.001).map((f) => f.shape);
    return { mat: [], picture: [0, 0, 0, 0, 0, 0], outline: '', shade: 0, faces: [...faces, ...rear], facing: false };
  }
  const [tl, tr, bl] = model.picture.map(turn);
  const br: Pt = [tr[0] + bl[0] - tl[0], tr[1] + bl[1] - tl[1], tr[2] + bl[2] - tl[2]];
  const [p0, p1, p2] = [tl, tr, bl].map(screen);
  const unitsHigh = PICTURE_UNITS / ratio;
  return {
    mat: model.mat.map((f) => shaded(f).shape),
    picture: [(p1[0] - p0[0]) / PICTURE_UNITS, (p1[1] - p0[1]) / PICTURE_UNITS, (p2[0] - p0[0]) / unitsHigh, (p2[1] - p0[1]) / unitsHigh, p0[0], p0[1]],
    outline: points([tl, tr, br, bl]),
    // The picture keeps its true colours; it only dims a little as it turns from the light.
    shade: Math.max(0, Math.min(0.5, 1 - (0.28 + 0.8 * lightOn(turn([0, 0, 1]))))),
    faces,
    facing: true,
  };
}
