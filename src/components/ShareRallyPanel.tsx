import React, { useMemo, useState } from 'react';
import { Check, Copy, Megaphone, Share2 } from 'lucide-react';
import { getCountryByCode } from '../data/countries';

interface ShareRallyPanelProps {
  homelandCode: string;
  homelandVotes: number;
  homelandRank?: number;
}

export const ShareRallyPanel: React.FC<ShareRallyPanelProps> = ({
  homelandCode,
  homelandVotes,
  homelandRank,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const country = getCountryByCode(homelandCode);
  const countryName = country?.name ?? homelandCode;
  const flag = country?.flag ?? '🌍';

  const shareUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://pixelearth.app';
  }, []);

  const rallyMessage = useMemo(() => {
    const rankText = homelandRank ? ` (currently #${homelandRank})` : '';
    return `${flag} Vote for ${countryName}${rankText} in the 30-day PixelEarth Country Battle! We have ${homelandVotes.toLocaleString('en-US')} votes — cast your 1 daily anonymous vote and push ${countryName} to #1!`;
  }, [flag, countryName, homelandRank, homelandVotes]);

  const fullTextWithUrl = `${rallyMessage} ${shareUrl}`;
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(rallyMessage);
  const encodedFull = encodeURIComponent(fullTextWithUrl);

  const copyText = async (id: string) => {
    try {
      await navigator.clipboard.writeText(fullTextWithUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Vote for ${countryName} on PixelEarth`,
          text: rallyMessage,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    copyText('native');
  };

  const directLinks = [
    {
      id: 'x',
      label: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      bg: 'bg-zinc-900 hover:bg-zinc-800 text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      bg: 'bg-[#229ED9] hover:bg-[#1e8ec4] text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
      ),
    },
    {
      id: 'reddit',
      label: 'Reddit',
      href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
      bg: 'bg-[#FF4500] hover:bg-[#e53e00] text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5.8 11.33c.02.16.03.32.03.49 0 2.49-2.9 4.5-6.48 4.5-3.58 0-6.48-2.01-6.48-4.5 0-.17.01-.34.04-.5A1.47 1.47 0 0 1 4.2 12a1.48 1.48 0 0 1 2.52-1.06c1.05-.75 2.47-1.23 4.05-1.29l.77-3.61a.32.32 0 0 1 .38-.24l2.54.54a1.05 1.05 0 1 1-.14.64l-2.2-.47-.68 3.17c1.54.07 2.93.55 3.96 1.29A1.48 1.48 0 0 1 18.8 12c0 .54-.29 1.02-.73 1.27l-.27.06zM9.2 13.1a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zm5.6 0a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zm-5.18 3.22c.68.68 1.98.73 2.38.73.4 0 1.7-.05 2.38-.73a.3.3 0 0 0-.42-.42c-.43.43-1.35.58-1.96.58s-1.53-.15-1.96-.58a.3.3 0 0 0-.42.42z" />
        </svg>
      ),
    },
    {
      id: 'facebook',
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
      bg: 'bg-[#1877F2] hover:bg-[#1668d6] text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3H13.5V9.1c0-.87.24-1.46 1.5-1.46H16.7V5c-.3-.04-1.3-.13-2.48-.13-2.46 0-4.14 1.5-4.14 4.25V11H7.3v3h2.78v8h3.42z" />
        </svg>
      ),
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://api.whatsapp.com/send?text=${encodedFull}`,
      bg: 'bg-[#25D366] hover:bg-[#20bd5a] text-zinc-900',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38c1.45.79 3.08 1.21 4.79 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.07c-.24.68-1.4 1.3-1.94 1.38-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.05 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.65-.08.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.13.07.75-.17 1.43z" />
        </svg>
      ),
    },
    {
      id: 'threads',
      label: 'Threads',
      href: `https://www.threads.net/intent/post?text=${encodedFull}`,
      bg: 'bg-zinc-800 hover:bg-zinc-700 text-white',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
          <path d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.563c-1.108-4.017-3.835-6.065-8.304-6.096-2.927.02-5.16.952-6.64 2.77-1.383 1.698-2.094 4.122-2.12 7.206.026 3.084.737 5.508 2.12 7.207 1.48 1.817 3.713 2.75 6.64 2.77 2.54-.018 4.46-.65 5.87-1.933 1.668-1.518 1.644-3.39 1.07-4.712-.395-.911-1.132-1.647-2.144-2.154-.258 1.883-.893 3.368-1.894 4.42-1.175 1.233-2.804 1.892-4.716 1.908-1.464-.013-2.742-.473-3.694-1.331-.985-.888-1.524-2.111-1.515-3.445.018-2.617 2.15-4.462 5.45-4.702 1.257-.091 2.416-.034 3.473.164-.176-.863-.538-1.54-1.088-2.02-.674-.59-1.622-.892-2.818-.9-.95 0-2.177.266-2.966 1.28l-1.676-1.26c1.055-1.387 2.677-2.09 4.642-2.09 3.68.026 5.932 2.09 6.12 5.661.483.208.938.458 1.356.753 1.498 1.055 2.495 2.536 2.812 4.172.421 2.174-.148 4.655-2.192 6.517-1.801 1.64-4.205 2.482-7.348 2.504z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="pixel-card p-4 bg-white space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Megaphone className="w-5 h-5 text-orange-500 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base font-bold leading-tight truncate">
              Rally Votes for {flag} {countryName}
            </h2>
            <p className="text-xs font-semibold text-zinc-600 truncate">
              Share to get friends voting every day
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleNativeShare}
          className="pixel-btn min-h-[40px] px-3 bg-amber-300 hover:bg-amber-200 text-zinc-900 text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedId === 'native' ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          <span>{copiedId === 'native' ? 'Copied' : 'Share'}</span>
        </button>
      </div>

      {/* Preview call-to-vote message */}
      <div className="bg-sky-50 border-2 border-zinc-900 rounded-xl p-2.5 text-xs font-semibold text-zinc-800 leading-relaxed">
        {rallyMessage}
      </div>

      {/* Direct Social Network Links */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {directLinks.map((net) => (
          <a
            key={net.id}
            href={net.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`pixel-btn min-h-[44px] px-2.5 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap ${net.bg}`}
          >
            {net.icon}
            <span>{net.label}</span>
          </a>
        ))}

        {/* Instagram: Copies ready-to-paste rally caption & opens Instagram */}
        <a
          href="https://www.instagram.com/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => copyText('instagram')}
          className="pixel-btn min-h-[44px] px-2.5 bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
            <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm5.25-2.1a1.15 1.15 0 1 1 0 2.3 1.15 1.15 0 0 1 0-2.3z" />
          </svg>
          <span>{copiedId === 'instagram' ? 'Copied!' : 'Instagram'}</span>
        </a>

        {/* Copy Invite for TikTok / Discord / Other */}
        <button
          type="button"
          onClick={() => copyText('copy')}
          className="pixel-btn min-h-[44px] px-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {copiedId === 'copy' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
          <span>{copiedId === 'copy' ? 'Copied!' : 'Discord / Copy'}</span>
        </button>
      </div>
    </div>
  );
};
