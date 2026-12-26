import React, { useEffect, useState } from 'react';
import { Bell, Send, Activity, Loader2, CheckCircle2 } from 'lucide-react';
import { formatSupabaseError, isSupabaseConfigured, supabase } from '../../lib/supabase';
import { demoStore } from '../../lib/localDemoStore';
import { useAuth } from '../../context/AuthContext';
import type { ActivityLogItem, NotificationItem } from '../../types/database';

export const NotificationsAndLogsTab: React.FC = () => {
  const { adminProfile } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationItem['type']>('announcement');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setNotifications(demoStore.getNotifications());
      setLogs(demoStore.getActivityLogs());
      return;
    }

    const [nRes, lRes] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

    if (nRes.data) setNotifications(nRes.data as NotificationItem[]);
    if (lRes.data) setLogs(lRes.data as ActivityLogItem[]);
  };

  useEffect(() => {
    loadAll();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-notif-logs-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, loadAll)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_logs' }, loadAll)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    setSent(false);
    setError(null);

    if (!isSupabaseConfigured || !supabase) {
      demoStore.addNotification({
        recipient_id: null,
        title: title.trim(),
        message: message.trim(),
        type,
      });
      demoStore.addActivityLog({
        actor_name: adminProfile?.full_name || 'Admin',
        actor_role: adminProfile?.role || 'Founder',
        action: 'SENT_NOTIFICATION',
        target_type: 'notification',
        target_id: null,
        details: `Broadcast: ${title.trim()}`,
      });
    } else {
      const [nRes, lRes] = await Promise.all([
        supabase.from('notifications').insert([
          {
            recipient_id: null,
            title: title.trim(),
            message: message.trim(),
            type,
            is_read: false,
          },
        ]),
        supabase.from('activity_logs').insert([
          {
            actor_name: adminProfile?.full_name || 'Admin',
            actor_role: adminProfile?.role || 'Admin',
            action: 'SENT_NOTIFICATION',
            target_type: 'notification',
            target_id: null,
            details: `Broadcast: ${title.trim()}`,
          },
        ]),
      ]);
      if (nRes.error || lRes.error) {
        setError(formatSupabaseError(nRes.error || lRes.error, 'Failed to send notification.'));
        setSending(false);
        return;
      }
    }

    setSending(false);
    setSent(true);
    setTitle('');
    setMessage('');
    await loadAll();
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-4">
        <form
          onSubmit={handleBroadcast}
          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Bell className="h-4 w-4 text-[#0D9488]" />
              Broadcast Team Notification
            </h3>
            {sent && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0D9488]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Sent!
              </span>
            )}
          </div>
          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Weekly BioPulse R&D Sync"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as NotificationItem['type'])}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="announcement">Announcement</option>
                <option value="project">Project</option>
                <option value="info">Info</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700">Message *</label>
            <textarea
              required
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write an announcement for all approved members..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send Notification
          </button>
        </form>

        <div className="space-y-2">
          <h4 className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">
            Recent Notifications ({notifications.length})
          </h4>
          {notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
              No notifications yet.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(n.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Activity className="h-4 w-4 text-[#164a75]" />
          Admin Activity Logs ({logs.length})
        </h3>

        {logs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            Activity logs appear here when admins approve/reject applications, manage projects, or
            upload documents.
          </p>
        ) : (
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#164a75]">
                    {log.actor_name}{' '}
                    <span className="font-semibold text-[#0D9488]">({log.actor_role})</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 font-semibold text-slate-800">{log.action}</p>
                {log.details && <p className="text-slate-600">{log.details}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
