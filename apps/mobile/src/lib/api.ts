// The one place the app reaches the server. Today it points at the mock; when the Python service
// exists, only this file changes (it will call the service with the sign-in token, like Vulttra's api-client).
export * from './mock/server';
