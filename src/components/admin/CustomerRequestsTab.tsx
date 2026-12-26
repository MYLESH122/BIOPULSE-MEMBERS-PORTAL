import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  MessageSquare,
  Paperclip,
  Save,
  Send,
} from 'lucide-react';
import { formatSupabaseError, isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import type {
  CustomerRequest,
  CustomerRequestMessage,
  CustomerRequestStatus,
} from '../../types/database';

const STATUS_OPTIONS: CustomerRequestStatus[] = [
  'submitted',
  'in_review',
  'in_progress',
  'completed',
  'closed',
];

const PREVIEW_REQUESTS_KEY = 'biopulse_customer_preview_requests';
const PREVIEW_MESSAGES_KEY = 'biopulse_customer_preview_messages';

function mapCustomerRequestRow(r: Record<string, unknown>): CustomerRequest {
  return {
    id: String(r.id || ''),
    customerUid: String(r.customer_uid || ''),
    customerEmail: String(r.customer_email || ''),
    customerName: String(r.customer_name || ''),
    organization: String(r.organization || ''),
    serviceCategory: String(r.service_category || ''),
    projectTitle: String(r.project_title || ''),
    notes: String(r.notes || ''),
    attachmentUrl: r.attachment_url ? String(r.attachment_url) : null,
    attachmentName: r.attachment_name ? String(r.attachment_name) : null,
    status: (r.status as CustomerRequestStatus) || 'submitted',
    adminNotes: r.admin_notes ? String(r.admin_notes) : null,
    deliverableUrl: r.deliverable_url ? String(r.deliverable_url) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export const CustomerRequestsTab: React.FC = () => {
  const { adminProfile, user } = useAuth();
  const [requests, setRequests] = useState<CustomerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<CustomerRequestStatus>('submitted');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editDeliverableUrl, setEditDeliverableUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const [messages, setMessages] = useState<CustomerRequestMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      try {
        const raw = localStorage.getItem(PREVIEW_REQUESTS_KEY);
        const list = raw ? (JSON.parse(raw) as CustomerRequest[]) : [];
        setRequests(list);
        if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
      } catch {
        setRequests([]);
      }
      setLoading(false);
      return;
    }

    const client = supabase;
    setLoading(true);
    const loadAll = async () => {
      const { data, error: rErr } = await client
        .from('customer_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (rErr) {
        setError(formatSupabaseError(rErr, 'Failed to load customer requests.'));
        setLoading(false);
        return;
      }
      const list = (data || []).map((r) => mapCustomerRequestRow(r as Record<string, unknown>));
      setRequests(list);
      setLoading(false);
      setSelectedId((prev) => prev || (list[0]?.id ?? null));
    };

    loadAll();
    const channel = client
      .channel('admin-customer-requests-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_requests' }, loadAll)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const selected = requests.find((r) => r.id === selectedId) || null;

  useEffect(() => {
    if (!selected) return;
    setEditStatus(selected.status);
    setEditAdminNotes(selected.adminNotes || '');
    setEditDeliverableUrl(selected.deliverableUrl || '');
  }, [selected?.id, selected?.status, selected?.adminNotes, selected?.deliverableUrl]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      try {
        const raw = localStorage.getItem(PREVIEW_MESSAGES_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, CustomerRequestMessage[]>) : {};
        setMessages(map[selectedId] || []);
      } catch {
        setMessages([]);
      }
      return;
    }

    const client = supabase;
    const loadThread = async () => {
      const { data, error: mErr } = await client
        .from('customer_request_messages')
        .select('*')
        .eq('request_id', selectedId)
        .order('created_at', { ascending: true });
      if (mErr) {
        setError(formatSupabaseError(mErr, 'Failed to load customer thread.'));
        return;
      }
      setMessages(
        (data || []).map((d) => ({
          id: String(d.id || ''),
          senderUid: String(d.sender_uid || ''),
          senderName: String(d.sender_name || ''),
          senderRole: d.sender_role === 'admin' ? 'admin' : 'customer',
          text: String(d.text || ''),
          createdAt: String(d.created_at || new Date().toISOString()),
        }))
      );
    };

    loadThread();
    const channel = client
      .channel(`admin-customer-thread-${selectedId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_request_messages',
          filter: `request_id=eq.${selectedId}`,
        },
        loadThread
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [selectedId]);

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        const next = requests.map((r) =>
          r.id === selected.id
            ? {
                ...r,
                status: editStatus,
                adminNotes: editAdminNotes.trim() || null,
                deliverableUrl: editDeliverableUrl.trim() || null,
                updatedAt: new Date().toISOString(),
              }
            : r
        );
        localStorage.setItem(PREVIEW_REQUESTS_KEY, JSON.stringify(next));
        setRequests(next);
        setSuccess('Customer request updated (Local Preview Mode).');
        return;
      }

      const { error: updErr } = await supabase
        .from('customer_requests')
        .update({
          status: editStatus,
          admin_notes: editAdminNotes.trim() || null,
          deliverable_url: editDeliverableUrl.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selected.id);
      if (updErr) throw updErr;
      setSuccess('Customer request updated.');
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to update customer request.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim() || !adminProfile || sendingReply) return;

    const body = replyText.trim();
    setReplyText('');
    setSendingReply(true);
    setError(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        const raw = localStorage.getItem(PREVIEW_MESSAGES_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, CustomerRequestMessage[]>) : {};
        const nextMsg: CustomerRequestMessage = {
          id: `msg-${Date.now()}`,
          senderUid: adminProfile.id,
          senderName: `${adminProfile.full_name} (${adminProfile.role})`,
          senderRole: 'admin',
          text: body,
          createdAt: new Date().toISOString(),
        };
        map[selected.id] = [...(map[selected.id] || []), nextMsg];
        localStorage.setItem(PREVIEW_MESSAGES_KEY, JSON.stringify(map));
        setMessages(map[selected.id]);
        return;
      }

      const senderUid = user?.id || adminProfile.id;
      const { error: insErr } = await supabase.from('customer_request_messages').insert([
        {
          request_id: selected.id,
          sender_uid: senderUid,
          sender_name: `${adminProfile.full_name} (${adminProfile.role})`,
          sender_role: 'admin',
          text: body,
        },
      ]);
      if (insErr) throw insErr;
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to send reply.'));
      setReplyText(body);
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
          {success}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Loading customer requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No customer requests yet.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-5">
            {requests.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  r.id === selectedId
                    ? 'border-[#0D9488] bg-teal-50/40 shadow-sm'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#0F172A]">{r.projectTitle}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#0D9488]">
                  {r.customerName} ({r.customerEmail})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{r.serviceCategory}</p>
              </button>
            ))}
          </div>

          {selected && (
            <div className="space-y-5 lg:col-span-7">
              <form
                onSubmit={handleSaveUpdate}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#0F172A]">
                    Manage Request — {selected.projectTitle}
                  </h3>
                  <div className="flex items-center gap-3 text-xs">
                    {selected.attachmentUrl && (
                      <a
                        href={selected.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#0D9488] hover:underline"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        Client Attachment
                      </a>
                    )}
                    {selected.deliverableUrl && (
                      <a
                        href={selected.deliverableUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-[#0F172A] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-[#0D9488]" />
                        Deliverable
                      </a>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-600">{selected.notes}</p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as CustomerRequestStatus)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace('_', ' ').toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Deliverable / Report URL
                    </label>
                    <input
                      type="url"
                      value={editDeliverableUrl}
                      onChange={(e) => setEditDeliverableUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Admin Notes</label>
                  <textarea
                    rows={2}
                    value={editAdminNotes}
                    onChange={(e) => setEditAdminNotes(e.target.value)}
                    placeholder="Status update or demo link notes visible to the customer..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 text-[#0D9488]" />
                  )}
                  Save Update
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[#0F172A]">
                  <MessageSquare className="h-4 w-4 text-[#0D9488]" />
                  Customer Support Thread
                </div>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No messages yet.</p>
                  ) : (
                    messages.map((m) => {
                      const isAdminMsg = m.senderRole === 'admin';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                        >
                          <span className="mb-0.5 text-[10px] font-bold text-slate-500">
                            {m.senderName}
                          </span>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs ${
                              isAdminMsg
                                ? 'bg-[#0D9488] text-white'
                                : 'border border-slate-200 bg-slate-50 text-slate-800'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form onSubmit={handleSendReply} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to customer..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#0D9488] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5 text-[#0D9488]" />
                    Reply
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
