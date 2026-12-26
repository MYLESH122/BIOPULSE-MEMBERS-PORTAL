import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  UserCheck,
  Users,
  FolderKanban,
  Image,
  Newspaper,
  FileText,
  PhoneCall,
  MessageCircle,
  IdCard,
  FileCode2,
  Bell,
  LayoutDashboard,
  BarChart3,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import { downloadFullSiteHtml } from '../lib/exportHtml';
import { JoinRequestsTab } from '../components/admin/JoinRequestsTab';
import { MembersTab } from '../components/admin/MembersTab';
import { ProjectsTab } from '../components/admin/ProjectsTab';
import { GalleryTab } from '../components/admin/GalleryTab';
import { PostsTab } from '../components/admin/PostsTab';
import { DocumentsTab } from '../components/admin/DocumentsTab';
import { ContactTab } from '../components/admin/ContactTab';
import { CustomerRequestsTab } from '../components/admin/CustomerRequestsTab';
import { NotificationsAndLogsTab } from '../components/admin/NotificationsAndLogsTab';
import { IdCardPreview } from '../components/IdCardPreview';
import { MembersChat } from '../components/chat/MembersChat';
import { FloatingChatWidget } from '../components/chat/FloatingChatWidget';
import type { NotificationItem, Project } from '../types/database';

type TabKey =
  | 'requests'
  | 'customer_requests'
  | 'members'
  | 'chat'
  | 'projects'
  | 'gallery'
  | 'posts'
  | 'documents'
  | 'notifications'
  | 'contact';

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: 'requests', label: 'Join Requests', icon: <UserCheck className="h-4 w-4" /> },
  { key: 'customer_requests', label: 'Customer Requests', icon: <ShieldCheck className="h-4 w-4" /> },
  { key: 'members', label: 'Members & IDs', icon: <Users className="h-4 w-4" /> },
  { key: 'chat', label: 'Live Chat', icon: <MessageCircle className="h-4 w-4" /> },
  { key: 'projects', label: 'Projects', icon: <FolderKanban className="h-4 w-4" /> },
  { key: 'gallery', label: 'Gallery', icon: <Image className="h-4 w-4" /> },
  { key: 'posts', label: 'Posts', icon: <Newspaper className="h-4 w-4" /> },
  { key: 'documents', label: 'Documents', icon: <FileText className="h-4 w-4" /> },
  { key: 'notifications', label: 'Notifications & Logs', icon: <Bell className="h-4 w-4" /> },
  { key: 'contact', label: 'Contact & Inbox', icon: <PhoneCall className="h-4 w-4" /> },
];

