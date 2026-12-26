// The shapes the server will send. The app only asks and shows; it never works out a price or a stock level.
export type ArtKind = 'sun' | 'arches' | 'contours' | 'blocks' | 'waves' | 'dots' | 'leaves' | 'horizon' | 'moons' | 'grid';

export type Artwork = {
  id: string;
  title: string;
  category: string;
  tags: string[];
  /** Width and height ratio, e.g. [3, 4]. */
  ratio: [number, number];
  /** Where the picture is. While the server is a mock, `art` describes a picture drawn on the phone. */
  imageUrl?: string;
  /** A small copy for grids and lists (far lighter than imageUrl). Absent when the server has none: use imageUrl. */
  thumbUrl?: string;
  art?: { kind: ArtKind; palette: string[]; seed: number };
  creatorName: string;
  /** Set when a creator made it: the artist's name opens their page. */
  creatorId?: string | null;
  /** A claim on it was accepted: its owner showed documents to Uncollos. */
  ownerVerified?: boolean;
  /** A sample picture made by AI: shown with an AI generated tag. */
  aiMade?: boolean;
  /** How many copies will ever be sold (1: a single release) and how many are not yet sold. Absent: not a limited piece. */
  editionSize?: number;
  left?: number;
  /** Copies sold so far, to buyers and to partner stores. */
  sold?: number;
  /** The day the piece was added, YYYY-MM-DD. */
  madeOn?: string;
  /** The least it costs, already worked out by the server. A picture with no price is not sent at all. */
  fromPrice: number;
  /** Sizes this piece is sold in with a frame, in inches, smallest first. Only sizes that have a price. */
  sizes: [number, number][];
  /** Which of `sizes` is chosen to begin with. */
  defaultSize?: number;
  /** A framed picture with the blank margin around the frame trimmed off, for cards. Its shape is learnt when it loads. */
  trimmedUrl?: string | null;
  /** Sizes sold with no frame, with their own prices. Empty: not sold that way. */
  plainSizes?: [number, number][];
  plainDefaultSize?: number;
  plainFromPrice?: number | null;
  /** The art itself with no frame around it, when the shop has it. */
  plainUrl?: string | null;
  plainThumbUrl?: string | null;
  plainRatio?: [number, number] | null;
  /** The buyer may type a size: which ways it is sold like that, and the limits for each side. Absent: not offered. */
  custom?: { framed: boolean; plain: boolean; minIn: number; maxIn: number } | null;
  /** The picture already has its own frame. The app never adds a second one. */
  framed?: boolean;
  /** Other pictures of this same piece (a side, a corner, in a room). Sent only with the one-piece answer; never in the grid. */
  pictures?: Picture[];
  /** A film that belongs to this piece, if there is one. */
  videoId?: string;
};

/** One extra picture of a piece. `ratio` is its own shape, so it can be shown whole. */
export type Picture = { id: string; label: string; imageUrl: string; thumbUrl?: string; ratio: [number, number] };

/** A mock-up picture (art in a room). Shown as an example only: it has no price and nothing to buy. */
export type Example = {
  id: string;
  title: string;
  imageUrl: string;
  thumbUrl?: string;
  /** Width and height ratio, e.g. [7, 10]. */
  ratio: [number, number];
};

/** One page of a long list. `next` is where the following page starts, or null when this was the last one. */
export type Page<T> = { items: T[]; next: number | null };

/** Colours and styles are the server's to decide (the Atelier switches them on and off), so they are plain words here. */
export type FrameColour = string;
export type FrameStyle = string;

/** What the shop offers for pictures that come without a frame. The first colour is the default. */
export type Frames = { colours: { key: string; label: string; hex: string }[]; styles: { key: string; label: string }[] };

/** A film for show and marketing (not a product: nothing to buy). The server decides which films are switched on. */
export type Film = { id: string; title: string; about: string; videoUrl: string; posterUrl?: string; ratio: [number, number]; durationSeconds: number };

/** One kind of ticket for an event. `left` is what the server says is still available (0 = sold out). */
export type EventTicket = { id: string; name: string; price: number; left: number };

/** Something happening (an art night, a pop-up). The server decides which events exist and how many tickets are left. */
export type AppEvent = {
  id: string; title: string; venue: string; city: string;
  /** An ISO date and time. */
  startsAt: string; about: string;
  /** The cover colour chosen in the Atelier, e.g. #7A4858. */
  coverColour: string;
  /** A cover picture, when the Atelier added one. */
  imageUrl?: string | null;
  tickets: EventTicket[];
  /** The cheapest ticket that is not sold out; null when there is none. */
  fromPrice: number | null;
};

/** Where Uncollos delivers, how long it takes and what it costs. The fee is the server's number, in naira. */
export type ShippingArea = { id: string; name: string; howLong: string; fee: number };

/** One thing to buy. Art: a size and a frame (a framed picture ignores the frame choices). Furniture: `furnitureId` is set, `artworkId`
 * is empty and `colour` is the colour's name. The server prices it and checks it can be had. */
export type Recipe = {
  artworkId: string; furnitureId?: string; sizeIndex: number; colour: FrameColour; style: FrameStyle;
  /** The print on its own. */
  noFrame?: boolean;
  /** The size in inches. When given, the server goes by this rather than by `sizeIndex`, and prices a size that is not listed. */
  widthIn?: number; heightIn?: number;
};

