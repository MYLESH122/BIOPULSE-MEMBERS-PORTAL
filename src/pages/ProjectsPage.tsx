import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Eye, AudioWaveform, Activity } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import { DEFAULT_PROJECTS } from '../lib/defaultData';
import type { Project } from '../types/database';

const ICON_MAP: Record<string, React.ReactNode> = {
  'red-lens-ai': <Eye className="h-7 w-7 text-[#d9786c]" />,
  'neurovoice-ai': <AudioWaveform className="h-7 w-7 text-[#48a583]" />,
  rehaviox: <Activity className="h-7 w-7 text-[#164a75]" />,
};

export const ProjectsPage: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>(DEFAULT_PROJECTS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setProjects(demoStore.getProjects());
      return;
    }
    const client = supabase;
    const loadProjects = () => {
      client
        .from('projects')
        .select('*')
        .order('created_at', { ascending: true })
        .then(({ data }) => {
          if (data && data.length > 0) {
            setProjects(data as Project[]);
          }
        });
    };

    loadProjects();
    const channel = client
      .channel('public-projects-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, loadProjects)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const categories = ['All', ...Array.from(new Set(projects.map((p) => p.category)))];
  const filtered =
    selectedCategory === 'All'
      ? projects
      : projects.filter((p) => p.category === selectedCategory);

  return (
    <div className="bg-white py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">
            BioPulse R&amp;D Portfolio
          </p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">
            Our Projects
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Explore BioPulse’s core platforms—<strong>RED LENS AI</strong>,{' '}
            <strong>NEUROVOICE AI</strong>, and <strong>REHAVIOX</strong>—alongside our ongoing
            research initiatives.
          </p>
        </div>

        {/* Category Filter */}
        <div className="mt-8 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-[#164a75] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Project Cards */}
        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          {filtered.map((project) => (
            <article
              key={project.id}
              className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
            >
              {project.image_url ? (
                <img
                  src={project.image_url}
                  alt={project.title}
                  className="h-48 w-full object-cover"
                />
              ) : (
                <div className="bp-gradient flex h-36 items-center justify-between px-6 text-white">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">
                    {ICON_MAP[project.slug] ?? <Cpu className="h-7 w-7 text-[#164a75]" />}
                  </div>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
                    {project.status}
                  </span>
                </div>
              )}

              <div className="flex flex-1 flex-col p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wider text-[#48a583] uppercase">
                    {project.category}
                  </span>
                  {project.image_url && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {project.status}
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-2xl font-extrabold text-slate-900">{project.title}</h2>
                {project.tagline && (
                  <p className="mt-1 text-xs font-semibold text-[#d9786c]">{project.tagline}</p>
                )}

                <p className="mt-4 text-sm leading-relaxed text-slate-600">
                  {project.description}
                </p>

                {project.highlights && project.highlights.length > 0 && (
                  <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                    {project.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#48a583]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
