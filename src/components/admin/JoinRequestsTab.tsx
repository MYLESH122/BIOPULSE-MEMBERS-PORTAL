import React, { useEffect, useState } from 'react';
import { Check, X, Mail, Phone, Clock, Loader2, IdCard } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { demoStore } from '../../lib/localDemoStore';
import type { JoinRequest, Member } from '../../types/database';
import { IdCardPreview } from '../IdCardPreview';

export const JoinRequestsTab: React.FC = () => {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'accepted' | 'rejected'>('pending');

  // Accept modal state
  const [acceptTarget, setAcceptTarget] = useState<JoinRequest | null>(null);
  const [designation, setDesignation] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Newly generated ID card modal
  const [issuedCard, setIssuedCard] = useState<{ member: Member; email: string } | null>(null);

  const loadRequests = async () => {
    if (!supabase) {
      const rows = demoStore.getRequests();
      setRequests(rows);
      const urlMap: Record<string, string> = {};
      rows.forEach((r) => {
        if (r.photo_path) urlMap[r.id] = r.photo_path;
      });
      setSignedUrls(urlMap);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from('join_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as JoinRequest[];
    setRequests(rows);

    // Generate short-lived signed URLs for private applicant photos
    const urlMap: Record<string, string> = {};
    await Promise.all(
      rows
        .filter((r) => Boolean(r.photo_path))
        .map(async (r) => {
          const { data: signed } = await supabase!.storage
            .from('applicant-photos')
            .createSignedUrl(r.photo_path!, 3600);
          if (signed?.signedUrl) {
            urlMap[r.id] = signed.signedUrl;
          }
        })
    );
    setSignedUrls(urlMap);
    setLoading(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptTarget || !designation.trim()) return;

    setProcessingId(acceptTarget.id);
    setError(null);

    try {
      if (!supabase) {
        const result = demoStore.acceptRequest(acceptTarget.id, designation.trim());
        setIssuedCard(result);
        setAcceptTarget(null);
        setDesignation('');
        await loadRequests();
        return;
      }

      let publicPhotoUrl: string | null = null;

      // Promote private applicant photo to public-media bucket for Team & ID Card
      if (acceptTarget.photo_path) {
        const { data: blob, error: dlErr } = await supabase.storage
          .from('applicant-photos')
          .download(acceptTarget.photo_path);

        if (!dlErr && blob) {
          const ext = acceptTarget.photo_path.split('.').pop() || 'jpg';
          const publicPath = `members/${Date.now()}-${crypto.randomUUID()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('public-media')
            .upload(publicPath, blob, { contentType: blob.type || 'image/jpeg' });

          if (!upErr) {
            const { data: pub } = supabase.storage.from('public-media').getPublicUrl(publicPath);
            publicPhotoUrl = pub.publicUrl;
          }
        }
      }

      const { data: memberData, error: rpcErr } = await supabase.rpc('accept_join_request', {
        p_request_id: acceptTarget.id,
        p_designation: designation.trim(),
        p_public_photo_url: publicPhotoUrl,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      setIssuedCard({
        member: memberData as Member,
        email: acceptTarget.email,
      });
      setAcceptTarget(null);
      setDesignation('');
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept request.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (req: JoinRequest) => {
    if (!supabase) {
      demoStore.rejectRequest(req.id);
      await loadRequests();
      return;
    }
    setProcessingId(req.id);
    setError(null);

    const { error: updErr } = await supabase
      .from('join_requests')
      .update({
        status: 'rejected',
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', req.id);

    setProcessingId(null);
    if (updErr) {
      setError(updErr.message);
      return;
    }
    await loadRequests();
  };

  const filtered = requests.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['pending', 'accepted', 'rejected'] as const).map((st) => {
            const count = requests.filter((r) => r.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-4 py-2 text-xs font-bold capitalize transition ${
                  statusFilter === st
                    ? 'bg-[#164a75] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading applications...</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No {statusFilter} join requests.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((req) => (
            <div
              key={req.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex items-start gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200">
                    {signedUrls[req.id] ? (
                      <img
                        src={signedUrls[req.id]}
                        alt={req.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-400">
                        No Photo
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-bold text-slate-900">{req.name}</h3>
                    <p className="text-xs font-semibold text-[#48a583]">{req.department}</p>
                    <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        {req.email}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {req.phone}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {req.introduction}
                </p>

                {req.designation && (
                  <p className="mt-2 text-xs font-semibold text-[#164a75]">
                    Assigned Designation: {req.designation}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="h-3 w-3" />
                  {new Date(req.created_at).toLocaleDateString()}
                </span>

                {req.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => handleReject(req)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={processingId === req.id}
                      onClick={() => {
                        setAcceptTarget(req);
                        setDesignation('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#48a583] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3d9273] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" /> Accept
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Designation Modal */}
      {acceptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleAccept}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-extrabold text-slate-900">
              Approve {acceptTarget.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Set the member&apos;s official designation. A unique ID (BP-YYYY-XXXX) will be
              generated automatically.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-bold text-slate-700">Designation *</label>
              <input
                type="text"
                required
                autoFocus
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g., Senior AI Researcher, Biomedical Lead"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
              />
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcceptTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingId === acceptTarget.id}
                className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white"
              >
                {processingId === acceptTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Approve &amp; Issue ID
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issued ID Card Modal */}
      {issuedCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="relative my-8 w-full max-w-3xl rounded-3xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setIssuedCard(null)}
              className="absolute top-4 right-4 rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close ID card modal"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#164a75]">
              <IdCard className="h-5 w-5 text-[#48a583]" />
              Official ID Card Generated
            </div>
            <IdCardPreview
              member={issuedCard.member}
              memberEmail={issuedCard.email}
              canEdit
              onMemberUpdated={(updated) =>
                setIssuedCard((prev) => (prev ? { ...prev, member: updated } : null))
              }
            />
          </div>
        </div>
      )}
    </div>
  );
};
