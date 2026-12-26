import React, { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../lib/supabase';
import type {
  CustomerProfile,
  CustomerRequest,
  CustomerRequestMessage,
  CustomerRequestStatus,
} from '../types/database';

const SERVICE_CATEGORIES = [
  'RED LENS AI — Non-Clinical / Research Prototype Demo',
  'X-ray 3D Viewer — Non-Clinical / Research Prototype Demo',
  'MediBand AI — Non-Clinical / Research Prototype Demo',
  'Waste2Watt AI / EcoVolt — Prototype & Sustainability Demo',
  'Custom Healthcare Software & Web Platform',
  'Biomedical Engineering & IoT Consultation',
] as const;

const STATUS_STYLE: Record<CustomerRequestStatus, { label: string; className: string }> = {
  submitted: { label: 'Submitted', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  in_review: { label: 'In Review', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  in_progress: { label: 'In Progress', className: 'bg-teal-50 text-[#0D9488] border-teal-200' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  closed: { label: 'Closed', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const PREVIEW_REQUESTS_KEY = 'biopulse_customer_preview_requests';
const PREVIEW_MESSAGES_KEY = 'biopulse_customer_preview_messages';

function loadPreviewRequests(): CustomerRequest[] {
  try {
    const raw = localStorage.getItem(PREVIEW_REQUESTS_KEY);
    return raw ? (JSON.parse(raw) as CustomerRequest[]) : [];
  } catch {
    return [];
  }
}

function loadPreviewMessages(requestId: string): CustomerRequestMessage[] {
  try {
    const raw = localStorage.getItem(PREVIEW_MESSAGES_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, CustomerRequestMessage[]>) : {};
    return map[requestId] || [];
  } catch {
    return [];
  }
}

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

export const CustomerPortalPage: React.FC = () => {
  const [supaUser, setSupaUser] = useState<User | null>(null);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authBanner, setAuthBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const [requests, setRequests] = useState<CustomerRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalSuccess, setPortalSuccess] = useState<string | null>(null);

  const [serviceCategory, setServiceCategory] = useState<string>(SERVICE_CATEGORIES[0]);
  const [projectTitle, setProjectTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [messages, setMessages] = useState<CustomerRequestMessage[]>([]);
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const ensureCustomerProfileRow = async (
    user: User,
    overrides?: { fullName?: string; organization?: string; phone?: string }
  ): Promise<CustomerProfile> => {
    const fallbackProfile: CustomerProfile = {
      uid: user.id,
      email: user.email || '',
      fullName:
        overrides?.fullName ||
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Customer',
      organization: overrides?.organization || '',
      phone: overrides?.phone || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (!supabase) return fallbackProfile;

    const { data: existing } = await supabase
      .from('customers')
      .select('*')
      .eq('uid', user.id)
      .maybeSingle();

    if (!existing) {
      const { error: insErr } = await supabase.from('customers').insert([
        {
          uid: user.id,
          email: fallbackProfile.email,
          full_name: fallbackProfile.fullName,
          organization: fallbackProfile.organization,
          phone: fallbackProfile.phone,
        },
      ]);
      if (insErr) throw insErr;
      return fallbackProfile;
    }

    return {
      uid: user.id,
      email: String(existing.email || fallbackProfile.email),
      fullName: String(existing.full_name || fallbackProfile.fullName),
      organization: String(existing.organization || ''),
      phone: String(existing.phone || ''),
      createdAt: String(existing.created_at || fallbackProfile.createdAt),
      updatedAt: String(existing.updated_at || fallbackProfile.updatedAt),
    };
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const user = data.session?.user ?? null;
      setSupaUser(user);
      if (user) {
        try {
          const profile = await ensureCustomerProfileRow(user);
          if (mounted) setCustomerProfile(profile);
        } catch (err) {
          if (mounted) setPortalError(formatSupabaseError(err, 'Failed to load customer profile.'));
        }
      }
      if (mounted) setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const user = session?.user ?? null;
      setSupaUser(user);
      if (user) {
        try {
          const profile = await ensureCustomerProfileRow(user);
          setCustomerProfile(profile);
        } catch (err) {
          setPortalError(formatSupabaseError(err, 'Failed to load customer profile.'));
        }
      } else {
        setCustomerProfile(null);
        setRequests([]);
        setSelectedRequestId(null);
      }
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!customerProfile) return;

    if (!isSupabaseConfigured || !supabase) {
      const list = loadPreviewRequests().filter((r) => r.customerUid === customerProfile.uid);
      setRequests(list);
      if (list.length > 0 && !selectedRequestId) setSelectedRequestId(list[0].id);
      return;
    }

    const client = supabase;
    setRequestsLoading(true);
    const loadRequests = async () => {
      const { data, error: reqErr } = await client
        .from('customer_requests')
        .select('*')
        .eq('customer_uid', customerProfile.uid)
        .order('created_at', { ascending: false });
      if (reqErr) {
        setPortalError(formatSupabaseError(reqErr, 'Failed to load your requests.'));
        setRequestsLoading(false);
        return;
      }
      const list = (data || []).map((r) => mapCustomerRequestRow(r as Record<string, unknown>));
      setRequests(list);
      setRequestsLoading(false);
      setSelectedRequestId((prev) => prev || (list[0]?.id ?? null));
    };

    loadRequests();
    const channel = client
      .channel(`customer-requests-${customerProfile.uid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_requests',
          filter: `customer_uid=eq.${customerProfile.uid}`,
        },
        loadRequests
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [customerProfile]);

  useEffect(() => {
    if (!selectedRequestId || !customerProfile) {
      setMessages([]);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setMessages(loadPreviewMessages(selectedRequestId));
      return;
    }

    const client = supabase;
    const loadMessages = async () => {
      const { data, error: msgErr } = await client
        .from('customer_request_messages')
        .select('*')
        .eq('request_id', selectedRequestId)
        .order('created_at', { ascending: true });
      if (msgErr) {
        setPortalError(formatSupabaseError(msgErr, 'Failed to load support messages.'));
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

    loadMessages();
    const channel = client
      .channel(`customer-thread-${selectedRequestId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_request_messages',
          filter: `request_id=eq.${selectedRequestId}`,
        },
        loadMessages
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [selectedRequestId, customerProfile]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBanner(null);
    setAuthBusy(true);

    try {
      if (!isSupabaseConfigured || !supabase) {
        if (authMode === 'reset') {
          setAuthBanner({
            type: 'success',
            text: 'Local Preview Mode: Configure Supabase .env to send live password reset emails.',
          });
          return;
        }
        const previewUid = `preview-${email.trim().toLowerCase()}`;
        setCustomerProfile({
          uid: previewUid,
          email: email.trim().toLowerCase(),
          fullName: fullName.trim() || email.trim().split('@')[0] || 'Customer',
          organization: organization.trim(),
          phone: phone.trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        return;
      }

      if (authMode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        if (error) throw error;
        setAuthBanner({
          type: 'success',
          text: `Password reset link sent to ${email.trim()}. Check your inbox.`,
        });
        return;
      }

      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (error) throw error;
        if (data.user) {
          const profile = await ensureCustomerProfileRow(data.user, {
            fullName: fullName.trim(),
            organization: organization.trim(),
            phone: phone.trim(),
          });
          setCustomerProfile(profile);
        }
        setAuthBanner({ type: 'success', text: 'Customer account created successfully.' });
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      if (data.user) {
        const profile = await ensureCustomerProfileRow(data.user);
        setCustomerProfile(profile);
      }
    } catch (err) {
      setAuthBanner({
        type: 'error',
        text: formatSupabaseError(err, 'Authentication failed.'),
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setPortalError(null);
    if (!isSupabaseConfigured || !supabase) {
      setCustomerProfile(null);
      setRequests([]);
      setSelectedRequestId(null);
      return;
    }
    try {
      await supabase.auth.signOut();
    } catch (err) {
      setPortalError(formatSupabaseError(err, 'Failed to sign out.'));
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerProfile || !projectTitle.trim()) return;

    setSubmitting(true);
    setPortalError(null);
    setPortalSuccess(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        const created: CustomerRequest = {
          id: `req-${Date.now()}`,
          customerUid: customerProfile.uid,
          customerEmail: customerProfile.email,
          customerName: customerProfile.fullName,
          organization: customerProfile.organization,
          serviceCategory,
          projectTitle: projectTitle.trim(),
          notes: notes.trim(),
          attachmentUrl: null,
          attachmentName: attachmentFile ? attachmentFile.name : null,
          status: 'submitted',
          adminNotes: null,
          deliverableUrl: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const updated = [created, ...loadPreviewRequests()];
        localStorage.setItem(PREVIEW_REQUESTS_KEY, JSON.stringify(updated));
        setRequests(updated.filter((r) => r.customerUid === customerProfile.uid));
        setSelectedRequestId(created.id);
        setProjectTitle('');
        setNotes('');
        setAttachmentFile(null);
        setPortalSuccess('Request submitted (Local Preview Mode).');
        return;
      }

      let attachmentUrl: string | null = null;
      let attachmentName: string | null = null;

      if (attachmentFile) {
        const safeName = attachmentFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${customerProfile.uid}/${Date.now()}-${safeName}`;
        attachmentUrl = await uploadFileToBucket('customer-uploads', path, attachmentFile);
        attachmentName = attachmentFile.name;
      }

      const { data, error: insErr } = await supabase
        .from('customer_requests')
        .insert([
          {
            customer_uid: customerProfile.uid,
            customer_email: customerProfile.email,
            customer_name: customerProfile.fullName,
            organization: customerProfile.organization,
            service_category: serviceCategory,
            project_title: projectTitle.trim(),
            notes: notes.trim(),
            attachment_url: attachmentUrl,
            attachment_name: attachmentName,
            status: 'submitted',
          },
        ])
        .select('id')
        .single();
      if (insErr) throw insErr;

      if (data?.id) setSelectedRequestId(String(data.id));
      setProjectTitle('');
      setNotes('');
      setAttachmentFile(null);
      setPortalSuccess('Your project/demo request has been submitted.');
    } catch (err) {
      setPortalError(formatSupabaseError(err, 'Failed to submit request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerProfile || !selectedRequestId || !msgText.trim() || sendingMsg) return;

    const body = msgText.trim();
    setMsgText('');
    setPortalError(null);
    setSendingMsg(true);

    try {
      if (!isSupabaseConfigured || !supabase) {
        const raw = localStorage.getItem(PREVIEW_MESSAGES_KEY);
        const map = raw ? (JSON.parse(raw) as Record<string, CustomerRequestMessage[]>) : {};
        const nextMsg: CustomerRequestMessage = {
          id: `msg-${Date.now()}`,
          senderUid: customerProfile.uid,
          senderName: customerProfile.fullName,
          senderRole: 'customer',
          text: body,
          createdAt: new Date().toISOString(),
        };
        map[selectedRequestId] = [...(map[selectedRequestId] || []), nextMsg];
        localStorage.setItem(PREVIEW_MESSAGES_KEY, JSON.stringify(map));
        setMessages(map[selectedRequestId]);
        return;
      }

      const { error: msgErr } = await supabase.from('customer_request_messages').insert([
        {
          request_id: selectedRequestId,
          sender_uid: supaUser?.id || customerProfile.uid,
          sender_name: customerProfile.fullName,
          sender_role: 'customer',
          text: body,
        },
      ]);
      if (msgErr) throw msgErr;
    } catch (err) {
      setPortalError(formatSupabaseError(err, 'Failed to send message.'));
      setMsgText(body);
    } finally {
      setSendingMsg(false);
    }
  };

  const selectedRequest = requests.find((r) => r.id === selectedRequestId) || null;

  return (
    <div className="bg-slate-50 min-h-screen py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#0D9488]/10 px-3 py-1 text-xs font-bold text-[#0D9488]">
                <ShieldCheck className="h-3.5 w-3.5" />
                BioPulse Customer Portal • Erode / Gobichettipalayam, Tamil Nadu
              </div>
              <h1 className="mt-2 text-2xl font-extrabold text-[#0F172A] sm:text-3xl">
                Client &amp; Demo Request Portal
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Contact: <span className="font-semibold text-slate-700">biopulse23112026@gmail.com</span> •{' '}
                <span className="font-semibold text-slate-700">@bio__pulse</span> • Leadership: Sankaralingam MB (Founder and Chairman), Sharan M (Founder and Vice Chairman), Mylesh S (CEO)
              </p>
            </div>
            {customerProfile && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4 text-[#0D9488]" />
                Sign Out
              </button>
            )}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Non-Clinical / Prototype Notice:</span> Biomedical AI modules including{' '}
              <strong>X-ray 3D Viewer</strong>, <strong>RED LENS AI</strong>, <strong>MediBand AI</strong>, and{' '}
              <strong>Waste2Watt AI / EcoVolt</strong> are research &amp; engineering prototypes, not certified clinical diagnostic devices.
            </div>
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-3 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700">
              Local Preview Mode active — add your Supabase URL &amp; Anon Key in <code>.env</code> for live cloud auth, PostgreSQL sync, and Storage uploads.
            </div>
          )}
        </div>

        {portalError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {portalError}
          </div>
        )}
        {portalSuccess && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {portalSuccess}
          </div>
        )}

        {authLoading ? (
          <div className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0D9488]" />
            Loading Customer Portal...
          </div>
        ) : !customerProfile ? (
          <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-5 flex gap-2 rounded-xl bg-slate-100 p-1">
              {(['signin', 'signup', 'reset'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setAuthMode(mode);
                    setAuthBanner(null);
                  }}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                    authMode === mode
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  {mode === 'signin' ? 'Sign In' : mode === 'signup' ? 'Sign Up' : 'Reset'}
                </button>
              ))}
            </div>

            {authBanner && (
              <div
                className={`mb-4 rounded-xl px-4 py-3 text-xs font-semibold ${
                  authBanner.type === 'error'
                    ? 'border border-red-200 bg-red-50 text-red-700'
                    : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {authBanner.text}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'signup' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Full Name</label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Dr. / Client Name"
                        className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Organization / Hospital / Institution
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="Organization name"
                        className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Phone</label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 ..."
                        className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#0D9488] focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@example.com"
                    className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
              </div>

              {authMode !== 'reset' && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D9488] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0f766e] disabled:opacity-60"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {authMode === 'signin'
                  ? 'Sign In to Customer Portal'
                  : authMode === 'signup'
                    ? 'Create Customer Account'
                    : 'Send Password Reset Link'}
              </button>
            </form>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      New Project / Demo Request
                    </h2>
                    <p className="text-xs text-slate-500">
                      Signed in as {customerProfile.fullName} ({customerProfile.email})
                    </p>
                  </div>
                  <Sparkles className="h-5 w-5 text-[#0D9488]" />
                </div>

                <form onSubmit={handleSubmitRequest} className="space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Service / Prototype Category
                    </label>
                    <select
                      value={serviceCategory}
                      onChange={(e) => setServiceCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#0D9488] focus:outline-none"
                    >
                      {SERVICE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Project / Inquiry Title
                    </label>
                    <input
                      type="text"
                      required
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      placeholder="e.g., Campus Tele-Screening Prototype Demo"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Requirements / Notes
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Describe your use case, timeline, or demo requirements..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Optional Attachment (PDF, Image, Brief — max 25MB)
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:border-[#0D9488]">
                      <FileUp className="h-4 w-4 text-[#0D9488]" />
                      <span className="truncate">
                        {attachmentFile ? attachmentFile.name : 'Choose file to upload...'}
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4 text-[#0D9488]" />
                    )}
                    Submit Request
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    My Requests ({requests.length})
                  </h2>
                  <span className="rounded-full bg-[#0D9488]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0D9488]">
                    Live Sync
                  </span>
                </div>

                {requestsLoading ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Loading your requests...
                  </div>
                ) : requests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                    No requests submitted yet. Use the form on the left to start a new inquiry.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {requests.map((req) => {
                      const st = STATUS_STYLE[req.status] || STATUS_STYLE.submitted;
                      const active = req.id === selectedRequestId;
                      return (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => setSelectedRequestId(req.id)}
                          className={`w-full rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-[#0D9488] bg-teal-50/40 shadow-sm'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-[#0F172A]">
                              {req.projectTitle}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.className}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] font-semibold text-[#0D9488]">
                            {req.serviceCategory}
                          </p>
                          <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{req.notes}</p>
                          {req.adminNotes && (
                            <div className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-[11px] text-slate-700">
                              <span className="font-bold text-[#0F172A]">BioPulse Team Note: </span>
                              {req.adminNotes}
                            </div>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                            <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                            {req.attachmentUrl && (
                              <a
                                href={req.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline"
                              >
                                <Paperclip className="h-3 w-3" />
                                {req.attachmentName || 'Attachment'}
                              </a>
                            )}
                            {req.deliverableUrl && (
                              <a
                                href={req.deliverableUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-bold text-[#0F172A] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3 text-[#0D9488]" />
                                View Deliverable / Report
                              </a>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedRequest && (
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-[#0D9488]" />
                      <h3 className="text-sm font-extrabold text-[#0F172A]">
                        Support Thread — {selectedRequest.projectTitle}
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-400">Real-time</span>
                  </div>

                  <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {messages.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        No messages yet. Ask a question or share an update with the BioPulse team.
                      </p>
                    ) : (
                      messages.map((m) => {
                        const isMine = m.senderRole === 'customer';
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <span className="mb-0.5 text-[10px] font-bold text-slate-500">
                              {m.senderName} • {m.senderRole === 'admin' ? 'BioPulse Team' : 'You'}
                            </span>
                            <div
                              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                                isMine
                                  ? 'bg-[#0F172A] text-white'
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

                  <form onSubmit={handleSendMessage} className="mt-4 flex gap-2">
                    <input
                      type="text"
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder="Write a message to BioPulse support..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#0D9488] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0f766e] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
