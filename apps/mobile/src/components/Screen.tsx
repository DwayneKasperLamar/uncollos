import { type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/theme';

export function Screen({ children, style, bottom = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; bottom?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: bottom ? insets.bottom : 0 }, style]}>{children}</View>;
}
