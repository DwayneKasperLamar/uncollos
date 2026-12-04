import { type ReactNode } from 'react';
import { Pressable, Text as RNText, TextInput, View, type StyleProp, type TextStyle, type ViewStyle, type TextInputProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import { radius } from '@/lib/tokens';

const FONT = { 500: 'WorkSans_500Medium', 600: 'WorkSans_600SemiBold', 700: 'WorkSans_700Bold', 800: 'WorkSans_800ExtraBold', 900: 'WorkSans_900Black' } as const;

type TextProps = { children: ReactNode; size?: number; weight?: keyof typeof FONT; color?: ColorName; style?: StyleProp<TextStyle>; lines?: number; align?: 'left' | 'center' | 'right'; accessibilityRole?: 'header' | 'link' | 'text' };

export function Text({ children, size = 14, weight = 600, color = 'ink', style, lines, align, accessibilityRole }: TextProps) {
  const { c } = useTheme();
  return (
    <RNText numberOfLines={lines} accessibilityRole={accessibilityRole} style={[{ fontFamily: FONT[weight], fontSize: size, color: c[color], textAlign: align, lineHeight: Math.round(size * 1.3) }, style]}>
      {children}
    </RNText>
  );
}

export function tap() {
  Haptics.selectionAsync().catch(() => {});
}

type ButtonProps = { label: string; onPress?: () => void; variant?: 'primary' | 'line' | 'soft'; icon?: ReactNode; right?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; height?: number };

export function Button({ label, onPress, variant = 'primary', icon, right, disabled, style, height = 50 }: ButtonProps) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.primary : variant === 'soft' ? c.soft : 'transparent';
  const fg: ColorName = variant === 'primary' ? 'onPrimary' : 'ink';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        { height, borderRadius: radius.pill, backgroundColor: bg, borderWidth: variant === 'line' ? 1.5 : 0, borderColor: c.line, flexDirection: 'row', alignItems: 'center', justifyContent: right ? 'space-between' : 'center', gap: 8, paddingHorizontal: right ? 22 : 18, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icon}
        <Text weight={800} size={14} color={fg}>{label}</Text>
      </View>
      {right ? <Text weight={800} size={14} color={fg}>{right}</Text> : null}
    </Pressable>
  );
}

export function Field({ error, style, ...props }: TextInputProps & { error?: boolean }) {
  const { c } = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.muted}
      {...props}
      style={[{ height: 52, borderRadius: radius.field, paddingHorizontal: 16, backgroundColor: c.soft, color: c.ink, fontFamily: FONT[600], fontSize: 14, borderWidth: 1.5, borderColor: error ? c.bad : 'transparent' }, style]}
    />
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => ({ height: 36, paddingHorizontal: 15, borderRadius: radius.pill, backgroundColor: on ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <Text weight={700} size={12} color={on ? 'onPrimary' : 'ink'}>{label}</Text>
    </Pressable>
  );
}

export function RoundButton({ children, label, onPress, size = 38, tone = 'soft' }: { children: ReactNode; label: string; onPress?: () => void; size?: number; tone?: 'soft' | 'over' }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress?.(); }} hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: tone === 'over' ? c.over : c.soft, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      {children}
    </Pressable>
  );
}

export function Note({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.off, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }}>
      <Text size={11} weight={500} color="muted">{children}</Text>
    </View>
  );
}

export const money = (n: number) => '₦' + n.toLocaleString('en-US');
