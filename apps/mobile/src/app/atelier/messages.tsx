import { useCallback, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Card, Loaded, Page, Pill, Says, problemOf } from '@/components/StaffUI';
import { Button, Field, Note, Text } from '@/components/ui';
import { answerChat, deleteChat, getChat, getChats, type Chat, type ChatDetail } from '@/lib/staff';
import { useTheme } from '@/lib/theme';

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const EVERY = 5000; // new messages show while the screen is open, without pulling to refresh

/** What people write in the chat on uncollos.site, answered from here. An alert opens the conversation it is about (?id=). */
export default function Messages() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { c } = useTheme();
  const [open, setOpen] = useState(id ?? '');
  const [list, setList] = useState<Chat[] | null>(null);
  const [chat, setChat] = useState<ChatDetail | null>(null);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');

  const load = useCallback(() => {
    const work = open ? getChat(open).then(setChat) : getChats().then(setList);
    return work.then(() => setError('')).catch((e: unknown) => setError(problemOf(e)));
  }, [open]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), EVERY);
    return () => clearInterval(timer);
  }, [load]));

  const show = (next: string) => { setChat(null); setAnswer(''); setSays(''); setError(''); setOpen(next); };

  const send = async () => {
    if (!answer.trim() || !open) return;
    setBusy(true); setSays('');
    try { setChat(await answerChat(open, answer.trim())); setAnswer(''); }
    catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };

  const remove = () => Alert.alert('Delete this conversation?', 'It cannot be undone.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void deleteChat(open).then(() => show('')).catch((e: unknown) => setSays(problemOf(e))) },
  ]);

  if (!open) {
    return (
      <Page title="Messages">
        <Loaded data={list} error={error} reload={() => void load()}>
          {(rows) => (rows.length ? (
            <>
              {rows.map((m) => (
                <Card key={m.id} label={`Conversation with ${m.name || m.email || 'a visitor'}`} onPress={() => show(m.id)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text weight={800} size={14} lines={1} style={{ flex: 1 }}>{m.name || m.email || 'A visitor'}</Text>
                    {m.unread ? <Pill label="New" on /> : null}
                    <Text color="muted" size={11} weight={600}>{when(m.lastAt)}</Text>
                  </View>
                  <Text color="muted" size={12} weight={500} lines={2}>{m.preview}</Text>
                </Card>
              ))}
            </>
          ) : <Note>No messages yet. When someone writes in the chat on uncollos.site, it shows here and your phone is alerted.</Note>)}
        </Loaded>
      </Page>
    );
  }

  return (
    <Page title="Conversation">
      <Button label="All messages" variant="soft" height={38} onPress={() => show('')} />
      <Loaded data={chat} error={error} reload={() => void load()}>
        {(d) => (
          <>
            <View style={{ gap: 2 }}>
              <Text weight={800} size={18}>{d.name || 'A visitor'}</Text>
              {d.email ? <Text color="muted" size={12} weight={600}>{d.email}</Text> : <Text color="muted" size={12} weight={600}>Left no email address</Text>}
            </View>
            {d.messages.map((m, i) => (
              <View key={i} style={{ alignSelf: m.fromStaff ? 'flex-end' : 'flex-start', maxWidth: '85%', gap: 3 }}>
                <View style={{ backgroundColor: m.fromStaff ? c.accent : c.card, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 }}>
                  <Text size={14} weight={500} color={m.fromStaff ? 'artInk' : 'ink'}>{m.body}</Text>
                </View>
                <Text color="muted" size={10} weight={600} align={m.fromStaff ? 'right' : 'left'}>{when(m.at)}</Text>
              </View>
            ))}
            <Field value={answer} onChangeText={setAnswer} placeholder="Your answer" maxLength={1000} multiline style={{ height: 96, paddingTop: 14, textAlignVertical: 'top' }} />
            <Says text={says} />
            <Button label={busy ? 'Sending…' : 'Send'} disabled={busy || !answer.trim()} onPress={() => void send()} />
            {d.email ? <Button label="Write an email instead" variant="line" height={42} onPress={() => void Linking.openURL(`mailto:${d.email}?subject=Your%20message%20to%20Uncollos`)} /> : null}
            <Button label="Delete conversation" variant="line" height={42} onPress={remove} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
