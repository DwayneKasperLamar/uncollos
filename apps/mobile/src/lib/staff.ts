// What staff can do from the phone. Same server, same rules as the computer Atelier: the server decides who may do what,
// this file only carries the question there. An admin who asks for something only a super admin may do is told so (403).
import { BASE_URL, staffCall } from './http';
import type { StoreInfo } from './stores';
import { filePart, type Chosen } from './upload';

export type Role = 'admin' | 'super_admin';
export type Me = { email: string; role: Role };

/** Who you are to the Atelier, or null when you are not staff (the server says "not found", so the phone shows nothing). */
export async function getMe(): Promise<Me | null> {
  if (!BASE_URL) return null;
  try {
    return await staffCall<Me>('GET', '/v1/atelier/me');
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 404 || status === 401 || status === 0) return null;
    return null;
  }
}

// ---- Orders
export type StaffOrderItem = { kind: string; pieceId: string; title: string; detail: string; imageUrl: string | null; qty: number; unitPrice: number };
export type StaffOrder = {
  id: string; number: string; status: string; createdAt: string; paidAt: string | null; itemsTotal: number; deliveryFee: number; total: number;
  deliveryTime: string; name: string; phone: string; street: string; city: string; state: string; items: StaffOrderItem[]; email: string; note: string;
};
export type OrdersPage = { ready: boolean; paymentsOn: boolean; orders: StaffOrder[] };
export const getOrders = () => staffCall<OrdersPage>('GET', '/v1/atelier/orders');
export const moveOrder = (id: string, status: string) => staffCall<OrdersPage>('PATCH', `/v1/atelier/orders/${encodeURIComponent(id)}`, { status });

/** The one next step an order can take, in words for the person making it. */
export const NEXT_STEP: Record<string, { to: string; label: string } | undefined> = {
  paid: { to: 'made', label: 'Mark as made' },
  made: { to: 'ready', label: 'Mark ready for Goyar' },
  ready: { to: 'sent', label: 'Mark as sent' },
  sent: { to: 'delivered', label: 'Mark as delivered' },
};

// ---- Pieces
export type StaffPiece = {
  id: string; title: string; category: string; categoryId: string; imageUrl: string | null; status: 'draft' | 'live'; kind: 'print' | 'example';
  framed: boolean; priced: boolean | null; fromPrice: number | null; plainUrl: string | null; code: string | null; creatorName: string; tags: string[]; warnings: string[];
  /** Copies that will ever be sold (1: a single release), how many are sold, and whether the piece has left the shop. */
  editionSize: number; copiesSold: number; soldOut: boolean;
};
export type StaffAlbum = { id: string; name: string; sortOrder: number; isPublished: boolean; editionDefault: number };
export const getPieces = async (): Promise<StaffPiece[]> => {
  const all: StaffPiece[] = [];
  for (let offset = 0; offset < 2000; offset += 200) {
    const page = await staffCall<StaffPiece[]>('GET', `/v1/atelier/artworks?limit=200&offset=${offset}`);
    all.push(...page);
    if (page.length < 200) break;
  }
  return all;
};
export const getAlbums = () => staffCall<StaffAlbum[]>('GET', '/v1/atelier/categories');
export const changePiece = (id: string, patch: { title?: string; status?: 'draft' | 'live'; categoryId?: string; framed?: boolean; editionSize?: number }) =>
  staffCall<StaffPiece>('PATCH', `/v1/atelier/artworks/${encodeURIComponent(id)}`, {
    ...(patch.title !== undefined ? { title: patch.title } : {}), ...(patch.status ? { status: patch.status } : {}),
    ...(patch.categoryId ? { category_id: patch.categoryId } : {}), ...(patch.framed !== undefined ? { framed: patch.framed } : {}),
    ...(patch.editionSize !== undefined ? { edition_size: patch.editionSize } : {}),
  });

/** The edition of one piece: size, sold, held while someone pays, and each copy with who bought it. */
export type EditionBook = {
  editionSize: number; sold: number; held: number; soldOut: boolean;
  copies: { copyNo: number; soldAt: string; orderNumber: string | null; buyer: string | null; email: string | null }[];
};
export const getEdition = (id: string) => staffCall<EditionBook>('GET', `/v1/atelier/artworks/${encodeURIComponent(id)}/copies`);
/** How many copies a new piece in this album starts with. */
export const setAlbumEdition = (albumId: string, editionDefault: number) => staffCall<StaffAlbum>('PATCH', `/v1/atelier/categories/${encodeURIComponent(albumId)}`, { edition_default: editionDefault });
export const deletePiece = (id: string) => staffCall<unknown>('DELETE', `/v1/atelier/artworks/${encodeURIComponent(id)}`);

