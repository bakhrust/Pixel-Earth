import React from 'react';
import { Check, Home, Plus, X } from 'lucide-react';
import type { CountryInfo } from '../data/countries';

interface MapCountryDrawerProps {
  country: CountryInfo | null;
  votesCount: number;
  totalVotes: number;
  rank?: number;
  isHomeland: boolean;
  canVoteToday: boolean;
  votedCountryCode: string | null;
  onVote: (code: string) => void;
  onSetHomeland: (code: string) => void;
  onClose: () => void;
}

export const MapCountryDrawer: React.FC<MapCountryDrawerProps> = ({
  country,
  votesCount,
  totalVotes,
  rank,
  isHomeland,
  canVoteToday,
  votedCountryCode,
  onVote,
  onSetHomeland,
  onClose,
}) => {
  if (!country) return null;
  const share = totalVotes > 0 ? ((votesCount / totalVotes) * 100).toFixed(1) : '0.0';
  const isVotedForThis = votedCountryCode === country.code;

  return (
    <div className="pixel-card p-3.5 sm:p-4 bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl leading-none shrink-0">{country.flag}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-zinc-500">
              <span>{rank ? `Rank #${rank}` : 'Unranked'}</span>
              <span aria-hidden="true">·</span>
              <span>{country.region}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{share}%</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 truncate">
              {country.name}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className="font-pixel text-lg font-bold tabular-nums text-zinc-900 leading-none">
              {votesCount.toLocaleString('en-US')}
            </div>
            <div className="text-[11px] font-bold text-zinc-500">votes</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide country panel"
            className="w-10 h-10 rounded-lg border-2 border-zinc-300 hover:border-zinc-900 flex items-center justify-center text-zinc-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!canVoteToday}
          onClick={() => onVote(country.code)}
          className={`pixel-btn flex-1 min-h-[46px] px-4 font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap ${
            isVotedForThis
              ? 'bg-blue-600 text-white cursor-not-allowed'
              : canVoteToday
                ? 'bg-[#ff4d4d] hover:bg-[#ff5f5f] text-white cursor-pointer'
                : 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
          }`}
        >
          {isVotedForThis ? (
            <>
              <Check className="w-4 h-4 stroke-[2.75]" />
              <span>Voted Today</span>
            </>
          ) : canVoteToday ? (
            <>
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Cast Daily Vote (+1)</span>
            </>
          ) : (
            <span>Daily Vote Used</span>
          )}
        </button>

        {!isHomeland && (
          <button
            type="button"
            onClick={() => onSetHomeland(country.code)}
            className="pixel-btn min-h-[46px] px-3.5 bg-amber-300 hover:bg-amber-200 text-zinc-900 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>My Country</span>
          </button>
        )}
      </div>
    </div>
  );
};
