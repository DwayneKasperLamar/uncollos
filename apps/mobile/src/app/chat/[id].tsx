import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Chip, Note, Text, tap } from '@/components/ui';
import { STARTERS, findChat, getChat, sendMessage, type ChatKind, type Thread } from '@/lib/chat';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

const LOOK_AGAIN_MS = 8000; // while the chat is open, new answers are fetched this often

/**
 * A chat with the Uncollos team. Opened as /chat/<id> (from the list or an alert) or /chat/new?kind=furniture&subject=<id>&title=<name>,
 * which carries on the chat already open about that piece. A person answers, and the answer also arrives as an alert.
 */
export default function ChatPage() {
  const params = useLocalSearchParams<{ id: string; kind?: string; subject?: string; title?: string; ask?: string }>();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const kind: ChatKind = params.kind === 'furniture' || params.kind === 'art' ? params.kind : 'general';
  const [thread, setThread] = useState<Thread | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(params.ask ?? '');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  const chatId = thread?.id ?? (params.id !== 'new' ? params.id : '');
  const load = useCallback(async () => {
    try {
      const found = chatId ? await getChat(chatId) : await findChat(kind, params.subject ?? '');
      if (found) setThread(found);
      setProblem('');
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Could not load the chat.'); }
    setLoading(false);
  }, [chatId, kind, params.subject]);

  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => { void load(); }, LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [load]));
  useEffect(() => { setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50); }, [thread?.messages.length]);

  const send = async (text: string) => {
    const body = text.trim();
    if (!body || sending) return;
    tap(); setSending(true); setProblem('');
    try {
      const k = thread?.subjectKind ?? kind;
      const subject = thread?.subjectId ?? params.subject ?? '';
      setThread(await sendMessage(k, subject, body));
      setDraft('');
    } catch (e) { setProblem(e instanceof Error ? e.message : 'That did not send. Try again.'); }
    setSending(false);
  };

  const title = thread?.subjectTitle || params.title || '';
  const messages = thread?.messages ?? [];
  const usedKind = thread?.subjectKind ?? kind;

  return (
    <Screen bottom={false}>
      <SubHeader title="Chat with Uncollos" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 10 }} keyboardShouldPersistTaps="handled">
          {title ? (
            <View style={{ alignSelf: 'center', backgroundColor: c.soft, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 }}>
              <Text weight={700} size={12} color="muted">About: {title}</Text>
            </View>
          ) : null}
          <Note>
            {usedKind === 'furniture'
              ? 'A person at Uncollos answers here. Every piece of furniture is made once you order it, so this is where we agree the wood, the colour, the size, the price and how long it takes.'
              : 'A person at Uncollos answers here, usually within a day. You get an alert when we reply.'}
          </Note>
          {loading && !thread ? <Text color="muted" size={12} align="center">Loading…</Text> : null}
          {messages.map((m, i) => (
            <View key={`${m.at}-${i}`} style={{ alignSelf: m.fromStaff ? 'flex-start' : 'flex-end', maxWidth: '82%', gap: 2 }}>
              <View style={{ backgroundColor: m.fromStaff ? c.soft : c.primary, borderRadius: 18, borderBottomLeftRadius: m.fromStaff ? 6 : 18, borderBottomRightRadius: m.fromStaff ? 18 : 6, paddingHorizontal: 14, paddingVertical: 10 }}>
                <Text size={14} weight={500} color={m.fromStaff ? 'ink' : 'onPrimary'} style={{ lineHeight: 20 }}>{m.body}</Text>
              </View>
              <Text size={10} color="muted" align={m.fromStaff ? 'left' : 'right'}>{m.fromStaff ? 'Uncollos · ' : ''}{when(m.at)}</Text>
            </View>
          ))}
          {messages.length === 0 && !loading ? (
            <View style={{ gap: 8, paddingTop: 6 }}>
              <Text weight={800} size={13}>Start with</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {STARTERS[usedKind].map((s) => <Chip key={s} label={s} onPress={() => setDraft(s)} />)}
              </View>
            </View>
          ) : null}
          {problem ? <Text color="bad" size={12} align="center">{problem}</Text> : null}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10), borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.bg }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message"
            placeholderTextColor={c.muted}
            multiline
            maxLength={1000}
            accessibilityLabel="Message"
            style={{ flex: 1, minHeight: 46, maxHeight: 130, borderRadius: 23, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 12, backgroundColor: c.soft, color: c.ink, fontFamily: 'Epilogue_600SemiBold', fontSize: 14 }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!draft.trim() || sending} onPress={() => void send(draft)}
            style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: draft.trim() && !sending ? c.accent : c.soft }}>
            <Icon name="send" size={19} color={draft.trim() && !sending ? 'artInk' : 'muted'} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function when(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}
