// The 3D frame, drawn with plain WebGL on expo-gl. No 3D library: a frame is a few flat pieces, so we build them ourselves.
// The moulding cross-sections come from the browser drawing (docs/artifacts/frame3d/frame3d.js). Units are centimetres.
// A picture that already has its frame is shown as a thick board with the picture on its face: nothing is ever added to it.
import type { ExpoWebGLRenderingContext } from 'expo-gl';

type RGB = [number, number, number];
export type Scene = {
  /** The picture's shape (width over height). */
  ratio: number;
  /** The sold size in centimetres: the longer side, and the shorter one when known. */
  longCm: number;
  shortCm?: number;
  /** A frame to add, or null when the picture already has one. */
  frame: { style: string; hex: string } | null;
  background: string;
};
export type View = { yaw: number; pitch: number; zoom: number };

// Each point: [how far out from the opening, how far forward from the wall], in cm.
const PROFILES: Record<string, [number, number][]> = {
  slim: [[2.0, 0], [2.0, 2.45], [1.85, 2.6], [0.15, 2.6], [0, 2.45], [0, 1.5]],
  classic: [[4.0, 0], [4.0, 2.5], [3.7, 2.8], [3.3, 2.8], [3.0, 2.4], [2.2, 2.4], [1.9, 2.9], [1.5, 3.4], [0.6, 3.4], [0, 3.0], [0, 2.2]],
  gallery: [[3.0, 0], [3.0, 4.85], [2.85, 5.0], [0.15, 5.0], [0, 4.85], [0, 4.1]],
};
const MAT_HEX = '#F1ECE0'; // the ivory mount board round an unframed print
const SIDE_HEX = '#2B2B2E'; // the edges and back of a picture that already has its frame

export function hexRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16);
  return Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [0.1, 0.1, 0.1];
}

// One vertex: position (3), normal (3), colour (3), texture position (2), textured (1).
const STRIDE = 12;
type Pt = [number, number, number];

function quad(out: number[], p: [Pt, Pt, Pt, Pt], colour: RGB, uv?: [number, number][]) {
  const [a, b, c] = p;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i], n[0] / len, n[1] / len, n[2] / len, ...colour, ...(uv ? uv[i] : [0, 0]), uv ? 1 : 0);
}

// The four corners of a rectangle at depth z, anticlockwise seen from the front: bottom left, bottom right, top right, top left.
const rect = (hw: number, hh: number, z: number): [Pt, Pt, Pt, Pt] => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]];
// The picture's first row is its top, so the top corners take texture row 0.
const FACE_UV: [number, number][] = [[0, 1], [1, 1], [1, 0], [0, 0]];

/** Joins two rectangles into four sloped sides: with several in a row this is a moulding with true mitred corners. */
function band(out: number[], a: [Pt, Pt, Pt, Pt], b: [Pt, Pt, Pt, Pt], colour: RGB) {
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(out, [a[i], a[j], b[j], b[i]], colour);
  }
}

export function buildMesh(s: Scene): { data: Float32Array; radius: number } {
  const out: number[] = [];
  const wide = s.ratio >= 1;
  // The picture itself, never stretched or cropped: its own shape, fitted inside the sold size.
  // A framed picture is the object itself, so only its longer side comes from the size.
  const short = s.frame && s.shortCm ? s.shortCm : s.longCm / (wide ? s.ratio : 1 / s.ratio);
  const sheetW = wide ? s.longCm : short, sheetH = wide ? short : s.longCm;
  const w = Math.min(sheetW, sheetH * s.ratio), h = w / s.ratio;
  let hw = w / 2, hh = h / 2, depth: number;
  if (s.frame) {
    const profile = PROFILES[s.frame.style] ?? PROFILES.classic;
    const wood = hexRgb(s.frame.hex);
    const mat = Math.max(3, s.longCm * 0.08);
    const lip = profile[profile.length - 1][1]; // how far forward the print sits
    quad(out, rect(hw, hh, lip), [1, 1, 1], FACE_UV);
    // The mount runs from the sold size plus its border down to the picture's edge, so any difference in shape is mount too.
    band(out, rect(sheetW / 2 + mat, sheetH / 2 + mat, lip), rect(hw, hh, lip), hexRgb(MAT_HEX)); // outer edge first, so it faces the front
    hw = sheetW / 2 + mat; hh = sheetH / 2 + mat;
    const rings = profile.map(([r, z]) => rect(hw + r, hh + r, z));
    for (let i = 0; i + 1 < rings.length; i++) band(out, rings[i], rings[i + 1], wood);
    const outer = profile[0][0];
    hw += outer; hh += outer; depth = Math.max(...profile.map((p) => p[1]));
    quad(out, [[hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0]], hexRgb(SIDE_HEX));
  } else {
    depth = 3;
    const side = hexRgb(SIDE_HEX);
    quad(out, rect(hw, hh, depth), [1, 1, 1], FACE_UV);
    band(out, rect(hw, hh, 0), rect(hw, hh, depth), side);
    quad(out, [[hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0]], side);
  }
  // Centre it front to back, so it turns about its own middle.
  for (let i = 2; i < out.length; i += STRIDE) out[i] -= depth / 2;
  return { data: new Float32Array(out), radius: Math.max(hw, hh) };
}

