// Draws one view of the 3D frame (the maths is in lib/frame3d) with react-native-svg.
import { useMemo } from 'react';
import Svg, { G, Image as SvgImage, Polygon } from 'react-native-svg';
import { PICTURE_UNITS, buildModel, draw, type Scene, type Shape, type View } from '@/lib/frame3d';

// A hairline of the same colour round each piece hides the seam between neighbours.
const pieces = (list: Shape[], prefix: string) => list.map((s, i) => <Polygon key={`${prefix}${i}`} points={s.points} fill={s.fill} stroke={s.fill} strokeWidth={0.7} strokeLinejoin="round" />);

export function Frame3D({ scene, view, picture, width, height, shadeColor, onPictureLoad }: {
  scene: Scene; view: View; picture: string; width: number; height: number; shadeColor: string; onPictureLoad?: () => void;
}) {
  const model = useMemo(() => buildModel(scene), [scene]);
  const d = draw(model, view, width, height, scene.ratio);
  return (
    <Svg width={width} height={height}>
      {pieces(d.mat, 'm')}
      {d.facing ? (
        <G transform={`matrix(${d.picture.join(' ')})`}>
          <SvgImage href={{ uri: picture }} x={0} y={0} width={PICTURE_UNITS} height={PICTURE_UNITS / scene.ratio} preserveAspectRatio="none" onLoad={onPictureLoad} />
        </G>
      ) : null}
      {d.shade > 0.01 ? <Polygon points={d.outline} fill={shadeColor} opacity={d.shade} /> : null}
      {pieces(d.faces, 'f')}
    </Svg>
  );
}
