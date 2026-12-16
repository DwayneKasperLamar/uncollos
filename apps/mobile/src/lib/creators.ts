// A creator's side of the app: apply, add a piece with proof, set prices, withdraw a piece, and the public artist page.
// The server decides who is a creator, what may be shown and what a piece costs; this file only carries the questions there.
// Without a server (the sample app) it answers "not a creator".
import { BASE_URL, signedInCall } from './http';
import { filePart, type Chosen } from './upload';

export type CreatorStatus = 'waiting' | 'accepted' | 'declined';
export type Creator = { id: string; artistName: string; bio: string; link: string; status: CreatorStatus; decisionNote: string; legalName: string | null; createdAt: string | null };
export type Stage = 'review' | 'more' | 'listed' | 'showcase' | 'declined' | 'withdrawn';
export type Piece = { id: string; title: string; imageUrl: string | null; wants: 'sell' | 'show'; stage: Stage; note: string; priced: boolean; copiesSold: number; editionSize: number | null };
export type MyCreator = { creator: Creator | null; pieces: Piece[] };
export type SizePrice = { sizeId: string; label: string; amount: number | null };
export type ArtistPiece = { id: string; title: string; imageUrl: string | null; thumbUrl: string | null; forSale: boolean };
export type ArtistPage = { id: string; artistName: string; bio: string; link: string; pieces: ArtistPiece[] };
export type Application = { artistName: string; bio: string; link: string; legalName: string; acceptTerms: boolean };

const NONE: MyCreator = { creator: null, pieces: [] };

export const getMyCreator = (): Promise<MyCreator> => (BASE_URL ? signedInCall<MyCreator>('GET', '/v1/me/creator') : Promise.resolve(NONE));
export const applyAsCreator = (a: Application) => signedInCall<MyCreator>('POST', '/v1/creators', a);
export const getArtist = (id: string) => signedInCall<ArtistPage>('GET', `/v1/creators/${encodeURIComponent(id)}`);
export const getPiecePrices = (id: string) => signedInCall<SizePrice[]>('GET', `/v1/me/creator/pieces/${encodeURIComponent(id)}/prices`);
export const setPiecePrices = (id: string, prices: { sizeId: string; amount: number | null }[]) => signedInCall<SizePrice[]>('PUT', `/v1/me/creator/pieces/${encodeURIComponent(id)}/prices`, { prices });
export const withdrawPiece = (id: string) => signedInCall<Piece>('POST', `/v1/me/creator/pieces/${encodeURIComponent(id)}/withdraw`);

/** Sends one piece: the picture, its title, what the artist wants (sell or only show), the promise of ownership and the proof documents. */
export function addPiece(p: { art: Chosen; title: string; wants: 'sell' | 'show'; proofs: Chosen[] }): Promise<Piece> {
  const form = new FormData();
  form.append('art', filePart(p.art));
  form.append('title', p.title);
  form.append('wants', p.wants);
  form.append('owner', 'true');
  p.proofs.forEach((f) => form.append('proofs', filePart(f)));
  return signedInCall<Piece>('POST', '/v1/me/creator/pieces', form);
}

/** The phone's file chooser: pictures, or (for proof) pictures and PDFs. */
export async function pickFiles(multiple: boolean, papers: boolean): Promise<Chosen[]> {
  const { File } = await import('expo-file-system');
  const mimeTypes = papers ? ['image/*', 'application/pdf'] : ['image/*'];
  const picked = multiple ? await File.pickFileAsync({ multipleFiles: true, mimeTypes }) : await File.pickFileAsync({ multipleFiles: false, mimeTypes });
  if (picked.canceled) return [];
  const files = Array.isArray(picked.result) ? picked.result : [picked.result];
  return files.map((f) => ({ uri: f.uri, name: f.name || (papers ? 'document.pdf' : 'picture.jpg'), type: f.type || (papers ? 'application/pdf' : 'image/jpeg') }));
}

export const stageWords: Record<Stage, string> = { review: 'In review', more: 'Needs more', listed: 'For sale', showcase: 'Shown only', declined: 'Not accepted', withdrawn: 'Withdrawn' };
