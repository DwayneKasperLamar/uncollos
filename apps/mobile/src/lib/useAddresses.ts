// The addresses saved to the account. The one typed before this existed (kept on the phone) is moved there by itself.
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { addAddress, listAddresses, type SavedAddress } from './me';
import { useStore } from './store';

export function useAddresses() {
  const { address } = useStore();
  const [list, setList] = useState<SavedAddress[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    listAddresses()
      .then(async (found) => {
        const typed = address && [address.name, address.phone, address.street, address.city, address.state].every((v) => v.trim());
        setList(found.length || !typed ? found : await addAddress({ ...address, label: 'Home', isMain: true }).catch(() => found));
      })
      .catch(() => setFailed(true));
    // The typed address is only read when the screen comes into view; typing must not reload the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(load);
  return { list, setList, failed, reload: load };
}
