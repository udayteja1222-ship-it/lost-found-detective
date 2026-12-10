import React, { useState } from 'react';
import { PackageSearch } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = 'w-full h-48 object-cover',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] via-[#131C36] to-[#0B1120] border border-slate-800/80 text-slate-400 select-none p-4`}
        role="img"
        aria-label={alt}
      >
        <PackageSearch className="w-8 h-8 text-blue-400/70 mb-2" />
        <span className="text-xs font-medium text-slate-400 text-center line-clamp-1">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
