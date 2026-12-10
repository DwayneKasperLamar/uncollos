// The Atelier on the phone: only for staff. Anyone else who somehow lands here is sent back to Home.
import { useEffect, useState } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StaffContext } from '@/components/StaffUI';
import { getMe, type Me } from '@/lib/staff';
import { useTheme } from '@/lib/theme';

export default function AtelierLayout() {
  const { c } = useTheme();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    getMe().then((m) => { if (!live) return; if (m) setMe(m); else router.replace('/'); });
    return () => { live = false; };
  }, [router]);
  if (!me) return null;
  return (
    <StaffContext.Provider value={me}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    </StaffContext.Provider>
  );
}
