import React, { useState } from 'react';

interface AppLogoProps {
  className?: string;
  imgClassName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showGlow?: boolean;
}

const PRIMARY_LOGO_SRC = '/app-logo.png?v=2';
const FALLBACK_LOGO_SRC = '/assets/aistudio/IMG-20261220-WA6551_52ccd68f.jpg';

export const AppLogo: React.FC<AppLogoProps> = ({
  className = '',
  imgClassName = '',
  size = 'md',
  showGlow = true,
}) => {
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  const sizeClasses = {
    sm: 'w-8 h-8 rounded-xl',
    md: 'w-9 h-9 sm:w-11 sm:h-11 rounded-2xl',
    lg: 'w-12 h-12 rounded-2xl',
    xl: 'w-14 h-14 rounded-2xl',
  }[size];

  const currentSrc = !useFallback ? PRIMARY_LOGO_SRC : FALLBACK_LOGO_SRC;

  const handleError = () => {
    if (!useFallback) {
      setUseFallback(true);
    } else {
      setFailed(true);
    }
  };

  return (
    <div
      className={`relative shrink-0 flex items-center justify-center bg-[#F7FAFF] border border-white/90 overflow-hidden ${
        showGlow ? 'shadow-[0_6px_18px_rgba(43,107,224,0.22),0_0_0_2px_rgba(255,255,255,0.85)]' : ''
      } ${sizeClasses} ${className}`}
    >
      {!failed ? (
        <img
          src={currentSrc}
          onError={handleError}
          alt="شعار Family Order's"
          className={`w-full h-full object-cover scale-[1.04] rounded-[inherit] ${imgClassName}`}
          loading="eager"
          decoding="async"
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-3/4 h-3/4 text-[#1E3A8A]"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      )}
    </div>
  );
};
