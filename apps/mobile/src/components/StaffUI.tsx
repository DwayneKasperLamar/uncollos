// The small pieces every Atelier screen on the phone shares: a page with a back button, a loader, a switch row, a status pill.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text, tap } from '@/components/ui';
import { Icon } from '@/components/icons';
import type { Me } from '@/lib/staff';
import { useTheme } from '@/lib/theme';

/** Who is using the Atelier now. Set by the Atelier's own layout. */
export const StaffContext = createContext<Me | null>(null);
export const useMe = () => useContext(StaffContext);
export const useIsSuper = () => useContext(StaffContext)?.role === 'super_admin';

export const problemOf = (e: unknown, otherwise = 'Something went wrong. Try again.') => (e instanceof Error && e.message ? e.message : otherwise);

/** Loads something every time the screen comes into view. `error` is the server's own words. */
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    fn().then(setData).catch((e: unknown) => setError(problemOf(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(load);
  return { data, setData, error, reload: load };
}

export function Page({ title, children, scroll = true }: { title: string; children: ReactNode; scroll?: boolean }) {
  return (
    <Screen>
      <SubHeader title={title} />
      {scroll ? <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 60, gap: 12 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView> : children}
    </Screen>
  );
}

/** Shows the loading state or the server's problem, or the content once it has come. */
export function Loaded<T>({ data, error, reload, children }: { data: T | null; error: string; reload: () => void; children: (d: T) => ReactNode }) {
  if (data) return <>{children(data)}</>;
  if (error) {
    return (
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 50, paddingHorizontal: 24 }}>
        <Icon name="wifiOff" size={36} color="muted" />
        <Text weight={700} size={13} align="center">{error}</Text>
        <Button label="Try again" variant="soft" height={42} onPress={reload} style={{ paddingHorizontal: 28 }} />
      </View>
    );
  }
  return <ActivityIndicator style={{ marginTop: 50 }} />;
}

export function Pill({ label, on }: { label: string; on?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: on ? c.glassAccent : c.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Text weight={800} size={10}>{label}</Text>
    </View>
  );
}

export function Card({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const { c } = useTheme();
  const style = { backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 10 };
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [style, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      {children}
    </Pressable>
  );
}

export function SwitchRow({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight={700} size={13}>{label}</Text>
        {hint ? <Text color="muted" size={11} weight={500}>{hint}</Text> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ false: c.off, true: c.accent }} thumbColor={c.paper} />
    </View>
  );
}

/** One line of red-ish words when the server says no, or a quiet line when it says yes. */
export function Says({ text, good }: { text: string; good?: boolean }) {
  if (!text) return null;
  return <Text size={12} weight={700} color={good ? 'good' : 'bad'}>{text}</Text>;
}

export function Chips({ children }: { children: ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>{children}</ScrollView>;
}