export type Quote = {
  /** The size in inches. */
  sizeIn: [number, number];
  lines: { label: string; amount: number }[];
  total: number;
  readyInDays: number | null;
  noFrame?: boolean;
};

export type CartLine = { recipe: Recipe; qty: number };

/** Where an order goes. Kept on the phone and sent with each order. */
/** `lat`/`lng`: the map pin, if the person pinned the place. It is what lets a rider be sent. */
export type Address = { name: string; phone: string; street: string; city: string; state: string; lat?: number | null; lng?: number | null };

/** The server's price for the whole cart. `delivery` and `total` are null until it knows the state. */
export type CheckoutQuote = { itemsTotal: number; delivery: ShippingArea | null; total: number | null; paymentsOn?: boolean };

export type OrderItem = { kind: 'art' | 'furniture'; pieceId: string; title: string; detail: string; imageUrl?: string | null; qty: number; unitPrice: number; copyNo?: number | null; editionSize?: number | null };

/** A limited piece the signed-in person owns: copy No. `copyNo` of `editionSize`. */
/** A partner store that holds one exact piece. `near`: in the buyer's state. */
export type StoreHolding = { storeId: string; distanceKm: number | null; photoUrl: string | null; storeName: string; street: string; city: string; state: string; phone: string; price: number | null; copyNo: number; near: boolean; sameCity: boolean };

/** Something a partner store lists to sell. The buyer goes to the store and pays it. */
export type StoreProduct = { id: string; name: string; description: string; price: number; photoUrl: string | null; active: boolean; storeId: string | null; storeName: string | null; city: string | null; state: string | null; phone: string | null; street: string | null; near: boolean; distanceKm: number | null };

export type MyCopy = { artworkId: string; copyNo: number; editionSize: number; title: string };

/** An order as the server holds it. `status`: waiting (not paid), paid, made, ready, sent, delivered or cancelled.
 * `steps` says when each step happened. */
export type Order = {
  id: string; number: string; status: string; createdAt: string; paidAt?: string | null;
  itemsTotal: number; deliveryFee: number; total: number; deliveryTime: string;
  name: string; phone: string; street: string; city: string; state: string;
  steps: Record<string, string>; items: OrderItem[];
};

/** A new order, saved but not paid: `payUrl` is Paystack's page for it. */
export type StartedOrder = { order: Order; payUrl: string };

export type Furniture = {
  /** price 0: no price yet; the app says "Asking price" and the price is agreed in a chat. */
  id: string; name: string; category: string; price: number;
  /** How long making takes, e.g. "3 to 4 weeks". Every piece is made once ordered. */
  makeTime?: string;
  /** Width, depth, height in inches. */
  sizeIn: [number, number, number];
  colours: { name: string; hex: string }[];
  about: string; madeToOrder: boolean;
  /** How many are left; nothing when made to order. */
  stock?: number | null;
  /** The first is the main one. Never empty. */
  pictures: { imageUrl: string; thumbUrl?: string | null; ratio: [number, number] }[];
};

/** A folder of art, as the shop shows it. */
export type Album = { name: string; count: number; covers: string[]; isNew: boolean };

/** The app's Home: what is new. The server picks and orders everything in it. */
/** Which Home template to show. `eachOpen`: pick one of these each time the app opens. */
export type HomeTemplate = 'classic' | 'cards' | 'mosaic' | 'spotlight' | 'gallery' | 'ribbon' | 'magazine' | 'night' | 'festive' | 'bento';
/** `words` and `tone`: a season's headline and colour, for the Festive look. */
export type HomeLook = { template: HomeTemplate; eachOpen: HomeTemplate[]; words?: string; tone?: 'red' | 'coral' | 'green' | 'yellow' | 'blue' };
/** How a slide of the Home slider arrives. Mixed: the slider takes turns. */
export type SlideAnimation = 'slide' | 'fade' | 'zoom' | 'toss' | 'reveal' | 'mixed';

export type Feed = {
  look?: HomeLook;
  albums: Album[]; art: Artwork[]; furniture: Furniture[]; events: AppEvent[]; film?: Film | null;
  /** The blocks staff arranged for Home, top first. Empty: the app builds Home from the lists above. */
  blocks?: HomeBlock[];
  /** All the art follows at the end of Home. */
  endless?: boolean;
};

/** One block of Home. The server has already picked what goes in it. */
export type HomeBlock = {
  id: string;
  kind: 'banner' | 'film' | 'products' | 'albums' | 'events' | 'words';
  heading: string; line: string; button: string;
  /** For a banner: what is behind the words. */
  background: '' | 'wall' | 'photo' | 'film';
  imageUrl?: string | null; imageRatio?: [number, number] | null;
  covers: string[]; film?: Film | null;
  layout: 'row' | 'two' | 'big'; show: 'framed' | 'plain'; source: string;
  /** The album "See all" opens. */
  album: string;
  opens?: { kind: 'none' | 'album' | 'piece' | 'furniture' | 'event'; target: string } | null;
  /** A photo banner is a slide: how it arrives. */
  animation?: SlideAnimation;
  art: Artwork[]; furniture: Furniture[]; albums: Album[]; events: AppEvent[];
};
