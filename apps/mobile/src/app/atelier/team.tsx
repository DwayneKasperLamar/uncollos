import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Card, Chips, Loaded, Page, Pill, Says, problemOf, useIsSuper, useLoad, useMe } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { addMember, getTeam, removeMember, type Role, type TeamAnswer } from '@/lib/staff';

export default function Team() {
  const isSuper = useIsSuper();
  const me = useMe();
  const { data, setData, error, reload } = useLoad(getTeam);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('admin');
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  if (!isSuper) return <Page title="Team"><Note>Only a super admin can see or change the team.</Note></Page>;
  const run = async (fn: () => Promise<TeamAnswer>, after?: () => void) => {
    setBusy(true); setSays('');
    try { setData(await fn()); after?.(); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Team">
      <Loaded data={data} error={error} reload={reload}>
        {(t) => !t.ready ? <Note>The team list is not set up yet. The server sets it up when it starts.</Note> : (
          <View style={{ gap: 12 }}>
            <Card>
              {t.members.map((m) => (
                <View key={m.email} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text weight={700} size={13} lines={1}>{m.email}</Text>
                    <Text color="muted" size={11} weight={500}>{m.fixed ? 'Kept on the server' : m.addedBy ? `Added by ${m.addedBy}` : ''}</Text>
                  </View>
                  <Pill label={m.role === 'super_admin' ? 'Super admin' : 'Admin'} on={m.role === 'super_admin'} />
                  {!m.fixed && m.email !== me?.email ? (
                    <Button label={m.role === 'admin' ? 'Make super admin' : 'Make admin'} variant="soft" height={34} disabled={busy} style={{ paddingHorizontal: 10 }}
                      onPress={() => run(() => addMember(m.email, m.role === 'admin' ? 'super_admin' : 'admin'))} />
                  ) : null}
                  {!m.fixed && m.email !== me?.email ? (
                    <Button label="Remove" variant="line" height={34} disabled={busy} style={{ paddingHorizontal: 12 }}
                      onPress={() => Alert.alert(`Remove ${m.email}?`, 'They lose the Atelier straight away.', [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => run(() => removeMember(m.email)) }])} />
                  ) : null}
                </View>
              ))}
            </Card>
            <Card>
              <Text weight={800} size={14}>Add someone</Text>
              <Field placeholder="their@email.com" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
              <Chips>
                <Chip label="Admin" on={role === 'admin'} onPress={() => setRole('admin')} />
                <Chip label="Super admin" on={role === 'super_admin'} onPress={() => setRole('super_admin')} />
              </Chips>
              <Text color="muted" size={11} weight={500}>{role === 'admin' ? 'An admin can do orders, add pictures, edit pieces and the Home page.' : 'A super admin can also change prices, delete things and manage this team.'}</Text>
              <Says text={says} />
              <Button label="Add" disabled={busy || !email.includes('@')} onPress={() => run(() => addMember(email.trim(), role), () => setEmail(''))} />
            </Card>
            <Note>They sign up in the app with this same email, and confirm it. Then the Atelier appears in their You tab.</Note>
          </View>
        )}
      </Loaded>
    </Page>
  );
}
