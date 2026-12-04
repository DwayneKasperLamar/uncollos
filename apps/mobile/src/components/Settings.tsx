// The building blocks of the You screen and the small screens it opens (Appearance, Notifications).
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon, type IconName } from '@/components/icons';
import { RoundButton, Text } from '@/components/ui';
import { useTheme } from '@/lib/theme';

/** `action` rows do something right away (Log out), so they get no arrow; the others open a screen. */
export function Row({ icon, label, hint, dim, onPress, last, selected, action }: {
  icon?: IconName; label: string; hint?: string; dim?: boolean; onPress?: () => void; last?: boolean; selected?: boolean; action?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }}
      disabled={!onPress} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      {icon ? <Icon name={icon} size={18} color={dim ? 'muted' : 'ink'} /> : null}
      <Text weight={700} size={13} color={dim ? 'muted' : 'ink'} style={{ flex: 1 }}>{label}</Text>
      {hint ? <Text color="muted" size={11}>{hint}</Text> : null}
      {selected ? <Icon name="check" size={16} /> : null}
      {onPress && selected === undefined && !dim && !action ? <Icon name="next" size={16} color="muted" /> : null}
    </Pressable>
  );
}

export function Group({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' }}>{children}</View>;
}

/** Top bar of a screen opened from the You screen: a back button and a title. */
export function SubHeader({ title }: { title: string }) {
  const router = useRouter();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/you'));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
      <RoundButton label="Back" onPress={goBack}><Icon name="back" size={18} /></RoundButton>
      <Text weight={800} size={17} accessibilityRole="header">{title}</Text>
      <View style={{ width: 38 }} />
    </View>
  );
}
