import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, IdCard, X, Loader2, Search, Eye, EyeOff, KeyRound } from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  mapUserRowToMember,
  supabase,
  uploadFileToBucket,
} from '../../lib/supabase';
import { demoStore, fileToDataUrl } from '../../lib/localDemoStore';
import { DEPARTMENTS, type Member, type MemberContact } from '../../types/database';
import { IdCardPreview } from '../IdCardPreview';

export const MembersTab: React.FC = () => {
  const [members, setMembers] = useState<Member[]>([]);
  const [contacts, setContacts] = useState<Record<string, MemberContact>>({});
  const [credentials, setCredentials] = useState<Record<string, { email: string; password: string }>>({});
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [cardMember, setCardMember] = useState<Member | null>(null);

  const loadMembers = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setMembers(demoStore.getMembers());
      setContacts(demoStore.getMemberContacts());
      setCredentials(demoStore.getMemberAccountsMap());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: mErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('approval_status', 'approved')
        .order('employee_id', { ascending: true });
      if (mErr) throw mErr;
      const rows = data || [];
      const list = rows.map((r) => mapUserRowToMember(r as Record<string, unknown>));
      const contactMap: Record<string, MemberContact> = {};
      rows.forEach((r) => {
        contactMap[String(r.id)] = {
          member_id: String(r.id),
          email: r.email ? String(r.email) : null,
          phone: r.phone ? String(r.phone) : null,
        };
      });
      setMembers(list);
      setContacts(contactMap);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load members.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
    if (!isSupabaseConfigured || !supabase) return;

    const client = supabase;
    const channel = client
      .channel('admin-members-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, loadMembers)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDesignation('');
    setDepartment(DEPARTMENTS[0]);
    setBio('');
    setEmail('');
    setPortalPassword('');
    setPhotoFile(null);
    setModalOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setName(m.name);
    setDesignation(m.designation);
    setDepartment(m.department);
    setBio(m.bio ?? '');
    setEmail(contacts[m.id]?.email ?? credentials[m.id]?.email ?? '');
    setPortalPassword(credentials[m.id]?.password ?? '');
    setPhotoFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        let photoUrl = editing?.photo_url ?? null;
        if (photoFile) {
          photoUrl = await fileToDataUrl(photoFile);
        }
        demoStore.saveMember({
          id: editing?.id,
          name: name.trim(),
          designation: designation.trim(),
          department,
          bio: bio.trim() || null,
          photo_url: photoUrl,
          email: email.trim() || undefined,
          password: portalPassword.trim() || undefined,
        });
        setModalOpen(false);
        await loadMembers();
        return;
      }

      let photoUrl = editing?.photo_url ?? null;
      if (photoFile) {
        const ext = photoFile.name.split('.').pop() || 'jpg';
        const path = `members/${Date.now()}-${crypto.randomUUID()}.${ext}`;
        photoUrl = await uploadFileToBucket('public-media', path, photoFile);
      }

      if (editing) {
        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            full_name: name.trim(),
            designation: designation.trim(),
            department,
            bio: bio.trim() || null,
            photo_url: photoUrl,
            email: email.trim() || '',
            updated_at: new Date().toISOString(),
          })
          .eq('id', editing.id);
        if (updErr) throw updErr;

        if (portalPassword.trim()) {
          const { error: pwdErr } = await supabase.rpc('admin_update_member_password_rpc', {
            p_user_id: editing.id,
            p_new_password: portalPassword.trim(),
          });
          if (pwdErr) throw pwdErr;
        }
      } else {
        if (!email.trim()) {
          throw new Error('Member email is required to create a login account.');
        }
        const { error: rpcErr } = await supabase.rpc('create_approved_member_rpc', {
          p_full_name: name.trim(),
          p_email: email.trim(),
          p_password: portalPassword.trim() || 'biopulse123',
          p_designation: designation.trim(),
          p_department: department,
          p_bio: bio.trim() || null,
          p_photo_url: photoUrl,
        });
        if (rpcErr) throw rpcErr;
      }

      setModalOpen(false);
      await loadMembers();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save member.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m: Member) => {
    if (!window.confirm(`Delete member ${m.name} (${m.member_code})?`)) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deleteMember(m.id);
      await loadMembers();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('profiles').delete().eq('id', m.id);
      if (delErr) throw delErr;
      await loadMembers();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete member.'));
    }
  };

  const filteredMembers = searchQuery.trim()
    ? members.filter((m) => {
        const q = searchQuery.trim().toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.member_code.toLowerCase().includes(q) ||
          m.designation.toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q) ||
          (m.college_name || '').toLowerCase().includes(q)
        );
      })
    : members;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search members, ID, dept..."
              className="w-52 bg-transparent text-xs text-slate-700 focus:outline-none"
            />
          </div>
          <p className="text-xs font-semibold text-slate-500">
            Showing {filteredMembers.length} of {members.length}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> Add Member
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading members...</div>
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No members yet. Accept a join request or add a member directly.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Portal Login (Founder/Co-Founder/CEO Only)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.map((m) => {
                const loginEmail = contacts[m.id]?.email ?? credentials[m.id]?.email ?? '';
                const loginPass = credentials[m.id]?.password ?? '';
                const isPassVisible = Boolean(visiblePasswords[m.id]);

                return (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {m.photo_url ? (
                          <img
                            src={m.photo_url}
                            alt={m.name}
                            className="h-9 w-9 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#164a75]/10 text-xs font-bold text-[#164a75]">
                            {m.name[0]?.toUpperCase()}
                          </div>
                        )}
                        <span className="font-semibold text-slate-900">{m.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#164a75]">
                      {m.member_code}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#d9786c]">
                      {m.designation}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{m.department}</td>
                    <td className="px-4 py-3 text-xs">
                      {loginEmail ? (
                        <div className="space-y-0.5">
                          <p className="font-semibold text-slate-800">{loginEmail}</p>
                          {loginPass ? (
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] text-[#164a75]">
                                {isPassVisible ? loginPass : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setVisiblePasswords((prev) => ({
                                    ...prev,
                                    [m.id]: !prev[m.id],
                                  }))
                                }
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-[#164a75]"
                                title={isPassVisible ? 'Hide password' : 'Show password'}
                              >
                                {isPassVisible ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {isSupabaseConfigured ? 'Managed in Supabase Auth' : 'No password set'}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not set</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCardMember(m)}
                          title="View & Download ID Card"
                          className="rounded-lg bg-[#48a583]/15 p-1.5 text-[#164a75] hover:bg-[#48a583]/25"
                        >
                          <IdCard className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          title="Edit Member"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m)}
                          title="Delete Member"
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editing ? `Edit ${editing.name}` : 'Add New Member'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Designation *</label>
                <input
                  type="text"
                  required
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Department *</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Portal Login Email / Username
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="member@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <KeyRound className="h-3.5 w-3.5 text-[#0D9488]" />
                  Portal Password (optional)
                </label>
                <input
                  type="text"
                  value={portalPassword}
                  onChange={(e) => setPortalPassword(e.target.value)}
                  placeholder="Set or update password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Photo (optional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Member
              </button>
            </div>
          </form>
        </div>
      )}

      {cardMember && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 p-4 py-6 backdrop-blur-sm">
          <div className="relative my-auto max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setCardMember(null)}
              className="absolute top-4 right-4 rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close ID card"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[#164a75]">
              <IdCard className="h-5 w-5 text-[#48a583]" />
              Member ID Card
            </div>
            <IdCardPreview
              member={cardMember}
              memberEmail={contacts[cardMember.id]?.email}
              canEdit
              onMemberUpdated={(updated) => {
                setCardMember(updated);
                loadMembers();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
