import React, { useState } from 'react';
import { ExternalLink, Sparkles, X } from 'lucide-react';

interface SponsorBannerProps {
  onBecomeSponsor?: () => void;
}

export const SponsorBanner: React.FC<SponsorBannerProps> = () => {
  const [dismissed, setDismissed] = useState(false);
  const [imgError, setImgError] = useState(false);

  if (dismissed) return null;

  return (
    <div className="relative pixel-card overflow-hidden bg-gradient-to-r from-zinc-900 via-zinc-950 to-blue-950 text-white p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[4px_4px_0_#18181b]">
      {/* Background Banner Illustration */}
      {!imgError && (
        <div className="absolute inset-0 opacity-20 pointer-events-none overflow-hidden">
          <img
            src="/src/assets/images/sponsor_pixel_banner_1797271632389.jpg"
            alt="Pixel arcade sponsor banner"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <div className="w-12 h-12 shrink-0 rounded-xl border-2 border-amber-300 bg-amber-400 text-zinc-900 flex items-center justify-center shadow-[2px_2px_0_#ffffff]">
          <Sparkles className="w-6 h-6 fill-current animate-pulse" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-300 text-zinc-900 text-[10px] font-extrabold font-mono uppercase tracking-wider">
              Official Partner
            </span>
            <span className="text-xs text-amber-200 font-bold">PixelEarth Season 1</span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate mt-0.5">
            Power Your Brand in the Global Country Battle!
          </h3>
          <p className="text-xs text-zinc-300 truncate font-semibold">
            Reach millions of passionate gamers and patriots worldwide.
          </p>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
        <a
          href="https://x.com/BakhRustamov"
          target="_blank"
          rel="noopener noreferrer"
          className="pixel-btn min-h-[40px] px-4 bg-amber-300 hover:bg-amber-200 text-zinc-900 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shadow-[2px_2px_0_#ffffff]"
        >
          <span>Become a Sponsor</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss banner"
          className="w-9 h-9 rounded-xl border-2 border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
