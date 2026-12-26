import { useState } from 'react';
import { Tv } from 'lucide-react';

interface GameCoverProps {
  src: string;
  alt: string;
  className?: string;
}

export function GameCover({ src, alt, className = '' }: GameCoverProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-[#1a2130] text-[#64748b] ${className}`}
        aria-label={alt}
      >
        <Tv className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
