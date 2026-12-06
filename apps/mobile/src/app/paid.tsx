// Paystack's page sends the buyer back here. It only says which screen to open: whether the money arrived is the server's to say.
import { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { showOrder } from '@/lib/orders';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export default function Paid() {
  const router = useRouter();
  const { c } = useTheme();
  const { lastOrder } = useStore();
  useEffect(() => {
    if (lastOrder) showOrder(router, lastOrder);
    else router.replace('/orders' as Href);
  }, [lastOrder, router]);
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
