import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, User, X } from 'lucide-react';
import { getCountryByCode } from '../data/countries';

interface UsernameEntryModalProps {
  isOpen: boolean;
  initialUsername: string;
  homelandCode: string;
  allowClose: boolean;
  onSaveUsername: (name: string) => void;
  onOpenCountryPicker: () => void;
  onClose: () => void;
}

export const UsernameEntryModal: React.FC<UsernameEntryModalProps> = ({
  isOpen,
  initialUsername,
  homelandCode,
  allowClose,
  onSaveUsername,
  onOpenCountryPicker,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(initialUsername);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNameInput(initialUsername);
      setError(null);
    }
  }, [isOpen, initialUsername]);

  if (!isOpen) return null;

  const homeland = getCountryByCode(homelandCode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 2) {
      setError('Enter at least 2 characters.');
      return;
    }
    if (cleaned.length > 20) {
      setError('Nickname must be 20 characters or fewer.');
      return;
    }
    onSaveUsername(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
      onClick={() => {
        if (allowClose) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white border-[3px] border-zinc-900 rounded-2xl shadow-[6px_6px_0_#18181b] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-amber-300 border-b-[2.5px] border-zinc-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl border-2 border-zinc-900 bg-white overflow-hidden flex items-center justify-center shrink-0">
              {!imgError ? (
                <img
                  src="/src/assets/images/pixel_globe_mascot_1797269983186.jpg"
                  alt="PixelEarth Mascot"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-contain p-0.5"
                />
              ) : (
                <User className="w-5 h-5 text-zinc-900" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-zinc-900 leading-tight">
                {allowClose ? 'Change Nickname' : 'Welcome to PixelEarth'}
              </h2>
              <p className="text-xs font-bold text-zinc-800">
                No sign-up · 100% anonymous
              </p>
            </div>
          </div>

          {allowClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 rounded-xl border-2 border-zinc-900 bg-white hover:bg-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-sky-50 border-2 border-zinc-900 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-2xl leading-none shrink-0">{homeland?.flag ?? '🌍'}</span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-zinc-500">Your country</div>
                <div className="text-sm font-extrabold text-zinc-900 truncate">
                  {homeland?.name ?? homelandCode}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCountryPicker}
              className="pixel-btn min-h-[38px] px-2.5 bg-white hover:bg-zinc-50 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>VPN?</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="nickname-input" className="block text-sm font-extrabold text-zinc-900">
              Enter your nickname for global &amp; country chat
            </label>
            <input
              id="nickname-input"
              type="text"
              autoFocus
              maxLength={20}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., PixelKnight, Nova, Max99..."
              className="w-full h-12 px-3.5 bg-zinc-50 border-2 border-zinc-900 rounded-xl text-base font-bold text-zinc-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex items-center justify-between text-xs">
              <span className="text-red-600 font-bold">{error ?? ''}</span>
              <span className="text-zinc-500 font-mono tabular-nums">
                {nameInput.trim().length}/20
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="pixel-btn-arcade w-full min-h-[54px] px-5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-pixel text-lg font-bold cursor-pointer"
          >
            {allowClose ? 'SAVE NICKNAME' : 'ENTER BATTLE'}
          </button>
        </form>
      </div>
    </div>
  );
};
