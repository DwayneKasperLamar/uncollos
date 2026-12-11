import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { FilePick } from '@/components/FilePick';
import { Card, Chips, Loaded, Page, Pill, Says, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text, money } from '@/components/ui';
import { findMe } from '@/lib/location';
import { openPayment, returnLink } from '@/lib/orders';
import { addProduct, askForAlbum, checkAlbum, editProduct, getMyStore, markCopySold, payAlbum, priceCopy, readNotices, setStoreLocation, showProduct, type Holding, type MyStore, type ProductForm } from '@/lib/stores';
import type { StoreProduct } from '@/lib/types';

type Tab = 'albums' | 'shop' | 'products' | 'notices';

/** The store's own page: where its application stands and, once it is a partner, its albums, the pieces and goods it holds, and what it has been told. */
export default function MyStorePage() {
  const router = useRouter();
  const { data, setData, error, reload } = useLoad(getMyStore);
  const [tab, setTab] = useState<Tab>('albums');
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<MyStore>) => {
    setBusy(true); setSays('');
    try { setData(await fn()); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  const pay = async (saleId: string) => {
    setBusy(true); setSays('');
    try {
      const { payUrl } = await payAlbum(saleId, returnLink());
      await openPayment(payUrl);
      setData(await checkAlbum(saleId));
    } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  const locate = async () => {
    setSays('');
    const here = await findMe();
    if (!here) { setSays('We could not get your location. Allow it for Uncollos in your phone settings and try again.'); return; }
    await run(() => setStoreLocation(here.lat, here.lng));
  };
  const openNotices = () => { setTab('notices'); void readNotices().then(setData).catch(() => {}); };
  return (
    <Page title="My store">
      <Loaded data={data} error={error} reload={reload}>
        {(m) => !m.store ? (
          <View style={{ gap: 12 }}>
            <Note>You have not applied yet.</Note>
            <Button label="Become a partner store" onPress={() => router.push('/store/apply' as Href)} />
          </View>
        ) : m.store.status === 'waiting' ? (
          <Card>
            <Text weight={900} size={16}>Waiting for approval</Text>
            <Text color="muted" size={13} weight={500}>{`We have your application for ${m.store.name}. A person at Uncollos will look at it. Your answer shows here, and we email you.`}</Text>
          </Card>
        ) : m.store.status === 'declined' ? (
          <View style={{ gap: 12 }}>
            <Card>
              <Text weight={900} size={16}>Not approved</Text>
              {m.store.declineReason ? <Text size={13} weight={600}>{m.store.declineReason}</Text> : null}
              <Text color="muted" size={12} weight={500}>You can fix what was wrong and send the application again.</Text>
            </Card>
            <Button label="Apply again" variant="soft" onPress={() => router.push('/store/apply' as Href)} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {m.store.photoUrl ? <Image source={{ uri: m.store.photoUrl }} style={{ width: 54, height: 54, borderRadius: 12 }} accessibilityLabel="Your store" /> : null}
                <View style={{ flex: 1 }}>
                  <Text weight={900} size={16} lines={1}>{m.store.name}</Text>
                  <Text color="muted" size={12} weight={500} lines={2}>{`${m.store.street}, ${m.store.city}, ${m.store.state}`}</Text>
                </View>
                <Pill label="Partner" on />
              </View>
              {m.store.lat == null ? (
                <>
                  <Text color="muted" size={12} weight={500}>Customers near you cannot find your shop on the map yet. Stand in your shop and tap below.</Text>
                  <Button label="Set where my shop is" variant="soft" height={42} disabled={busy} onPress={locate} />
                </>
              ) : <Text size={12} weight={700} color="good">Your shop is on the map.</Text>}
            </Card>
            <Chips>
              <Chip label="Albums" on={tab === 'albums'} onPress={() => setTab('albums')} />
              <Chip label={`In my store ${m.holdings.filter((h) => !h.sold).length}`} on={tab === 'shop'} onPress={() => setTab('shop')} />
              <Chip label={`My goods ${m.products.length}`} on={tab === 'products'} onPress={() => setTab('products')} />
              <Chip label={m.unread ? `Notices ${m.unread}` : 'Notices'} on={tab === 'notices'} onPress={openNotices} />
            </Chips>
            <Says text={says} />
            {tab === 'albums' ? (
              <View style={{ gap: 10 }}>
                <Note>An album is one to ten pieces. You get one copy of every piece. We set the price; you pay with Paystack and the pieces appear under In my store.</Note>
                {m.albums.length === 0 ? <Note>No album is ready for stores right now.</Note> : m.albums.map((a) => (
                  <Card key={a.name}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flexDirection: 'row', gap: 4 }}>{a.covers.slice(0, 3).map((u) => <Image key={u} source={{ uri: u }} resizeMode="contain" style={{ width: 38, height: 48, borderRadius: 8 }} />)}</View>
                      <View style={{ flex: 1 }}>
                        <Text weight={800} size={14} lines={1}>{a.name}</Text>
                        <Text color="muted" size={11} weight={600}>{`${a.pieces} ${a.pieces === 1 ? 'piece' : 'pieces'}`}</Text>
                      </View>
                    </View>
                    <Button label={a.requested ? 'Asked. We will set the price' : 'Ask to buy this album'} variant={a.requested ? 'soft' : 'primary'} height={42} disabled={a.requested || busy} onPress={() => run(() => askForAlbum(a.name))} />
                  </Card>
                ))}
                {m.sales.length > 0 ? <Text weight={800} size={13}>Your albums</Text> : null}
                {m.sales.map((s) => (
                  <Card key={s.id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text weight={700} size={13} style={{ flex: 1 }} lines={1}>{s.album}</Text>
                      <Pill label={s.status === 'delivered' ? 'Delivered' : s.status === 'cancelled' ? 'Cancelled' : s.price != null ? 'Ready to pay' : 'Asked'} on={s.status === 'delivered'} />
                    </View>
                    {s.price != null ? <Text color="muted" size={11} weight={600}>{`${s.pieces} pieces · ${money(s.price)}`}</Text> : <Text color="muted" size={11} weight={500}>We are setting the price. You will see it here.</Text>}
                    {s.status === 'requested' && s.price != null ? (
                      m.paymentsOn
                        ? <Button label={`Pay ${money(s.price)}`} height={44} disabled={busy} onPress={() => pay(s.id)} />
                        : <Note>Paying in the app is not switched on yet. We will contact you.</Note>
                    ) : null}
                  </Card>
                ))}
              </View>
            ) : tab === 'shop' ? (
              <View style={{ gap: 10 }}>
                <Note>You set the price. When you sell a piece in your shop, tap Mark as sold. The app does not take your money.</Note>
                {m.holdings.length === 0 ? <Note>You hold no pieces yet. Ask for an album.</Note> : m.holdings.map((h) => <HoldingCard key={h.id} h={h} busy={busy} run={run} />)}
              </View>
            ) : tab === 'products' ? (
              <Products products={m.products} busy={busy} run={run} />
            ) : (
              <View style={{ gap: 10 }}>
                {m.notices.length === 0 ? <Note>Nothing yet. When a customer is on the way, or we have news, it shows here and we email you.</Note> : m.notices.map((n) => (
                  <Card key={n.id}>
                    <Text weight={800} size={13}>{n.title}</Text>
                    {n.body ? <Text size={12} weight={500}>{n.body}</Text> : null}
                    <Text color="muted" size={11} weight={600}>{n.createdAt ? new Date(n.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</Text>
                  </Card>
                ))}
              </View>
            )}
          </View>
        )}
      </Loaded>
    </Page>
  );
}

function HoldingCard({ h, busy, run }: { h: Holding; busy: boolean; run: (fn: () => Promise<MyStore>) => Promise<void> }) {
  const [price, setPrice] = useState(h.price != null ? String(h.price) : '');
  const digits = price.replace(/[^0-9]/g, '');
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {h.imageUrl ? <Image source={{ uri: h.imageUrl }} resizeMode="contain" style={{ width: 44, height: 56, borderRadius: 8 }} /> : null}
        <View style={{ flex: 1 }}>
          <Text weight={800} size={13} lines={2}>{h.title}</Text>
          <Text color="muted" size={11} weight={600}>{`Copy ${h.copyNo} of ${h.editionSize}`}</Text>
        </View>
        {h.sold ? <Pill label="Sold" /> : <Pill label="For sale" on />}
      </View>
      {h.sold ? null : (
        <>
          <Field placeholder="Your price in ₦" value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={10} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Save price" variant="soft" height={42} disabled={busy || !digits || Number(digits) === h.price} style={{ flex: 1 }} onPress={() => run(() => priceCopy(h.id, Number(digits)))} />
            <Button label="Mark as sold" height={42} disabled={busy} style={{ flex: 1 }}
              onPress={() => Alert.alert('Mark as sold?', `${h.title} leaves your shop's list. This cannot be undone here.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Mark as sold', onPress: () => run(() => markCopySold(h.id)) }])} />
          </View>
        </>
      )}
    </Card>
  );
}

/** The store's own goods (furniture and the like), listed in the app at the store's own prices. Buyers go to the store and pay it. */
function Products({ products, busy, run }: { products: StoreProduct[]; busy: boolean; run: (fn: () => Promise<MyStore>) => Promise<void> }) {
  const empty: ProductForm = { name: '', description: '', price: 0, photoUrl: '' };
  const [form, setForm] = useState<ProductForm>(empty);
  const [price, setPrice] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const digits = price.replace(/[^0-9]/g, '');
  const save = async () => {
    const body = { ...form, price: Number(digits) };
    await run(() => (editing ? editProduct(editing, body) : addProduct(body)));
    setForm(empty); setPrice(''); setEditing(null);
  };
  return (
    <View style={{ gap: 10 }}>
      <Note>List furniture or other goods you sell. They show in the app at your price, with the address of your shop. Buyers go to your store and pay you.</Note>
      <Card>
        <Text weight={800} size={14}>{editing ? 'Change this product' : 'Add a product'}</Text>
        <Field placeholder="Name" value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} maxLength={120} />
        <Field placeholder="Price in ₦" value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={10} />
        <Field placeholder="A few words (optional)" value={form.description} onChangeText={(description) => setForm((f) => ({ ...f, description }))} maxLength={1000} multiline style={{ height: 80, paddingTop: 14, textAlignVertical: 'top' }} />
        <FilePick label="Photo" kind="product" optional value={form.photoUrl} onChange={(photoUrl) => setForm((f) => ({ ...f, photoUrl }))} />
        <Button label={editing ? 'Save changes' : 'Add to the app'} disabled={busy || !form.name.trim() || !digits} onPress={save} />
        {editing ? <Button label="Cancel" variant="line" height={42} onPress={() => { setForm(empty); setPrice(''); setEditing(null); }} /> : null}
      </Card>
      {products.map((p) => (
        <Card key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {p.photoUrl ? <Image source={{ uri: p.photoUrl }} style={{ width: 54, height: 54, borderRadius: 12 }} /> : null}
            <View style={{ flex: 1 }}>
              <Text weight={800} size={13} lines={1}>{p.name}</Text>
              <Text color="muted" size={12} weight={600}>{money(p.price)}</Text>
            </View>
            <Pill label={p.active ? 'Showing' : 'Hidden'} on={p.active} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Edit" variant="soft" height={40} style={{ flex: 1 }} onPress={() => { setEditing(p.id); setForm({ name: p.name, description: p.description, price: p.price, photoUrl: p.photoUrl ?? '' }); setPrice(String(p.price)); }} />
            <Button label={p.active ? 'Hide' : 'Show'} variant="line" height={40} style={{ flex: 1 }} disabled={busy} onPress={() => run(() => showProduct(p.id, !p.active))} />
          </View>
        </Card>
      ))}
    </View>
  );
}
