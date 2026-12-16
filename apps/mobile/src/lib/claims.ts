// Claiming a picture that is yours, and reporting a piece. The server decides who may claim and what a claim leads to; this file only
// carries the questions there. No amount or percentage is ever sent or shown: what a claimant is paid is agreed with them in writing.
import { BASE_URL, signedInCall } from './http';
import { filePart, type Chosen } from './upload';

export type ClaimStatus = 'review' | 'more' | 'accepted' | 'agreed' | 'declined' | 'disputed';
export type Claim = {
  id: string; pieceId: string; pieceTitle: string; imageUrl: string | null; status: ClaimStatus; statusWords: string;
  outcome: 'credit' | 'show' | 'withdraw' | 'royalty' | 'mix' | null; outcomeWords: string; note: string; creditName: string; createdAt: string | null;
};
export type Claimable = { canClaim: boolean; whyNot: string; mine: Claim | null };
export type Reason = 'mine' | 'rights' | 'nudity' | 'other';

export const reasonWords: Record<Reason, string> = {
  mine: 'This is my work',
  rights: 'It breaks someone\u2019s rights',
  nudity: 'It is not suitable (nudity or worse)',
  other: 'Something else',
};

export const getMyClaims = (): Promise<Claim[]> => (BASE_URL ? signedInCall<Claim[]>('GET', '/v1/me/claims') : Promise.resolve([]));
export const getClaimable = (pieceId: string) => signedInCall<Claimable>('GET', `/v1/artworks/${encodeURIComponent(pieceId)}/claim`);
export const reportPiece = (pieceId: string, reason: Reason, details: string) => signedInCall<{ ok: boolean }>('POST', `/v1/artworks/${encodeURIComponent(pieceId)}/report`, { reason, details });

/** Sends one claim: who they are, how it is theirs, the promise of sole ownership and the proof documents. */
export function sendClaim(pieceId: string, c: { legalName: string; creditName: string; phone: string; statement: string; proofs: Chosen[] }): Promise<Claim> {
  const form = new FormData();
  form.append('legalName', c.legalName);
  form.append('creditName', c.creditName);
  form.append('phone', c.phone);
  form.append('statement', c.statement);
  form.append('owner', 'true');
  c.proofs.forEach((f) => form.append('proofs', filePart(f)));
  return signedInCall<Claim>('POST', `/v1/artworks/${encodeURIComponent(pieceId)}/claim`, form);
}
