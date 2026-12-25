import { type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text as RNText, TextInput, View, type StyleProp, type TextStyle, type ViewStyle, type TextInputProps } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import { radius } from '@/lib/tokens';

const FONT = { 500: 'Epilogue_500Medium', 600: 'Epilogue_600SemiBold', 700: 'Epilogue_700Bold', 800: 'Epilogue_800ExtraBold', 900: 'Epilogue_900Black' } as const;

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

/**
 * The see-through layer behind every button: blurred, a thin edge, and for the main action tinted yellow.
 * Put it first inside a Pressable that has a size; it fills it. On Android the blur needs extra wiring (UN-005),
 * so there it is the same tint without the blur.
 */
export function GlassFill({ accent, round = radius.pill }: { accent?: boolean; round?: number }) {
  const { c, dark } = useTheme();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: round, overflow: 'hidden', borderWidth: 1, borderColor: accent ? c.glassAccentLine : c.glassLine }]}>
      <BlurView intensity={Platform.OS === 'android' ? 0 : 40} tint={dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { backgroundColor: accent ? c.glassAccent : c.glass }]} />
    </View>
  );
}

type ButtonProps = { label: string; onPress?: () => void; variant?: 'primary' | 'line' | 'soft'; icon?: ReactNode; right?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; height?: number };

export function Button({ label, onPress, variant = 'primary', icon, right, disabled, style, height = 50 }: ButtonProps) {
  // Every button is glass. The main one ('primary') is yellow glass; 'soft' and 'line' are plain glass.
  const fg: ColorName = 'ink';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [
        { height, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: right ? 'space-between' : 'center', gap: 8, paddingHorizontal: right ? 22 : 18, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}
    >
      <GlassFill accent={variant === 'primary'} />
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

export function Chip({ label, on, soon, onPress }: { label: string; on?: boolean; soon?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!soon }}
      disabled={soon}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => ({ height: 36, paddingHorizontal: 15, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', opacity: soon ? 0.45 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <GlassFill accent={!!on} />
      <Text weight={on ? 800 : 700} size={12}>{soon ? `${label} · Soon` : label}</Text>
    </Pressable>
  );
}

// `tone` is kept so existing screens still compile; every round button is glass now, over a picture or not.
export function RoundButton({ children, label, onPress, size = 38, accent }: { children: ReactNode; label: string; onPress?: () => void; size?: number; tone?: 'soft' | 'over'; accent?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress?.(); }} hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.93 : 1 }] })}>
      <GlassFill accent={accent} round={size / 2} />
      {/* in a View so an icon always paints above the glass layer, on the web too */}
      <View pointerEvents="none" style={{ alignItems: 'center', justifyContent: 'center' }}>{children}</View>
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
/** A furniture price: 0 means none yet, agreed in a chat. */
export const furniturePrice = (n: number) => (n > 0 ? money(n) : 'Asking price');
