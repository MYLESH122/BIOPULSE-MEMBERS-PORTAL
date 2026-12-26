import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Download, X, Loader2, FileText } from 'lucide-react';
import {
  formatSupabaseError,
  getStorageSignedOrPublicUrl,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../../lib/supabase';
import { demoStore, fileToDataUrl } from '../../lib/localDemoStore';
import { useAuth } from '../../context/AuthContext';
import type { DocumentItem } from '../../types/database';

export const DocumentsTab: React.FC = () => {
  const { adminProfile } = useAuth();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentItem | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Project PPT / PDF');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDocs = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setDocs(demoStore.getDocuments());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: dErr } = await supabase
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false });
      if (dErr) throw dErr;
      setDocs((data || []) as DocumentItem[]);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load documents.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocs();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-documents-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documents' }, loadDocs)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setCategory('Project PPT / PDF');
    setDescription('');
    setIsPublic(false);
    setFile(null);
    setModalOpen(true);
  };

  const openEdit = (d: DocumentItem) => {
    setEditing(d);
    setTitle(d.title);
    setCategory(d.category);
    setDescription(d.description ?? '');
    setIsPublic(d.is_public);
    setFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !file) {
      setError('Please select a document file to upload.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (!isSupabaseConfigured || !supabase) {
        let fileUrl = editing?.file_url ?? '';
        let fileName = editing?.file_name ?? '';
        if (file) {
          fileUrl = await fileToDataUrl(file);
          fileName = file.name;
        }
        demoStore.saveDocument({
          id: editing?.id,
          title: title.trim(),
          category: category.trim(),
          description: description.trim() || null,
          is_public: isPublic,
          file_url: fileUrl,
          file_name: fileName,
          uploaded_by: adminProfile?.id ?? null,
        });
        setModalOpen(false);
        await loadDocs();
        return;
      }

      let fileUrl = editing?.file_url ?? '';
      let fileName = editing?.file_name ?? '';

      if (file) {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${Date.now()}-${cleanName}`;
        fileUrl = await uploadFileToBucket('project-documents', path, file);
        fileName = file.name;
      }

      const payload = {
        title: title.trim(),
        category: category.trim(),
        description: description.trim() || null,
        file_url: fileUrl,
        file_name: fileName,
        is_public: isPublic,
        uploaded_by: adminProfile?.id ?? null,
      };

      if (editing) {
        const { error: updErr } = await supabase
          .from('documents')
          .update(payload)
          .eq('id', editing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('documents').insert([payload]);
        if (insErr) throw insErr;
      }

      setModalOpen(false);
      await loadDocs();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save document.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (d: DocumentItem) => {
    if (!isSupabaseConfigured) {
      const a = document.createElement('a');
      a.href = d.file_url;
      a.download = d.file_name;
      a.click();
      return;
    }
    try {
      const url = await getStorageSignedOrPublicUrl('project-documents', d.file_url);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not download file.'));
    }
  };

  const handleDelete = async (d: DocumentItem) => {
    if (!window.confirm(`Delete document "${d.title}"?`)) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deleteDocument(d.id);
      await loadDocs();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('documents').delete().eq('id', d.id);
      if (delErr) throw delErr;
      await loadDocs();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete document.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Total Documents: {docs.length}</p>
        <button
          type="button"
          onClick={openCreate}
          className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> Upload Document (PPT / PDF / DOCX)
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading documents...</div>
      ) : docs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No company or project documents uploaded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-[#164a75]/10 p-2.5 text-[#164a75]">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-[#48a583] uppercase">
                      {d.category}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {d.is_public ? 'Public' : 'Members & Admins'}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{d.title}</h4>
                  <p className="text-xs text-slate-500">{d.file_name}</p>
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => handleDownload(d)}
                  title="Download"
                  className="rounded-lg p-1.5 text-[#164a75] hover:bg-slate-100"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(d)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(d)}
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editing ? 'Edit Document' : 'Upload Document'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Document Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Category *</label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                File (PDF, PPT, PPTX, DOCX, Images) {editing ? '(optional)' : '*'}
              </label>
              <input
                type="file"
                accept=".pdf,.ppt,.pptx,.doc,.docx,image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-600"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
              />
              Mark as Public Document
            </label>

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
                Save Document
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
