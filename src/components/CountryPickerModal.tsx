import React, { useMemo, useState } from 'react';
import { Search, ShieldAlert, X, Check } from 'lucide-react';
import { COUNTRIES_LIST, type WorldRegion } from '../data/countries';

interface CountryPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCountryCode: string;
  detectedCountryCode: string;
  votes: Record<string, number>;
  onSelectHomeland: (code: string) => void;
}

const REGIONS: Array<'All' | WorldRegion> = [
  'All',
  'Europe',
  'Asia',
  'Americas',
  'Africa',
  'Oceania',
];

export const CountryPickerModal: React.FC<CountryPickerModalProps> = ({
  isOpen,
  onClose,
  currentCountryCode,
  detectedCountryCode,
  votes,
  onSelectHomeland,
}) => {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<'All' | WorldRegion>('All');

  const popularCountries = useMemo(
    () => COUNTRIES_LIST.filter((c) => c.popular),
    [],
  );

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COUNTRIES_LIST.filter((c) => {
      if (region !== 'All' && c.region !== region) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      const va = votes[a.code] || 0;
      const vb = votes[b.code] || 0;
      if (vb !== va) return vb - va;
      return a.name.localeCompare(b.name, 'en');
    });
  }, [query, region, votes]);

  if (!isOpen) return null;

  const detectedInfo = COUNTRIES_LIST.find((c) => c.code === detectedCountryCode);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/55 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] bg-white border-t-[3px] sm:border-[3px] border-zinc-900 rounded-t-3xl sm:rounded-2xl sm:shadow-[6px_6px_0_#18181b] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-12 h-1.5 bg-zinc-300 rounded-full mx-auto mt-2.5" />

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b-2 border-zinc-900">
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-tight">Select Your Country</h2>
            <p className="text-xs text-zinc-600">
              Using a VPN? Switch your homeland in one tap
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="pixel-btn w-11 h-11 bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-sky-50 border-b-2 border-zinc-900 flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 font-semibold text-zinc-800">
            <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Detected by IP:</span>
            <strong className="font-bold">
              {detectedInfo?.flag} {detectedInfo?.name ?? detectedCountryCode}
            </strong>
          </span>
          {currentCountryCode !== detectedCountryCode && (
            <button
              type="button"
              onClick={() => {
                onSelectHomeland(detectedCountryCode);
                onClose();
              }}
              className="text-blue-700 font-bold underline whitespace-nowrap cursor-pointer min-h-[36px] px-1"
            >
              Reset to IP
            </button>
          )}
        </div>

        <div className="p-4 space-y-3 border-b-2 border-zinc-200">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country (e.g., Japan, Brazil, US)..."
              className="w-full h-11 pl-10 pr-4 bg-zinc-50 border-2 border-zinc-900 rounded-xl text-sm font-semibold focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {REGIONS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setRegion(reg)}
                className={`px-3 min-h-[36px] rounded-lg text-xs font-bold border-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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

        {!query && region === 'All' && (
          <div className="px-4 pt-3 pb-2 border-b border-zinc-200 bg-amber-50/50">
            <p className="text-xs font-bold text-zinc-600 mb-2">Quick Picks</p>
            <div className="flex flex-wrap gap-1.5">
              {popularCountries.slice(0, 10).map((c) => {
                const active = c.code === currentCountryCode;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onSelectHomeland(c.code);
                      onClose();
                    }}
                    className={`min-h-[38px] px-2.5 rounded-lg border-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-amber-300 border-zinc-900 text-zinc-900'
                        : 'bg-white border-zinc-300 hover:border-zinc-900 text-zinc-800'
                    }`}
                  >
                    <span>{c.flag}</span>
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
          {filteredCountries.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-zinc-500 font-semibold">
              No countries found. Try another name!
            </div>
          ) : (
            filteredCountries.map((c) => {
              const isSelected = c.code === currentCountryCode;
              const count = votes[c.code] || 0;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onSelectHomeland(c.code);
                    onClose();
                  }}
                  className={`w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50' : 'hover:bg-zinc-50 active:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{c.flag}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-zinc-900 truncate">
                        {c.name}
                      </div>
                      <div className="text-xs text-zinc-500 truncate">
                        {c.code} · {c.region}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-xs font-bold tabular-nums text-zinc-700">
                      {count.toLocaleString('en-US')}
                    </span>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center">
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
