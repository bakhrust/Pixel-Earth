import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Globe2,
  Map as MapIcon,
  MessageSquare,
  ShieldCheck,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { COUNTRIES_LIST, getCountryByCode, type CountryInfo } from './data/countries';
import { PixelWorldMap } from './components/PixelWorldMap';
import { VoteArenaPanel } from './components/VoteArenaPanel';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { CountryPickerModal } from './components/CountryPickerModal';
import { MapCountryDrawer } from './components/MapCountryDrawer';
import { ChatPanel, type ChatMessageItem } from './components/ChatPanel';
import { UsernameEntryModal } from './components/UsernameEntryModal';
import { ShareRallyPanel } from './components/ShareRallyPanel';
import { AntiSpamVoteModal } from './components/AntiSpamVoteModal';
import { SponsorBanner } from './components/SponsorBanner';
import { playSelectChime, playVoteBeep } from './utils/sound';

type MobileTab = 'vote' | 'map' | 'chat' | 'top';

interface ServerStateResponse {
  seasonNumber: number;
  seasonStartsAt: number;
  seasonEndsAt: number;
  totalVotes: number;
  votes: Record<string, number>;
}

interface GeoResponse {
  countryCode: string;
  source: 'ip' | 'header' | 'locale';
}

interface VoteStatusResponse {
  canVoteToday: boolean;
  votedCountryCode: string | null;
  todayDate: string;
  nextVoteAt: number;
}

const LS_HOMELAND = 'pixelearth_homeland_v1';
const LS_SOUND = 'pixelearth_sound_v1';
const LS_DAILY_VOTE = 'pixelearth_daily_vote_v1';
const LS_USERNAME = 'pixelearth_username_v1';

