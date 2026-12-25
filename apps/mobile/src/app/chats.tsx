import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text, tap } from '@/components/ui';
import { listChats, type MyChat } from '@/lib/chat';
import { useTheme } from '@/lib/theme';

const WORDS = { furniture: 'Furniture', art: 'Art', general: 'A question' } as const;

/** You > Messages: every chat with the Uncollos team, newest first. A dot marks an answer not yet read. */
export default function Chats() {
  const router = useRouter();
  const { c } = useTheme();
  const [chats, setChats] = useState<MyChat[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    setFailed(false);
    listChats().then(setChats).catch(() => setFailed(true));
  }, []));
  const open = (href: string) => { tap(); router.push(href as Href); };

  return (
    <Screen>
      <SubHeader title="Messages" />
      <FlatList
        data={chats ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 8 }}
        ListHeaderComponent={
          <Button label="Ask us something" variant="soft" icon={<Icon name="chat" size={18} />} onPress={() => open('/chat/new?kind=general')} style={{ marginBottom: 8 }} />
        }
        ListEmptyComponent={
          <View style={{ alignItems: 'center', gap: 8, paddingTop: 50, paddingHorizontal: 30 }}>
            <Icon name="chat" size={38} color="muted" />
            <Text weight={800} size={15}>{failed ? 'Could not load your messages' : chats ? 'No messages yet' : 'Loading…'}</Text>
            {chats && !failed ? <Text color="muted" size={12} align="center">Ask about a piece of furniture or art from its page, or ask us anything above. A person answers.</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`${WORDS[item.subjectKind]} ${item.subjectTitle}${item.unread ? ', new answer' : ''}`} onPress={() => open(`/chat/${item.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={item.subjectKind === 'furniture' ? 'armchair' : item.subjectKind === 'art' ? 'art' : 'chat'} size={19} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text weight={800} size={14} lines={1}>{item.subjectTitle || WORDS[item.subjectKind]}</Text>
              <Text color="muted" size={12} lines={1}>{item.preview}</Text>
            </View>
            {item.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} /> : null}
          </Pressable>
        )}
      />
    </Screen>
  );
}
