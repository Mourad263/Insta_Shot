import Svg, { Circle, Ellipse, Line, Path } from 'react-native-svg';

/** Vector globe (own drawing, no icon font or third-party artwork). Not directional: never mirrored. */
export function GlobeIcon({ size = 22, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false} testID="globe-icon">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={1.8} />
      <Ellipse cx={12} cy={12} rx={4} ry={9} stroke={color} strokeWidth={1.6} />
      <Line x1={3} y1={12} x2={21} y2={12} stroke={color} strokeWidth={1.6} />
      <Path d="M5 7.5h14M5 16.5h14" stroke={color} strokeWidth={1.4} strokeLinecap="round" />
    </Svg>
  );
}
