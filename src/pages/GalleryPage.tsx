import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import type { GalleryPhoto } from '../types/database';

export const GalleryPage: React.FC = () => {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [lightbox, setLightbox] = useState<GalleryPhoto | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setPhotos(demoStore.getGallery());
      setLoading(false);
      return;
    }

    const client = supabase;
    const loadGallery = () => {
      client
        .from('gallery_photos')
        .select('*')
        .order('created_at', { ascending: false })
        .then(({ data }) => {
          setPhotos((data || []) as GalleryPhoto[]);
          setLoading(false);
        });
    };

    loadGallery();
    const channel = client
      .channel('public-gallery-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_photos' }, loadGallery)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const categories = ['All', ...Array.from(new Set(photos.map((p) => p.category)))];
  const filtered = category === 'All' ? photos : photos.filter((p) => p.category === category);

  return (
    <div className="bg-white py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">Visual Archive</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">Gallery</h1>
        <p className="mt-3 max-w-2xl text-base text-slate-600">
          Moments from our labs, prototypes, team milestones, and product showcases.
        </p>

        {categories.length > 1 && (
          <div className="mt-8 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-[#164a75] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-12 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
            <ImageIcon className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-lg font-bold text-slate-800">Gallery is empty</h3>
            <p className="mt-2 text-sm text-slate-500">
              Photos uploaded by BioPulse leadership in the admin portal will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightbox(photo)}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:shadow-md"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                  <img
                    src={photo.image_url}
                    alt={photo.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <span className="text-[11px] font-bold tracking-wider text-[#48a583] uppercase">
                    {photo.category}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-slate-900">{photo.title}</h3>
                  {photo.caption && (
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">{photo.caption}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-slate-700 shadow hover:bg-white"
              aria-label="Close image preview"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightbox.image_url}
              alt={lightbox.title}
              className="max-h-[70vh] w-full bg-slate-900 object-contain"
            />
            <div className="p-5">
              <span className="text-xs font-bold tracking-wider text-[#48a583] uppercase">
                {lightbox.category}
              </span>
              <h3 className="mt-1 text-xl font-bold text-slate-900">{lightbox.title}</h3>
              {lightbox.caption && <p className="mt-1 text-sm text-slate-600">{lightbox.caption}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
