import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Search,
  Users,
  CheckCheck,
  ArrowLeft,
  MessageCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  mapUserRowToMember,
  supabase,
} from '../../lib/supabase';
import { demoStore } from '../../lib/localDemoStore';
import { useAuth } from '../../context/AuthContext';
import type { ChatMessage, Member } from '../../types/database';

interface ChatContact {
  id: string;
  name: string;
  role: string;
  photoUrl: string | null;
  isGroup?: boolean;
}

function buildDmChannelId(idA: string, idB: string): string {
  return `dm:${[idA, idB].sort().join(':')}`;
}

function getRoleBadge(role: string): { label: string; className: string } {
  const r = role.toLowerCase();
  if (
    r === 'co-founder' ||
    r.includes('vice-chairman') ||
    r.includes('vice chairman') ||
    r.includes('vice_chairman') ||
    r.includes('cofounder')
  ) {
    return {
      label: 'Founder and Vice Chairman',
      className: 'border border-emerald-300 bg-emerald-100 text-emerald-900',
    };
  }
  if (r === 'founder' || (r.includes('chairman') && !r.includes('vice'))) {
    return {
      label: 'Founder and Chairman',
      className: 'border border-amber-300 bg-amber-100 text-amber-900',
    };
  }
  if (r === 'ceo' || r.includes('ceo')) {
    return {
      label: 'CEO',
      className: 'border border-blue-300 bg-blue-100 text-blue-900',
    };
  }
  return {
    label: role || 'Approved Member',
    className: 'border border-teal-500/40 bg-teal-50/70 text-slate-700',
  };
}

