import { DEFAULT_PROJECTS } from './defaultData';
import type {
  ActivityLogItem,
  AdminRole,
  AdminUser,
  ChatMessage,
  ContactInfo,
  ContactMessage,
  DocumentItem,
  GalleryPhoto,
  JoinRequest,
  Member,
  MemberContact,
  NotificationItem,
  Post,
  Project,
} from '../types/database';

export const DEFAULT_CONTACT_INFO: ContactInfo = {
  email: 'biopulse23112026@gmail.com',
  phone: '+91 8667051285',
  office_label: 'BioPulse Innovation Desk',
  location: 'Erode, Tamil Nadu',
};

const KEYS = {
  REQUESTS: 'biopulse_demo_requests',
  MEMBERS: 'biopulse_demo_members',
  CONTACTS: 'biopulse_demo_member_contacts',
  PROJECTS: 'biopulse_demo_projects',
  GALLERY: 'biopulse_demo_gallery',
  POSTS: 'biopulse_demo_posts',
  DOCUMENTS: 'biopulse_demo_documents',
  MESSAGES: 'biopulse_demo_contact_messages',
  CONTACT_INFO: 'biopulse_demo_contact_info',
  MEMBER_ACCOUNTS: 'biopulse_demo_member_accounts',
  MEMBER_SESSION: 'biopulse_demo_member_session',
  CHAT_MESSAGES: 'biopulse_demo_chat_messages',
  NOTIFICATIONS: 'biopulse_demo_notifications',
  ACTIVITY_LOGS: 'biopulse_demo_activity_logs',
  SEQ: 'biopulse_demo_member_seq',
  ADMIN: 'biopulse_demo_admin',
} as const;

interface DemoMemberAccount {
  email: string;
  password: string;
  memberId: string;
  designation: string;
}

interface DemoStoredRequest extends JoinRequest {
  _password?: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      if (!file.type.startsWith('image/')) {
        resolve(result);
        return;
      }
      // Compress/resize images in local preview mode to avoid localStorage quota limits
      const img = new Image();
      img.onload = () => {
        const maxDim = 600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function nextDemoMemberCode(): string {
  const current = readJson<number>(KEYS.SEQ, 0) + 1;
  writeJson(KEYS.SEQ, current);
  const yr = new Date().getUTCFullYear();
  return `BP-${yr}-${String(current).padStart(4, '0')}`;
}

export const demoStore = {
  // Admin Session
  getAdmin(): AdminUser | null {
    return readJson<AdminUser | null>(KEYS.ADMIN, null);
  },
  setAdmin(role: AdminRole, email?: string): AdminUser {
    const admin: AdminUser = {
      id: `demo-admin-${role.toLowerCase()}`,
      email: email?.trim() || `${role.toLowerCase().replace(/[^a-z]/g, '')}@biopulse.tech`,
      full_name: `BioPulse ${role}`,
      role,
      created_at: new Date().toISOString(),
    };
    writeJson(KEYS.ADMIN, admin);
    return admin;
  },
  clearAdmin(): void {
    localStorage.removeItem(KEYS.ADMIN);
  },

  // Join Requests
  getRequests(): JoinRequest[] {
    return readJson<DemoStoredRequest[]>(KEYS.REQUESTS, []);
  },
  addRequest(input: {
    name: string;
    email: string;
    phone: string;
    department: string;
    college_name?: string;
    year_of_study?: string;
    photo_path: string | null;
    introduction: string;
    password?: string;
  }): JoinRequest {
    const req: DemoStoredRequest = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      phone: input.phone,
      department: input.department,
      college_name: input.college_name,
      year_of_study: input.year_of_study,
      photo_path: input.photo_path,
      introduction: input.introduction,
      status: 'pending',
      designation: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
      _password: input.password,
    };
    const all = readJson<DemoStoredRequest[]>(KEYS.REQUESTS, []);
    writeJson(KEYS.REQUESTS, [req, ...all]);
    return req;
  },
  acceptRequest(requestId: string, designation: string): { member: Member; email: string } {
    const all = readJson<DemoStoredRequest[]>(KEYS.REQUESTS, []);
    const target = all.find((r) => r.id === requestId);
    if (!target) throw new Error('Join request not found.');
    if (target.status === 'accepted') throw new Error('Already accepted.');

    const updated = all.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: 'accepted' as const,
            designation: designation.trim(),
            reviewed_at: new Date().toISOString(),
          }
        : r
    );
    writeJson(KEYS.REQUESTS, updated);