/** A picture chosen on this phone, as the upload form wants it. */
export type { Chosen };
export function uploadPiece(file: Chosen, albumId: string, title: string, framed: boolean): Promise<StaffPiece> {
  const form = new FormData();
  // React Native sends a { uri, name, type } object as a file. Its type says so only loosely, hence the cast.
  form.append('file', filePart(file));
  form.append('title', title);
  form.append('category_id', albumId);
  form.append('framed', framed ? 'true' : 'false');
  form.append('publish', 'false');
  return staffCall<StaffPiece>('POST', '/v1/atelier/artworks', form);
}
export const makeAlbum = (name: string) => staffCall<StaffAlbum>('POST', '/v1/atelier/categories', { name, is_published: false });

// ---- Prices (super admin only)
export type SizeRow = { id: string; widthIn: number; heightIn: number; label: string; isDefault: boolean; published: boolean };
export type Trio = { framed?: number | null; unframed?: number | null; plain?: number | null };
export type OwnSize = { on: boolean; framedPerSqft: number | null; plainPerSqft: number | null; smallestPrice: number | null; minSideIn: number; maxSideIn: number };
export type Prices = { ready: boolean; sizes: SizeRow[]; starting: Record<string, Trio>; ownSize: OwnSize };
export const getPrices = () => staffCall<Prices>('GET', '/v1/atelier/prices');
export const setPrices = (cells: { sizeId: string; framed?: boolean; plain?: boolean; amount: number | null }[]) => staffCall<{ saved: number }>('PUT', '/v1/atelier/prices', { cells });
export const setOwnSize = (own: OwnSize) => staffCall<OwnSize>('PUT', '/v1/atelier/own-size', own);

// ---- Home page
export type BlockSettings = { heading: string; line: string; button: string };
export type HomeBlockRow = { id: string; kind: string; published: boolean; settings: BlockSettings & Record<string, unknown>; imageUrl: string | null; problem: string | null };
export type HomeAnswer = { ready: boolean; blocks: HomeBlockRow[] };
export const getHome = () => staffCall<HomeAnswer>('GET', '/v1/atelier/home');
export const addBlock = (kind: string) => staffCall<HomeAnswer>('POST', '/v1/atelier/home', { kind });
export const changeBlock = (id: string, change: { published?: boolean; move?: 'up' | 'down' }) => staffCall<HomeAnswer>('PATCH', `/v1/atelier/home/${encodeURIComponent(id)}`, change);
export const editBlock = (id: string, settings: Record<string, unknown>) => staffCall<HomeAnswer>('PUT', `/v1/atelier/home/${encodeURIComponent(id)}`, { settings });
export const deleteBlock = (id: string) => staffCall<HomeAnswer>('DELETE', `/v1/atelier/home/${encodeURIComponent(id)}`);

// ---- Team (super admin only)
export type Member = { email: string; role: Role; fixed: boolean; addedBy: string | null; createdAt: string | null };
export type TeamAnswer = { ready: boolean; members: Member[] };
export const getTeam = () => staffCall<TeamAnswer>('GET', '/v1/atelier/team');
export const addMember = (email: string, role: Role) => staffCall<TeamAnswer>('POST', '/v1/atelier/team', { email, role });
export const removeMember = (email: string) => staffCall<TeamAnswer>('DELETE', `/v1/atelier/team/${encodeURIComponent(email)}`);

// ---- Stores, album sales, the dashboard and the logs
export type StoreList = { ready: boolean; waiting: StoreInfo[]; partners: StoreInfo[]; declined: StoreInfo[] };
export const getStoreList = () => staffCall<StoreList>('GET', '/v1/atelier/stores');
export const decideStore = (id: string, decision: 'approve' | 'decline', reason = '') => staffCall<StoreList>('POST', `/v1/atelier/stores/${encodeURIComponent(id)}/decision`, { decision, reason });

