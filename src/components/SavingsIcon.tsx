import React from 'react';
import { PiggyBank, TrendingUp } from 'lucide-react';

interface SavingsIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
  variant?: 'emblem' | 'lucide';
}

const SIZE_CLASSES: Record<NonNullable<SavingsIconProps['size']>, string> = {
  xs: 'w-4 h-4 rounded-[5px]',
  sm: 'w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-[6px]',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-11 h-11 sm:w-12 sm:h-12 rounded-2xl',
  xl: 'w-16 h-16 sm:w-20 sm:h-20 rounded-[22px]',
};

const ICON_CLASSES: Record<NonNullable<SavingsIconProps['size']>, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-5 h-5',
  lg: 'w-6 h-6 sm:w-7 sm:h-7',
  xl: 'w-9 h-9 sm:w-11 sm:h-11',
};

export const SavingsIcon: React.FC<SavingsIconProps> = ({
  size = 'md',
  className = '',
  alt = 'الادخار والاستثمار',
  variant = 'emblem',
}) => {
  if (variant === 'lucide') {
    return (
      <TrendingUp
        className={`${
          size === 'sm' ? 'w-4.5 h-4.5 sm:w-5 sm:h-5' : 'w-5 h-5'
        } ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={alt}
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 select-none bg-gradient-to-br from-[#5D7A68] to-[#465E4F] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_16px_rgba(70,94,79,0.28)] ${SIZE_CLASSES[size]} ${className}`}
    >
      <span aria-hidden className="absolute -top-1/3 -left-1/4 w-2/3 h-2/3 rounded-full bg-[#D1835A]/45 blur-[6px]" />
      <span aria-hidden className="absolute -bottom-1/2 -right-1/4 w-2/3 h-2/3 rounded-full bg-[#DFD5C3]/35 blur-[6px]" />
      <PiggyBank className={`relative text-[#F6F2EB] stroke-[2.1px] ${ICON_CLASSES[size]}`} />
    </span>
  );
};
