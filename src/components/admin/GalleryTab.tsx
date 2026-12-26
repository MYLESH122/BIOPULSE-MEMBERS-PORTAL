import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, Loader2 } from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../../lib/supabase';
import { demoStore, fileToDataUrl } from '../../lib/localDemoStore';
import type { GalleryPhoto } from '../../types/database';

export const GalleryTab: React.FC = () => {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GalleryPhoto | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Innovation');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadPhotos = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setPhotos(demoStore.getGallery());
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error: gErr } = await supabase
        .from('gallery_photos')
        .select('*')
        .order('created_at', { ascending: false });
      if (gErr) throw gErr;
      setPhotos((data || []) as GalleryPhoto[]);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load gallery.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhotos();
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('admin-gallery-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_photos' }, loadPhotos)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setCategory('Innovation');
    setCaption('');
    setFile(null);
    setModalOpen(true);
  };

  const openEdit = (p: GalleryPhoto) => {
    setEditing(p);
    setTitle(p.title);
    setCategory(p.category);
    setCaption(p.caption ?? '');
    setFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing && !file) {
      setError('Please select an image file to upload.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (!isSupabaseConfigured || !supabase) {
        let imageUrl = editing?.image_url ?? '';
        if (file) {
          imageUrl = await fileToDataUrl(file);
        }
        demoStore.saveGalleryPhoto({
          id: editing?.id,
          title: title.trim(),
          category: category.trim(),
          caption: caption.trim() || null,
          image_url: imageUrl,
        });
        setModalOpen(false);
        await loadPhotos();
        return;
      }

      let imageUrl = editing?.image_url ?? '';
      if (file) {
        const ext = file.name.split('.').pop() || 'jpg';
        const path = `gallery/${Date.now()}-${crypto.randomUUID()}.${ext}`;
        imageUrl = await uploadFileToBucket('public-media', path, file);
      }

      if (editing) {
        const { error: updErr } = await supabase
          .from('gallery_photos')
          .update({
            title: title.trim(),
            category: category.trim(),
            caption: caption.trim() || null,
            image_url: imageUrl,
          })
          .eq('id', editing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('gallery_photos').insert([
          {
            title: title.trim(),
            category: category.trim(),
            caption: caption.trim() || null,
            image_url: imageUrl,
          },
        ]);
        if (insErr) throw insErr;
      }

      setModalOpen(false);
      await loadPhotos();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save photo.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: GalleryPhoto) => {
    if (!window.confirm(`Delete photo "${p.title}"?`)) return;
    if (!isSupabaseConfigured || !supabase) {
      demoStore.deleteGalleryPhoto(p.id);
      await loadPhotos();
      return;
    }
    try {
      const { error: delErr } = await supabase.from('gallery_photos').delete().eq('id', p.id);
      if (delErr) throw delErr;
      await loadPhotos();
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to delete photo.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Total Photos: {photos.length}</p>
        <button
          type="button"
          onClick={openCreate}
          className="bp-gradient inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> Upload Photo
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading gallery...</div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          No gallery photos yet.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((p) => (
            <div
              key={p.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <img src={p.image_url} alt={p.title} className="h-44 w-full object-cover" />
              <div className="flex items-center justify-between p-4">
                <div>
                  <p className="text-[11px] font-bold text-[#48a583] uppercase">{p.category}</p>
                  <h4 className="text-sm font-bold text-slate-900">{p.title}</h4>
                </div>
                <div className="flex gap-1">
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
                {editing ? 'Edit Photo' : 'Upload Gallery Photo'}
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
              <label className="block text-xs font-bold text-slate-700">Caption</label>
              <textarea
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Image File {editing ? '(optional)' : '*'}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-600"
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
                Save Photo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
