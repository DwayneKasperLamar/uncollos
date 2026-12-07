import { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Artwork } from '@/lib/types';

// Shows an artwork. A real artwork has an image address from the server. While the server is a mock,
// each piece carries a small recipe for a flat picture, drawn here so the screens have something to show.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n: number) => Number(n.toFixed(1));

function scene(kind: NonNullable<Artwork['art']>['kind'], P: string[], seed: number, w: number, h: number): ReactNode[] {
  const r = rng(seed), S = Math.min(w, h), out: ReactNode[] = [];
  let k = 0;
  const add = (n: ReactNode) => out.push(n);
  add(<Rect key="bg" x={0} y={0} width={w} height={h} fill={P[0]} />);

  if (kind === 'sun') {
    add(<Circle key="sun" cx={w * 0.5} cy={h * 0.46} r={S * 0.2} fill={P[1]} />);
    for (let i = 0; i < 3; i++) {
      const base = h * (0.58 + 0.12 * i), amp = h * (0.05 + 0.01 * i), ph = r() * 6, fr = 4 + i * 2.2;
      let d = `M0 ${h}`;
      for (let x = 0; x <= w; x += 3) { const u = x / w; d += `L${x} ${f(base + Math.sin(u * fr + ph) * amp + Math.sin(u * fr * 2.3 + ph) * amp * 0.4)}`; }
      add(<Path key={`h${i}`} d={`${d}L${w} ${h}Z`} fill={P[2 + i]} />);
    }
  } else if (kind === 'arches') {
    const bottom = h * 0.86, cx = w / 2, cy = h * 0.5;
    for (let i = 0; i < 4; i++) {
      const rad = w * (0.42 - i * 0.085);
      add(<Path key={`a${i}`} d={`M${f(cx - rad)} ${f(bottom)}L${f(cx - rad)} ${f(cy)}A${f(rad)} ${f(rad)} 0 0 1 ${f(cx + rad)} ${f(cy)}L${f(cx + rad)} ${f(bottom)}Z`} fill={P[1 + i]} />);
    }
    add(<Circle key="s" cx={w * 0.8} cy={h * 0.13} r={w * 0.06} fill={P[2]} />);
  } else if (kind === 'contours') {
    const p1 = r() * 6, p2 = r() * 6;
    for (let n = 28; n >= 1; n--) {
      let d = '';
      for (let i = 0; i <= 140; i++) {
        const th = (i / 140) * 6.2832;
        const rd = n * S * 0.019 * (1 + 0.18 * Math.sin(3 * th + p1) + 0.1 * Math.sin(5 * th + p2) + 0.06 * Math.sin(9 * th));
        d += `${i === 0 ? 'M' : 'L'}${f(w * 0.46 + Math.cos(th) * rd)} ${f(h * 0.5 + Math.sin(th) * rd)}`;
      }
      add(<Path key={`c${n}`} d={`${d}Z`} fill={P[0]} stroke={n % 6 === 0 ? P[2] : P[1]} strokeWidth={Math.max(1.2, S * 0.0045)} />);
    }
  } else if (kind === 'blocks') {
    const cs = w / 3, rows = Math.ceil(h / cs);
    for (let rr = 0; rr < rows; rr++) {
      for (let c = 0; c < 3; c++) {
        const ox = c * cs, oy = rr * cs, key = `b${rr}${c}`;
        add(<Rect key={`${key}bg`} x={f(ox)} y={f(oy)} width={f(cs)} height={f(cs)} fill={P[1 + ((r() * 4) | 0)]} />);
        const fg = P[1 + ((r() * 4) | 0)], kind2 = (r() * 5) | 0;
        if (kind2 === 0) add(<Circle key={key} cx={f(ox + cs / 2)} cy={f(oy + cs / 2)} r={f(cs * 0.36)} fill={fg} />);
        else if (kind2 === 1) {
          const corner = (r() * 4) | 0, dx = corner % 2 ? -1 : 1, dy = corner > 1 ? -1 : 1;
          const px = ox + (corner % 2 ? cs : 0), py = oy + (corner > 1 ? cs : 0), rad = cs * 0.95;
          add(<Path key={key} d={`M${f(px)} ${f(py)}L${f(px + dx * rad)} ${f(py)}A${f(rad)} ${f(rad)} 0 0 ${dx * dy > 0 ? 1 : 0} ${f(px)} ${f(py + dy * rad)}Z`} fill={fg} />);
        } else if (kind2 === 2) add(<Path key={key} d={`M${f(ox)} ${f(oy + cs)}A${f(cs / 2)} ${f(cs / 2)} 0 0 1 ${f(ox + cs)} ${f(oy + cs)}Z`} fill={fg} />);
        else if (kind2 === 3) add(<Path key={key} d={`M${f(ox)} ${f(oy + cs)}L${f(ox + cs)} ${f(oy + cs)}L${f(ox + cs)} ${f(oy)}Z`} fill={fg} />);
      }
    }
  } else if (kind === 'waves') {
    const N = 9, pw = r() * 6;
    for (let n = 0; n < N; n++) {
      const yb = (h * (n + 1)) / (N + 0.6);
      let d = `M0 ${h}`;
      for (let x = 0; x <= w; x += 3) d += `L${x} ${f(yb + Math.sin((x / w) * 6.5 + pw + n * 0.8) * h * 0.028)}`;
      add(<Path key={`w${n}`} d={`${d}L${w} ${h}Z`} fill={P[1 + (n % 4)]} />);
    }
  } else if (kind === 'dots') {
    const cell = w / 9, rws = Math.ceil(h / cell), maxd = Math.hypot(w / 2, h / 2);
    for (let y = 0; y < rws; y++) for (let x = 0; x < 9; x++) {
      const dx = (x + 0.5) * cell - w / 2, dy = (y + 0.5) * cell - h / 2, d = Math.hypot(dx, dy) / maxd;
      add(<Circle key={`d${x}-${y}`} cx={f((x + 0.5) * cell)} cy={f((y + 0.5) * cell)} r={f(cell * 0.46 * (0.18 + 0.82 * (1 - d)))} fill={d > 0.62 ? P[2] : P[1]} />);
    }
  } else if (kind === 'leaves') {
    let d = `M${w * 0.5} ${h * 0.96}`;
    for (let i = 1; i <= 20; i++) d += `L${f(w * 0.5 + Math.sin((i / 20) * 2) * w * 0.07)} ${f(h * (0.96 - (i / 20) * 0.84))}`;
    add(<Path key="stem" d={d} stroke={P[4]} strokeWidth={S * 0.012} fill="none" />);
    for (let i = 0; i < 9; i++) {
      const t = i / 8, sd = i % 2 ? 1 : -1, x = w * 0.5 + Math.sin(t * 2) * w * 0.07, y = h * (0.9 - t * 0.74);
      add(
        <G key={`l${i}`} transform={`translate(${f(x)} ${f(y)}) rotate(${f(((sd * -0.95 - 0.1) * 180) / Math.PI)})`}>
          <Ellipse cx={f(sd * S * 0.16 * (1 - t * 0.3))} cy={0} rx={f(S * 0.17 * (1 - t * 0.3))} ry={f(S * 0.065)} fill={P[1 + (i % 3)]} />
        </G>,
      );
    }
  } else if (kind === 'horizon') {
    add(<Circle key="c" cx={w * 0.5} cy={h * 0.5} r={S * 0.3} fill={P[1]} />);
    add(<Rect key="g" x={0} y={h * 0.5} width={w} height={h * 0.5} fill={P[0]} />);
    add(<Rect key="l" x={0} y={h * 0.5} width={w} height={S * 0.012} fill={P[2]} />);
    for (let i = 1; i <= 3; i++) add(<Rect key={`r${i}`} x={w * 0.12} y={h * (0.5 + i * 0.09)} width={w * 0.76} height={S * 0.006} fill={P[3]} />);
    add(<Circle key="s" cx={w * 0.8} cy={h * 0.14} r={S * 0.035} fill={P[2]} />);
  } else if (kind === 'moons') {
    for (let i = 0; i < 24; i++) add(<Circle key={`st${i}`} cx={f(r() * w)} cy={f(r() * h * 0.55)} r={f(S * 0.006 + r() * S * 0.006)} fill={P[3]} />);
    add(<Circle key="m1" cx={w * 0.5} cy={h * 0.33} r={S * 0.24} fill={P[1]} />);
    add(<Circle key="m2" cx={w * 0.5} cy={h * 0.7} r={S * 0.16} fill={P[2]} />);
    add(<Circle key="m3" cx={w * 0.5 + S * 0.07} cy={h * 0.7 - S * 0.03} r={S * 0.14} fill={P[0]} />);
  } else if (kind === 'grid') {
    let xx = 0, y = 0, i = 0;
    for (i = 0; xx < w; i++) { const bw = w * (0.04 + r() * 0.11); add(<Rect key={`v${i}`} x={f(xx)} y={0} width={f(bw)} height={h} fill={P[1 + (i % 3)]} opacity={0.55} />); xx += bw + w * 0.02; }
    for (i = 0; y < h; i++) { const bh = h * (0.04 + r() * 0.11); add(<Rect key={`q${i}`} x={0} y={f(y)} width={w} height={f(bh)} fill={P[1 + ((i + 1) % 3)]} opacity={0.55} />); y += bh + h * 0.02; }
  }
  void k;
  return out;
}

