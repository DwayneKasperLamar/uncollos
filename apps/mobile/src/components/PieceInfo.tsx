// The facts about a piece (artist, date made, copies sold) and, when partner stores hold it, where to go and get it.
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Button, Text, money, tap } from './ui';
import { BASE_URL } from '@/lib/http';
import { imComing } from '@/lib/stores';
import { real } from '@/lib/text';
import { useTheme } from '@/lib/theme';
import type { Artwork, StoreHolding } from '@/lib/types';

const day = (iso?: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function Line({ k, v, onPress }: { k: string; v: string; onPress?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text color="muted" size={12} weight={600}>{k}</Text>
      {onPress ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${v}. Open the artist's page`} hitSlop={8} onPress={() => { tap(); onPress(); }} style={{ flexShrink: 1 }}>
          <Text size={12} weight={800} align="right" style={{ textDecorationLine: 'underline' }}>{v}</Text>
        </Pressable>
      ) : <Text size={12} weight={800} align="right" style={{ flexShrink: 1 }}>{v}</Text>}
    </View>
  );
}

export function AboutPiece({ art }: { art: Artwork }) {
  const { c } = useTheme();
  const router = useRouter();
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 7 }}>
      <Text weight={800} size={14}>About this piece</Text>
      <Line k="Artist" v={real(art.creatorName) ? art.creatorName : 'Uncollos'} onPress={art.creatorId ? () => router.push(`/artist/${art.creatorId}` as Href) : undefined} />
      {art.madeOn ? <Line k="Made" v={day(art.madeOn)} /> : null}
      {art.editionSize ? <Line k="Edition" v={art.editionSize === 1 ? 'Single release' : `${art.sold ?? 0} of ${art.editionSize} sold`} /> : null}
      {art.editionSize && art.editionSize > 1 ? <Line k="Left" v={`${art.left ?? 0} ${art.left === 1 ? 'copy' : 'copies'}`} /> : null}
      <Line k="Album" v={art.category || '–'} />
      {art.ownerVerified ? <Line k="Owner" v="Verified" /> : null}
      {BASE_URL ? (
        <View style={{ flexDirection: 'row', gap: 18, paddingTop: 4 }}>
          {!art.creatorId && !art.ownerVerified ? (
            <Pressable accessibilityRole="link" accessibilityLabel="Is this yours? Claim this piece" hitSlop={8} onPress={() => { tap(); router.push(`/claim/${art.id}` as Href); }}>
              <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Is this yours?</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="link" accessibilityLabel="Report this piece" hitSlop={8} onPress={() => { tap(); router.push(`/report/${art.id}` as Href); }}>
            <Text color="muted" weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Report this piece</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const where = (h: StoreHolding) => `${h.street}, ${h.city}, ${h.state}`;

/** Stores that hold this exact piece. The buyer pays the store, never the app. */
export function InStores({ holders, onlyHere, artworkId, buyerName, onLocate, located }: { holders: StoreHolding[]; onlyHere: boolean; artworkId: string; buyerName: string; onLocate: () => Promise<boolean>; located: boolean }) {
  const { c } = useTheme();
  const [told, setTold] = useState<string[]>([]);  // stores already told this visit
  const [note, setNote] = useState('');
  const [finding, setFinding] = useState(false);
  const locate = async () => {
    setFinding(true); setNote('');
    if (!(await onLocate())) setNote('We could not get your location. Allow it for Uncollos in your phone settings, then try again.');
    setFinding(false);
  };
  const coming = async (h: StoreHolding) => {
    setNote('');
    try { await imComing(artworkId, h.storeId, buyerName, h.copyNo); setTold((t) => [...t, `${h.storeId}-${h.copyNo}`]); }
    catch { setNote('We could not tell the store. Sign in and try again.'); }
  };
  const near = holders.filter((h) => h.near);
  const shown = near.length ? near : onlyHere ? holders : [];
  if (holders.length === 0) return null;
  if (shown.length === 0) {
    const states = [...new Set(holders.map((h) => h.state))].join(', ');
    return <Text color="muted" size={12} weight={600}>{`Also in partner stores in ${states}.`}</Text>;
  }
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 10, borderWidth: 1.5, borderColor: c.accent }}>
      <Text weight={800} size={14}>{near.length ? 'This piece is in a store near you' : 'This piece is only in partner stores'}</Text>
      <Text color="muted" size={12} weight={500}>{near.length ? 'Go there and pay the store. The app takes no payment for it.' : 'Every copy we sell has gone. These stores still have it. You pay the store, not the app.'}</Text>
      {shown.map((h) => (
        <View key={`${h.storeName}-${h.copyNo}`} style={{ backgroundColor: c.soft, borderRadius: 14, padding: 12, gap: 4 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text weight={800} size={13} style={{ flex: 1 }} lines={1}>{h.storeName}</Text>
            <Text weight={900} size={13}>{h.price != null ? money(h.price) : 'Ask the store'}</Text>
          </View>
          <Text color="muted" size={12} weight={500}>{where(h)}</Text>
          <Text color="muted" size={11} weight={600}>{`Copy ${h.copyNo}${h.distanceKm != null ? ` · ${h.distanceKm < 1 ? 'under 1' : Math.round(h.distanceKm)} km away` : ''}`}</Text>
          <View style={{ flexDirection: 'row', gap: 16, paddingTop: 4 }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`Directions to ${h.storeName}`} hitSlop={8} onPress={() => { tap(); Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.storeName} ${where(h)}`)}`).catch(() => {}); }}>
              <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Directions</Text>
            </Pressable>
            <Pressable accessibilityRole="link" accessibilityLabel={`Call ${h.storeName}`} hitSlop={8} onPress={() => { tap(); Linking.openURL(`tel:${h.phone.replace(/[^0-9+]/g, '')}`).catch(() => {}); }}>
              <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Call</Text>
            </Pressable>
          </View>
          <Button label={told.includes(`${h.storeId}-${h.copyNo}`) ? 'The store knows you are coming' : "I'm on my way"} variant="soft" height={40} disabled={told.includes(`${h.storeId}-${h.copyNo}`)} onPress={() => coming(h)} />
        </View>
      ))}
      {!located ? <Button label={finding ? 'Finding you…' : 'Use my location to check distance'} variant="line" height={40} disabled={finding} onPress={locate} /> : null}
      {note ? <Text color="bad" size={12} weight={600}>{note}</Text> : null}
    </View>
  );
}
