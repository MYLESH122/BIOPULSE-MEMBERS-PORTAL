import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEFAULT_CONTACT_INFO, demoStore } from '../lib/localDemoStore';
import { BIOPULSE_LOGO } from '../lib/logo';
import type { ContactInfo } from '../types/database';

export const Footer: React.FC = () => {
  const { adminProfile, memberProfile } = useAuth();
  const [contactInfo, setContactInfo] = useState<ContactInfo>(DEFAULT_CONTACT_INFO);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setContactInfo(demoStore.getContactInfo());
      return;
    }
    const client = supabase;
    const loadContact = () => {
      client
        .from('company_settings')
        .select('*')
        .eq('id', 'contact_info')
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setContactInfo({ ...DEFAULT_CONTACT_INFO, ...(data as Partial<ContactInfo>) });
          }
        });
    };

    loadContact();
    const channel = client
      .channel('footer-settings-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'company_settings' }, loadContact)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);
  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <img
                src={BIOPULSE_LOGO}
                alt="BioPulse"
                className="h-11 w-11 rounded-full object-cover ring-2 ring-[#164a75]/15"
              />
              <div>
                <h3 className="text-lg font-extrabold bp-gradient-text">BIOPULSE</h3>
                <p className="text-xs font-medium text-slate-500">
                  Pulse of Innovation, Future of Technology
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600">
              Pioneering human-centric artificial intelligence, neural speech biomarkers, and
              adaptive biomedical systems that bridge human potential with intelligent technology.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold tracking-wider text-slate-900 uppercase">Explore</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/about" className="hover:text-[#164a75]">
                  About BioPulse
                </Link>
              </li>
              <li>
                <Link to="/projects" className="hover:text-[#164a75]">
                  Our Projects
                </Link>
              </li>
              <li>
                <Link to="/team" className="hover:text-[#164a75]">
                  Team Directory
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-[#164a75]">
                  Gallery
                </Link>
              </li>
              <li>
                <Link to="/join" className="font-medium text-[#d9786c] hover:underline">
                  Join With Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-bold tracking-wider text-slate-900 uppercase">
              Flagship Systems
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#d9786c]" />
                RED LENS AI
              </li>
              <li className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#48a583]" />
                NEUROVOICE AI
              </li>
              <li className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#164a75]" />
                REHAVIOX
              </li>
              <li className="pt-2 flex items-center gap-1.5 text-slate-500">
                <Mail className="h-3.5 w-3.5" />
                {contactInfo.email}
              </li>
              <li className="flex items-center gap-1.5 text-slate-500">
                <MapPin className="h-3.5 w-3.5" />
                {contactInfo.location}
              </li>
              <li className="text-xs text-slate-500">
                Mobile: <span className="font-semibold text-slate-700">{contactInfo.phone}</span>
              </li>
              <li className="text-xs text-slate-500">
                Instagram:{' '}
                <a
                  href="https://instagram.com/bio__pulse"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#164a75] hover:underline"
                >
                  @bio__pulse
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} BioPulse. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span>Pulse of Innovation, Future of Technology</span>
            <Link
              to={adminProfile || memberProfile ? '/admin' : '/admin/login'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:border-[#164a75]/40 hover:text-[#164a75]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#48a583]" />
              {adminProfile ? 'Admin Dashboard' : memberProfile ? 'Member Portal' : 'Admin Portal'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
