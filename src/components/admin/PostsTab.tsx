import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, Loader2 } from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../../lib/supabase';
import { demoStore, fileToDataUrl } from '../../lib/localDemoStore';
import { useAuth } from '../../context/AuthContext';
import type { Post } from '../../types/database';

export const PostsTab: React.FC = () => {
  const { adminProfile, memberProfile } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Post | null>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [published, setPublished] = useState(true);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPosts = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setPosts(demoStore.getPosts());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: pErr } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false });
      if (pErr) throw pErr;
      setPosts((data || []) as Post[]);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load posts.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-posts-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, loadPosts)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setSummary('');
    setContent('');
    setPublished(true);
    setCoverFile(null);
    setModalOpen(true);
  };

  const openEdit = (p: Post) => {
    setEditing(p);
    setTitle(p.title);
    setSummary(p.summary ?? '');
    setContent(p.content);
    setPublished(p.published);
    setCoverFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      if (!isSupabaseConfigured || !supabase) {
        let coverUrl = editing?.cover_url ?? null;
        if (coverFile) {
          coverUrl = await fileToDataUrl(coverFile);
        }
        demoStore.savePost({
          id: editing?.id,
          title: title.trim(),
          summary: summary.trim() || null,
          content: content.trim(),
          published,
          cover_url: coverUrl,
          author_id: adminProfile?.id ?? memberProfile?.id ?? null,
        });
        setModalOpen(false);
        await loadPosts();
        return;
      }

      let coverUrl = editing?.cover_url ?? null;
      if (coverFile) {
        const ext = coverFile.name.split('.').pop() || 'jpg';
        const path = `posts/${Date.now()}-${crypto.randomUUID()}.${ext}`;
        coverUrl = await uploadFileToBucket('public-media', path, coverFile);
      }

      const payload = {
        title: title.trim(),
        summary: summary.trim() || null,
        content: content.trim(),
        published,
        cover_url: coverUrl,
        author_id: adminProfile?.id ?? memberProfile?.id ?? null,
        updated_at: new Date().toISOString(),
      };

      if (editing) {
        const { error: updErr } = await supabase
          .from('posts')
          .update(payload)
          .eq('id', editing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('posts').insert([payload]);
        if (insErr) throw insErr;
      }

      setModalOpen(false);
      await loadPosts();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save post.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Post) => {
    if (!window.confirm(`Delete post "${p.title}"?`)) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deletePost(p.id);
      await loadPosts();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('posts').delete().eq('id', p.id);
      if (delErr) throw delErr;
      await loadPosts();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete post.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Total Posts: {posts.length}</p>
        <button
          type="button"
          onClick={openCreate}
          className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> New Post
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading posts...</div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No company posts yet. Create one to showcase updates on the Home page.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      p.published
                        ? 'bg-[#48a583]/15 text-[#164a75]'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {p.published ? 'Published' : 'Draft'}
                  </span>
                  <span className="text-xs text-slate-400">
                    {new Date(p.created_at).toLocaleDateString()}
                  </span>
                </div>
                <h4 className="mt-1 text-base font-bold text-slate-900">{p.title}</h4>
                <p className="text-xs text-slate-600 line-clamp-1">{p.summary || p.content}</p>
              </div>
              <div className="flex shrink-0 gap-1">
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
                {editing ? 'Edit Post' : 'Create Post'}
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
              <label className="block text-xs font-bold text-slate-700">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Summary</label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Content *</label>
              <textarea
                required
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700">Cover Image</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                />
                Published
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
                Save Post
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
