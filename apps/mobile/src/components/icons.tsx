import { View } from 'react-native';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import { Armchair, Package, ShieldCheck, ArrowLeft, Bell, Bookmark, Ticket, X, Check, CircleHelp, Heart, House, LogOut, MapPin, Moon, Plus, Search, Share, ShoppingBag, LayoutGrid, Image as Picture, User, WifiOff, ChevronRight, Eye, EyeOff, Smile, Download, Layers, MessageCircle, Send, Star, Info, Clock } from 'lucide-react-native';

const MAP = { armchair: Armchair, box: Package, shield: ShieldCheck, back: ArrowLeft, bell: Bell, ticket: Ticket, close: X, bookmark: Bookmark, check: Check, help: CircleHelp, heart: Heart, home: House, out: LogOut, pin: MapPin, moon: Moon, plus: Plus, search: Search, share: Share, bag: ShoppingBag, grid: LayoutGrid, art: Picture, user: User, wifiOff: WifiOff, next: ChevronRight, eye: Eye, eyeOff: EyeOff, smile: Smile, download: Download, layers: Layers, chat: MessageCircle, send: Send, star: Star, info: Info, clock: Clock } as const;
export type IconName = keyof typeof MAP;

/** `halo`: a thin edge in another colour round the icon, so an icon with no circle behind it still reads over any picture. */
export function Icon({ name, size = 20, color = 'ink', fill, halo }: { name: IconName; size?: number; color?: ColorName; fill?: boolean; halo?: ColorName }) {
  const { c } = useTheme();
  const Cmp = MAP[name];
  const icon = <Cmp size={size} color={c[color]} strokeWidth={2.2} fill={fill ? c[color] : 'none'} />;
  if (!halo) return icon;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', opacity: 0.6 }}><Cmp size={size} color={c[halo]} strokeWidth={5} fill={fill ? c[halo] : 'none'} /></View>
      {icon}
    </View>
  );
}
