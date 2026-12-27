import { useState } from 'react';
import { User, Building2, Image as ImageIcon } from 'lucide-react';

interface AvatarImgProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackType?: 'logo' | 'person' | 'banner';
}

export function AvatarImg({ src, alt, className = '', fallbackType = 'logo' }: AvatarImgProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const Icon = fallbackType === 'person' ? User : fallbackType === 'banner' ? ImageIcon : Building2;
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#02AAFE]/20 to-[#7CE89E]/20 text-[#02AAFE] ${className}`}
        aria-label={alt}
      >
        <Icon className="w-1/3 h-1/3 min-w-[20px] min-h-[20px] opacity-80" />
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
}
