import React from 'react';
import { Link } from 'react-router-dom';
import { Cpu, HeartPulse, ShieldCheck, Users, ArrowRight } from 'lucide-react';

export const AboutPage: React.FC = () => {
  return (
    <div className="bg-white">
      {/* Header */}
      <section className="border-b border-slate-100 bg-slate-50/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">About Us</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Where Biology Meets <span className="bp-gradient-text">Intelligent Systems</span>
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
            BioPulse is a deep-tech and biomedical AI company driven by a singular mission:
            translating cutting-edge artificial intelligence into dependable, human-centered tools
            for diagnostics, neural communication, and adaptive rehabilitation.
          </p>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#164a75]/10 text-[#164a75]">
              <HeartPulse className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-2xl font-bold text-slate-900">Our Mission</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              To engineer accessible, high-precision AI systems—including RED LENS AI, NEUROVOICE
              AI, and REHAVIOX—that empower clinicians, researchers, and everyday users with
              real-time intelligence and measurable human impact.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#48a583]/15 text-[#48a583]">
              <Cpu className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-2xl font-bold text-slate-900">Our Vision</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              To set the global benchmark for ethical, resilient bio-intelligent technology—living
              our tagline, <em>Pulse of Innovation, Future of Technology</em>, in every model,
              sensor, and platform we ship.
            </p>
          </div>
        </div>

        {/* Pillars */}
        <div className="mt-16 grid gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6">
            <ShieldCheck className="h-6 w-6 text-[#164a75]" />
            <h3 className="mt-4 text-lg font-bold text-slate-900">Privacy &amp; Rigor</h3>
            <p className="mt-2 text-sm text-slate-600">
              Every system is architected with strict data governance, role-based access, and
              verifiable clinical-grade reliability.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6">
            <Users className="h-6 w-6 text-[#48a583]" />
            <h3 className="mt-4 text-lg font-bold text-slate-900">Multidisciplinary Teams</h3>
            <p className="mt-2 text-sm text-slate-600">
              AI researchers, biomedical engineers, and product designers collaborate across 7
              specialized departments.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6">
            <HeartPulse className="h-6 w-6 text-[#d9786c]" />
            <h3 className="mt-4 text-lg font-bold text-slate-900">Human-First Impact</h3>
            <p className="mt-2 text-sm text-slate-600">
              Technology only matters when it improves real lives—faster screening, clearer voices,
              and stronger recovery.
            </p>
          </div>
        </div>

        <div className="mt-12 text-center">
          <Link
            to="/join"
            className="bp-gradient inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
          >
            Become a BioPulse Member <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
};