export const MembersChat: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { adminProfile, memberProfile } = useAuth();
  const isLeadership = Boolean(adminProfile);

  const currentUser = useMemo(() => {
    if (adminProfile) {
      return {
        id: adminProfile.id,
        name: adminProfile.full_name,
        role: adminProfile.role,
      };
    }
    if (memberProfile) {
      return {
        id: memberProfile.id,
        name: memberProfile.name,
        role: memberProfile.designation,
      };
    }
    return null;
  }, [adminProfile, memberProfile]);

  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [selectedContact, setSelectedContact] = useState<ChatContact>({
    id: 'general',
    name: 'BioPulse Team Group',
    role: 'All Verified Members & Leadership',
    photoUrl: null,
    isGroup: true,
  });
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);

  const activeChannelId = useMemo(() => {
    if (selectedContact.isGroup || !currentUser) return 'general';
    return buildDmChannelId(currentUser.id, selectedContact.id);
  }, [selectedContact, currentUser]);

  // Load verified members for DM list in real time
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setMembers(demoStore.getMembers().filter((m) => m.is_active));
      return;
    }

    const client = supabase;
    const loadMembers = async () => {
      const { data, error: mErr } = await client
        .from('profiles')
        .select('*')
        .eq('is_active', true)
        .eq('approval_status', 'approved');
      if (mErr) {
        setError(formatSupabaseError(mErr, 'Failed to load verified members.'));
        return;
      }
      setMembers((data || []).map((r) => mapUserRowToMember(r as Record<string, unknown>)));
    };

    loadMembers();
    const channel = client
      .channel('chat-members-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, loadMembers)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  // Load messages + subscribe to Supabase Realtime updates
  useEffect(() => {
    if (!currentUser) return;

    if (!isSupabaseConfigured || !supabase) {
      setMessages(demoStore.getChatMessages(activeChannelId));

      const onStorage = (e: StorageEvent) => {
        if (e.key === 'biopulse_demo_chat_messages') {
          setMessages(demoStore.getChatMessages(activeChannelId));
        }
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }

    const client = supabase;
    const loadMessages = async () => {
      const { data, error: cErr } = await client
        .from('live_chat')
        .select('*')
        .eq('channel_id', activeChannelId)
        .order('created_at', { ascending: true })
        .limit(200);
      if (cErr) {
        setError(formatSupabaseError(cErr, 'Failed to load chat messages.'));
        return;
      }
      setMessages(
        (data || []).map((d) => ({
          id: String(d.id || ''),
          channel_id: String(d.channel_id || activeChannelId),
          sender_id: String(d.sender_id || ''),
          sender_name: String(d.sender_name || ''),
          sender_role: String(d.sender_role || ''),
          content: String(d.message || ''),
          created_at: String(d.created_at || new Date().toISOString()),
        }))
      );
    };

    loadMessages();
    const channel = client
      .channel(`chat-room-${activeChannelId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_chat',
          filter: `channel_id=eq.${activeChannelId}`,
        },
        loadMessages
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [activeChannelId, currentUser]);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const contacts: ChatContact[] = useMemo(() => {
    const group: ChatContact = {
      id: 'general',
      name: 'BioPulse Team Group',
      role: 'All Verified Members & Leadership',
      photoUrl: null,
      isGroup: true,
    };

    const leadershipContacts: ChatContact[] = [
      {
        id: 'demo-admin-founder',
        name: 'Sankaralingam MB',
        role: 'Founder and Chairman',
        photoUrl: null,
      },
      {
        id: 'demo-admin-co-founder',
        name: 'Sharan M',
        role: 'Founder and Vice Chairman',
        photoUrl: null,
      },
      {
        id: 'demo-admin-ceo',
        name: 'Mylesh S',
        role: 'CEO',
        photoUrl: null,
      },
    ].filter((l) => l.id !== currentUser?.id);

    const memberContacts: ChatContact[] = members
      .filter((m) => m.id !== currentUser?.id)
      .map((m) => ({
        id: m.id,
        name: m.name,
        role: `${m.designation} • ${m.department}`,
        photoUrl: m.photo_url,
      }));

    const combined = isSupabaseConfigured
      ? [group, ...memberContacts]
      : [group, ...leadershipContacts, ...memberContacts];

    if (!search.trim()) return combined;
    const q = search.trim().toLowerCase();
    return combined.filter(
      (c) => c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)
    );
  }, [members, currentUser, search]);

  const handleTextChange = (val: string) => {
    setText(val);
    setIsTyping(Boolean(val.trim()));
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setIsTyping(false), 1500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !currentUser || sending) return;

    const body = text.trim();
    setText('');
    setIsTyping(false);
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      const created = demoStore.sendChatMessage({
        channel_id: activeChannelId,
        sender_id: currentUser.id,
        sender_name: currentUser.name,
        sender_role: currentUser.role,
        content: body,
      });
      setMessages((prev) => [...prev, created]);
      return;
    }

    setSending(true);
    try {
      const { error: sendErr } = await supabase.from('live_chat').insert([
        {
          channel_id: activeChannelId,
          sender_id: currentUser.id,
          sender_name: currentUser.name,
          sender_role: currentUser.role,
          message: body,
        },
      ]);
      if (sendErr) throw sendErr;
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to send message.'));
      setText(body);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!isLeadership) return;
    if (!window.confirm(`Clear all messages in "${selectedContact.name}"?`)) return;
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      demoStore.clearChatMessages(activeChannelId);
      setMessages([]);
      return;
    }

    try {
      const { error: delErr } = await supabase
        .from('live_chat')
        .delete()
        .eq('channel_id', activeChannelId);
      if (delErr) throw delErr;
      setMessages([]);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to clear chat.'));
    }
  };

  if (!currentUser) return null;

  return (
    <div
      className={`flex overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm ${
        compact ? 'h-[480px]' : 'h-[600px]'
      }`}
    >
      {/* Left Sidebar: Chat List */}
      <div
        className={`flex w-full flex-col border-r border-slate-200 bg-white ${
          compact ? 'md:w-64' : 'md:w-80'
        } ${mobileShowChat ? 'hidden md:flex' : 'flex'}`}
      >
        <div className="bp-gradient px-4 py-3.5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              <h3 className="text-sm font-extrabold tracking-wide">BioPulse Live Chat</h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
              Online
            </span>
          </div>
        </div>

        {/* Search */}
        <div className="border-b border-slate-100 p-3">
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members or group..."
              className="w-full bg-transparent text-xs text-slate-700 placeholder-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Contacts List */}
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {contacts.map((contact) => {
            const isSelected = selectedContact.id === contact.id;
            const initials = contact.name
              .split(' ')
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => {
                  setSelectedContact(contact);
                  setMobileShowChat(true);
                }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                  isSelected ? 'bg-[#164a75]/8' : 'hover:bg-slate-50'
                }`}
              >
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#164a75] to-[#0D9488] text-xs font-extrabold text-white">
                  {contact.isGroup ? (
                    <Users className="h-5 w-5" />
                  ) : contact.photoUrl ? (
                    <img
                      src={contact.photoUrl}
                      alt={contact.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                  <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#0D9488]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#0F172A]">{contact.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{contact.role}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Pane: Active Chat Window */}
      <div
        className={`flex flex-1 flex-col bg-[#efeae2] ${
          mobileShowChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        {/* Chat Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileShowChat(false)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Back to chats"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#164a75] to-[#0D9488] text-xs font-extrabold text-white">
              {selectedContact.isGroup ? (
                <Users className="h-5 w-5" />
              ) : selectedContact.photoUrl ? (
                <img
                  src={selectedContact.photoUrl}
                  alt={selectedContact.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                selectedContact.name[0]?.toUpperCase()
              )}
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-[#0F172A]">{selectedContact.name}</h4>
              <p className="flex items-center gap-1 text-[11px] font-medium text-[#0D9488]">
                <Sparkles className="h-3 w-3 text-[#d9786c]" />
                {isTyping ? 'Typing...' : selectedContact.role}
              </p>
            </div>
          </div>

          {isLeadership && (
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-600 transition hover:bg-red-100"
              title="Clear Chat (Admin Only)"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>

        {/* Messages Feed */}
        <div className="flex-1 space-y-2.5 overflow-y-auto scroll-smooth px-4 py-4">
          {messages.length === 0 ? (
            <div className="mx-auto mt-12 max-w-xs rounded-2xl bg-white/90 px-4 py-3 text-center text-xs text-slate-500 shadow-sm">
              Say hello to <strong>{selectedContact.name}</strong>! Messages sync in real time.
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.sender_id === currentUser.id;
              const badge = getRoleBadge(msg.sender_role);
              const time = new Date(msg.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 shadow-sm ${
                      isMine
                        ? 'rounded-tr-sm bg-[#d9fdd3] text-[#0F172A]'
                        : 'rounded-tl-sm bg-white text-[#0F172A]'
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-extrabold text-[#164a75]">
                        {isMine ? 'You' : msg.sender_name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                      {msg.content}
                    </p>
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                      <span>{time}</span>
                      {isMine && <CheckCheck className="h-3.5 w-3.5 text-[#0D9488]" />}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {error && (
          <div className="bg-red-50 px-4 py-1.5 text-xs font-semibold text-red-700">{error}</div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={`Message ${selectedContact.name}...`}
            className="flex-1 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-[#0D9488] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0D9488] text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
