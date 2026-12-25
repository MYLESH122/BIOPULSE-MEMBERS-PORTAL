import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Cpu, Eye, AudioWaveform, Activity, Sparkles, Newspaper } from 'lucide-react';
import { db, isFirebaseConfigured } from '../lib/firebase-config';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  toIsoString,
  where,
} from '../lib/firebaseService';
import { demoStore } from '../lib/localDemoStore';
import { DEFAULT_PROJECTS } from '../lib/defaultData';
import { BIOPULSE_LOGO } from '../lib/logo';
import type { Post, Project } from '../types/database';

const PROJECT_ICONS: Record<string, React.ReactNode> = {
  'red-lens-ai': <Eye className="h-6 w-6 text-[#d9786c]" />,
  'neurovoice-ai': <AudioWaveform className="h-6 w-6 text-[#48a583]" />,
  rehaviox: <Activity className="h-6 w-6 text-[#164a75]" />,
};

export const HomePage: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>(DEFAULT_PROJECTS);
  const [posts, setPosts] = useState<Post[]>([]);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setProjects(demoStore.getProjects().filter((p) => p.is_featured));
      setPosts(demoStore.getPosts().filter((p) => p.published).slice(0, 3));
      return;
    }

    getDocs(query(collection(db, 'projects'), where('is_featured', '==', true)))
      .then((snap) => {
        if (!snap.empty) {
          setProjects(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Project, 'id'>),
              created_at: toIsoString(d.data().created_at),
              updated_at: toIsoString(d.data().updated_at),
            }))
          );
        }
      })
      .catch(() => {});

    getDocs(
      query(
        collection(db, 'posts'),
        where('published', '==', true),
        orderBy('created_at', 'desc'),
        limit(3)
      )
    )
      .then((snap) => {
        setPosts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Post, 'id'>),
            created_at: toIsoString(d.data().created_at),
            updated_at: toIsoString(d.data().updated_at),
          }))
        );
      })
      .catch(() => {});
  }, []);

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-100">
        <div className="pointer-events-none absolute -top-32 right-0 h-96 w-96 rounded-full bg-[#48a583]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-0 h-96 w-96 rounded-full bg-[#164a75]/10 blur-3xl" />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-2 lg:px-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#48a583]/30 bg-[#48a583]/10 px-3.5 py-1.5 text-xs font-semibold text-[#164a75]">
              <Sparkles className="h-3.5 w-3.5 text-[#d9786c]" />
              Pulse of Innovation, Future of Technology
            </div>

            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Engineering the <span className="bp-gradient-text">Pulse</span> of Human-Centric AI
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              BioPulse builds intelligent biomedical, vision, and neural speech technologies—from{' '}
              <span className="font-semibold text-slate-800">RED LENS AI</span> and{' '}
              <span className="font-semibold text-slate-800">NEUROVOICE AI</span> to{' '}
              <span className="font-semibold text-slate-800">REHAVIOX</span>—designed to elevate
              human capability and healthcare outcomes.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/projects"
                className="bp-gradient inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
              >
                Explore Projects
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/join"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#d9786c] bg-white px-6 py-3 text-sm font-semibold text-[#d9786c] transition hover:bg-[#d9786c] hover:text-white"
              >
                Join With Us
              </Link>
            </div>
          </div>

          {/* Hero Visual Card */}
          <div className="flex justify-center">
            <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
              <div className="mx-auto flex h-48 w-48 items-center justify-center rounded-full bg-slate-50 p-3 ring-4 ring-[#164a75]/10">
                <img
                  src={BIOPULSE_LOGO}
                  alt="BioPulse Brand Logo"
                  className="h-full w-full rounded-full object-contain"
                />
              </div>
              <div className="mt-6 text-center">
                <p className="text-xl font-extrabold tracking-wide bp-gradient-text">BIOPULSE</p>
                <p className="mt-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Pulse of Innovation • Future of Technology
                </p>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-5 text-center">
                <div>
                  <p className="text-lg font-extrabold text-[#164a75]">3+</p>
                  <p className="text-[11px] font-medium text-slate-500">AI Platforms</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#48a583]">7</p>
                  <p className="text-[11px] font-medium text-slate-500">Departments</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold text-[#d9786c]">24/7</p>
                  <p className="text-[11px] font-medium text-slate-500">R&amp;D Focus</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Flagship Projects */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">
              Flagship Innovations
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
              What We Are Building
            </h2>
          </div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#164a75] hover:underline"
          >
            View all projects <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {projects.slice(0, 3).map((project) => (
            <div
              key={project.id}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#48a583]/50 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200">
                    {PROJECT_ICONS[project.slug] ?? <Cpu className="h-6 w-6 text-[#164a75]" />}
                  </div>
                  <span className="rounded-full bg-[#48a583]/10 px-3 py-1 text-xs font-semibold text-[#164a75]">
                    {project.category}
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-slate-900">{project.title}</h3>
                {project.tagline && (
                  <p className="mt-1 text-xs font-semibold text-[#d9786c]">{project.tagline}</p>
                )}
                <p className="mt-3 text-sm leading-relaxed text-slate-600 line-clamp-4">
                  {project.description}
                </p>
              </div>
              <div className="mt-6 border-t border-slate-100 pt-4">
                <Link
                  to="/projects"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#164a75] group-hover:text-[#48a583]"
                >
                  Learn more <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Latest Posts (if any in Firestore) */}
      {posts.length > 0 && (
        <section className="border-t border-slate-100 bg-slate-50/70 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-[#164a75] uppercase">
              <Newspaper className="h-4 w-4 text-[#d9786c]" />
              Company Updates
            </div>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900">Latest from BioPulse</h2>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  {post.cover_url && (
                    <img
                      src={post.cover_url}
                      alt={post.title}
                      className="h-44 w-full object-cover"
                    />
                  )}
                  <div className="p-5">
                    <p className="text-xs font-medium text-slate-400">
                      {new Date(post.created_at).toLocaleDateString()}
                    </p>
                    <h3 className="mt-1.5 text-lg font-bold text-slate-900">{post.title}</h3>
                    <p className="mt-2 text-sm text-slate-600 line-clamp-3">
                      {post.summary || post.content}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Join CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="bp-gradient relative overflow-hidden rounded-3xl px-6 py-12 text-white shadow-lg sm:px-12">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-extrabold sm:text-3xl">
              Ready to build the future with BioPulse?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/90 sm:text-base">
              We welcome researchers, AI engineers, biomedical innovators, and designers. Submit
              your application—once reviewed and approved by our leadership, you’ll receive an
              official BioPulse Member ID.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/join"
                className="inline-flex items-center gap-2 rounded-xl bg-[#d9786c] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#c8665a]"
              >
                Apply to Join <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/team"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-6 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                Meet the Team
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
