import React, { createContext, useContext, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  mapUserRowToMember,
  supabase,
} from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import type { AdminRole, AdminUser, Member } from '../types/database';

interface AuthContextValue {
  user: User | null;
  adminProfile: AdminUser | null;
  memberProfile: Member | null;
  loading: boolean;
  isDemoMode: boolean;
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInDemo: (role: AdminRole, email?: string) => void;
  requestPasswordReset: (
    identifier: string,
    newLocalPassword?: string
  ) => Promise<{ error: string | null; message: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  clearPasswordRecovery: () => void;
  signOut: () => Promise<void>;
}

const DEMO_PASSWORDS_KEY = 'biopulse_demo_admin_passwords';

const DEMO_ROLE_MAP: Record<string, { role: AdminRole; email: string }> = {
  chairman: { role: 'Founder and Chairman', email: 'founder@biopulse.tech' },
  founder: { role: 'Founder and Chairman', email: 'founder@biopulse.tech' },
  'founder@biopulse.tech': { role: 'Founder and Chairman', email: 'founder@biopulse.tech' },
  vice_chairman: { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  cofounder: { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  'co-founder': { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  vicechairman: { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  'vice-chairman': { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  'cofounder@biopulse.tech': { role: 'Founder and Vice Chairman', email: 'cofounder@biopulse.tech' },
  ceo: { role: 'CEO', email: 'biopulseceo@gmail.com' },
  'ceo@biopulse.tech': { role: 'CEO', email: 'biopulseceo@gmail.com' },
  'biopulseceo@gmail.com': { role: 'CEO', email: 'biopulseceo@gmail.com' },
};

function getDemoPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DEMO_PASSWORDS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function setDemoPassword(email: string, password: string): void {
  const current = getDemoPasswords();
  current[email] = password;
  localStorage.setItem(DEMO_PASSWORDS_KEY, JSON.stringify(current));
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [memberProfile, setMemberProfile] = useState<Member | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const resolveSupabaseProfiles = async (supaUser: User) => {
    if (!supabase) return { admin: null, member: null, status: null as string | null };

    const { data: byId, error: byIdErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', supaUser.id)
      .maybeSingle();
    if (byIdErr) throw byIdErr;

    let userData = byId as Record<string, unknown> | null;
    if (!userData && supaUser.email) {
      const { data: byEmail, error: byEmailErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('email', supaUser.email)
        .limit(1)
        .maybeSingle();
      if (byEmailErr) throw byEmailErr;
      userData = (byEmail as Record<string, unknown> | null) || null;
    }

    const rawStatus = userData?.approval_status
      ? String(userData.approval_status).toLowerCase()
      : userData?.status
        ? String(userData.status).toLowerCase()
        : null;
    const isApprovedFlag =
      userData?.approved === true || rawStatus === 'approved' || rawStatus === 'accepted';
    const status = isApprovedFlag ? 'approved' : rawStatus;
    const dbRole = userData?.role ? String(userData.role) : '';

    let admin: AdminUser | null = null;
    if (
      userData &&
      isApprovedFlag &&
      userData.is_active !== false &&
      ['chairman', 'vice_chairman', 'ceo'].includes(dbRole)
    ) {
      const displayRole: AdminRole =
        dbRole === 'chairman'
          ? 'Founder and Chairman'
          : dbRole === 'vice_chairman'
            ? 'Founder and Vice Chairman'
            : 'CEO';
      admin = {
        id: supaUser.id,
        email: supaUser.email || String(userData.email || ''),
        full_name: String(userData.full_name || displayRole),
        role: displayRole,
        created_at: String(userData.created_at || new Date().toISOString()),
      };
    }

    let member: Member | null = null;
    if (!admin && userData && isApprovedFlag && userData.is_active !== false) {
      member = mapUserRowToMember(userData);
    }

    return { admin, member, status };
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAdminProfile(demoStore.getAdmin());
      setMemberProfile(demoStore.getMemberSession());
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      if (sessionUser) {
        try {
          const { admin, member } = await resolveSupabaseProfiles(sessionUser);
          if (mounted) {
            setAdminProfile(admin);
            setMemberProfile(member);
          }
        } catch (err) {
          console.error('Failed to resolve Supabase profile:', err);
        }
      }
      if (mounted) setLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      const supaUser = session?.user ?? null;
      setUser(supaUser);
      if (supaUser) {
        try {
          const { admin, member } = await resolveSupabaseProfiles(supaUser);
          setAdminProfile(admin);
          setMemberProfile(member);
        } catch (err) {
          console.error('Failed to resolve Supabase profile:', err);
          setAdminProfile(null);
          setMemberProfile(null);
        }
      } else {
        setAdminProfile(null);
        setMemberProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Realtime sync of the signed-in user's profile so admin edits to ID card / profile show immediately
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return;
    const client = supabase;
    const channel = client
      .channel(`my-profile-realtime-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        async () => {
          try {
            const { admin, member } = await resolveSupabaseProfiles(user);
            setAdminProfile(admin);
            setMemberProfile(member);
          } catch (err) {
            console.error('Failed to refresh live profile:', err);
          }
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [user]);

  const signIn = async (identifier: string, password: string): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured || !supabase) {
      const normalized = identifier.trim().toLowerCase();
      const matched = DEMO_ROLE_MAP[normalized];
      const expectedPassword = matched
        ? getDemoPasswords()[matched.email] ??
          (matched.email === 'biopulseceo@gmail.com' ? 'biopulse003' : 'biopulse@admin')
        : 'biopulse@admin';

      if (matched && password === expectedPassword) {
        const profile = demoStore.setAdmin(matched.role, matched.email);
        setAdminProfile(profile);
        setMemberProfile(null);
        return { error: null };
      }

      const memberAuth = demoStore.authenticateMember(identifier, password);
      if (memberAuth.status === 'ok') {
        if (memberAuth.isAdminRole) {
          const profile = demoStore.setAdmin(memberAuth.isAdminRole, identifier.trim());
          setAdminProfile(profile);
          setMemberProfile(null);
        } else {
          demoStore.setMemberSession(memberAuth.member);
          setMemberProfile(memberAuth.member);
          setAdminProfile(null);
        }
        return { error: null };
      }
      if (memberAuth.status === 'pending') {
        return { error: 'Your join request is still pending admin approval.' };
      }
      if (memberAuth.status === 'rejected') {
        return { error: 'Your join request was rejected.' };
      }

      return { error: 'Invalid username/email or password.' };
    }

    try {
      const normalized = identifier.trim().toLowerCase();
      const loginEmail = DEMO_ROLE_MAP[normalized]?.email || identifier.trim();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });
      if (error) throw error;
      if (!data.user) return { error: 'Sign in failed.' };

      const { admin, member, status } = await resolveSupabaseProfiles(data.user);

      if (!admin && !member) {
        await supabase.auth.signOut();
        if (status === 'rejected') {
          return { error: 'Access denied: Your application was rejected.' };
        }
        return {
          error:
            'Pending Chairman / Vice-Chairman / CEO approval. You can sign in once approved.',
        };
      }

      setAdminProfile(admin);
      setMemberProfile(member);
      return { error: null };
    } catch (err) {
      return { error: formatSupabaseError(err, 'Sign in failed.') };
    }
  };

  const requestPasswordReset = async (
    identifier: string,
    newLocalPassword?: string
  ): Promise<{ error: string | null; message: string | null }> => {
    if (!isSupabaseConfigured || !supabase) {
      const normalized = identifier.trim().toLowerCase();
      const matched = DEMO_ROLE_MAP[normalized];
      if (!newLocalPassword || newLocalPassword.length < 6) {
        return {
          error: 'Please enter a new password (at least 6 characters).',
          message: null,
        };
      }
      if (matched) {
        setDemoPassword(matched.email, newLocalPassword);
        return {
          error: null,
          message: `Password updated for ${matched.role} (${matched.email}). You can now sign in.`,
        };
      }
      const updated = demoStore.updateMemberPassword(identifier, newLocalPassword);
      if (updated) {
        return {
          error: null,
          message: `Password updated for ${identifier.trim().toLowerCase()}. You can now sign in.`,
        };
      }
      return { error: 'No approved account found for that username/email.', message: null };
    }

    try {
      const normalized = identifier.trim().toLowerCase();
      const resetEmail = DEMO_ROLE_MAP[normalized]?.email || identifier.trim();
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail);
      if (error) throw error;
      return {
        error: null,
        message: `Password reset email sent to ${resetEmail}. Check your inbox.`,
      };
    } catch (err) {
      return {
        error: formatSupabaseError(err, 'Failed to send reset email.'),
        message: null,
      };
    }
  };

  const updatePassword = async (newPassword: string): Promise<{ error: string | null }> => {
    if (!supabase) {
      setIsPasswordRecovery(false);
      return { error: null };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setIsPasswordRecovery(false);
      return { error: null };
    } catch (err) {
      return { error: formatSupabaseError(err, 'Failed to update password.') };
    }
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  const signInDemo = (role: AdminRole, email?: string) => {
    const profile = demoStore.setAdmin(role, email);
    setAdminProfile(profile);
  };

  const signOut = async () => {
    if (!isSupabaseConfigured || !supabase) {
      demoStore.clearAdmin();
      demoStore.clearMemberSession();
      setAdminProfile(null);
      setMemberProfile(null);
      return;
    }
    await supabase.auth.signOut();
    setAdminProfile(null);
    setMemberProfile(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        adminProfile,
        memberProfile,
        loading,
        isDemoMode: !isSupabaseConfigured,
        isPasswordRecovery,
        signIn,
        signInDemo,
        requestPasswordReset,
        updatePassword,
        clearPasswordRecovery,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
