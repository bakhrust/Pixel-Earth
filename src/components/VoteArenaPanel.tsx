import React, { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Clock, Globe2, Sparkles } from 'lucide-react';
import { getCountryByCode } from '../data/countries';

interface VoteArenaPanelProps {
  homelandCode: string;
  targetCode: string;
  geoSource: 'ip' | 'header' | 'locale' | 'manual';
  votes: Record<string, number>;
  totalVotes: number;
  rankMap: Record<string, number>;
  canVoteToday: boolean;
  votedCountryCode: string | null;
  nextVoteInText: string;
  isSubmitting: boolean;
  onCastVote: (countryCode: string) => Promise<boolean>;
  onOpenCountryPicker: () => void;
  onResetTargetToHomeland: () => void;
  onMakeTargetHomeland: (code: string) => void;
  statusMessage?: string | null;
}

export const VoteArenaPanel: React.FC<VoteArenaPanelProps> = ({
  homelandCode,
  targetCode,
  geoSource,
  votes,
  totalVotes,
  rankMap,
  canVoteToday,
  votedCountryCode,
  nextVoteInText,
  isSubmitting,
  onCastVote,
  onOpenCountryPicker,
  onResetTargetToHomeland,
  onMakeTargetHomeland,
  statusMessage,
}) => {
  const [imgError, setImgError] = useState(false);

  const homeland = getCountryByCode(homelandCode);
  const target = getCountryByCode(targetCode) ?? homeland;
  const activeCode = target?.code ?? homelandCode;
  const isVotingForOther = activeCode !== homelandCode;

  const targetVotes = votes[activeCode] || 0;
  const targetRank = rankMap[activeCode];
  const sharePct = totalVotes > 0 ? ((targetVotes / totalVotes) * 100).toFixed(1) : '0.0';
  const votedCountry = getCountryByCode(votedCountryCode);

  const handleVoteClick = () => {
    if (!canVoteToday || isSubmitting) return;
    onCastVote(activeCode);
  };

  return (
    <div className="pixel-card p-4 sm:p-5 flex flex-col gap-4">
      {/* Homeland / IP Detection Row */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-zinc-200">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl leading-none shrink-0">{homeland?.flag ?? '🌍'}</span>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-500 truncate">
              {geoSource === 'manual' ? 'Your Homeland (VPN / Manual)' : 'Detected by IP'}
            </div>
            <div className="text-base font-extrabold text-zinc-900 truncate">
              {homeland?.name ?? homelandCode}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenCountryPicker}
          className="pixel-btn min-h-[44px] px-3 bg-sky-100 hover:bg-sky-200 text-zinc-900 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          <span>VPN? Switch</span>
        </button>
      </div>

      {/* Notice if inspecting/voting for another country selected on map */}
      {isVotingForOther && target && (
        <div className="bg-amber-50 border-2 border-zinc-900 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-zinc-900">
            Selected: {target.flag} {target.name}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onMakeTargetHomeland(target.code)}
              className="font-bold text-blue-700 underline cursor-pointer min-h-[36px] px-1"
            >
              Set as Homeland
            </button>
            <span className="text-zinc-400">·</span>
            <button
              type="button"
              onClick={onResetTargetToHomeland}
              className="font-bold text-zinc-700 underline cursor-pointer min-h-[36px] px-1"
            >
              Back to {homeland?.flag}
            </button>
          </div>
        </div>
      )}

      {/* Hero Mascot + Active Country Stats */}
      <div className="flex items-center gap-4">
        <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-2xl border-2 border-zinc-900 bg-white overflow-hidden flex items-center justify-center shadow-[3px_3px_0_#18181b]">
          {!imgError ? (
            <img
              src="/src/assets/images/pixel_globe_mascot_1797269983186.jpg"
              alt="PixelEarth globe mascot"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-contain p-1 animate-mascot-hop"
            />
          ) : (
            <div className="w-full h-full bg-sky-100 flex items-center justify-center">
              <Globe2 className="w-10 h-10 text-blue-600" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-500">
            <span>{targetRank ? `Rank #${targetRank}` : 'Unranked'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{sharePct}% share</span>
          </div>

          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-pixel font-bold tabular-nums text-zinc-900 leading-none">
              {targetVotes.toLocaleString('en-US')}
            </span>
            <span className="text-xs font-bold text-zinc-500">votes</span>
          </div>

          <div className="mt-2 flex items-center gap-1.5 text-xs font-bold">
            {canVoteToday ? (
              <span className="flex items-center gap-1.5 text-emerald-700">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>1 daily vote available</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-blue-700">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Voted today{votedCountry ? ` for ${votedCountry.flag} ${votedCountry.name}` : ''}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Daily Vote Status Bar */}
      <div className="bg-zinc-50 border-2 border-zinc-900 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-zinc-700 flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{canVoteToday ? 'Daily Limit' : 'Next vote in'}</span>
        </span>
        <span className="font-mono font-bold tabular-nums text-zinc-900">
          {canVoteToday ? '1 / 1 ready' : nextVoteInText}
        </span>
      </div>

      {statusMessage && (
        <p className="text-xs font-bold text-blue-700">{statusMessage}</p>
      )}

      {/* Primary Daily Vote Button */}
      <div className="relative">
        <button
          type="button"
          onClick={handleVoteClick}
          disabled={!canVoteToday || isSubmitting}
          className={`pixel-btn-arcade w-full min-h-[68px] px-5 py-3.5 flex items-center justify-center gap-3 font-pixel text-lg sm:text-xl font-bold select-none relative overflow-hidden ${
            canVoteToday && !isSubmitting
              ? 'bg-[#ff4d4d] hover:bg-[#ff5f5f] text-white cursor-pointer'
              : 'bg-zinc-200 text-zinc-600 cursor-not-allowed'
          }`}
        >
          <span className="text-2xl leading-none">{target?.flag ?? '🏳️'}</span>
          <span className="whitespace-nowrap">
            {isSubmitting
              ? 'VERIFYING VOTE...'
              : canVoteToday
                ? `VOTE +1 FOR ${target?.code ?? homelandCode}`
                : 'VOTED TODAY · COME BACK TOMORROW'}
          </span>
        </button>
      </div>
    </div>
  );
};
