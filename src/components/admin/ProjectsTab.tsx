import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, Loader2 } from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../../lib/supabase';
import { demoStore, fileToDataUrl } from '../../lib/localDemoStore';
import type { Project } from '../../types/database';

export const ProjectsTab: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState('AI & BioTech');
  const [status, setStatus] = useState('Active');
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [isFeatured, setIsFeatured] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProjects = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setProjects(demoStore.getProjects());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: pErr } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: true });
      if (pErr) throw pErr;
      setProjects((data || []) as Project[]);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load projects.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-projects-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, loadProjects)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setSlug('');
    setTagline('');
    setCategory('AI & BioTech');
    setStatus('Active');
    setDescription('');
    setHighlightsText('');
    setIsFeatured(true);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    setTitle(p.title);
    setSlug(p.slug);
    setTagline(p.tagline ?? '');
    setCategory(p.category);
    setStatus(p.status);
    setDescription(p.description);
    setHighlightsText((p.highlights ?? []).join('\n'));
    setIsFeatured(p.is_featured);
    setImageFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const computedSlug =
        slug.trim() ||
        title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');

      if (!isSupabaseConfigured || !supabase) {
        let imageUrl = editing?.image_url ?? null;
        if (imageFile) {
          imageUrl = await fileToDataUrl(imageFile);
        }
        demoStore.saveProject({
          id: editing?.id,
          title: title.trim(),
          slug: computedSlug,
          tagline: tagline.trim() || null,
          category: category.trim(),
          status: status.trim(),
          description: description.trim(),
          highlights: highlightsText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          is_featured: isFeatured,
          image_url: imageUrl,
        });
        setModalOpen(false);
        await loadProjects();
        return;
      }

      let imageUrl = editing?.image_url ?? null;
      if (imageFile) {
        const ext = imageFile.name.split('.').pop() || 'jpg';
        const path = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
        imageUrl = await uploadFileToBucket('project-images', path, imageFile);
      }

      const payload = {
        title: title.trim(),
        slug: computedSlug,
        tagline: tagline.trim() || null,
        category: category.trim(),
        summary: tagline.trim() || '',
        status: status.trim(),
        description: description.trim(),
        highlights: highlightsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        is_featured: isFeatured,
        image_url: imageUrl,
        updated_at: new Date().toISOString(),
      };

      if (editing) {
        const { error: updErr } = await supabase
          .from('projects')
          .update(payload)
          .eq('id', editing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('projects').insert([payload]);
        if (insErr) throw insErr;
      }

      setModalOpen(false);
      await loadProjects();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save project.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Project) => {
    if (!window.confirm(`Delete project "${p.title}"?`)) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deleteProject(p.id);
      await loadProjects();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('projects').delete().eq('id', p.id);
      if (delErr) throw delErr;
      await loadProjects();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete project.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Total Projects: {projects.length}</p>
        <button
          type="button"
          onClick={openCreate}
          className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> Add Project
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading projects...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#48a583] uppercase">{p.category}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {p.status}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-extrabold text-slate-900">{p.title}</h3>
                {p.tagline && <p className="mt-0.5 text-xs font-medium text-[#d9786c]">{p.tagline}</p>}
                <p className="mt-2 text-xs text-slate-600 line-clamp-3">{p.description}</p>
              </div>
              <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {editing ? `Edit ${editing.title}` : 'Add Project'}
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
                <label className="block text-xs font-bold text-slate-700">Project Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Slug (auto if blank)</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="red-lens-ai"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
                <label className="block text-xs font-bold text-slate-700">Status *</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                  <option value="Research">Research</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Description *</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Highlights (one per line)
              </label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => setHighlightsText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700">Cover Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Featured
              </label>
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
                Save Project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