export const AdminDashboardPage: React.FC = () => {
  const { adminProfile, memberProfile, loading, isDemoMode, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('requests');
  const [memberTab, setMemberTab] = useState<
    'overview' | 'projects' | 'gallery' | 'posts' | 'chat' | 'card'
  >('overview');

  const [stats, setStats] = useState({
    totalMembers: 0,
    approvedMembers: 0,
    pendingApps: 0,
    rejectedApps: 0,
    totalProjects: 0,
    activeProjects: 0,
    completedProjects: 0,
    totalDocs: 0,
  });

  const [memberNotifications, setMemberNotifications] = useState<NotificationItem[]>([]);
  const [memberProjects, setMemberProjects] = useState<Project[]>([]);

  // Live Real-time Analytics via Supabase (or local store)
  useEffect(() => {
    if (!adminProfile) return;

    if (!isSupabaseConfigured || !supabase) {
      const members = demoStore.getMembers();
      const reqs = demoStore.getRequests();
      const projs = demoStore.getProjects();
      setStats({
        totalMembers: members.length + reqs.filter((r) => r.status === 'pending').length,
        approvedMembers: members.filter((m) => m.is_active).length,
        pendingApps: reqs.filter((r) => r.status === 'pending').length,
        rejectedApps: reqs.filter((r) => r.status === 'rejected').length,
        totalProjects: projs.length,
        activeProjects: projs.filter((p) => p.status.toLowerCase() === 'active').length,
        completedProjects: projs.filter((p) => p.status.toLowerCase() === 'completed').length,
        totalDocs: demoStore.getDocuments().length,
      });
      return;
    }

    const client = supabase;
    const loadStats = async () => {
      const [uRes, rRes, pRes, dRes] = await Promise.all([
        client.from('profiles').select('approval_status, is_active'),
        client.from('join_requests').select('status'),
        client.from('projects').select('status'),
        client.from('documents').select('id', { count: 'exact', head: true }),
      ]);
      const users = uRes.data || [];
      const reqs = rRes.data || [];
      const projs = pRes.data || [];
      setStats({
        totalMembers: users.length,
        approvedMembers: users.filter(
          (u) => u.approval_status === 'approved' && u.is_active !== false
        ).length,
        pendingApps: reqs.filter((r) => r.status === 'pending').length,
        rejectedApps: reqs.filter((r) => r.status === 'rejected').length,
        totalProjects: projs.length,
        activeProjects: projs.filter((p) => String(p.status || '').toLowerCase() === 'active').length,
        completedProjects: projs.filter((p) => String(p.status || '').toLowerCase() === 'completed').length,
        totalDocs: dRes.count || 0,
      });
    };

    loadStats();
    const channel = client
      .channel('admin-stats-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, loadStats)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests' }, loadStats)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, loadStats)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'documents' }, loadStats)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [adminProfile, activeTab]);

  useEffect(() => {
    if (!memberProfile || adminProfile) return;

    if (!isSupabaseConfigured || !supabase) {
      setMemberNotifications(demoStore.getNotifications());
      setMemberProjects(demoStore.getProjects());
      return;
    }

    const client = supabase;
    const loadMemberData = async () => {
      const [nRes, pRes] = await Promise.all([
        client.from('notifications').select('*').order('created_at', { ascending: false }).limit(10),
        client.from('projects').select('*').order('created_at', { ascending: false }),
      ]);
      if (nRes.data) setMemberNotifications(nRes.data as NotificationItem[]);
      if (pRes.data) setMemberProjects(pRes.data as Project[]);
    };

    loadMemberData();
    const channel = client
      .channel('member-dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, loadMemberData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, loadMemberData)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [memberProfile, adminProfile]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Verifying portal session...
      </div>
    );
  }

  if (!adminProfile && !memberProfile) {
    return <Navigate to="/admin/login" replace />;
  }

  // Approved Member Dashboard
  if (!adminProfile && memberProfile) {
    return (
      <div className="min-h-[80vh] bg-slate-50 py-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#48a583]/15 px-3 py-1 text-xs font-bold text-[#164a75]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#48a583]" />
                Verified BioPulse Member • {memberProfile.member_code}
              </div>
              <h1 className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                Welcome, {memberProfile.name}
              </h1>
              <p className="text-xs text-slate-500">
                {memberProfile.designation} • {memberProfile.department}
                {memberProfile.college_name ? ` • ${memberProfile.college_name}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 sm:self-auto"
            >
              <LogOut className="h-4 w-4 text-[#d9786c]" />
              Sign Out
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMemberTab('overview')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'overview'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              Dashboard &amp; Notifications
            </button>
            <button
              type="button"
              onClick={() => setMemberTab('projects')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'projects'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FolderKanban className="h-4 w-4" />
              Projects
            </button>
            <button
              type="button"
              onClick={() => setMemberTab('gallery')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'gallery'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Image className="h-4 w-4" />
              Gallery
            </button>
            <button
              type="button"
              onClick={() => setMemberTab('posts')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'posts'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Newspaper className="h-4 w-4" />
              Posts
            </button>
            <button
              type="button"
              onClick={() => setMemberTab('chat')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'chat'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              Live Member Chat
            </button>
            <button
              type="button"
              onClick={() => setMemberTab('card')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                memberTab === 'card'
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <IdCard className="h-4 w-4" />
              My ID Card
            </button>
          </div>

          {memberTab === 'overview' && (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
                <h2 className="text-base font-extrabold text-[#0F172A]">Member Profile</h2>
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-800">Member ID:</strong>{' '}
                    <span className="font-mono font-bold text-[#164a75]">
                      {memberProfile.member_code}
                    </span>
                  </p>
                  <p>
                    <strong className="text-slate-800">Designation:</strong>{' '}
                    {memberProfile.designation}
                  </p>
                  <p>
                    <strong className="text-slate-800">Department:</strong>{' '}
                    {memberProfile.department}
                  </p>
                  {memberProfile.college_name && (
                    <p>
                      <strong className="text-slate-800">College:</strong>{' '}
                      {memberProfile.college_name}
                    </p>
                  )}
                  {memberProfile.year_of_study && (
                    <p>
                      <strong className="text-slate-800">Year of Study:</strong>{' '}
                      {memberProfile.year_of_study}
                    </p>
                  )}
                  {memberProfile.qualification && (
                    <p>
                      <strong className="text-slate-800">Qualification:</strong>{' '}
                      {memberProfile.qualification}
                    </p>
                  )}
                  {memberProfile.skills && (
                    <p>
                      <strong className="text-slate-800">Skills:</strong> {memberProfile.skills}
                    </p>
                  )}
                  {memberProfile.interests && (
                    <p>
                      <strong className="text-slate-800">Interests:</strong>{' '}
                      {memberProfile.interests}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A]">
                  <Bell className="h-4 w-4 text-[#0D9488]" />
                  Notifications ({memberNotifications.length})
                </h2>
                {memberNotifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No announcements yet.</p>
                ) : (
                  <div className="max-h-48 space-y-2 overflow-y-auto">
                    {memberNotifications.map((n) => (
                      <div key={n.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                        <p className="font-bold text-slate-900">{n.title}</p>
                        <p className="mt-0.5 text-slate-600">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="md:col-span-2 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-3 text-base font-extrabold text-[#0F172A]">
                  Active BioPulse Projects ({memberProjects.length})
                </h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  {memberProjects.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-slate-200 p-4">
                      <span className="text-[10px] font-bold text-[#0D9488] uppercase">
                        {p.category}
                      </span>
                      <h3 className="mt-1 text-sm font-extrabold text-slate-900">{p.title}</h3>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {memberTab === 'projects' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <ProjectsTab />
            </div>
          )}

          {memberTab === 'gallery' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <GalleryTab />
            </div>
          )}

          {memberTab === 'posts' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <PostsTab />
            </div>
          )}

          {memberTab === 'chat' && <MembersChat />}

          {memberTab === 'card' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-center text-lg font-extrabold text-slate-900">
                Your Official BioPulse ID Card (Front &amp; Back)
              </h2>
              <IdCardPreview member={memberProfile} />
            </div>
          )}
        </div>
        <FloatingChatWidget />
      </div>
    );
  }

  if (!adminProfile) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleDownloadPortalHtml = async () => {
    if (!adminProfile) return;
    await downloadFullSiteHtml();
  };

  const maxMetric = Math.max(
    stats.totalMembers,
    stats.pendingApps,
    stats.approvedMembers,
    stats.totalProjects,
    stats.totalDocs,
    1
  );

  return (
    <div className="min-h-[80vh] bg-slate-50 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Admin Header */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#48a583]/15 px-3 py-1 text-xs font-bold text-[#164a75]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#48a583]" />
                {adminProfile.role} • Full Equal Permissions
              </div>
              {isDemoMode ? (
                <span className="rounded-full bg-[#d9786c]/15 px-3 py-1 text-xs font-bold text-[#d9786c]">
                  Local Preview Mode (Add Supabase .env for Cloud Sync)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Live Cloud Sync (Supabase)
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-[#0F172A]">
              BioPulse Admin Console
            </h1>
            <p className="text-xs text-slate-500">
              Signed in as {adminProfile.full_name} ({adminProfile.email})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleDownloadPortalHtml}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <FileCode2 className="h-4 w-4 text-[#0D9488]" />
              Download Full Site HTML
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4 text-[#d9786c]" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Live Analytics Statistics & Chart */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-2">
            {[
              { label: 'Total Members', value: stats.totalMembers, color: 'text-[#164a75]' },
              { label: 'Approved', value: stats.approvedMembers, color: 'text-[#0D9488]' },
              { label: 'Pending', value: stats.pendingApps, color: 'text-amber-600' },
              { label: 'Rejected', value: stats.rejectedApps, color: 'text-red-600' },
              { label: 'Total Projects', value: stats.totalProjects, color: 'text-[#164a75]' },
              { label: 'Active Projects', value: stats.activeProjects, color: 'text-[#48a583]' },
              { label: 'Completed', value: stats.completedProjects, color: 'text-slate-700' },
              { label: 'Documents', value: stats.totalDocs, color: 'text-[#d9786c]' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="text-[10px] font-bold text-slate-500 uppercase">{stat.label}</p>
                <p className={`mt-1 text-2xl font-extrabold ${stat.color}`}>{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-slate-800 uppercase">
              <BarChart3 className="h-4 w-4 text-[#0D9488]" />
              Live Analytics Overview
            </div>
            <div className="space-y-2.5 text-[11px]">
              {[
                { label: 'Approved Members', value: stats.approvedMembers, bar: 'bg-[#0D9488]' },
                { label: 'Pending Apps', value: stats.pendingApps, bar: 'bg-amber-500' },
                { label: 'Active Projects', value: stats.activeProjects, bar: 'bg-[#164a75]' },
                { label: 'Documents', value: stats.totalDocs, bar: 'bg-[#d9786c]' },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between font-semibold text-slate-600">
                    <span>{row.label}</span>
                    <span>{row.value}</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.bar}`}
                      style={{ width: `${Math.min(100, Math.round((row.value / maxMetric) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                activeTab === tab.key
                  ? 'bp-gradient text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Active Panel */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          {activeTab === 'requests' && <JoinRequestsTab />}
          {activeTab === 'customer_requests' && <CustomerRequestsTab />}
          {activeTab === 'members' && <MembersTab />}
          {activeTab === 'chat' && <MembersChat />}
          {activeTab === 'projects' && <ProjectsTab />}
          {activeTab === 'gallery' && <GalleryTab />}
          {activeTab === 'posts' && <PostsTab />}
          {activeTab === 'documents' && <DocumentsTab />}
          {activeTab === 'notifications' && <NotificationsAndLogsTab />}
          {activeTab === 'contact' && <ContactTab />}
        </div>
      </div>
      <FloatingChatWidget />
    </div>
  );
};
