import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Trophy } from 'lucide-react';
import { COUNTRIES_LIST, type CountryInfo, type WorldRegion } from '../data/countries';

interface LeaderboardPanelProps {
  votes: Record<string, number>;
  totalVotes: number;
  homelandCode: string;
  selectedCountryCode: string;
  canVoteToday: boolean;
  votedCountryCode: string | null;
  onSelectCountry: (country: CountryInfo) => void;
  onQuickVote: (countryCode: string) => void;
}

const REGIONS: Array<'All' | WorldRegion> = [
  'All',
  'Europe',
  'Asia',
  'Americas',
  'Africa',
  'Oceania',
];

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  votes,
  totalVotes,
  homelandCode,
  selectedCountryCode,
  canVoteToday,
  votedCountryCode,
  onSelectCountry,
  onQuickVote,
}) => {
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState<'All' | WorldRegion>('All');
  const [trophyError, setTrophyError] = useState(false);

  const rankedCountries = useMemo(() => {
    const sorted = [...COUNTRIES_LIST].sort((a, b) => {
      const va = votes[a.code] || 0;
      const vb = votes[b.code] || 0;
      if (vb !== va) return vb - va;
      if (a.code === homelandCode) return -1;
      if (b.code === homelandCode) return 1;
      return a.name.localeCompare(b.name, 'en');
    });
    return sorted;
  }, [votes, homelandCode]);

  const globalRankByCode = useMemo(() => {
    const map: Record<string, number> = {};
    rankedCountries.forEach((c, idx) => {
      map[c.code] = idx + 1;
    });
    return map;
  }, [rankedCountries]);

  const topVotes = rankedCountries.length > 0 ? votes[rankedCountries[0].code] || 0 : 0;

  const visibleList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rankedCountries
      .filter((c) => {
        if (region !== 'All' && c.region !== region) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [rankedCountries, region, search]);

  return (
    <div className="pixel-card overflow-hidden flex flex-col">
      <div className="p-4 border-b-2 border-zinc-900 bg-amber-50 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 shrink-0 rounded-xl border-2 border-zinc-900 bg-white overflow-hidden flex items-center justify-center shadow-[2px_2px_0_#18181b]">
            {!trophyError ? (
              <img
                src="/src/assets/images/pixel_trophy_cup_1797269980930.jpg"
                alt="Championship trophy"
                referrerPolicy="no-referrer"
                onError={() => setTrophyError(true)}
                className="w-full h-full object-contain p-0.5"
              />
            ) : (
              <Trophy className="w-6 h-6 text-amber-500" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
              Global Country Top
            </h2>
            <p className="text-xs font-semibold text-zinc-600 truncate">
              Total votes:{' '}
              <span className="font-mono tabular-nums font-bold text-zinc-900">
                {totalVotes.toLocaleString('en-US')}
              </span>
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px] font-bold text-zinc-500">Your Rank</div>
          <div className="text-sm font-extrabold font-mono tabular-nums text-blue-700">
            #{globalRankByCode[homelandCode] ?? '—'}
          </div>
        </div>
      </div>

      <div className="p-3 border-b-2 border-zinc-200 space-y-2.5 bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a country on the leaderboard..."
            className="w-full h-10 pl-9 pr-3 bg-zinc-50 border-2 border-zinc-900 rounded-xl text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {REGIONS.map((reg) => (
            <button
              key={reg}
              type="button"
              onClick={() => setRegion(reg)}
              className={`px-2.5 min-h-[34px] rounded-lg text-xs font-bold border-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                region === reg
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-900'
              }`}
            >
              {reg}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-zinc-200 max-h-[520px] overflow-y-auto bg-white">
        {visibleList.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm font-semibold text-zinc-500">
            No countries match "{search}"
          </div>
        ) : (
          visibleList.map((country) => {
            const rank = globalRankByCode[country.code];
            const count = votes[country.code] || 0;
            const pct = topVotes > 0 ? Math.max(2, Math.round((count / topVotes) * 100)) : 0;
            const isHomeland = country.code === homelandCode;
            const isSelected = country.code === selectedCountryCode;
            const isVotedToday = votedCountryCode === country.code;

            const rankStyle =
              rank === 1 && count > 0
                ? 'bg-amber-300 text-zinc-900 border-zinc-900'
                : rank === 2 && count > 0
                  ? 'bg-zinc-200 text-zinc-900 border-zinc-900'
                  : rank === 3 && count > 0
                    ? 'bg-orange-200 text-zinc-900 border-zinc-900'
                    : 'bg-zinc-50 text-zinc-600 border-zinc-300';

            return (
              <div
                key={country.code}
                className={`min-h-[60px] px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                  isHomeland
                    ? 'bg-sky-50'
                    : isSelected
                      ? 'bg-amber-50/70'
                      : 'hover:bg-zinc-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectCountry(country)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className={`w-8 h-8 rounded-lg border-2 font-mono text-xs font-bold tabular-nums flex items-center justify-center shrink-0 ${rankStyle}`}
                  >
                    {rank}
                  </span>
                  <span className="text-2xl leading-none shrink-0">{country.flag}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-zinc-900 truncate">
                        {country.name}
                      </span>
                      {isHomeland && (
                        <span className="text-[11px] font-bold text-blue-700 whitespace-nowrap shrink-0">
                          · Yours
                        </span>
                      )}
                    </div>
                    <div className="mt-1 w-full max-w-[180px] h-2 bg-zinc-100 border border-zinc-300 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${
                          rank === 1 ? 'bg-[#ff4d4d]' : isHomeland ? 'bg-blue-500' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${count > 0 ? pct : 0}%` }}
                      />
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-zinc-900">
                    {count.toLocaleString('en-US')}
                  </span>
                  <button
                    type="button"
                    disabled={!canVoteToday}
                    onClick={() => onQuickVote(country.code)}
                    aria-label={
                      canVoteToday
                        ? `Vote for ${country.name}`
                        : `Daily vote already used`
                    }
                    className={`pixel-btn w-11 h-11 flex items-center justify-center shrink-0 ${
                      isVotedToday
                        ? 'bg-blue-600 text-white cursor-not-allowed'
                        : canVoteToday
                          ? 'bg-emerald-400 hover:bg-emerald-300 text-zinc-900 cursor-pointer'
                          : 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
                    }`}
                  >
                    {isVotedToday ? (
                      <Check className="w-5 h-5 stroke-[2.75]" />
                    ) : (
                      <Plus className="w-5 h-5 stroke-[2.75]" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
