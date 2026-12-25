import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase-config';
import { mapUserDocToMember } from '../lib/firebaseService';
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

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [memberProfile, setMemberProfile] = useState<Member | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const resolveFirebaseProfiles = async (fbUser: User) => {
    if (!db) return { admin: null, member: null, status: null as string | null };

    // Verify admin privileges strictly from Firebase Auth Custom Claims
    const tokenResult = await fbUser.getIdTokenResult(true);
    const isAdminClaim = tokenResult.claims?.isAdmin === true;
    const claimRole = tokenResult.claims?.role as AdminRole | undefined;

    const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
    const userData = userSnap.exists() ? (userSnap.data() as Record<string, unknown>) : null;
    const status = userData?.status ? String(userData.status) : null;

    let admin: AdminUser | null = null;
    if (isAdminClaim && claimRole && ['Founder', 'Co-Founder', 'CEO'].includes(claimRole)) {
      admin = {
        id: fbUser.uid,
        email: fbUser.email || String(userData?.email || ''),
        full_name: String(userData?.full_name || fbUser.displayName || claimRole),
        role: claimRole,
        created_at: new Date().toISOString(),
      };
    }

    let member: Member | null = null;
    if (!admin && userData && status === 'approved' && userData.is_active !== false) {
      member = mapUserDocToMember(fbUser.uid, userData);
    }

    return { admin, member, status };
  };

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAdminProfile(demoStore.getAdmin());
      setMemberProfile(demoStore.getMemberSession());
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          const { admin, member } = await resolveFirebaseProfiles(fbUser);
          setAdminProfile(admin);
          setMemberProfile(member);
        } catch {
          setAdminProfile(null);
          setMemberProfile(null);
        }
      } else {
        setAdminProfile(null);
        setMemberProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signIn = async (identifier: string, password: string): Promise<{ error: string | null }> => {
    if (!isFirebaseConfigured || !auth) {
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
      const cred = await signInWithEmailAndPassword(auth, identifier.trim(), password);
      const { admin, member, status } = await resolveFirebaseProfiles(cred.user);

      if (!admin && !member) {
        await firebaseSignOut(auth);
        if (status === 'rejected') {
          return { error: 'Access denied: Your application was rejected.' };
        }
        return {
          error:
            'Your application is still pending administrator approval. You can sign in once approved.',
        };
      }

      setAdminProfile(admin);
      setMemberProfile(member);
      return { error: null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      return { error: msg };
    }
  };

  const requestPasswordReset = async (
    identifier: string,
    newLocalPassword?: string
  ): Promise<{ error: string | null; message: string | null }> => {
    if (!isFirebaseConfigured || !auth) {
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
      return { error: 'No approved account found for that username/email.', message: null };
    }

    try {
      await sendPasswordResetEmail(auth, identifier.trim());
      return {
        error: null,
        message: 'Password reset email sent via Firebase Auth. Check your inbox.',
      };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Failed to send reset email.',
        message: null,
      };
    }
  };

  const updatePassword = async (_newPassword: string): Promise<{ error: string | null }> => {
    setIsPasswordRecovery(false);
    return { error: null };
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  const signInDemo = (role: AdminRole, email?: string) => {
    const profile = demoStore.setAdmin(role, email);
    setAdminProfile(profile);
  };

  const signOut = async () => {
    if (!isFirebaseConfigured || !auth) {
      demoStore.clearAdmin();
      demoStore.clearMemberSession();
      setAdminProfile(null);
      setMemberProfile(null);
      return;
    }
    await firebaseSignOut(auth);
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
        isDemoMode: !isFirebaseConfigured,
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