function getUtcDateString(ts = Date.now()): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function getNextUtcMidnightTs(ts = Date.now()): number {
  const d = new Date(ts);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

function formatCountdown(msRemaining: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function readLocalDailyVote(): { canVoteToday: boolean; votedCountryCode: string | null } {
  try {
    const raw = localStorage.getItem(LS_DAILY_VOTE);
    if (!raw) return { canVoteToday: true, votedCountryCode: null };
    const parsed = JSON.parse(raw) as { date?: string; countryCode?: string };
    if (parsed.date === getUtcDateString() && parsed.countryCode) {
      return { canVoteToday: false, votedCountryCode: parsed.countryCode };
    }
  } catch {
    // ignore storage error
  }
  return { canVoteToday: true, votedCountryCode: null };
}

function readSavedUsername(): string {
  try {
    return (localStorage.getItem(LS_USERNAME) || '').trim();
  } catch {
    return '';
  }
}

export default function App() {
  const [mobileTab, setMobileTab] = useState<MobileTab>('vote');
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [seasonNumber, setSeasonNumber] = useState<number>(1);
  const [seasonEndsAt, setSeasonEndsAt] = useState<number>(() => Date.now() + 30 * 86400 * 1000);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [loadError, setLoadError] = useState<string | null>(null);

  const [detectedCountryCode, setDetectedCountryCode] = useState<string>('US');
  const [homelandCode, setHomelandCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LS_HOMELAND);
      if (saved && getCountryByCode(saved)) return saved;
    } catch {
      // ignore
    }
    return 'US';
  });
  const [geoSource, setGeoSource] = useState<'ip' | 'header' | 'locale' | 'manual'>(() => {
    try {
      return localStorage.getItem(LS_HOMELAND) ? 'manual' : 'ip';
    } catch {
      return 'ip';
    }
  });
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(homelandCode);
  const [mapDrawerCountry, setMapDrawerCountry] = useState<CountryInfo | null>(null);

  const [username, setUsername] = useState<string>(readSavedUsername);
  const [usernameModalOpen, setUsernameModalOpen] = useState<boolean>(() => !readSavedUsername());
  const [pickerOpen, setPickerOpen] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LS_SOUND) !== '0';
    } catch {
      return true;
    }
  });

  const initialDaily = useMemo(() => readLocalDailyVote(), []);
  const [canVoteToday, setCanVoteToday] = useState<boolean>(initialDaily.canVoteToday);
  const [votedCountryCode, setVotedCountryCode] = useState<string | null>(initialDaily.votedCountryCode);
  const [nextVoteAt, setNextVoteAt] = useState<number>(() => getNextUtcMidnightTs());
  const [pendingVoteCountry, setPendingVoteCountry] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [recentPulseCode, setRecentPulseCode] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineTotal, setOnlineTotal] = useState(1);
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessageItem[]>>({});
  const [chatError, setChatError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const homelandRef = useRef(homelandCode);
  homelandRef.current = homelandCode;

  const fetchInitialData = useCallback(async () => {
    setLoadError(null);
    try {
      const [stateRes, geoRes, voteStatusRes] = await Promise.all([
        fetch('/api/state'),
        fetch('/api/geo'),
        fetch('/api/vote-status', { credentials: 'same-origin' }),
      ]);

      if (!stateRes.ok) {
        throw new Error('Failed to load leaderboard');
      }
      const stateData = (await stateRes.json()) as ServerStateResponse;
      setVotes(stateData.votes || {});
      setSeasonNumber(stateData.seasonNumber || 1);
      setSeasonEndsAt(stateData.seasonEndsAt || Date.now() + 30 * 86400 * 1000);

      if (geoRes.ok) {
        const geoData = (await geoRes.json()) as GeoResponse;
        if (geoData.countryCode && getCountryByCode(geoData.countryCode)) {
          setDetectedCountryCode(geoData.countryCode);
          const hasManualOverride = Boolean(localStorage.getItem(LS_HOMELAND));
          if (!hasManualOverride) {
            setHomelandCode(geoData.countryCode);
            setSelectedCountryCode(geoData.countryCode);
            setGeoSource(geoData.source);
          }
        }
      }

      if (voteStatusRes.ok) {
        const vsData = (await voteStatusRes.json()) as VoteStatusResponse;
        const localVote = readLocalDailyVote();
        const serverBlocked = !vsData.canVoteToday;
        const localBlocked = !localVote.canVoteToday;
        setCanVoteToday(!(serverBlocked || localBlocked));
        setVotedCountryCode(vsData.votedCountryCode ?? localVote.votedCountryCode);
        if (vsData.nextVoteAt) setNextVoteAt(vsData.nextVoteAt);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Server connection error');
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Countdown ticker + UTC midnight unlock
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setNowTs(now);
      if (!canVoteToday && now >= nextVoteAt) {
        setCanVoteToday(true);
        setVotedCountryCode(null);
        setNextVoteAt(getNextUtcMidnightTs(now));
        try {
          localStorage.removeItem(LS_DAILY_VOTE);
        } catch {
          // ignore
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [canVoteToday, nextVoteAt]);

  // Real-time WebSocket connection for Global Chat, Country Chat, Presence, and Votes
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = 1000;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        backoffMs = 1000;
        setWsConnected(true);
        setChatError(null);
        ws.send(
          JSON.stringify({
            type: 'chat:join',
            rooms: ['global', `country:${homelandRef.current}`],
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string;
            countryCode?: string;
            newCount?: number;
            room?: string;
            messages?: ChatMessageItem[];
            message?: ChatMessageItem;
            onlineTotal?: number;
            error?: string;
          };

          if (data.type === 'vote:update' && data.countryCode && typeof data.newCount === 'number') {
            const code = data.countryCode;
            const serverCount = data.newCount;
            setVotes((prev) => ({
              ...prev,
              [code]: Math.max(prev[code] || 0, serverCount),
            }));
            setRecentPulseCode(code);
            if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
            pulseTimerRef.current = setTimeout(() => setRecentPulseCode(null), 500);
            return;
          }

          if (data.type === 'presence:update' && typeof data.onlineTotal === 'number') {
            setOnlineTotal(Math.max(1, data.onlineTotal));
            return;
          }

          if (data.type === 'chat:history' && data.room && Array.isArray(data.messages)) {
            const room = data.room;
            const incoming = data.messages;
            setMessagesByRoom((prev) => ({
              ...prev,
              [room]: incoming,
            }));
            return;
          }

          if (data.type === 'chat:message' && data.room && data.message) {
            const room = data.room;
            const msg = data.message;
            setMessagesByRoom((prev) => {
              const existing = prev[room] || [];
              if (existing.some((m) => m.id === msg.id)) return prev;
              return {
                ...prev,
                [room]: [...existing, msg].slice(-60),
              };
            });
            return;
          }

          if (data.type === 'chat:error' && data.error) {
            setChatError(data.error);
            setTimeout(() => setChatError(null), 3500);
          }
        } catch {
          // ignore malformed ws payload
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = setTimeout(connect, backoffMs);
          backoffMs = Math.min(backoffMs * 2, 8000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  // Re-join country chat room whenever homeland changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chat:join',
          rooms: ['global', `country:${homelandCode}`],
        }),
      );
    }
  }, [homelandCode]);

  const handleSendChatMessage = useCallback(
    (room: string, text: string) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        setChatError('Still connecting to chat...');
        return;
      }
      ws.send(
        JSON.stringify({
          type: 'chat:send',
          room,
          text,
          username,
          countryCode: homelandCode,
        }),
      );
    },
    [username, homelandCode],
  );

  const handleSaveUsername = useCallback((nextName: string) => {
    setUsername(nextName);
    setUsernameModalOpen(false);
    try {
      localStorage.setItem(LS_USERNAME, nextName);
    } catch {
      // ignore
    }
  }, []);

  const handleCastVote = useCallback(
    async (countryCode: string): Promise<boolean> => {
      if (!canVoteToday) return false;
      const valid = getCountryByCode(countryCode);
      if (!valid) return false;
      setStatusMessage(null);
      setPendingVoteCountry(valid.code);
      return true;
    },
    [canVoteToday],
  );

  const handleVoteConfirmed = useCallback(
    (countryCode: string, newCount: number, todayDate: string, nextTs: number) => {
      playVoteBeep(soundEnabled, 4);
      setCanVoteToday(false);
      setVotedCountryCode(countryCode);
      setNextVoteAt(nextTs);
      setVotes((prev) => ({
        ...prev,
        [countryCode]: Math.max(prev[countryCode] || 0, newCount),
      }));
      try {
        localStorage.setItem(
          LS_DAILY_VOTE,
          JSON.stringify({
            date: todayDate || getUtcDateString(),
            countryCode,
          }),
        );
      } catch {
        // ignore
      }
    },
    [soundEnabled],
  );

  const handleAlreadyVoted = useCallback(
    (alreadyCountry: string | null, nextTs: number, errorMsg: string) => {
      setCanVoteToday(false);
      if (alreadyCountry) setVotedCountryCode(alreadyCountry);
      setNextVoteAt(nextTs);
      setStatusMessage(errorMsg);
      setTimeout(() => setStatusMessage(null), 4000);
    },
    [],
  );

  const handleSetHomeland = useCallback(
    (code: string) => {
      const found = getCountryByCode(code);
      if (!found) return;
      playSelectChime(soundEnabled);
      setHomelandCode(found.code);
      setSelectedCountryCode(found.code);
      setGeoSource(found.code === detectedCountryCode ? 'ip' : 'manual');
      try {
        if (found.code === detectedCountryCode) {
          localStorage.removeItem(LS_HOMELAND);
        } else {
          localStorage.setItem(LS_HOMELAND, found.code);
        }
      } catch {
        // ignore
      }
    },
    [detectedCountryCode, soundEnabled],
  );

  const handleSelectCountryFromMapOrList = useCallback(
    (country: CountryInfo) => {
      playSelectChime(soundEnabled);
      setSelectedCountryCode(country.code);
      setMapDrawerCountry(country);
    },
    [soundEnabled],
  );

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LS_SOUND, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const totalVotes = useMemo(() => {
    let sum = 0;
    for (const v of Object.values(votes)) sum += v;
    return sum;
  }, [votes]);

  const { topRankedCodes, rankMap } = useMemo(() => {
    const sorted = [...COUNTRIES_LIST].sort((a, b) => {
      const va = votes[a.code] || 0;
      const vb = votes[b.code] || 0;
      if (vb !== va) return vb - va;
      return a.name.localeCompare(b.name, 'en');
    });
    const rMap: Record<string, number> = {};
    sorted.forEach((c, i) => {
      if ((votes[c.code] || 0) > 0) {
        rMap[c.code] = i + 1;
      }
    });
    return {
      topRankedCodes: sorted.map((c) => c.code),
      rankMap: rMap,
    };
  }, [votes]);

  const countdown = formatCountdown(seasonEndsAt - nowTs);
  const dailyResetCountdown = formatCountdown(nextVoteAt - nowTs);
  const nextVoteInText = `${pad2(dailyResetCountdown.hours)}:${pad2(dailyResetCountdown.minutes)}:${pad2(dailyResetCountdown.seconds)}`;

  const homelandInfo = getCountryByCode(homelandCode);
  const homelandVotes = votes[homelandCode] || 0;
  const leaderCode = topRankedCodes[0];
  const leaderInfo = leaderCode && (votes[leaderCode] || 0) > 0 ? getCountryByCode(leaderCode) : null;
  const leaderVotes = leaderCode ? votes[leaderCode] || 0 : 0;

  return (
    <div className="min-h-screen pixel-grid-bg text-zinc-900 flex flex-col">
      {/* Desktop 3-Zone Top Bar Contract (>= lg) */}
      <header className="hidden lg:block sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b-[3px] border-zinc-900">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-pixel text-2xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0"
          >
            PixelEarth
          </a>

          <nav className="flex items-center gap-6 text-sm font-bold text-zinc-700">
            <a
              href="#world-map"
              className="hover:text-blue-600 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              World Map
            </a>
            <a
              href="#live-chat"
              className="hover:text-blue-600 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Live Chat
            </a>
            <a
              href="#vote-arena"
              className="hover:text-blue-600 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Vote Arena
            </a>
            <a
              href="#leaderboard"
              className="hover:text-blue-600 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Leaderboard
            </a>
            <a
              href="#rules"
              className="hover:text-blue-600 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Rules
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="pixel-btn min-h-[42px] px-4 bg-amber-300 hover:bg-amber-200 text-zinc-900 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {homelandInfo?.flag} Switch Country (VPN)
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top App Bar (< lg, 48px height) */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b-[2.5px] border-zinc-900 h-12 px-3 flex items-center justify-between gap-2">
        <span className="font-pixel text-lg font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
          PixelEarth
        </span>

        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 font-mono tabular-nums whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>
            {countdown.days}d {pad2(countdown.hours)}:{pad2(countdown.minutes)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setUsernameModalOpen(true)}
            aria-label="Edit nickname"
            className="h-9 px-2 rounded-lg border-2 border-zinc-900 bg-zinc-50 text-xs font-bold flex items-center gap-1 max-w-[92px] cursor-pointer"
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{username || 'Name'}</span>
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="Switch country"
            className="h-9 px-2.5 rounded-lg border-2 border-zinc-900 bg-amber-300 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>{homelandInfo?.flag}</span>
            <span>VPN</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-20 lg:pb-10 space-y-4">
        {/* Sponsor Banner */}
        <section id="sponsor-banner">
          <SponsorBanner />
        </section>

        {/* Main Page Hero + Prominent Live Vote Counters */}
        <section className="mb-4 sm:mb-5 pixel-card p-4 bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold text-zinc-900 leading-tight">
                Country Battle · Season {seasonNumber}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-semibold text-zinc-600">
                <span>100% anonymous · 1 vote per day</span>
                <span aria-hidden="true">·</span>
                <span>
                  Player:{' '}
                  <button
                    type="button"
                    onClick={() => setUsernameModalOpen(true)}
                    className="font-extrabold text-zinc-900 underline hover:text-blue-700 cursor-pointer"
                  >
                    {username || 'Set nickname'}
                  </button>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden lg:flex items-center gap-2 bg-sky-50 border-2 border-zinc-900 rounded-xl px-3 py-1.5">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-zinc-600">Season ends in:</span>
                <span className="font-mono text-sm font-bold tabular-nums text-zinc-900">
                  {countdown.days}d {pad2(countdown.hours)}h {pad2(countdown.minutes)}m {pad2(countdown.seconds)}s
                </span>
              </div>

              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute 8-bit audio' : 'Enable 8-bit audio'}
                className="pixel-btn w-10 h-10 bg-zinc-50 hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-zinc-400" />}
              </button>
            </div>
          </div>

          {/* 3-Column Live Vote Counter Strip on Main Page */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-2 border-t-2 border-zinc-100">
            <div className="bg-sky-50 border-2 border-zinc-900 rounded-xl px-3 py-2">
              <div className="text-[11px] sm:text-xs font-bold text-zinc-600 truncate">
                Total Votes
              </div>
              <div className="font-pixel text-xl sm:text-2xl font-bold tabular-nums text-zinc-900 leading-tight mt-0.5">
                {totalVotes.toLocaleString('en-US')}
              </div>
            </div>

            <div className="bg-emerald-50 border-2 border-zinc-900 rounded-xl px-3 py-2">
              <div className="text-[11px] sm:text-xs font-bold text-zinc-600 truncate">
                {homelandInfo?.flag} {homelandInfo?.name ?? homelandCode}
              </div>
              <div className="font-pixel text-xl sm:text-2xl font-bold tabular-nums text-emerald-700 leading-tight mt-0.5">
                {homelandVotes.toLocaleString('en-US')}
              </div>
            </div>

            <div className="bg-amber-50 border-2 border-zinc-900 rounded-xl px-3 py-2">
              <div className="text-[11px] sm:text-xs font-bold text-zinc-600 truncate">
                {leaderInfo ? `👑 ${leaderInfo.flag} ${leaderInfo.name}` : '👑 #1 Leader'}
              </div>
              <div className="font-pixel text-xl sm:text-2xl font-bold tabular-nums text-zinc-900 leading-tight mt-0.5">
                {leaderVotes.toLocaleString('en-US')}
              </div>
            </div>
          </div>
        </section>

        {loadError && (
          <div className="mb-4 pixel-card p-4 bg-red-50 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-red-900">{loadError}</span>
            <button
              type="button"
              onClick={fetchInitialData}
              className="pixel-btn min-h-[40px] px-3 bg-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* MOBILE VIEWPORT: Thumb-Zone Tab Switching (< lg) */}
        <div className="lg:hidden space-y-4">
          {mobileTab === 'vote' && (
            <>
              <VoteArenaPanel
                homelandCode={homelandCode}
                targetCode={selectedCountryCode}
                geoSource={geoSource}
                votes={votes}
                totalVotes={totalVotes}
                rankMap={rankMap}
                canVoteToday={canVoteToday}
                votedCountryCode={votedCountryCode}
                nextVoteInText={nextVoteInText}
                isSubmitting={Boolean(pendingVoteCountry)}
                onCastVote={handleCastVote}
                onOpenCountryPicker={() => setPickerOpen(true)}
                onResetTargetToHomeland={() => setSelectedCountryCode(homelandCode)}
                onMakeTargetHomeland={handleSetHomeland}
                statusMessage={statusMessage}
              />

              <ShareRallyPanel
                homelandCode={homelandCode}
                homelandVotes={homelandVotes}
                homelandRank={rankMap[homelandCode]}
              />

              {/* Compact Top-3 Preview */}
              <div className="pixel-card p-3.5 bg-white">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-sm font-bold">Top Countries Right Now</h2>
                  <button
                    type="button"
                    onClick={() => setMobileTab('top')}
                    className="text-xs font-bold text-blue-700 underline cursor-pointer min-h-[32px]"
                  >
                    Full Ranking
                  </button>
                </div>
                <div className="space-y-2">
                  {topRankedCodes.slice(0, 3).map((code, idx) => {
                    const c = getCountryByCode(code);
                    if (!c) return null;
                    const count = votes[code] || 0;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedCountryCode(code)}
                        className="w-full min-h-[44px] px-2.5 py-1.5 rounded-lg border-2 border-zinc-200 hover:border-zinc-900 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-xs font-bold w-5 text-zinc-500">
                            #{idx + 1}
                          </span>
                          <span className="text-xl leading-none">{c.flag}</span>
                          <span className="text-sm font-bold truncate">{c.name}</span>
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums text-zinc-900 shrink-0">
                          {count.toLocaleString('en-US')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {mobileTab === 'map' && (
            <div className="space-y-3">
              <PixelWorldMap
                votes={votes}
                homelandCode={homelandCode}
                selectedCountryCode={selectedCountryCode}
                topRankedCodes={topRankedCodes}
                onSelectCountry={handleSelectCountryFromMapOrList}
                recentPulseCode={recentPulseCode}
              />
              <MapCountryDrawer
                country={mapDrawerCountry ?? getCountryByCode(selectedCountryCode) ?? null}
                votesCount={votes[(mapDrawerCountry ?? getCountryByCode(selectedCountryCode))?.code || homelandCode] || 0}
                totalVotes={totalVotes}
                rank={rankMap[(mapDrawerCountry ?? getCountryByCode(selectedCountryCode))?.code || homelandCode]}
                isHomeland={(mapDrawerCountry?.code ?? selectedCountryCode) === homelandCode}
                canVoteToday={canVoteToday}
                votedCountryCode={votedCountryCode}
                onVote={(code) => {
                  handleCastVote(code);
                }}
                onSetHomeland={handleSetHomeland}
                onClose={() => setMapDrawerCountry(null)}
              />
            </div>
          )}

          {mobileTab === 'chat' && (
            <ChatPanel
              homelandCode={homelandCode}
              username={username}
              onlineTotal={onlineTotal}
              wsConnected={wsConnected}
              messagesByRoom={messagesByRoom}
              chatError={chatError}
              onSendMessage={handleSendChatMessage}
              onEditUsername={() => setUsernameModalOpen(true)}
            />
          )}

          {mobileTab === 'top' && (
            <LeaderboardPanel
              votes={votes}
              totalVotes={totalVotes}
              homelandCode={homelandCode}
              selectedCountryCode={selectedCountryCode}
              canVoteToday={canVoteToday}
              votedCountryCode={votedCountryCode}
              onSelectCountry={(country) => {
                handleSelectCountryFromMapOrList(country);
                setMobileTab('map');
              }}
              onQuickVote={(code) => {
                handleCastVote(code);
              }}
            />
          )}
        </div>

        {/* DESKTOP VIEWPORT: Full 12-Column Responsive Bento Arena (>= lg) */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Columns: Interactive World Map + Live Chat + Rules */}
          <div className="lg:col-span-7 space-y-5">
            <section id="world-map" className="space-y-3">
              <PixelWorldMap
                votes={votes}
                homelandCode={homelandCode}
                selectedCountryCode={selectedCountryCode}
                topRankedCodes={topRankedCodes}
                onSelectCountry={handleSelectCountryFromMapOrList}
                recentPulseCode={recentPulseCode}
              />

              {mapDrawerCountry && (
                <MapCountryDrawer
                  country={mapDrawerCountry}
                  votesCount={votes[mapDrawerCountry.code] || 0}
                  totalVotes={totalVotes}
                  rank={rankMap[mapDrawerCountry.code]}
                  isHomeland={mapDrawerCountry.code === homelandCode}
                  canVoteToday={canVoteToday}
                  votedCountryCode={votedCountryCode}
                  onVote={(code) => {
                    handleCastVote(code);
                  }}
                  onSetHomeland={handleSetHomeland}
                  onClose={() => setMapDrawerCountry(null)}
                />
              )}
            </section>

            {/* Live Anonymous Chat (World + Country Rooms) */}
            <section id="live-chat">
              <ChatPanel
                homelandCode={homelandCode}
                username={username}
                onlineTotal={onlineTotal}
                wsConnected={wsConnected}
                messagesByRoom={messagesByRoom}
                chatError={chatError}
                onSendMessage={handleSendChatMessage}
                onEditUsername={() => setUsernameModalOpen(true)}
              />
            </section>

            {/* Season Rules */}
            <section id="rules" className="pixel-card p-5 bg-white">
              <h3 className="text-lg font-bold mb-3">30-Day Season Rules</h3>
              <div className="grid grid-cols-3 gap-4 text-xs font-semibold text-zinc-600">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-900">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Zero Sign-Up</span>
                  </div>
                  <p>
                    Pick your own nickname on entry with zero registration. Your country is detected by IP and can be switched anytime if on a VPN.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-900">
                    <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>1 Vote Per Day</span>
                  </div>
                  <p>
                    Every visitor gets one daily vote to support their homeland or any country on the interactive world map.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-zinc-900">
                    <Globe2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>World &amp; Country Chat</span>
                  </div>
                  <p>
                    Coordinate with fellow citizens in your Country Chat or hang out with players worldwide in World Chat.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right 5 Columns: Vote Arena + Global Leaderboard */}
          <div className="lg:col-span-5 space-y-5">
            <section id="vote-arena">
              <VoteArenaPanel
                homelandCode={homelandCode}
                targetCode={selectedCountryCode}
                geoSource={geoSource}
                votes={votes}
                totalVotes={totalVotes}
                rankMap={rankMap}
                canVoteToday={canVoteToday}
                votedCountryCode={votedCountryCode}
                nextVoteInText={nextVoteInText}
                isSubmitting={Boolean(pendingVoteCountry)}
                onCastVote={handleCastVote}
                onOpenCountryPicker={() => setPickerOpen(true)}
                onResetTargetToHomeland={() => setSelectedCountryCode(homelandCode)}
                onMakeTargetHomeland={handleSetHomeland}
                statusMessage={statusMessage}
              />
            </section>

            <section id="rally-share">
              <ShareRallyPanel
                homelandCode={homelandCode}
                homelandVotes={homelandVotes}
                homelandRank={rankMap[homelandCode]}
              />
            </section>

            <section id="leaderboard">
              <LeaderboardPanel
                votes={votes}
                totalVotes={totalVotes}
                homelandCode={homelandCode}
                selectedCountryCode={selectedCountryCode}
                canVoteToday={canVoteToday}
                votedCountryCode={votedCountryCode}
                onSelectCountry={handleSelectCountryFromMapOrList}
                onQuickVote={(code) => {
                  handleCastVote(code);
                }}
              />
            </section>
          </div>
        </div>

        {/* Clean Footer with Developer X Link */}
        <footer className="mt-6 pt-4 border-t-2 border-zinc-900/15 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-zinc-600">
          <span>PixelEarth · 30-Day Country Battle</span>
          <a
            href="https://x.com/BakhRustamov"
            target="_blank"
            rel="noopener noreferrer"
            className="pixel-btn min-h-[38px] px-3 bg-white hover:bg-zinc-900 hover:text-white text-zinc-900 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            <span>Developer: @BakhRustamov</span>
          </a>
        </footer>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (< lg, 56px height) */}
      <nav
        aria-label="Main navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t-[2.5px] border-zinc-900 pb-safe"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          <button
            type="button"
            onClick={() => setMobileTab('vote')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              mobileTab === 'vote' ? 'text-blue-600 bg-sky-50' : 'text-zinc-600'
            }`}
          >
            <Zap className={`w-5 h-5 ${mobileTab === 'vote' ? 'fill-blue-600' : ''}`} />
            <span className="text-[11px] font-extrabold leading-none">Vote</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer border-l-2 border-zinc-200 transition-colors ${
              mobileTab === 'map' ? 'text-blue-600 bg-sky-50' : 'text-zinc-600'
            }`}
          >
            <MapIcon className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-none">Map</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer border-x-2 border-zinc-200 transition-colors ${
              mobileTab === 'chat' ? 'text-blue-600 bg-sky-50' : 'text-zinc-600'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-none">Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('top')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              mobileTab === 'top' ? 'text-blue-600 bg-sky-50' : 'text-zinc-600'
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-none">Top</span>
          </button>
        </div>
      </nav>

      {/* Anonymous Nickname Entry Modal */}
      <UsernameEntryModal
        isOpen={usernameModalOpen}
        initialUsername={username}
        homelandCode={homelandCode}
        allowClose={Boolean(username)}
        onSaveUsername={handleSaveUsername}
        onOpenCountryPicker={() => setPickerOpen(true)}
        onClose={() => setUsernameModalOpen(false)}
      />

      {/* Country Picker Modal (VPN Override) */}
      <CountryPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        currentCountryCode={homelandCode}
        detectedCountryCode={detectedCountryCode}
        votes={votes}
        onSelectHomeland={handleSetHomeland}
      />

      {/* 1-Tap Anti-Spam Pixel Verification Modal */}
      <AntiSpamVoteModal
        countryCode={pendingVoteCountry}
        onClose={() => setPendingVoteCountry(null)}
        onVoteConfirmed={handleVoteConfirmed}
        onAlreadyVoted={handleAlreadyVoted}
      />
    </div>
  );
}
