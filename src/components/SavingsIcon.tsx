import React from 'react';
import { TrendingUp } from 'lucide-react';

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
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/IMG-20261220-WA0002_83bc56b3.webp"
        alt={alt}
        className="w-full h-full object-cover scale-[1.43] pointer-events-none"
        draggable={false}
      />
    </span>
  );
};