    const member: Member = {
      id: crypto.randomUUID(),
      member_code: nextDemoMemberCode(),
      name: target.name,
      designation: designation.trim(),
      department: target.department,
      college_name: target.college_name || null,
      year_of_study: target.year_of_study || null,
      photo_url: target.photo_path,
      bio: target.introduction,
      join_request_id: target.id,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const members = this.getMembers();
    writeJson(KEYS.MEMBERS, [member, ...members]);
    this.upsertMemberContact(member.id, target.email, target.phone);
    this.addActivityLog({
      actor_name: 'BioPulse Admin',
      actor_role: 'Leadership',
      action: 'APPROVED_MEMBER',
      target_type: 'profile',
      target_id: member.id,
      details: `Approved ${member.name} (${member.member_code}) as ${designation.trim()}`,
    });
    this.addNotification({
      recipient_id: null,
      title: 'New Verified Member',
      message: `${member.name} joined BioPulse as ${designation.trim()} (${member.member_code}).`,
      type: 'success',
    });

    if (target._password) {
      const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
      const filtered = accounts.filter(
        (a) => a.email.toLowerCase() !== target.email.toLowerCase()
      );
      filtered.push({
        email: target.email.toLowerCase(),
        password: target._password,
        memberId: member.id,
        designation: designation.trim(),
      });
      writeJson(KEYS.MEMBER_ACCOUNTS, filtered);
    }

    return { member, email: target.email };
  },
  authenticateMember(
    emailOrUsername: string,
    password: string
  ): { status: 'ok'; member: Member; isAdminRole: AdminRole | null } | { status: 'pending' | 'rejected' | 'not_found' | 'bad_password' } {
    const normalized = emailOrUsername.trim().toLowerCase();
    const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
    const account = accounts.find((a) => a.email === normalized);

    if (account) {
      if (account.password !== password) {
        return { status: 'bad_password' };
      }
      const member = this.getMembers().find((m) => m.id === account.memberId && m.is_active);
      if (!member) {
        return { status: 'not_found' };
      }
      const isAdminRole: AdminRole | null =
        account.designation === 'Founder' ||
        account.designation === 'Co-Founder' ||
        account.designation === 'CEO'
          ? (account.designation as AdminRole)
          : null;
      return { status: 'ok', member, isAdminRole };
    }

    // Check if there is a pending or rejected request with this email
    const req = readJson<DemoStoredRequest[]>(KEYS.REQUESTS, []).find(
      (r) => r.email.toLowerCase() === normalized
    );
    if (req) {
      if (req.status === 'pending') return { status: 'pending' };
      if (req.status === 'rejected') return { status: 'rejected' };
    }
    return { status: 'not_found' };
  },
  getMemberSession(): Member | null {
    return readJson<Member | null>(KEYS.MEMBER_SESSION, null);
  },
  setMemberSession(member: Member): void {
    writeJson(KEYS.MEMBER_SESSION, member);
  },
  clearMemberSession(): void {
    localStorage.removeItem(KEYS.MEMBER_SESSION);
  },
  getMemberAccountsMap(): Record<string, { email: string; password: string }> {
    const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
    const map: Record<string, { email: string; password: string }> = {};
    accounts.forEach((a) => {
      map[a.memberId] = { email: a.email, password: a.password };
    });
    return map;
  },
  updateMemberPassword(email: string, newPassword: string): boolean {
    const normalized = email.trim().toLowerCase();
    const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
    const idx = accounts.findIndex((a) => a.email === normalized);
    if (idx === -1) return false;
    accounts[idx] = { ...accounts[idx], password: newPassword };
    writeJson(KEYS.MEMBER_ACCOUNTS, accounts);
    return true;
  },
  rejectRequest(requestId: string): void {
    const all = this.getRequests();
    writeJson(
      KEYS.REQUESTS,
      all.map((r) =>
        r.id === requestId
          ? { ...r, status: 'rejected' as const, reviewed_at: new Date().toISOString() }
          : r
      )
    );
  },

