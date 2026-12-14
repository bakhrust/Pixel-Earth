import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown,
  Flame,
  Gem,
  Globe2,
  RefreshCw,
  Rocket,
  Shield,
  ShieldCheck,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { getCountryByCode } from '../data/countries';

type PixelIconKey = 'crown' | 'rocket' | 'bolt' | 'gem' | 'star' | 'globe' | 'flame' | 'shield';

interface ChallengeOption {
  id: string;
  key: PixelIconKey;
}

interface ChallengeData {
  challengeToken: string;
  targetLabel: string;
  options: ChallengeOption[];
  minDelayMs: number;
}

interface AntiSpamVoteModalProps {
  countryCode: string | null;
  onClose: () => void;
  onVoteConfirmed: (countryCode: string, newCount: number, todayDate: string, nextVoteAt: number) => void;
  onAlreadyVoted: (votedCountryCode: string | null, nextVoteAt: number, errorMsg: string) => void;
}

function renderPixelIcon(key: PixelIconKey) {
  switch (key) {
    case 'crown':
      return <Crown className="w-8 h-8 text-amber-500 fill-amber-300 stroke-[2.25]" />;
    case 'rocket':
      return <Rocket className="w-8 h-8 text-blue-600 fill-sky-200 stroke-[2.25]" />;
    case 'bolt':
      return <Zap className="w-8 h-8 text-yellow-500 fill-yellow-300 stroke-[2.25]" />;
    case 'gem':
      return <Gem className="w-8 h-8 text-cyan-600 fill-cyan-200 stroke-[2.25]" />;
    case 'star':
      return <Star className="w-8 h-8 text-amber-500 fill-amber-300 stroke-[2.25]" />;
    case 'globe':
      return <Globe2 className="w-8 h-8 text-emerald-600 stroke-[2.25]" />;
    case 'flame':
      return <Flame className="w-8 h-8 text-orange-500 fill-orange-300 stroke-[2.25]" />;
    case 'shield':
      return <Shield className="w-8 h-8 text-indigo-600 fill-indigo-200 stroke-[2.25]" />;
  }
}

export const AntiSpamVoteModal: React.FC<AntiSpamVoteModalProps> = ({
  countryCode,
  onClose,
  onVoteConfirmed,
  onAlreadyVoted,
}) => {
  const [challenge, setChallenge] = useState<ChallengeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/vote-challenge', {
        credentials: 'same-origin',
      });
      const data = (await res.json()) as Partial<ChallengeData> & {
        error?: string;
        canVoteToday?: boolean;
        votedCountryCode?: string | null;
        nextVoteAt?: number;
      };

      if (res.status === 429 && data.canVoteToday === false) {
        onAlreadyVoted(
          data.votedCountryCode ?? null,
          data.nextVoteAt ?? Date.now() + 86400_000,
          data.error || 'You have already used your daily vote.',
        );
        onClose();
        return;
      }

      if (!res.ok || !data.challengeToken || !data.options) {
        setError(data.error || 'Could not load anti-spam check.');
        return;
      }

      setChallenge(data as ChallengeData);
    } catch {
      setError('Network error while loading verification.');
    } finally {
      setLoading(false);
    }
  }, [onAlreadyVoted, onClose]);

  useEffect(() => {
    if (countryCode && !challenge) {
      loadChallenge();
    } else if (!countryCode) {
      setChallenge(null);
      setError(null);
    }
  }, [countryCode, challenge, loadChallenge]);

  if (!countryCode) return null;

  const country = getCountryByCode(countryCode);

  const handlePickOption = async (optionId: string) => {
    if (!challenge || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PixelEarth',
        },
        body: JSON.stringify({
          countryCode,
          challengeToken: challenge.challengeToken,
          selectedOptionId: optionId,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        countryCode?: string;
        newCount?: number;
        votedCountryCode?: string;
        todayDate?: string;
        nextVoteAt?: number;
        canVoteToday?: boolean;
      };

      if (res.status === 429 && data.canVoteToday === false) {
        onAlreadyVoted(
          data.votedCountryCode ?? null,
          data.nextVoteAt ?? Date.now() + 86400_000,
          data.error || 'You already voted today.',
        );
        onClose();
        return;
      }

      if (!res.ok) {
        setError(data.error || 'Verification failed. Try again!');
        setSubmitting(false);
        return;
      }

      onVoteConfirmed(
        countryCode,
        data.newCount ?? 1,
        data.todayDate ?? new Date().toISOString().slice(0, 10),
        data.nextVoteAt ?? Date.now() + 86400_000,
      );
      onClose();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white border-t-[3px] sm:border-[3px] border-zinc-900 rounded-t-3xl sm:rounded-2xl sm:shadow-[6px_6px_0_#18181b] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-12 h-1.5 bg-zinc-300 rounded-full mx-auto mt-2.5" />

        <div className="px-5 py-3.5 bg-emerald-300 border-b-[2.5px] border-zinc-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-6 h-6 text-zinc-900 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-zinc-900 leading-tight">
                Quick Anti-Spam Check
              </h2>
              <p className="text-xs font-bold text-zinc-800 truncate">
                Confirming vote for {country?.flag} {country?.name ?? countryCode}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel vote"
            className="w-10 h-10 rounded-xl border-2 border-zinc-900 bg-white hover:bg-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="py-8 text-center text-sm font-bold text-zinc-500">
              Generating pixel check...
            </div>
          ) : challenge ? (
            <>
              <div className="text-center space-y-1">
                <p className="text-xs font-bold text-zinc-500">1-Tap Human Check</p>
                <p className="text-lg font-extrabold text-zinc-900">
                  Tap the <span className="text-blue-600 underline">{challenge.targetLabel}</span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {challenge.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePickOption(opt.id)}
                    className="pixel-btn min-h-[76px] bg-zinc-50 hover:bg-amber-100 active:bg-amber-200 flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    {renderPixelIcon(opt.key)}
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {error && (
            <div className="bg-red-50 border-2 border-red-400 rounded-xl px-3 py-2 text-xs font-bold text-red-800 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadChallenge}
                className="inline-flex items-center gap-1 underline shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          <p className="text-[11px] font-semibold text-zinc-500 text-center">
            Protects rankings from bots · 1 anonymous vote per day
          </p>
        </div>
      </div>
    </div>
  );
};
