// Chats with the Uncollos team, inside the app. A person at Uncollos answers (no AI). A chat is about one thing: a piece of furniture
// (which is ordered through a chat), a piece of art, or nothing in particular. The server keeps the messages; this file only asks it.
import { staffCall as signedIn } from './http';

export type ChatKind = 'furniture' | 'art' | 'general';
export type Line = { fromStaff: boolean; body: string; at: string };
export type MyChat = { id: string; subjectKind: ChatKind; subjectId: string; subjectTitle: string; lastAt: string; preview: string; unread: boolean };
export type Thread = MyChat & { messages: Line[] };

export const listChats = () => signedIn<MyChat[]>('GET', '/v1/me/chats');
export const getChat = (id: string) => signedIn<Thread>('GET', `/v1/me/chats/${encodeURIComponent(id)}`);
/** The chat already open about this thing, or null when there is none yet. */
export const findChat = (kind: ChatKind, subjectId: string) =>
  signedIn<Thread | null>('GET', `/v1/me/chats/about/${kind}?subject_id=${encodeURIComponent(subjectId)}`);
export const sendMessage = (kind: ChatKind, subjectId: string, body: string) =>
  signedIn<Thread>('POST', '/v1/me/chats', { subjectKind: kind, subjectId, body });

/** Questions people tend to ask, offered as one-tap starts. */
export const STARTERS: Record<ChatKind, string[]> = {
  furniture: ['How long will it take to make?', 'What wood colours can I pick?', 'What would it cost?', 'Can you change the size?'],
  art: ['Which frame suits this piece?', 'Can I see the colours in daylight?', 'How long is delivery?'],
  general: ['I have a question about my order', 'Can you make something for me?'],
};
