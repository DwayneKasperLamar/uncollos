import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import { ArrowLeft, Bell, Ticket, Check, CircleHelp, Heart, House, LogOut, MapPin, Moon, Plus, Search, Share, ShoppingBag, User, WifiOff, ChevronRight, Eye, EyeOff } from 'lucide-react-native';

const MAP = { back: ArrowLeft, bell: Bell, ticket: Ticket, check: Check, help: CircleHelp, heart: Heart, home: House, out: LogOut, pin: MapPin, moon: Moon, plus: Plus, search: Search, share: Share, bag: ShoppingBag, user: User, wifiOff: WifiOff, next: ChevronRight, eye: Eye, eyeOff: EyeOff } as const;
export type IconName = keyof typeof MAP;

export function Icon({ name, size = 20, color = 'ink', fill }: { name: IconName; size?: number; color?: ColorName; fill?: boolean }) {
  const { c } = useTheme();
  const Cmp = MAP[name];
  return <Cmp size={size} color={c[color]} strokeWidth={2.2} fill={fill ? c[color] : 'none'} />;
}
