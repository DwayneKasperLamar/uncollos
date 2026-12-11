// A picture or film chosen on this phone, as a part of a multipart form.
// This app's fetch is Expo's, which cannot send the old { uri, name, type } object: it needs something that can give its bytes.
import { File } from 'expo-file-system';

export type Chosen = { uri: string; name: string; type: string };

/** What goes in `form.append('file', ...)`: the file's own bytes, read when the form is sent. */
export function filePart(file: Chosen): Blob {
  const f = new File(file.uri);
  return { name: file.name, type: file.type, bytes: () => f.bytes() } as unknown as Blob;
}
