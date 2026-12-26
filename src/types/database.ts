export type AdminRole =
  | 'chairman'
  | 'vice_chairman'
  | 'ceo'
  | 'Founder'
  | 'Co-Founder'
  | 'CEO'
  | 'Founder and Chairman'
  | 'Founder and Vice Chairman'
  | 'Founder & Chairman'
  | 'Founder & Vice-Chairman';

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: AdminRole;
  created_at: string;
}

export interface JoinRequest {
  id: string;
  user_id?: string | null;
  name: string;
  email: string;
  phone: string;
  emergency_phone?: string;
  blood_group?: string;
  department: string;
  college_name?: string;
  year_of_study?: string;
  qualification?: string;
  skills?: string;
  interests?: string;
  photo_path: string | null;
  introduction: string;
  status: 'pending' | 'accepted' | 'rejected';
  designation: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface Member {
  id: string;
  member_code: string;
  name: string;
  designation: string;
  department: string;
  college_name?: string | null;
  year_of_study?: string | null;
  qualification?: string | null;
  skills?: string | null;
  interests?: string | null;
  photo_url: string | null;
  bio: string | null;
  blood_group?: string | null;
  joining_date?: string | null;
  phone?: string | null;
  emergency_phone?: string | null;
  portfolio_url?: string | null;
  join_request_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MemberContact {
  member_id: string;
  email: string | null;
  phone: string | null;
}

export interface Project {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  description: string;
  category: string;
  status: string;
  image_url: string | null;
  highlights: string[];
  is_featured: boolean;
  created_at: string;
  updated_at: string;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string | null;
  category: string;
  image_url: string;
  created_at: string;
}

export interface Post {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  cover_url: string | null;
  published: boolean;
  author_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  file_url: string;
  file_name: string;
  is_public: boolean;
  uploaded_by: string | null;
  created_at: string;
}

export interface ContactInfo {
  email: string;
  phone: string;
  office_label: string;
  location: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  content: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string | null;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'project' | 'announcement';
  is_read: boolean;
  created_at: string;
}

export interface ActivityLogItem {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: string | null;
  created_at: string;
}

export const DEPARTMENTS = [
  'Artificial Intelligence and Data Science',
  'Artificial Intelligence & ML',
  'Biomedical Engineering',
  'Software & Cloud Systems',
  'Hardware & Robotics',
  'Product & Design',
  'Research & Clinical Ops',
  'Operations & Strategy',
] as const;

export type CustomerRequestStatus =
  | 'submitted'
  | 'in_review'
  | 'in_progress'
  | 'completed'
  | 'closed';

export interface CustomerProfile {
  uid: string;
  email: string;
  fullName: string;
  organization: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRequest {
  id: string;
  customerUid: string;
  customerEmail: string;
  customerName: string;
  organization: string;
  serviceCategory: string;
  projectTitle: string;
  notes: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  status: CustomerRequestStatus;
  adminNotes: string | null;
  deliverableUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRequestMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'customer' | 'admin';
  text: string;
  createdAt: string;
}