export type AlbumSale = { id: string; storeId: string; storeName: string; album: string; pieces: number; price: number | null; status: 'requested' | 'delivered' | 'cancelled'; requestedAt: string | null; deliveredAt: string | null };
export const getAlbumSales = () => staffCall<AlbumSale[]>('GET', '/v1/atelier/album-sales');
export const deliverAlbum = (id: string, price: number) => staffCall<{ given: number; skipped: string[] }>('POST', `/v1/atelier/album-sales/${encodeURIComponent(id)}/deliver`, { price });
export const quoteAlbum = (id: string, price: number) => staffCall<AlbumSale[]>('POST', `/v1/atelier/album-sales/${encodeURIComponent(id)}/quote`, { price });
export const cancelAlbumSale = (id: string) => staffCall<AlbumSale[]>('POST', `/v1/atelier/album-sales/${encodeURIComponent(id)}/cancel`);

export type Dashboard = { ordersToMove: number; storesWaiting: number; albumRequests: number; copiesThisWeek: number; soldOut: number };
export const getDashboard = () => staffCall<Dashboard>('GET', '/v1/atelier/dashboard');

export type ActivityLine = { id: string; who: string; action: string; target: string; kind: string; at: string | null };
export type ErrorLine = { id: string; level: string; category: string; message: string; at: string | null };
export const getActivity = (offset = 0, search = '') => staffCall<ActivityLine[]>('GET', `/v1/atelier/logs/activity?offset=${offset}&search=${encodeURIComponent(search)}`);
export const getErrors = (offset = 0, level = 'all', search = '') => staffCall<ErrorLine[]>('GET', `/v1/atelier/logs/errors?offset=${offset}&level=${level}&search=${encodeURIComponent(search)}`);