  // Members & Contacts
  getMembers(): Member[] {
    return readJson<Member[]>(KEYS.MEMBERS, []);
  },
  saveMember(
    input: {
      id?: string;
      member_code?: string;
      name: string;
      designation: string;
      department: string;
      bio: string | null;
      photo_url: string | null;
      email?: string;
      password?: string;
    }
  ): Member {
    const members = this.getMembers();
    const now = new Date().toISOString();
    if (input.id) {
      let updatedMember: Member | null = null;
      const next = members.map((m) => {
        if (m.id === input.id) {
          updatedMember = {
            ...m,
            member_code: input.member_code ?? m.member_code,
            name: input.name,
            designation: input.designation,
            department: input.department,
            bio: input.bio,
            photo_url: input.photo_url,
            updated_at: now,
          };
          return updatedMember;
        }
        return m;
      });
      if (!updatedMember) {
        updatedMember = {
          id: input.id,
          member_code: input.member_code ?? nextDemoMemberCode(),
          name: input.name,
          designation: input.designation,
          department: input.department,
          bio: input.bio,
          photo_url: input.photo_url,
          join_request_id: null,
          is_active: true,
          created_at: now,
          updated_at: now,
        };
        next.unshift(updatedMember);
      }
      writeJson(KEYS.MEMBERS, next);
      if (input.email) this.upsertMemberContact(input.id, input.email, null);
      if (input.email && input.password) {
        const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
        const filtered = accounts.filter((a) => a.memberId !== input.id);
        filtered.push({
          email: input.email.trim().toLowerCase(),
          password: input.password,
          memberId: input.id,
          designation: input.designation,
        });
        writeJson(KEYS.MEMBER_ACCOUNTS, filtered);
      }
      return updatedMember!;
    }

    const created: Member = {
      id: crypto.randomUUID(),
      member_code: nextDemoMemberCode(),
      name: input.name,
      designation: input.designation,
      department: input.department,
      photo_url: input.photo_url,
      bio: input.bio,
      join_request_id: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    writeJson(KEYS.MEMBERS, [created, ...members]);
    if (input.email) this.upsertMemberContact(created.id, input.email, null);
    if (input.email && input.password) {
      const accounts = readJson<DemoMemberAccount[]>(KEYS.MEMBER_ACCOUNTS, []);
      accounts.push({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        memberId: created.id,
        designation: input.designation,
      });
      writeJson(KEYS.MEMBER_ACCOUNTS, accounts);
    }
    return created;
  },
  deleteMember(id: string): void {
    writeJson(
      KEYS.MEMBERS,
      this.getMembers().filter((m) => m.id !== id)
    );
  },
  getMemberContacts(): Record<string, MemberContact> {
    const list = readJson<MemberContact[]>(KEYS.CONTACTS, []);
    const map: Record<string, MemberContact> = {};
    list.forEach((c) => {
      map[c.member_id] = c;
    });
    return map;
  },
  upsertMemberContact(member_id: string, email: string | null, phone: string | null): void {
    const list = readJson<MemberContact[]>(KEYS.CONTACTS, []);
    const exists = list.some((c) => c.member_id === member_id);
    const next = exists
      ? list.map((c) => (c.member_id === member_id ? { member_id, email, phone } : c))
      : [...list, { member_id, email, phone }];
    writeJson(KEYS.CONTACTS, next);
  },

  // Projects
  getProjects(): Project[] {
    const stored = readJson<Project[] | null>(KEYS.PROJECTS, null);
    if (!stored) {
      writeJson(KEYS.PROJECTS, DEFAULT_PROJECTS);
      return DEFAULT_PROJECTS;
    }
    return stored;
  },
  saveProject(
    input: Omit<Project, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Project {
    const list = this.getProjects();
    const now = new Date().toISOString();
    if (input.id) {
      let updated: Project | null = null;
      writeJson(
        KEYS.PROJECTS,
        list.map((p) => {
          if (p.id === input.id) {
            updated = { ...p, ...input, updated_at: now };
            return updated;
          }
          return p;
        })
      );
      return updated!;
    }
    const created: Project = {
      ...input,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    writeJson(KEYS.PROJECTS, [...list, created]);
    return created;
  },
  deleteProject(id: string): void {
    writeJson(
      KEYS.PROJECTS,
      this.getProjects().filter((p) => p.id !== id)
    );
  },

  // Gallery
  getGallery(): GalleryPhoto[] {
    return readJson<GalleryPhoto[]>(KEYS.GALLERY, []);
  },
  saveGalleryPhoto(input: {
    id?: string;
    title: string;
    category: string;
    caption: string | null;
    image_url: string;
  }): void {
    const list = this.getGallery();
    if (input.id) {
      writeJson(
        KEYS.GALLERY,
        list.map((g) => (g.id === input.id ? { ...g, ...input } : g))
      );
    } else {
      const item: GalleryPhoto = {
        id: crypto.randomUUID(),
        title: input.title,
        category: input.category,
        caption: input.caption,
        image_url: input.image_url,
        created_at: new Date().toISOString(),
      };
      writeJson(KEYS.GALLERY, [item, ...list]);
    }
  },
  deleteGalleryPhoto(id: string): void {
    writeJson(
      KEYS.GALLERY,
      this.getGallery().filter((g) => g.id !== id)
    );
  },

  // Posts
  getPosts(): Post[] {
    return readJson<Post[]>(KEYS.POSTS, []);
  },
  savePost(input: {
    id?: string;
    title: string;
    summary: string | null;
    content: string;
    published: boolean;
    cover_url: string | null;
    author_id: string | null;
  }): void {
    const list = this.getPosts();
    const now = new Date().toISOString();
    if (input.id) {
      writeJson(
        KEYS.POSTS,
        list.map((p) => (p.id === input.id ? { ...p, ...input, updated_at: now } : p))
      );
    } else {
      const item: Post = {
        id: crypto.randomUUID(),
        ...input,
        created_at: now,
        updated_at: now,
      };
      writeJson(KEYS.POSTS, [item, ...list]);
    }
  },
  deletePost(id: string): void {
    writeJson(
      KEYS.POSTS,
      this.getPosts().filter((p) => p.id !== id)
    );
  },

  // Documents
  getDocuments(): DocumentItem[] {
    return readJson<DocumentItem[]>(KEYS.DOCUMENTS, []);
  },
  saveDocument(input: {
    id?: string;
    title: string;
    category: string;
    description: string | null;
    is_public: boolean;
    file_url: string;
    file_name: string;
    uploaded_by: string | null;
  }): void {
    const list = this.getDocuments();
    if (input.id) {
      writeJson(
        KEYS.DOCUMENTS,
        list.map((d) => (d.id === input.id ? { ...d, ...input } : d))
      );
    } else {
      const item: DocumentItem = {
        id: crypto.randomUUID(),
        ...input,
        created_at: new Date().toISOString(),
      };
      writeJson(KEYS.DOCUMENTS, [item, ...list]);
    }
  },
  deleteDocument(id: string): void {
    writeJson(
      KEYS.DOCUMENTS,
      this.getDocuments().filter((d) => d.id !== id)
    );
  },

  // Contact Messages & Editable Contact Info
  getContactInfo(): ContactInfo {
    return readJson<ContactInfo>(KEYS.CONTACT_INFO, DEFAULT_CONTACT_INFO);
  },
  saveContactInfo(info: ContactInfo): void {
    writeJson(KEYS.CONTACT_INFO, info);
  },
  getContactMessages(): ContactMessage[] {
    return readJson<ContactMessage[]>(KEYS.MESSAGES, []);
  },
  deleteContactMessage(id: string): void {
    writeJson(
      KEYS.MESSAGES,
      this.getContactMessages().filter((m) => m.id !== id)
    );
  },
  addContactMessage(input: { name: string; email: string; subject: string; message: string }): void {
    const list = this.getContactMessages();
    writeJson(KEYS.MESSAGES, [
      { ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() },
      ...list,
    ]);
  },

  // Live Member Chat
  getChatMessages(channelId: string): ChatMessage[] {
    const all = readJson<ChatMessage[]>(KEYS.CHAT_MESSAGES, []);
    return all
      .filter((m) => m.channel_id === channelId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },
  sendChatMessage(input: Omit<ChatMessage, 'id' | 'created_at'>): ChatMessage {
    const msg: ChatMessage = {
      ...input,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    const all = readJson<ChatMessage[]>(KEYS.CHAT_MESSAGES, []);
    writeJson(KEYS.CHAT_MESSAGES, [...all, msg]);
    return msg;
  },
  clearChatMessages(channelId: string): void {
    const all = readJson<ChatMessage[]>(KEYS.CHAT_MESSAGES, []);
    writeJson(
      KEYS.CHAT_MESSAGES,
      all.filter((m) => m.channel_id !== channelId)
    );
  },

  // Notifications & Activity Logs
  getNotifications(): NotificationItem[] {
    return readJson<NotificationItem[]>(KEYS.NOTIFICATIONS, []);
  },
  addNotification(input: Omit<NotificationItem, 'id' | 'is_read' | 'created_at'>): NotificationItem {
    const item: NotificationItem = {
      ...input,
      id: crypto.randomUUID(),
      is_read: false,
      created_at: new Date().toISOString(),
    };
    const all = this.getNotifications();
    writeJson(KEYS.NOTIFICATIONS, [item, ...all]);
    return item;
  },
  markNotificationRead(id: string): void {
    writeJson(
      KEYS.NOTIFICATIONS,
      this.getNotifications().map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  },
  getActivityLogs(): ActivityLogItem[] {
    return readJson<ActivityLogItem[]>(KEYS.ACTIVITY_LOGS, []);
  },
  addActivityLog(input: Omit<ActivityLogItem, 'id' | 'created_at'>): void {
    const item: ActivityLogItem = {
      ...input,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    const all = this.getActivityLogs();
    writeJson(KEYS.ACTIVITY_LOGS, [item, ...all].slice(0, 100));
  },
};

const SESSION_KEYS = new Set<string>([KEYS.ADMIN, KEYS.MEMBER_SESSION]);

export function exportPersistedState(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        (key.startsWith('biopulse_demo_') || key.startsWith('biopulse_id_card_template')) &&
        !SESSION_KEYS.has(key)
      ) {
        const val = localStorage.getItem(key);
        if (val !== null) snapshot[key] = val;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return snapshot;
}

export function hydrateFromEmbeddedState(): void {
  try {
    const el = document.getElementById('biopulse-state');
    if (!el || !el.textContent?.trim()) return;
    const parsed = JSON.parse(el.textContent) as Record<string, string>;
    Object.entries(parsed).forEach(([key, val]) => {
      if (!SESSION_KEYS.has(key) && localStorage.getItem(key) === null) {
        localStorage.setItem(key, val);
      }
    });
  } catch {
    // Ignore malformed embedded state
  }
}
