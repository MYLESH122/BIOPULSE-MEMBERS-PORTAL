import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { demoStore } from '../lib/localDemoStore';
import type { AdminRole, AdminUser, Member } from '../types/database';

interface AuthContextValue {
  session: Session | null;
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

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEMO_PASSWORDS_KEY = 'biopulse_demo_admin_passwords';

const DEMO_ROLE_MAP: Record<string, { role: AdminRole; email: string }> = {
  founder: { role: 'Founder', email: 'founder@biopulse.tech' },
  'founder@biopulse.tech': { role: 'Founder', email: 'founder@biopulse.tech' },
  cofounder: { role: 'Co-Founder', email: 'cofounder@biopulse.tech' },
  'co-founder': { role: 'Co-Founder', email: 'cofounder@biopulse.tech' },
  'cofounder@biopulse.tech': { role: 'Co-Founder', email: 'cofounder@biopulse.tech' },
  ceo: { role: 'CEO', email: 'ceo@biopulse.tech' },
  'ceo@biopulse.tech': { role: 'CEO', email: 'ceo@biopulse.tech' },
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [memberProfile, setMemberProfile] = useState<Member | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const fetchAdminProfile = async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('admin_users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return data as AdminUser;
  };

  const fetchMemberProfile = async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    return data as Member;
  };

  useEffect(() => {
    if (!supabase) {
      setAdminProfile(demoStore.getAdmin());
      setMemberProfile(demoStore.getMemberSession());
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        const [admin, member] = await Promise.all([
          fetchAdminProfile(data.session.user.id),
          fetchMemberProfile(data.session.user.id),
        ]);
        if (mounted) {
          setAdminProfile(admin);
          setMemberProfile(member);
        }
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      setSession(newSession);
      if (newSession?.user) {
        const [admin, member] = await Promise.all([
          fetchAdminProfile(newSession.user.id),
          fetchMemberProfile(newSession.user.id),
        ]);
        if (mounted) {
          setAdminProfile(admin);
          setMemberProfile(member);
        }
      } else {
        setAdminProfile(null);
        setMemberProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (identifier: string, password: string): Promise<{ error: string | null }> => {
    if (!supabase) {
      const normalized = identifier.trim().toLowerCase();
      const matched = DEMO_ROLE_MAP[normalized];
      const expectedPassword = matched
        ? getDemoPasswords()[matched.email] ?? 'biopulse@admin'
        : 'biopulse@admin';

      if (matched && password === expectedPassword) {
        const profile = demoStore.setAdmin(matched.role, matched.email);
        setAdminProfile(profile);
        setMemberProfile(null);
        return { error: null };
      }

      // Check accepted Join applicants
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
        return { error: 'Your join request was not approved.' };
      }

      return {
        error: 'Invalid username/email or password.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: identifier.trim(),
      password,
    });

    if (error) {
      return { error: error.message };
    }

    if (!data.user) {
      return { error: 'Authentication failed.' };
    }

    const [admin, member] = await Promise.all([
      fetchAdminProfile(data.user.id),
      fetchMemberProfile(data.user.id),
    ]);

    if (!admin && !member) {
      await supabase.auth.signOut();
      return {
        error: 'Your application is still pending admin approval or your account is not active.',
      };
    }

    setAdminProfile(admin);
    setMemberProfile(member);
    return { error: null };
  };

  const requestPasswordReset = async (
    identifier: string,
    newLocalPassword?: string
  ): Promise<{ error: string | null; message: string | null }> => {
    if (!supabase) {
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
          message: `Password updated for ${matched.role} (${matched.email}). You can sign in now.`,
        };
      }
      const updatedMember = demoStore.updateMemberPassword(identifier, newLocalPassword);
      if (updatedMember) {
        return {
          error: null,
          message: `Password updated for ${identifier.trim()}. You can sign in now.`,
        };
      }
      return {
        error: 'No approved account found for that username/email.',
        message: null,
      };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(identifier.trim(), {
      redirectTo: `${window.location.origin}/admin/login`,
    });

    if (error) {
      return { error: error.message, message: null };
    }

    return {
      error: null,
      message: 'Password reset email sent. Check your inbox and click the recovery link.',
    };
  };

  const updatePassword = async (newPassword: string): Promise<{ error: string | null }> => {
    if (!supabase) return { error: null };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    setIsPasswordRecovery(false);
    return { error: null };
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  const signInDemo = (role: AdminRole, email?: string) => {
    const profile = demoStore.setAdmin(role, email);
    setAdminProfile(profile);
  };

  const signOut = async () => {
    if (!supabase) {
      demoStore.clearAdmin();
      demoStore.clearMemberSession();
      setAdminProfile(null);
      setMemberProfile(null);
      return;
    }
    await supabase.auth.signOut();
    setAdminProfile(null);
    setMemberProfile(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        adminProfile,
        memberProfile,
        loading,
        isDemoMode: !supabase,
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