// ---- Pictures and films chosen on this phone
export async function pickPictures(multiple: boolean, kind: 'image' | 'video' = 'image'): Promise<Chosen[]> {
  const { File } = await import('expo-file-system');
  const mimeTypes = [`${kind}/*`];
  const picked = multiple ? await File.pickFileAsync({ multipleFiles: true, mimeTypes }) : await File.pickFileAsync({ multipleFiles: false, mimeTypes });
  if (picked.canceled) return [];
  const files = Array.isArray(picked.result) ? picked.result : [picked.result];
  return files.map((f) => ({ uri: f.uri, name: f.name || (kind === 'video' ? 'film.mp4' : 'picture.jpg'), type: f.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg') }));
}
const fileForm = (file: Chosen) => {
  const form = new FormData();
  form.append('file', filePart(file));
  return form;
};

// ---- Events
export type StaffTicket = { id: string; name: string; price: number; quantity: number; sold: number };
export type StaffEvent = { id: string; title: string; venue: string; city: string; startsAt: string; about: string; coverColour: string; imageUrl: string | null; published: boolean; tickets: StaffTicket[] };
export type EventForm = { title: string; venue: string; city: string; startsAt: string; about: string };
export const getEvents = () => staffCall<StaffEvent[]>('GET', '/v1/atelier/events');
export const addEvent = (e: EventForm) => staffCall<StaffEvent[]>('POST', '/v1/atelier/events', e);
export const changeEvent = (id: string, patch: Partial<EventForm> & { published?: boolean }) => staffCall<StaffEvent[]>('PATCH', `/v1/atelier/events/${encodeURIComponent(id)}`, patch);
export const addTicket = (eventId: string, t: { name: string; price: number; quantity: number }) => staffCall<StaffEvent[]>('POST', `/v1/atelier/events/${encodeURIComponent(eventId)}/tickets`, t);
export const changeTicket = (id: string, t: { name?: string; price?: number; quantity?: number }) => staffCall<StaffEvent[]>('PATCH', `/v1/atelier/event-tickets/${encodeURIComponent(id)}`, t);
export const uploadEventPhoto = (id: string, file: Chosen) => staffCall<StaffEvent[]>('POST', `/v1/atelier/events/${encodeURIComponent(id)}/photo`, fileForm(file));

// ---- Furniture
export type FurnitureColour = { name: string; hex: string };
export type StaffFurniture = { id: string; name: string; category: string; price: number; widthIn: number; depthIn: number; heightIn: number; colours: FurnitureColour[]; about: string; madeToOrder: boolean; stock: number; published: boolean; pictures: { id: string; imageUrl: string }[] };
export type FurnitureForm = { name: string; category: string; price: number; widthIn: number; depthIn: number; heightIn: number; colours: FurnitureColour[]; about: string; madeToOrder: boolean; stock: number };
export type FurniturePage = { ready: boolean; items: StaffFurniture[] };
export const getStaffFurniture = () => staffCall<FurniturePage>('GET', '/v1/atelier/furniture');
export const addFurniture = (f: FurnitureForm) => staffCall<{ id: string }>('POST', '/v1/atelier/furniture', f);
export const editFurniture = (id: string, f: FurnitureForm) => staffCall<FurniturePage>('PUT', `/v1/atelier/furniture/${encodeURIComponent(id)}`, f);
export const switchFurniture = (id: string, published: boolean) => staffCall<FurniturePage>('PATCH', `/v1/atelier/furniture/${encodeURIComponent(id)}`, { published });
export const deleteFurniture = (id: string) => staffCall<FurniturePage>('DELETE', `/v1/atelier/furniture/${encodeURIComponent(id)}`);
export const uploadFurniturePicture = (id: string, file: Chosen) => staffCall<FurniturePage>('POST', `/v1/atelier/furniture/${encodeURIComponent(id)}/pictures`, fileForm(file));
export const deleteFurniturePicture = (id: string, pictureId: string) => staffCall<FurniturePage>('DELETE', `/v1/atelier/furniture/${encodeURIComponent(id)}/pictures/${encodeURIComponent(pictureId)}`);

// ---- Films
export type StaffVideo = { id: string; title: string; about: string; artworkId: string | null; artworkTitle: string | null; posterUrl: string | null; durationSeconds: number; megabytes: number; published: boolean; createdAt: string };
export const getVideos = () => staffCall<StaffVideo[]>('GET', '/v1/atelier/videos');
export const changeVideo = (id: string, patch: { title?: string; about?: string; published?: boolean }) => staffCall<StaffVideo[]>('PATCH', `/v1/atelier/videos/${encodeURIComponent(id)}`, patch);
export const deleteVideo = (id: string) => staffCall<StaffVideo[]>('DELETE', `/v1/atelier/videos/${encodeURIComponent(id)}`);
type Ticket = { uploadUrl: string; apiKey: string; signature: string; folder: string; public_id: string; publicId: string; timestamp: number };
/** Sends one film straight from the phone to our Cloudinary folder (it is too big to pass through the server), then tells the server it is there. */
export async function uploadVideo(file: Chosen, title: string, about: string, publish: boolean): Promise<StaffVideo[]> {
  const t = await staffCall<Ticket>('POST', '/v1/atelier/videos/upload-ticket');
  // The film can be big, so it goes with the phone's own file sender, which streams it instead of holding it all in memory.
  const { uploadAsync, FileSystemUploadType } = await import('expo-file-system/legacy');
  let res: { status: number; body: string };
  try {
    res = await uploadAsync(t.uploadUrl, file.uri, { httpMethod: 'POST', uploadType: FileSystemUploadType.MULTIPART, fieldName: 'file', mimeType: file.type,
      parameters: { api_key: t.apiKey, timestamp: String(t.timestamp), signature: t.signature, folder: t.folder, public_id: t.public_id } });
  } catch { throw new Error('Could not reach the video store. Check your connection and try again.'); }
  if (res.status < 200 || res.status >= 300) {
    const sent = (() => { try { return JSON.parse(res.body) as { error?: { message?: string } }; } catch { return {}; } })();
    throw new Error(sent.error?.message || `The video store refused the film (${res.status}).`);
  }
  return staffCall<StaffVideo[]>('POST', '/v1/atelier/videos', { title, about, publicId: t.publicId, publish });
}

// ---- A banner's own photo
export const uploadBlockPhoto = (id: string, file: Chosen) => staffCall<HomeAnswer>('POST', `/v1/atelier/home/${encodeURIComponent(id)}/photo`, fileForm(file));

// ---- Messages from the chat on uncollos.site
export type Chat = { id: string; name: string; email: string; unread: boolean; lastAt: string; preview: string };
export type ChatDetail = Chat & { messages: { fromStaff: boolean; body: string; at: string }[] };
export const getChats = () => staffCall<Chat[]>('GET', '/v1/atelier/chats');
export const getChat = (id: string) => staffCall<ChatDetail>('GET', `/v1/atelier/chats/${encodeURIComponent(id)}`);
export const answerChat = (id: string, body: string) => staffCall<ChatDetail>('POST', `/v1/atelier/chats/${encodeURIComponent(id)}/reply`, { body });
export const deleteChat = (id: string) => staffCall<{ ok: boolean }>('DELETE', `/v1/atelier/chats/${encodeURIComponent(id)}`);
