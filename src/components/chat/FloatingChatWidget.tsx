import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { MembersChat } from './MembersChat';

export const FloatingChatWidget: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      {open && (
        <div className="fixed right-4 bottom-20 z-50 w-[calc(100vw-2rem)] max-w-2xl shadow-2xl sm:right-6">
          <div className="relative rounded-3xl bg-white ring-1 ring-slate-200">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 z-10 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white"
              aria-label="Close live chat widget"
            >
              <X className="h-4 w-4" />
            </button>
            <MembersChat compact />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed right-5 bottom-5 z-50 inline-flex items-center gap-2 rounded-full bg-[#0D9488] px-4 py-3 text-xs font-bold text-white shadow-lg transition hover:bg-teal-700"
      >
        {open ? <X className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
        <span>{open ? 'Close Chat' : 'Live Chat'}</span>
      </button>
    </>
  );
};
