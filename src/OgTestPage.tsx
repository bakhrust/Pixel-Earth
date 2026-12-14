import React from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';

export default function OgTestPage() {
  const imageUrl = '/src/assets/images/pixelearth_og_share_card_1797273569430.jpg';

  return (
    <div className="min-h-screen pixel-grid-bg text-zinc-900 p-4 sm:p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-2xl pixel-card bg-white p-6 space-y-5 shadow-[6px_6px_0_#18181b]">
        <div className="flex items-center justify-between border-b-2 border-zinc-900 pb-4">
          <h1 className="text-xl sm:text-2xl font-bold font-pixel">OG Image Debug &amp; Test</h1>
          <a
            href="/"
            className="pixel-btn min-h-[40px] px-3 bg-zinc-100 hover:bg-zinc-200 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Game</span>
          </a>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-zinc-700">
            Below is the exact OpenGraph banner image generated for PixelEarth social share cards (1200x630px equivalent).
          </p>

          <div className="border-2 border-zinc-900 rounded-xl overflow-hidden shadow-[4px_4px_0_#18181b] bg-zinc-950">
            <img
              src={imageUrl}
              alt="PixelEarth OG Share Card"
              className="w-full h-auto block"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-zinc-200 text-xs font-semibold text-zinc-600">
          <p>Direct Image URL:</p>
          <div className="p-2.5 bg-zinc-50 border-2 border-zinc-900 rounded-xl font-mono text-zinc-800 break-all select-all flex items-center justify-between gap-2">
            <span>{imageUrl}</span>
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 bg-amber-300 rounded hover:bg-amber-200 text-zinc-900 shrink-0"
              title="Open direct image"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