const VERTEX = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColour; attribute vec2 aUv; attribute float aTex;
uniform mat4 uMatrix; uniform mat3 uTurn;
varying vec3 vColour; varying vec2 vUv; varying float vTex; varying float vLight;
void main() {
  vec3 n = normalize(uTurn * aNormal);
  float key = max(dot(n, normalize(vec3(-0.45, 0.6, 0.66))), 0.0);
  float fill = abs(dot(n, normalize(vec3(0.7, 0.1, 0.7))));
  vLight = 0.42 + 0.5 * key + 0.16 * fill;
  vColour = aColour; vUv = aUv; vTex = aTex;
  gl_Position = uMatrix * vec4(aPos, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
uniform sampler2D uPicture;
varying vec3 vColour; varying vec2 vUv; varying float vTex; varying float vLight;
void main() {
  // The picture keeps its true colours (only a touch of shade as it turns); the frame is lit like an object.
  if (vTex > 0.5) { gl_FragColor = vec4(texture2D(uPicture, vUv).rgb * clamp(0.28 + 0.8 * vLight, 0.0, 1.05), 1.0); }
  else { gl_FragColor = vec4(vColour * vLight, 1.0); }
}`;

function shader(gl: ExpoWebGLRenderingContext, type: number, source: string) {
  const s = gl.createShader(type);
  if (!s) throw new Error('3D is not available');
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('3D shader failed');
  return s;
}

/** Sets everything up once and returns a function that draws one view. `picture` is a picture already saved on the phone. */
export function startFrame(gl: ExpoWebGLRenderingContext, scene: Scene, picture: { localUri: string; width: number; height: number }): (view: View) => void {
  const program = gl.createProgram();
  if (!program) throw new Error('3D is not available');
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('3D program failed');
  gl.useProgram(program);

  const mesh = buildMesh(scene);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
  const attrib = (name: string, size: number, offset: number) => {
    const at = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
  };
  attrib('aPos', 3, 0); attrib('aNormal', 3, 3); attrib('aColour', 3, 6); attrib('aUv', 2, 9); attrib('aTex', 1, 11);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  // expo-gl reads a picture straight from a file on the phone when given an object with its `localUri`.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture as unknown as TexImageSource);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform1i(gl.getUniformLocation(program, 'uPicture'), 0);

  const uMatrix = gl.getUniformLocation(program, 'uMatrix');
  const uTurn = gl.getUniformLocation(program, 'uTurn');
  const bg = hexRgb(scene.background);
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  gl.viewport(0, 0, width, height);
  gl.enable(gl.DEPTH_TEST);

  return ({ yaw, pitch, zoom }: View) => {
    const fov = (30 * Math.PI) / 180, f = 1 / Math.tan(fov / 2), aspect = width / height;
    // Far enough back that the whole frame fits both ways, then closer as the person pinches in.
    const distance = (mesh.radius * 1.25 * f) / Math.min(1, aspect) / zoom;
    const near = distance / 20, far = distance * 3;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    // Turn about the upright axis, then tip towards or away. Columns, as WebGL wants them.
    const turn = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
    const p = [f / aspect, f, (far + near) / (near - far), (2 * far * near) / (near - far)];
    const m: number[] = [];
    for (let col = 0; col < 3; col++) {
      const [x, y, z] = [turn[col * 3], turn[col * 3 + 1], turn[col * 3 + 2]];
      m.push(p[0] * x, p[1] * y, p[2] * z, -z);
    }
    m.push(0, 0, p[2] * -distance + p[3], distance);
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uMatrix, false, new Float32Array(m));
    gl.uniformMatrix3fv(uTurn, false, new Float32Array(turn));
    gl.drawArrays(gl.TRIANGLES, 0, mesh.data.length / STRIDE);
    gl.endFrameEXP();
  };
}