/** A tiny blurred copy of a Cloudinary picture (about 1 KB), the way Vulttra does it: it arrives at once and holds the place while the
 *  real picture loads and fades in over it, so there is never a spinner or an empty hole. Not a Cloudinary address: no placeholder. */
function tinyBlur(url: string): string | undefined {
  return url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_limit,w_40,e_blur:200,q_30,f_jpg/') : undefined;
}

/** `small`: for grids and lists. Uses the server's small copy (a few dozen KB instead of a full-size picture), so a grid of many
 *  pictures scrolls smoothly and does not run the phone out of memory. Detail screens leave it off and get the full picture. */
export function ArtImage({ art, style, fill, small }: { art: Pick<Artwork, 'art' | 'imageUrl' | 'thumbUrl' | 'ratio' | 'title'>; style?: StyleProp<ViewStyle>; fill?: boolean; small?: boolean }) {
  const [rw, rh] = art.ratio;
  const box: StyleProp<ViewStyle> = [fill ? { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' } : { width: '100%', aspectRatio: rw / rh, overflow: 'hidden' }, style];
  if (art.imageUrl) {
    const uri = small && art.thumbUrl ? art.thumbUrl : art.imageUrl;
    // Lazy, like Vulttra: the blurred scrap of the picture shows first (the small copy the grid already loaded, when there is one, else a
    // tiny blurred one), then the real picture fades in over it. Nothing spins.
    const first = small ? tinyBlur(art.thumbUrl ?? art.imageUrl) : art.thumbUrl ?? tinyBlur(art.imageUrl);
    const holder = first === uri ? undefined : first;  // the same address twice can leave nothing showing
    // expo-image keeps pictures it has loaded (memory and disk), fades them in, and reuses a recycled list cell cleanly (recyclingKey).
    // "contain": the whole picture is always shown, never trimmed. The box is already the picture's own shape, so nothing is left over.
    return <Image source={{ uri }} placeholder={holder ? { uri: holder } : undefined} placeholderContentFit="contain" recyclingKey={uri} accessibilityLabel={art.title} style={box as never} contentFit="contain" transition={220} cachePolicy="memory-disk" />;
  }
  const W = 300, H = Math.round((300 * rh) / rw);
  const a = art.art!;
  return (
    <View style={box} accessible accessibilityLabel={art.title}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        {scene(a.kind, a.palette, a.seed, W, H)}
      </Svg>
    </View>
  );
}
