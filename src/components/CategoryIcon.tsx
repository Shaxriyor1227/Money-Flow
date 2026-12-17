import React from 'react';
import {
  Award,
  Banknote,
  Briefcase,
  Building2,
  Car,
  CreditCard,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Package,
  Plane,
  PlusCircle,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Home,
  ShoppingBasket,
  Utensils,
  Car,
  ShoppingBag,
  Sparkles,
  HeartPulse,
  Film,
  Receipt,
  GraduationCap,
  Plane,
  Package,
  Briefcase,
  Laptop,
  Building2,
  Award,
  TrendingUp,
  Gift,
  PlusCircle,
  CreditCard,
  Landmark,
  Banknote,
  Wallet,
  Tag,
};

export const CATEGORY_ICON_NAMES = [
  'Home',
  'ShoppingBasket',
  'Utensils',
  'Car',
  'ShoppingBag',
  'Sparkles',
  'HeartPulse',
  'Film',
  'Receipt',
  'GraduationCap',
  'Plane',
  'Briefcase',
  'Laptop',
  'Building2',
  'Award',
  'TrendingUp',
  'Gift',
  'Package',
];

export const CATEGORY_COLOR_SWATCHES = [
  '#718A75',
  '#789D91',
  '#6D967B',
  '#C98275',
  '#BEA16D',
  '#7D95B5',
  '#B78EA0',
  '#9D93B3',
  '#6F8B96',
  '#929A91',
];

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const IconComp = ICON_MAP[name] ?? Tag;
  return <IconComp className={className} style={style} />;
}
