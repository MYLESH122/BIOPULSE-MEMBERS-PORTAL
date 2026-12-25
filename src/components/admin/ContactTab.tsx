import React, { useEffect, useState } from 'react';
import { Save, Trash2, Mail, CheckCircle2, Loader2, MessageSquare } from 'lucide-react';
import { db, isFirebaseConfigured } from '../../lib/firebase-config';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  toIsoString,
} from '../../lib/firebaseService';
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
    if (!isFirebaseConfigured || !db) {
      setInfo(demoStore.getContactInfo());
      setMessages(demoStore.getContactMessages());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [settingsSnap, msgSnap] = await Promise.all([
        getDoc(doc(db, 'company_settings', 'contact_info')),
        getDocs(query(collection(db, 'contact_messages'), orderBy('created_at', 'desc'))),
      ]);

      if (settingsSnap.exists()) {
        setInfo({ ...DEFAULT_CONTACT_INFO, ...(settingsSnap.data() as Partial<ContactInfo>) });
      }
      setMessages(
        msgSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ContactMessage, 'id'>),
          created_at: toIsoString(d.data().created_at),
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load contact settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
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

      if (!isFirebaseConfigured || !db) {
        demoStore.saveContactInfo(cleaned);
        setSaved(true);
        return;
      }

      await setDoc(
        doc(db, 'company_settings', 'contact_info'),
        { ...cleaned, updated_at: serverTimestamp() },
        { merge: true }
      );
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contact details.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    if (!window.confirm('Delete this contact message?')) return;
    if (!isFirebaseConfigured || !db) {
      demoStore.deleteContactMessage(id);
      await loadData();
      return;
    }
    try {
      await deleteDoc(doc(db, 'contact_messages', id));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete message.');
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
