import {
  Utensils,
  Car,
  Home,
  ShoppingBag,
  HeartPulse,
  Film,
  BookOpen,
  Briefcase,
  Sparkles,
  Wallet,
  Coffee,
  Plane,
  Smartphone,
  Gift,
  Zap,
  Shield,
  Music,
  Dumbbell,
  PiggyBank,
  TrendingUp,
  Tag,
  type LucideIcon,
} from 'lucide-react';

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  car: Car,
  home: Home,
  'shopping-bag': ShoppingBag,
  'heart-pulse': HeartPulse,
  film: Film,
  'book-open': BookOpen,
  briefcase: Briefcase,
  sparkles: Sparkles,
  wallet: Wallet,
  coffee: Coffee,
  plane: Plane,
  smartphone: Smartphone,
  gift: Gift,
  zap: Zap,
  shield: Shield,
  music: Music,
  dumbbell: Dumbbell,
  'piggy-bank': PiggyBank,
  'trending-up': TrendingUp,
  tag: Tag,
};

export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICON_MAP);

export const CATEGORY_COLORS = [
  '#0F766E',
  '#059669',
  '#0284C7',
  '#6366F1',
  '#7C3AED',
  '#EC4899',
  '#E11D48',
  '#F97316',
  '#D97706',
  '#EAB308',
];

export function CategoryIcon({
  name,
  className = 'w-5 h-5',
  strokeWidth = 1.9,
}: {
  name: string;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = CATEGORY_ICON_MAP[name] ?? Tag;
  return <Icon className={className} strokeWidth={strokeWidth} />;
}
