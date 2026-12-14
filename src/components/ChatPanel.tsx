import React, { useEffect, useRef, useState } from 'react';
import { Globe2, MessageSquare, Pencil, Send, Users } from 'lucide-react';
import { getCountryByCode } from '../data/countries';

export interface ChatMessageItem {
  id: string;
  room: string;
  username: string;
  countryCode: string;
  text: string;
  ts: number;
}

interface ChatPanelProps {
  homelandCode: string;
  username: string;
  onlineTotal: number;
  wsConnected: boolean;
  messagesByRoom: Record<string, ChatMessageItem[]>;
  chatError: string | null;
  onSendMessage: (room: string, text: string) => void;
  onEditUsername: () => void;
}

function formatMsgTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  homelandCode,
  username,
  onlineTotal,
  wsConnected,
  messagesByRoom,
  chatError,
  onSendMessage,
  onEditUsername,
}) => {
  const [activeTab, setActiveTab] = useState<'global' | 'country'>('global');
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const homeland = getCountryByCode(homelandCode);
  const countryRoom = `country:${homelandCode}`;
  const activeRoom = activeTab === 'global' ? 'global' : countryRoom;
  const messages = messagesByRoom[activeRoom] || [];

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeRoom, messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    if (!username) {
      onEditUsername();
      return;
    }
    onSendMessage(activeRoom, cleaned);
    setDraft('');
  };

  return (
    <div className="pixel-card overflow-hidden flex flex-col bg-white">
      {/* Header */}
      <div className="px-4 py-3 border-b-2 border-zinc-900 bg-sky-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-5 h-5 text-blue-600 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
              Anonymous Chat
            </h2>
            <div className="text-xs font-semibold text-zinc-600 flex items-center gap-1.5">
              <span>You:</span>
              <button
                type="button"
                onClick={onEditUsername}
                className="inline-flex items-center gap-1 font-extrabold text-zinc-900 hover:text-blue-700 underline cursor-pointer"
              >
                <span>{username || 'Set nickname'}</span>
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 shrink-0">
          <Users className="w-4 h-4 text-emerald-600" />
          <span className="font-mono tabular-nums">{onlineTotal}</span>
          <span>online</span>
        </div>
      </div>

      {/* Room Switcher Tabs: World Chat vs Country Chat */}
      <div className="p-2 border-b-2 border-zinc-200 bg-zinc-50 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('global')}
          className={`min-h-[44px] px-3 rounded-xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            activeTab === 'global'
              ? 'bg-zinc-900 text-white border-zinc-900'
              : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-900'
          }`}
        >
          <Globe2 className="w-4 h-4 shrink-0" />
          <span>World Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('country')}
          className={`min-h-[44px] px-3 rounded-xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            activeTab === 'country'
              ? 'bg-blue-600 text-white border-zinc-900'
              : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-900'
          }`}
        >
          <span className="text-base leading-none">{homeland?.flag ?? '🏳️'}</span>
          <span className="truncate">{homeland?.name ?? homelandCode} Chat</span>
        </button>
      </div>

      {/* Messages Feed */}
      <div
        ref={listRef}
        className="h-[300px] sm:h-[340px] overflow-y-auto p-3 space-y-2.5 bg-[#f8fbff]"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 text-zinc-500">
            <p className="text-sm font-bold text-zinc-700">
              {activeTab === 'global'
                ? 'World Chat is quiet right now'
                : `${homeland?.name ?? homelandCode} Chat is empty`}
            </p>
            <p className="text-xs font-semibold mt-1">
              Say hello and rally players to vote today!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const msgCountry = getCountryByCode(msg.countryCode);
            const isOwn = username && msg.username === username && msg.countryCode === homelandCode;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl border-2 border-zinc-900 px-3 py-2 shadow-[2px_2px_0_#18181b] ${
                    isOwn ? 'bg-amber-100' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-600 mb-0.5">
                    <span className="text-sm leading-none">{msgCountry?.flag ?? '🌍'}</span>
                    <span className="text-zinc-900 font-extrabold truncate max-w-[140px]">
                      {msg.username}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-zinc-400">
                      {formatMsgTime(msg.ts)}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-zinc-900 break-words leading-snug">
                    {msg.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Error / Reconnecting feedback */}
      {(chatError || !wsConnected) && (
        <div className="px-3 py-1.5 bg-amber-50 border-t border-zinc-200 text-xs font-bold text-amber-900">
          {chatError || 'Reconnecting to live chat...'}
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t-2 border-zinc-900 bg-white flex items-center gap-2"
      >
        <input
          type="text"
          maxLength={280}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            activeTab === 'global'
              ? 'Message the world...'
              : `Message ${homeland?.name ?? homelandCode}...`
          }
          className="flex-1 min-w-0 h-11 px-3 bg-zinc-50 border-2 border-zinc-900 rounded-xl text-sm font-semibold text-zinc-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={!wsConnected || draft.trim().length === 0}
          aria-label="Send message"
          className={`pixel-btn min-h-[44px] px-4 font-bold text-sm flex items-center justify-center gap-1.5 shrink-0 ${
            wsConnected && draft.trim().length > 0
              ? 'bg-emerald-400 hover:bg-emerald-300 text-zinc-900 cursor-pointer'
              : 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
          }`}
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};
