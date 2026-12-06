// The one place the app reaches the server.
// With EXPO_PUBLIC_API_BASE_URL set (the address of services/api), every question goes to the real server.
// With it empty, the screens run on the sample data in ./mock/server so the app still opens offline.
// The mock is deleted once the real server has been checked on a phone.
import * as http from './http';
import * as mock from './mock/server';

const impl = http.BASE_URL ? http : mock;

export const listCategories = impl.listCategories;
export const listArtworks = impl.listArtworks;
export const searchArtworks = impl.searchArtworks;
export const getArtwork = impl.getArtwork;
export const getFrames = impl.getFrames;
export const getShipping = impl.getShipping;
export const listEvents = impl.listEvents;
export const listFilms = impl.listFilms;
export const getEvent = impl.getEvent;
export const listSimilar = impl.listSimilar;
export const listExamples = impl.listExamples;
export const getExample = impl.getExample;
export const quote = impl.quote;

export const checkoutQuote = impl.checkoutQuote;
