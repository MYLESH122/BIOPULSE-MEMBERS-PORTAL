import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, BadgeCheck, UserPlus } from 'lucide-react';
import { isSupabaseConfigured, mapUserRowToMember, supabase } from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import type { Member } from '../types/database';

export const TeamPage: React.FC = () => {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState('All');

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setMembers(demoStore.getMembers().filter((m) => m.is_active));
      setLoading(false);
      return;
    }

    const client = supabase;
    const loadTeam = () => {
      client
        .from('profiles')
        .select('*')
        .eq('is_active', true)
        .eq('approval_status', 'approved')
        .order('employee_id', { ascending: true })
        .then(({ data }) => {
          setMembers((data || []).map((r) => mapUserRowToMember(r as Record<string, unknown>)));
          setLoading(false);
        });
    };

    loadTeam();
    const channel = client
      .channel('team-profiles-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, loadTeam)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const departments = ['All', ...Array.from(new Set(members.map((m) => m.department)))];
  const filtered =
    deptFilter === 'All' ? members : members.filter((m) => m.department === deptFilter);

  return (
    <div className="bg-white py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">
              Verified Directory
            </p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">
              Our Team
            </h1>
            <p className="mt-3 max-w-2xl text-base text-slate-600">
              Meet the verified engineers, researchers, and leaders powering BioPulse. Only
              admin-approved members appear in our official directory.
            </p>
          </div>
          <Link
            to="/join"
            className="inline-flex items-center gap-2 self-start rounded-xl bg-[#d9786c] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c8665a]"
          >
            <UserPlus className="h-4 w-4" />
            Join With Us
          </Link>
        </div>

        {/* Department Filter */}
        {departments.length > 1 && (
          <div className="mt-8 flex flex-wrap gap-2">
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => setDeptFilter(dept)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  deptFilter === dept
                    ? 'bg-[#164a75] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {dept}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 animate-pulse rounded-3xl bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-12 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-lg font-bold text-slate-800">No verified members yet</h3>
            <p className="mt-2 text-sm text-slate-500">
              Approved members will appear here automatically once accepted by BioPulse leadership.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((member) => {
              const initials = member.name
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? '')
                .join('');

              return (
                <div
                  key={member.id}
                  className="flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
                >
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#164a75] to-[#48a583] p-0.5">
                      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[14px] bg-white">
                        {member.photo_url ? (
                          <img
                            src={member.photo_url}
                            alt={member.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-lg font-extrabold bp-gradient-text">
                            {initials}
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{member.name}</h3>
                      <p className="text-sm font-semibold text-[#d9786c]">{member.designation}</p>
                      <span className="mt-1 inline-block rounded-full bg-[#164a75]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#164a75]">
                        {member.department}
                      </span>
                    </div>
                  </div>

                  {member.bio && (
                    <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600 line-clamp-3">
                      {member.bio}
                    </p>
                  )}

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#48a583]">
                      <BadgeCheck className="h-4 w-4" />
                      Verified Member
                    </span>
                    <span className="font-mono font-bold text-slate-500">
                      {member.member_code}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
