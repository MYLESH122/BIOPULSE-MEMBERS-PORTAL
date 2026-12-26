import React, { useEffect, useState } from 'react';
import { Save, Trash2, Mail, CheckCircle2, Loader2, MessageSquare } from 'lucide-react';
import { formatSupabaseError, isSupabaseConfigured, supabase } from '../../lib/supabase';
import { DEFAULT_CONTACT_INFO, demoStore } from '../../lib/localDemoStore';
import type { ContactInfo, ContactMessage } from '../../types/database';

export const ContactTab: React.FC = () => {
  const [info, setInfo] = useState<ContactInfo>(DEFAULT_CONTACT_INFO);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setInfo(demoStore.getContactInfo());
      setMessages(demoStore.getContactMessages());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [settingsRes, msgRes] = await Promise.all([
        supabase.from('company_settings').select('*').eq('id', 'contact_info').maybeSingle(),
        supabase
          .from('contact_messages')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      if (settingsRes.data) {
        setInfo({ ...DEFAULT_CONTACT_INFO, ...(settingsRes.data as Partial<ContactInfo>) });
      }
      if (msgRes.data) {
        setMessages(msgRes.data as ContactMessage[]);
      }
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load contact settings.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-contact-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'company_settings' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contact_messages' }, loadData)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      const cleaned: ContactInfo = {
        email: info.email.trim(),
        phone: info.phone.trim(),
        office_label: info.office_label.trim(),
        location: info.location.trim(),
      };

      if (!isSupabaseConfigured || !supabase) {
        demoStore.saveContactInfo(cleaned);
        setSaved(true);
        return;
      }

      const { error: upsertErr } = await supabase
        .from('company_settings')
        .upsert([{ id: 'contact_info', ...cleaned, updated_at: new Date().toISOString() }]);
      if (upsertErr) throw upsertErr;
      setSaved(true);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save contact details.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    if (!window.confirm('Delete this contact message?')) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deleteContactMessage(id);
      await loadData();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('contact_messages').delete().eq('id', id);
      if (delErr) throw delErr;
      await loadData();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete message.'));
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSaveInfo}
        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Company Contact Details
            </h3>
            <p className="text-xs text-slate-500">
              Updates here appear on the public Contact page and Footer.
            </p>
          </div>
          {saved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#48a583]/15 px-3 py-1 text-xs font-bold text-[#164a75]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#48a583]" /> Saved!
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700">Contact Email *</label>
            <input
              type="email"
              required
              value={info.email}
              onChange={(e) => setInfo({ ...info, email: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">Phone / Hotline *</label>
            <input
              type="text"
              required
              value={info.phone}
              onChange={(e) => setInfo({ ...info, phone: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">Office Label *</label>
            <input
              type="text"
              required
              value={info.office_label}
              onChange={(e) => setInfo({ ...info, office_label: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">Location / Address *</label>
            <input
              type="text"
              required
              value={info.location}
              onChange={(e) => setInfo({ ...info, location: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bp-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Contact Details
          </button>
        </div>
      </form>

      <div>
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#164a75]" />
          <h3 className="text-base font-extrabold text-slate-900">
            Inbox Messages ({messages.length})
          </h3>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading messages...</p>
        ) : messages.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
            No contact messages yet.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{m.subject}</span>
                    <span className="text-xs text-slate-400">
                      • {new Date(m.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#164a75]">
                    <Mail className="h-3.5 w-3.5 text-[#48a583]" />
                    {m.name} ({m.email})
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">{m.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteMessage(m.id)}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  title="Delete message"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
