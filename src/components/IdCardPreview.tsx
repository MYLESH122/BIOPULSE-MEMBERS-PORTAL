import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  Download,
  Mail,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Globe,
  MapPin,
  Phone,
  Pencil,
  Save,
  X,
  RotateCcw,
  Trash2,
  Plus,
  Eye,
  EyeOff,
  FileCode2,
  FileDown,
  Printer,
} from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../lib/supabase';
import { demoStore, fileToDataUrl } from '../lib/localDemoStore';
import { downloadMemberIdHtml } from '../lib/exportHtml';
import { BIOPULSE_LOGO } from '../lib/logo';
import { DEPARTMENTS, type Member } from '../types/database';

interface CustomDetail {
  id: string;
  label: string;
  value: string;
}

interface CardTemplate {
  cardStyle: 'biopulse-official' | 'pvc-executive' | 'classic';
  brandTitle: string;
  badgeText: string;
  tagline: string;
  termsText: string;
  signatoryTitle: string;
  signatorySubtitle: string;
  signatureImage: string | null;
  address: string;
  phone: string;
  emergencyContact: string;
  email: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  showDesignation: boolean;
  showDepartment: boolean;
  showIssuedDate: boolean;
  showEmail: boolean;
  showPhone: boolean;
  showAddress: boolean;
  showTerms: boolean;
  showSignatory: boolean;
  customDetails: CustomDetail[];
}

const DEFAULT_TEMPLATE: CardTemplate = {
  cardStyle: 'biopulse-official',
  brandTitle: 'BIOPULSE',
  badgeText: 'VERIFIED',
  tagline: 'Pulse of Innovation • Future of Technology',
  termsText:
    'This card is the property of BIOPULSE and must be worn while on duty. It is non-transferable and must be returned upon termination of employment. If found, please return to the address above.',
  signatoryTitle: 'Authorized Signature',
  signatorySubtitle: 'Founder and Chairman / Founder and Vice Chairman / CEO',
  signatureImage: null,
  address: 'Erode, Tamil Nadu',
  phone: '+91 8667051285',
  emergencyContact: '+91 8667051285',
  email: 'biopulse23112026@gmail.com',
  primaryColor: '#164a75',
  secondaryColor: '#48a583',
  accentColor: '#d9786c',
  showDesignation: true,
  showDepartment: true,
  showIssuedDate: true,
  showEmail: true,
  showPhone: true,
  showAddress: true,
  showTerms: true,
  showSignatory: true,
  customDetails: [],
};

function getPvcRoleHeadline(designation: string): string {
  const d = (designation || '').trim();
  const lower = d.toLowerCase();
  if (
    lower === 'founder and chairman' ||
    lower === 'founder & chairman' ||
    lower === 'chairman' ||
    lower === 'founder'
  ) {
    return 'CHAIRMAN';
  }
  if (
    lower === 'founder and vice chairman' ||
    lower === 'founder & vice-chairman' ||
    lower === 'vice-chairman' ||
    lower === 'vice chairman' ||
    lower === 'vice chair' ||
    lower === 'vice_chairman'
  ) {
    return 'VICE CHAIRMAN';
  }
  if (lower === 'founder & ceo' || lower === 'ceo') {
    return 'CEO';
  }
  return d ? d.toUpperCase() : 'MEMBER';
}

const TEMPLATE_STORAGE_KEY = 'biopulse_id_card_template_v4';
const SITE_STATE_TEMPLATE_ID = 'id_card_template';

const QrCodeSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 48 }) => {
  // Deterministic 21x21 QR-style verification matrix with 3 finder patterns
  const grid = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= grid - 7;
    const inBottomLeft = r >= grid - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;
    const lr = r >= grid - 7 ? r - (grid - 7) : r;
    const lc = c >= grid - 7 ? c - (grid - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };
  const cells: React.ReactNode[] = [];
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const f = isFinder(r, c);
      let dark = false;
      if (f !== null) {
        dark = f;
      } else if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= grid - 8) || (c === 7 && r >= grid - 8)) {
        dark = false;
      } else {
        const bit = ((hash >>> ((r * 7 + c * 13) % 24)) ^ (r * 31 + c * 17)) & 1;
        dark = bit === 1;
      }
      if (dark) {
        cells.push(<rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F172A" />);
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid} ${grid}`}
      shapeRendering="crispEdges"
      aria-label={`QR verification code for ${value}`}
    >
      <rect width={grid} height={grid} fill="#ffffff" />
      {cells}
    </svg>
  );
};

function loadSavedTemplate(fallbackEmail: string, fallbackAddress: string): CardTemplate {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_TEMPLATE,
        email: fallbackEmail,
        address: fallbackAddress,
      };
    }
    return { ...DEFAULT_TEMPLATE, ...(JSON.parse(raw) as Partial<CardTemplate>) };
  } catch {
    return {
      ...DEFAULT_TEMPLATE,
      email: fallbackEmail,
      address: fallbackAddress,
    };
  }
}

interface IdCardPreviewProps {
  member: Member;
  memberEmail?: string | null;
  contactEmail?: string;
  contactLocation?: string;
  canEdit?: boolean;
  onMemberUpdated?: (updated: Member) => void;
}

export const IdCardPreview: React.FC<IdCardPreviewProps> = ({
  member,
  memberEmail,
  contactEmail = 'biopulse23112026@gmail.com',
  contactLocation = 'Erode, Tamil Nadu',
  canEdit = false,
  onMemberUpdated,
}) => {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  const [currentMember, setCurrentMember] = useState<Member>(member);
  const [template, setTemplate] = useState<CardTemplate>(() =>
    loadSavedTemplate(contactEmail, contactLocation)
  );
  const getExtrasKey = (id: string) => `biopulse_id_card_extras_${id}`;

  const loadMemberExtras = (m: Member, tmpl: CardTemplate) => {
    const defaultDate = new Date(m.created_at || Date.now()).toLocaleDateString('en-GB');
    if (isSupabaseConfigured) {
      return {
        issuedDate: m.joining_date || defaultDate,
        bloodGroup: m.blood_group || 'O+',
        memberContact: m.phone || tmpl.phone,
        emergencyContact: m.emergency_phone || tmpl.emergencyContact || tmpl.phone,
      };
    }
    try {
      const raw = localStorage.getItem(getExtrasKey(m.id));
      if (!raw) {
        return {
          issuedDate: m.joining_date || defaultDate,
          bloodGroup: m.blood_group || 'O+',
          memberContact: m.phone || tmpl.phone,
          emergencyContact: m.emergency_phone || tmpl.emergencyContact || tmpl.phone,
        };
      }
      const parsed = JSON.parse(raw) as Partial<{
        issuedDate: string;
        bloodGroup: string;
        memberContact: string;
        emergencyContact: string;
      }>;
      return {
        issuedDate: m.joining_date || parsed.issuedDate || defaultDate,
        bloodGroup: m.blood_group || parsed.bloodGroup || 'O+',
        memberContact: m.phone || parsed.memberContact || tmpl.phone,
        emergencyContact:
          m.emergency_phone || parsed.emergencyContact || tmpl.emergencyContact || tmpl.phone,
      };
    } catch {
      return {
        issuedDate: m.joining_date || defaultDate,
        bloodGroup: m.blood_group || 'O+',
        memberContact: m.phone || tmpl.phone,
        emergencyContact: m.emergency_phone || tmpl.emergencyContact || tmpl.phone,
      };
    }
  };

  const [customIssuedDate, setCustomIssuedDate] = useState(
    () => loadMemberExtras(member, template).issuedDate
  );
  const [bloodGroup, setBloodGroup] = useState(
    () => loadMemberExtras(member, template).bloodGroup
  );
  const [memberContact, setMemberContact] = useState(
    () => loadMemberExtras(member, template).memberContact
  );
  const [memberEmergency, setMemberEmergency] = useState(
    () => loadMemberExtras(member, template).emergencyContact
  );

  const [editing, setEditing] = useState(false);
  const [editTab, setEditTab] = useState<'member' | 'address' | 'design'>('member');
  const [editName, setEditName] = useState(member.name);
  const [editDesignation, setEditDesignation] = useState(member.designation);
  const [editDepartment, setEditDepartment] = useState(member.department);
  const [editCode, setEditCode] = useState(member.member_code);
  const [editPhotoFile, setEditPhotoFile] = useState<File | null>(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(member.photo_url);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;

  const [newDetailLabel, setNewDetailLabel] = useState('');
  const [newDetailValue, setNewDetailValue] = useState('');

  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | 'pdf' | null>(null);
  const [downloadedSide, setDownloadedSide] = useState<'front' | 'back' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sync shared ID card template from Supabase site_state so all employees see admin edits immediately
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const client = supabase;

    const loadCloudTemplate = async () => {
      const { data, error: tErr } = await client
        .from('site_state')
        .select('data')
        .eq('id', SITE_STATE_TEMPLATE_ID)
        .maybeSingle();
      if (tErr) return;

      if (!data?.data || typeof data.data !== 'object') {
        // One-time auto-sync if Admin already customized template locally before cloud sync was added
        if (canEdit) {
          try {
            const rawLocal = localStorage.getItem(TEMPLATE_STORAGE_KEY);
            if (rawLocal) {
              const localTmpl = {
                ...DEFAULT_TEMPLATE,
                ...(JSON.parse(rawLocal) as Partial<CardTemplate>),
              };
              await client.from('site_state').upsert([
                {
                  id: SITE_STATE_TEMPLATE_ID,
                  data: localTmpl,
                  updated_at: new Date().toISOString(),
                },
              ]);
            }
          } catch {
            // Ignore
          }
        }
        return;
      }

      if (editingRef.current) return;
      const merged: CardTemplate = {
        ...DEFAULT_TEMPLATE,
        ...(data.data as Partial<CardTemplate>),
      };
      setTemplate(merged);
      try {
        localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors
      }
    };

    loadCloudTemplate();
    const channel = client
      .channel('id-card-template-realtime')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'site_state',
          filter: `id=eq.${SITE_STATE_TEMPLATE_ID}`,
        },
        loadCloudTemplate
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    setCurrentMember(member);
    setEditName(member.name);
    setEditDesignation(member.designation);
    setEditDepartment(member.department);
    setEditCode(member.member_code);
    setEditPhotoPreview(member.photo_url);
    setEditPhotoFile(null);
    const extras = loadMemberExtras(member, template);
    setCustomIssuedDate(extras.issuedDate);
    setBloodGroup(extras.bloodGroup);
    setMemberContact(extras.memberContact);
    setMemberEmergency(extras.emergencyContact);
  }, [
    member.id,
    member.name,
    member.designation,
    member.department,
    member.member_code,
    member.photo_url,
    member.blood_group,
    member.joining_date,
    member.phone,
    member.emergency_phone,
    member.created_at,
    template.phone,
    template.emergencyContact,
  ]);

  const displayName = editing ? editName : currentMember.name;
  const displayDesignation = editing ? editDesignation : currentMember.designation;
  const displayDepartment = editing ? editDepartment : currentMember.department;
  const displayCode = editing ? editCode : currentMember.member_code;
  const displayPhoto = editing ? editPhotoPreview : currentMember.photo_url;

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const gradientStyle = {
    background: `linear-gradient(135deg, ${template.primaryColor} 0%, ${template.secondaryColor} 100%)`,
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditPhotoFile(file);
    setEditPhotoPreview(URL.createObjectURL(file));
  };

  const handleSignaturePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      if (isSupabaseConfigured && supabase) {
        const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
        const path = `id-card/signature-${Date.now()}-${crypto.randomUUID()}.${ext}`;
        const publicUrl = await uploadFileToBucket('public-media', path, file);
        setTemplate((prev) => ({ ...prev, signatureImage: publicUrl, showSignatory: true }));
      } else {
        const dataUrl = await fileToDataUrl(file);
        setTemplate((prev) => ({ ...prev, signatureImage: dataUrl, showSignatory: true }));
      }
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to upload signature image.'));
    }
  };

  const handleAddCustomDetail = () => {
    if (!newDetailLabel.trim() || !newDetailValue.trim()) return;
    setTemplate((prev) => ({
      ...prev,
      customDetails: [
        ...prev.customDetails,
        {
          id: crypto.randomUUID(),
          label: newDetailLabel.trim(),
          value: newDetailValue.trim(),
        },
      ],
    }));
    setNewDetailLabel('');
    setNewDetailValue('');
  };

  const handleUpdateCustomDetail = (id: string, field: 'label' | 'value', val: string) => {
    setTemplate((prev) => ({
      ...prev,
      customDetails: prev.customDetails.map((d) => (d.id === id ? { ...d, [field]: val } : d)),
    }));
  };

  const handleRemoveCustomDetail = (id: string) => {
    setTemplate((prev) => ({
      ...prev,
      customDetails: prev.customDetails.filter((d) => d.id !== id),
    }));
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editDesignation.trim() || !editCode.trim()) {
      setError('Name, Designation, and Member ID cannot be empty.');
      return;
    }

    setSavingEdit(true);
    setError(null);
    setSavedNotice(null);

    try {
      try {
        localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(template));
        localStorage.setItem(
          getExtrasKey(currentMember.id),
          JSON.stringify({
            issuedDate: customIssuedDate.trim(),
            bloodGroup: bloodGroup.trim() || 'O+',
            memberContact: memberContact.trim() || template.phone,
            emergencyContact:
              memberEmergency.trim() || template.emergencyContact || template.phone,
          })
        );
      } catch (storageErr) {
        console.warn('Could not persist card template to localStorage:', storageErr);
      }

      let nextPhotoUrl = editPhotoPreview === null ? null : currentMember.photo_url;
      if (editPhotoFile) {
        if (!isSupabaseConfigured) {
          nextPhotoUrl = await fileToDataUrl(editPhotoFile);
        } else {
          const ext = editPhotoFile.name.split('.').pop() || 'jpg';
          const path = `members/${Date.now()}-${crypto.randomUUID()}.${ext}`;
          nextPhotoUrl = await uploadFileToBucket('public-media', path, editPhotoFile);
        }
      }

      let updated: Member;
      if (!isSupabaseConfigured || !supabase) {
        updated = demoStore.saveMember({
          id: currentMember.id,
          member_code: editCode.trim(),
          name: editName.trim(),
          designation: editDesignation.trim(),
          department: editDepartment.trim(),
          bio: currentMember.bio,
          photo_url: nextPhotoUrl,
          email: memberEmail ?? undefined,
        });
      } else {
        // Persist shared ID Card template to Supabase site_state so all employees see updates
        const [tmplRes, profRes] = await Promise.all([
          supabase.from('site_state').upsert([
            {
              id: SITE_STATE_TEMPLATE_ID,
              data: template,
              updated_at: new Date().toISOString(),
            },
          ]),
          supabase
            .from('profiles')
            .update({
              employee_id: editCode.trim(),
              full_name: editName.trim(),
              designation: editDesignation.trim(),
              department: editDepartment.trim(),
              blood_group: bloodGroup.trim() || 'O+',
              joining_date: customIssuedDate.trim(),
              phone: memberContact.trim(),
              emergency_phone: memberEmergency.trim() || template.emergencyContact.trim(),
              photo_url: nextPhotoUrl,
              updated_at: new Date().toISOString(),
            })
            .eq('id', currentMember.id),
        ]);
        if (tmplRes.error) throw tmplRes.error;
        if (profRes.error) throw profRes.error;

        updated = {
          ...currentMember,
          member_code: editCode.trim(),
          name: editName.trim(),
          designation: editDesignation.trim(),
          department: editDepartment.trim(),
          blood_group: bloodGroup.trim() || 'O+',
          joining_date: customIssuedDate.trim(),
          phone: memberContact.trim(),
          emergency_phone: memberEmergency.trim() || template.emergencyContact.trim(),
          photo_url: nextPhotoUrl,
          updated_at: new Date().toISOString(),
        };
      }

      setCurrentMember(updated);
      setEditPhotoPreview(updated.photo_url);
      setEditPhotoFile(null);
      setEditing(false);
      setSavedNotice('ID card changes saved & synced to all members.');
      onMemberUpdated?.(updated);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to save ID card changes.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDownloadPng = async (side: 'front' | 'back') => {
    const node = side === 'front' ? frontRef.current : backRef.current;
    if (!node) return;
    setDownloadingSide(side);
    setError(null);
    setDownloadedSide(null);

    try {
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: '#ffffff',
      });
      const link = document.createElement('a');
      const slugName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `${displayCode}-${slugName}-${side}.png`;
      link.href = dataUrl;
      link.click();
      setDownloadedSide(side);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to generate ${side} PNG ID card.`);
    } finally {
      setDownloadingSide(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!frontRef.current || !backRef.current) return;
    setDownloadingSide('pdf');
    setError(null);
    setDownloadedSide(null);

    try {
      const [frontPng, backPng] = await Promise.all([
        toPng(frontRef.current, { cacheBust: true, pixelRatio: 3, backgroundColor: '#ffffff' }),
        toPng(backRef.current, { cacheBust: true, pixelRatio: 3, backgroundColor: '#ffffff' }),
      ]);

      // Standard CR80 PVC ID Card dimensions: 54mm x 85.6mm (Front = Page 1, Back = Page 2)
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [54, 85.6] });
      pdf.addImage(frontPng, 'PNG', 0, 0, 54, 85.6);
      pdf.addPage([54, 85.6], 'portrait');
      pdf.addImage(backPng, 'PNG', 0, 0, 54, 85.6);

      const slugName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      pdf.save(`${displayCode}-${slugName}-pvc-id-card.pdf`);
      setDownloadedSide('pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF ID card.');
    } finally {
      setDownloadingSide(null);
    }
  };

  const handlePrintCard = () => {
    window.print();
  };

  const mailtoSubject = encodeURIComponent(
    `Your Official BioPulse Member ID Card (${displayCode})`
  );
  const mailtoBody = encodeURIComponent(
    `Hello ${displayName},\n\nCongratulations and welcome to BioPulse!\n\nYour membership has been approved:\n- Member ID: ${displayCode}\n- Designation: ${displayDesignation}\n- Department: ${displayDepartment}\n\nPlease find your official BioPulse ID card (Front & Back) attached to this email.\n\nWarm regards,\nBioPulse Leadership\nPulse of Innovation, Future of Technology`
  );

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Admin Edit Toggle & Customizer */}
      {canEdit && (
        <div className="w-full">
          {!editing ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {savedNotice}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSavedNotice(null);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#164a75]/30 bg-[#164a75]/5 px-3.5 py-2 text-xs font-bold text-[#164a75] transition hover:bg-[#164a75]/10"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit / Remove ID Card Details
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSaveCard}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditTab('member')}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                      editTab === 'member'
                        ? 'bg-[#164a75] text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Member Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab('address')}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                      editTab === 'address'
                        ? 'bg-[#164a75] text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Address &amp; Extra Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTab('design')}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${
                      editTab === 'design'
                        ? 'bg-[#164a75] text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Design &amp; Show/Remove Fields
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditName(currentMember.name);
                    setEditDesignation(currentMember.designation);
                    setEditDepartment(currentMember.department);
                    setEditCode(currentMember.member_code);
                    setEditPhotoPreview(currentMember.photo_url);
                    setEditPhotoFile(null);
                  }}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {editTab === 'member' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Designation *
                    </label>
                    <input
                      type="text"
                      required
                      value={editDesignation}
                      onChange={(e) => setEditDesignation(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Department *
                    </label>
                    <select
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Member ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                    />
                  </div>
                    <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Issued Date (DOJ)
                    </label>
                    <input
                      type="text"
                      value={customIssuedDate}
                      onChange={(e) => setCustomIssuedDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Blood Group
                    </label>
                    <input
                      type="text"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      placeholder="O+"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Member Contact
                    </label>
                    <input
                      type="text"
                      value={memberContact}
                      onChange={(e) => setMemberContact(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Emergency Contact (Back)
                    </label>
                    <input
                      type="text"
                      value={memberEmergency}
                      onChange={(e) => setMemberEmergency(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Portrait Photo
                      </label>
                      {editPhotoPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPhotoPreview(null);
                            setEditPhotoFile(null);
                            setCurrentMember((prev) => ({ ...prev, photo_url: null }));
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" /> Remove Photo
                        </button>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoPick}
                      className="mt-1 block w-full text-[11px] text-slate-600"
                    />
                  </div>
                </div>
              )}

              {editTab === 'address' && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-slate-700">
                          Address / Location (Back Side)
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setTemplate({ ...template, showAddress: !template.showAddress })
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-red-600"
                        >
                          {template.showAddress ? (
                            <>
                              <EyeOff className="h-3 w-3" /> Hide/Remove
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" /> Show
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={template.address}
                        onChange={(e) => setTemplate({ ...template, address: e.target.value })}
                        placeholder="Enter full office or member address"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-slate-700">
                          Contact Email
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setTemplate({ ...template, showEmail: !template.showEmail })
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-red-600"
                        >
                          {template.showEmail ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <input
                        type="email"
                        value={template.email}
                        onChange={(e) => setTemplate({ ...template, email: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-slate-700">
                          Phone Number
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setTemplate({ ...template, showPhone: !template.showPhone })
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-red-600"
                        >
                          {template.showPhone ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={template.phone}
                        onChange={(e) => setTemplate({ ...template, phone: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Default Emergency Hotline (Back Side Template)
                      </label>
                      <input
                        type="text"
                        value={template.emergencyContact}
                        onChange={(e) =>
                          setTemplate({ ...template, emergencyContact: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* Custom Detail Rows (Add / Edit / Remove) */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
                    <p className="text-[11px] font-bold text-slate-800 uppercase">
                      Extra Details (Blood Group, Emergency, Branch, etc.)
                    </p>

                    {template.customDetails.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            handleUpdateCustomDetail(item.id, 'label', e.target.value)
                          }
                          placeholder="Label"
                          className="w-1/3 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={item.value}
                          onChange={(e) =>
                            handleUpdateCustomDetail(item.id, 'value', e.target.value)
                          }
                          placeholder="Value"
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomDetail(item.id)}
                          title="Remove detail"
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newDetailLabel}
                        onChange={(e) => setNewDetailLabel(e.target.value)}
                        placeholder="Label (e.g. Blood Group)"
                        className="w-1/3 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={newDetailValue}
                        onChange={(e) => setNewDetailValue(e.target.value)}
                        placeholder="Value (e.g. O+)"
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomDetail}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#164a75] px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {editTab === 'design' && (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Header Title
                      </label>
                      <input
                        type="text"
                        value={template.brandTitle}
                        onChange={(e) => setTemplate({ ...template, brandTitle: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Badge Label
                      </label>
                      <input
                        type="text"
                        value={template.badgeText}
                        onChange={(e) => setTemplate({ ...template, badgeText: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">Tagline</label>
                      <input
                        type="text"
                        value={template.tagline}
                        onChange={(e) => setTemplate({ ...template, tagline: e.target.value })}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Signatory Title
                      </label>
                      <input
                        type="text"
                        value={template.signatoryTitle}
                        onChange={(e) =>
                          setTemplate({ ...template, signatoryTitle: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700">
                        Signatory Subtitle
                      </label>
                      <input
                        type="text"
                        value={template.signatorySubtitle}
                        onChange={(e) =>
                          setTemplate({ ...template, signatorySubtitle: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* Founder & Chairman Signature Upload */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-slate-700">
                        Founder &amp; Chairman Signature (கையெழுத்து)
                      </label>
                      {template.signatureImage && (
                        <button
                          type="button"
                          onClick={() => setTemplate({ ...template, signatureImage: null })}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3 w-3" /> Remove Signature
                        </button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSignaturePick}
                        className="block text-[11px] text-slate-600 file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#164a75]/10 file:px-3 file:py-1 file:text-[11px] file:font-bold file:text-[#164a75]"
                      />
                      {template.signatureImage && (
                        <img
                          src={template.signatureImage}
                          alt="Founder and Chairman Signature Preview"
                          className="h-9 max-w-[130px] rounded border border-slate-200 bg-slate-50 object-contain px-2 py-0.5"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700">
                      Back Terms &amp; Return Notice
                    </label>
                    <textarea
                      rows={2}
                      value={template.termsText}
                      onChange={(e) => setTemplate({ ...template, termsText: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>

                  {/* Show / Remove Field Toggles */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="mb-2 text-[11px] font-bold text-slate-700 uppercase">
                      Show / Remove Card Sections
                    </p>
                    <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-700">
                      {(
                        [
                          ['showDesignation', 'Designation'],
                          ['showDepartment', 'Department'],
                          ['showIssuedDate', 'Issued Date'],
                          ['showTerms', 'Terms'],
                          ['showSignatory', 'Signatory'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={template[key]}
                            onChange={(e) =>
                              setTemplate({ ...template, [key]: e.target.checked })
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                      Card Style:
                      <select
                        value={template.cardStyle}
                        onChange={(e) =>
                          setTemplate({
                            ...template,
                            cardStyle: e.target.value as
                              | 'biopulse-official'
                              | 'pvc-executive'
                              | 'classic',
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold"
                      >
                        <option value="biopulse-official">BioPulse Official (Light)</option>
                        <option value="pvc-executive">PVC Executive (Dark)</option>
                        <option value="classic">Classic (Light)</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                      Primary:
                      <input
                        type="color"
                        value={template.primaryColor}
                        onChange={(e) => setTemplate({ ...template, primaryColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                      Secondary:
                      <input
                        type="color"
                        value={template.secondaryColor}
                        onChange={(e) =>
                          setTemplate({ ...template, secondaryColor: e.target.value })
                        }
                        className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                      Accent:
                      <input
                        type="color"
                        value={template.accentColor}
                        onChange={(e) => setTemplate({ ...template, accentColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-slate-300"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setTemplate(DEFAULT_TEMPLATE)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-[#164a75]"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset All
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setError(null);
                    setEditName(currentMember.name);
                    setEditDesignation(currentMember.designation);
                    setEditDepartment(currentMember.department);
                    setEditCode(currentMember.member_code);
                    setEditPhotoPreview(currentMember.photo_url);
                    setEditPhotoFile(null);
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  style={gradientStyle}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-60"
                >
                  {savingEdit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Changes
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Front & Back Cards Side-by-Side */}
      <div className="grid w-full justify-items-center gap-6 md:grid-cols-2">
        {/* FRONT SIDE */}
        <div className="flex flex-col items-center gap-3">
          <span className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
            Front Side (PVC CR80 • 54×85.6mm)
          </span>
          {template.cardStyle === 'biopulse-official' ? (
            <div
              ref={frontRef}
              className="relative flex h-[524px] w-[330px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            >
              {/* Faint BioPulse Logo Watermark behind photo */}
              <img
                src={BIOPULSE_LOGO}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute top-[155px] left-1/2 w-[310px] -translate-x-1/2 opacity-[0.14] select-none"
              />

              <div className="relative z-10 flex flex-1 flex-col items-center px-5 pt-2.5">
                {/* Top Centered BioPulse Logo */}
                <img
                  src={BIOPULSE_LOGO}
                  alt="BioPulse"
                  className="h-[76px] w-auto object-contain"
                />

                {/* Bold Position Headline directly below Logo (CEO / CHAIRMAN / VICE CHAIRMAN / Member Position) */}
                {template.showDesignation && (
                  <p
                    className="mt-1 text-center font-black tracking-wider uppercase leading-tight"
                    style={{
                      color: template.primaryColor,
                      fontSize:
                        getPvcRoleHeadline(displayDesignation).length > 16
                          ? '15px'
                          : getPvcRoleHeadline(displayDesignation).length > 11
                            ? '19px'
                            : '23px',
                    }}
                  >
                    {getPvcRoleHeadline(displayDesignation)}
                  </p>
                )}

                {/* Centered Portrait with Blue-Green Gradient Frame */}
                <div
                  className="mt-1.5 h-[96px] w-[82px] rounded-xl p-[2.5px] shadow-md"
                  style={{
                    background: `linear-gradient(135deg, ${template.primaryColor}, ${template.secondaryColor})`,
                  }}
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[9px] bg-slate-100">
                    {displayPhoto ? (
                      <img
                        src={displayPhoto}
                        alt={displayName}
                        crossOrigin="anonymous"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <span
                        className="text-2xl font-extrabold"
                        style={{ color: template.primaryColor }}
                      >
                        {initials || 'BP'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Employee Full Name & Separate Department */}
                <div className="mt-2 w-full text-center">
                  <h3 className="text-[18px] font-extrabold leading-tight tracking-tight text-[#0F172A]">
                    {displayName}
                  </h3>
                  {template.showDepartment && displayDepartment && (
                    <p
                      className="mt-0.5 text-[10.5px] font-semibold leading-snug"
                      style={{ color: template.secondaryColor }}
                    >
                      {displayDepartment}
                    </p>
                  )}
                </div>

                {/* 4-Row Details Table */}
                <div className="mt-2 w-full px-1 text-[10.5px]">
                  <div className="grid grid-cols-[104px_1fr] items-center border-b border-slate-200 py-1">
                    <span className="font-semibold text-slate-800">Employee ID:</span>
                    <span className="font-mono font-bold text-[#0F172A]">{displayCode}</span>
                  </div>
                  <div className="grid grid-cols-[104px_1fr] items-center border-b border-slate-200 py-1">
                    <span className="font-semibold text-slate-800">Blood Group:</span>
                    <span className="font-semibold text-[#0F172A]">{bloodGroup}</span>
                  </div>
                  <div className="grid grid-cols-[104px_1fr] items-center border-b border-slate-200 py-1">
                    <span className="font-semibold text-slate-800">Date of Joining:</span>
                    <span className="font-semibold text-[#0F172A]">{customIssuedDate}</span>
                  </div>
                  <div className="grid grid-cols-[104px_1fr] items-center py-1">
                    <span className="font-semibold text-slate-800">Contact:</span>
                    <span className="font-semibold text-[#0F172A]">
                      {memberContact || template.phone}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom QR Code + Stepped Diagonal Footer */}
              <div className="relative z-10 shrink-0">
                <div className="flex items-end justify-start px-5 pb-2.5">
                  <div className="rounded border border-slate-200 bg-white p-0.5">
                    <QrCodeSvg value={`BIOPULSE:${displayCode}:${displayName}`} size={44} />
                  </div>
                </div>
                <svg
                  viewBox="0 0 330 16"
                  className="block h-4 w-full"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="bpDiagFront1" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={template.primaryColor} />
                      <stop offset="100%" stopColor={template.secondaryColor} />
                    </linearGradient>
                  </defs>
                  <polygon points="0,7 224,7 216,16 0,16" fill="url(#bpDiagFront1)" />
                  <polygon points="229,0 330,0 330,16 218,16" fill="url(#bpDiagFront1)" />
                </svg>
              </div>
            </div>
          ) : template.cardStyle === 'pvc-executive' ? (
            <div
              ref={frontRef}
              style={{
                background: `linear-gradient(165deg, #0b192c 0%, ${template.primaryColor} 54%, #0D9488 100%)`,
              }}
              className="relative flex h-[524px] w-[330px] flex-col justify-between overflow-hidden rounded-3xl border border-white/20 px-5 pt-3.5 pb-4 text-white shadow-2xl"
            >
              {/* Subtle Radial Highlight */}
              <div
                className="pointer-events-none absolute -top-16 -right-16 h-52 w-52 rounded-full opacity-25 blur-2xl"
                style={{ backgroundColor: template.secondaryColor }}
              />

              {/* Lanyard Slot + Centered Large Brand Logo */}
              <div className="relative z-10 flex flex-col items-center">
                <div className="mb-2 h-2.5 w-12 rounded-full border border-white/30 bg-slate-950/50 shadow-inner" />
                {template.badgeText && (
                  <span className="absolute top-0 right-0 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[8px] font-bold tracking-wider text-white uppercase backdrop-blur-sm">
                    {template.badgeText}
                  </span>
                )}

                <div className="flex flex-col items-center border-b border-white/15 pb-2 w-full">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white p-1 shadow-lg ring-4 ring-white/20">
                    <img
                      src={BIOPULSE_LOGO}
                      alt="BioPulse"
                      className="h-full w-full rounded-full object-contain"
                    />
                  </div>
                  <p className="mt-1.5 text-sm font-extrabold tracking-widest text-white">
                    {template.brandTitle}
                  </p>
                </div>

                {/* Bold Dynamic Role Headline (CHAIRMAN / VICE-CHAIRMAN / CEO / etc.) */}
                {template.showDesignation && (
                  <div className="mt-2 text-center">
                    <h2
                      className="font-black tracking-wide uppercase leading-none text-white drop-shadow-md"
                      style={{
                        fontSize:
                          getPvcRoleHeadline(displayDesignation).length > 13
                            ? '19px'
                            : getPvcRoleHeadline(displayDesignation).length > 10
                              ? '23px'
                              : '28px',
                      }}
                    >
                      {getPvcRoleHeadline(displayDesignation)}
                    </h2>
                  </div>
                )}
              </div>

              {/* Centered Cutout-Style Portrait with Crisp White Outline */}
              <div className="relative z-10 flex flex-1 items-center justify-center py-1">
                <div className="relative h-44 w-36 overflow-hidden rounded-2xl border-4 border-white bg-slate-900 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
                  {displayPhoto ? (
                    <img
                      src={displayPhoto}
                      alt={displayName}
                      crossOrigin="anonymous"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-800">
                      <span className="text-4xl font-black tracking-wider text-white/90">
                        {initials || 'BP'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Nameplate & Member ID */}
              <div className="relative z-10 rounded-2xl border border-white/15 bg-slate-950/55 px-3.5 py-2 text-center backdrop-blur-sm">
                <h3 className="text-lg font-extrabold tracking-tight text-white leading-snug">
                  {displayName}
                </h3>
                {template.showDesignation && (
                  <p className="text-[11px] font-bold text-teal-300">
                    {displayDesignation}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-t border-white/10 pt-1.5 text-[9.5px]">
                  <span className="shrink-0 font-mono font-extrabold tracking-wider text-white">
                    {displayCode}
                  </span>
                  {template.showDepartment && (
                    <span className="flex-1 text-right font-semibold leading-tight text-slate-200 whitespace-normal break-words">
                      {displayDepartment}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
          <div
            ref={frontRef}
            className="relative flex h-[540px] w-[330px] flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
          >
            <div>
              {/* Top Brand Gradient Header with Large Centered Logo */}
              <div style={gradientStyle} className="relative px-6 pt-5 pb-14 text-center text-white">
                {template.badgeText && (
                  <span className="absolute top-4 right-4 rounded-full bg-white/15 px-2.5 py-0.5 text-[9px] font-semibold tracking-wide backdrop-blur-sm">
                    {template.badgeText}
                  </span>
                )}

                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white p-1 shadow-md ring-4 ring-white/20">
                  <img
                    src={BIOPULSE_LOGO}
                    alt="BioPulse"
                    className="h-full w-full rounded-full object-contain"
                  />
                </div>
                <p className="mt-2 text-base font-extrabold tracking-widest">
                  {template.brandTitle}
                </p>

                {/* Accent Line */}
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-0.5 flex-1 bg-white/25" />
                  <div
                    className="h-1.5 w-10 rounded-full"
                    style={{ backgroundColor: template.accentColor }}
                  />
                  <div className="h-0.5 flex-1 bg-white/25" />
                </div>
              </div>

              {/* Overlapping Portrait */}
              <div className="-mt-11 flex justify-center px-6">
                <div
                  className="relative h-24 w-24 rounded-2xl p-1 shadow-lg"
                  style={{
                    background: `linear-gradient(135deg, ${template.primaryColor}, ${template.secondaryColor}, ${template.accentColor})`,
                  }}
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[12px] bg-white">
                    {displayPhoto ? (
                      <img
                        src={displayPhoto}
                        alt={displayName}
                        crossOrigin="anonymous"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span
                        className="text-xl font-extrabold"
                        style={{ color: template.primaryColor }}
                      >
                        {initials || 'BP'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Member Details */}
              <div className="px-6 pt-3 text-center">
                <h3 className="text-xl font-extrabold tracking-tight text-slate-900">
                  {displayName}
                </h3>
                {template.showDesignation && (
                  <p
                    className="mt-0.5 text-sm font-semibold"
                    style={{ color: template.accentColor }}
                  >
                    {displayDesignation}
                  </p>
                )}

                {template.showDepartment && (
                  <div
                    className="mt-2.5 inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: `${template.primaryColor}14`,
                      color: template.primaryColor,
                    }}
                  >
                    {displayDepartment}
                  </div>
                )}

                {/* Unique ID Box */}
                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                  <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                    Member Identification
                  </p>
                  <p
                    className="mt-0.5 font-mono text-lg font-extrabold tracking-wider"
                    style={{ color: template.primaryColor }}
                  >
                    {displayCode}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Accent Strip */}
            <div>
              <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-2.5 text-center">
                <p className="text-[9px] font-semibold tracking-wider text-slate-500 uppercase">
                  {template.tagline}
                </p>
              </div>
              <div className="h-2 w-full" style={gradientStyle} />
            </div>
          </div>
          )}

          <button
            type="button"
            onClick={() => handleDownloadPng('front')}
            disabled={downloadingSide !== null}
            style={{ backgroundColor: template.primaryColor }}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
          >
            {downloadingSide === 'front' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : downloadedSide === 'front' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#48a583]" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download Front PNG
          </button>
        </div>

        {/* BACK SIDE */}
        <div className="flex flex-col items-center gap-3">
          <span className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
            Back Side (PVC CR80 • 54×85.6mm)
          </span>
          {template.cardStyle === 'biopulse-official' ? (
            <div
              ref={backRef}
              className="relative flex h-[524px] w-[330px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            >
              {/* Inner subtle rounded frame matching uploaded Back mockup */}
              <div
                className="pointer-events-none absolute inset-2.5 rounded-xl border"
                style={{ borderColor: `${template.primaryColor}55` }}
              />

              {/* Faint BioPulse watermark in center */}
              <img
                src={BIOPULSE_LOGO}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute top-[185px] left-1/2 w-[290px] -translate-x-1/2 opacity-[0.13] select-none"
              />

              <div className="relative z-10 flex flex-1 flex-col px-6 pt-5">
                {/* Top Centered BioPulse Logo */}
                <div className="flex justify-center">
                  <img
                    src={BIOPULSE_LOGO}
                    alt="BioPulse"
                    className="h-24 w-auto object-contain"
                  />
                </div>

                {/* Company Address, Official Contact, Emergency Contact, Terms */}
                <div className="mt-3 space-y-2.5 text-[11px] leading-snug text-slate-800">
                  {template.showAddress && (
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A]">Company Address:</p>
                      <p className="mt-0.5 text-slate-700">{template.address}</p>
                    </div>
                  )}

                  {(template.showEmail || template.showPhone) && (
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A]">Official Contact:</p>
                      <p className="mt-0.5 break-words text-slate-700">
                        {[
                          template.showEmail ? template.email : '',
                          template.showPhone ? template.phone : '',
                        ]
                          .filter(Boolean)
                          .join(' | ')}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A]">Emergency Contact:</p>
                    <p className="mt-0.5 text-slate-700">
                      {memberEmergency || template.emergencyContact || template.phone}
                    </p>
                  </div>

                  {template.customDetails.map((d) => (
                    <div key={d.id}>
                      <p className="text-xs font-extrabold text-[#0F172A]">{d.label}:</p>
                      <p className="mt-0.5 text-slate-700">{d.value}</p>
                    </div>
                  ))}

                  {template.showTerms && (
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A]">
                        Terms &amp; Conditions
                      </p>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-700">
                        {template.termsText}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Authorized Signature + Stepped Diagonal Footer */}
              <div className="relative z-10 shrink-0">
                {template.showSignatory && (
                  <div className="flex items-end justify-end px-6 pb-3.5">
                    <div className="text-center">
                      {template.signatureImage && (
                        <img
                          src={template.signatureImage}
                          alt="Founder and Chairman Signature"
                          className="mx-auto mb-0.5 h-6 max-w-[110px] object-contain"
                        />
                      )}
                      <div className="w-28 border-t border-slate-400 pt-0.5">
                        <p className="text-[9.5px] font-semibold text-slate-800">
                          {template.signatoryTitle}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                <svg
                  viewBox="0 0 330 16"
                  className="block h-4 w-full"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="bpDiagBack1" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={template.primaryColor} />
                      <stop offset="100%" stopColor={template.secondaryColor} />
                    </linearGradient>
                  </defs>
                  <polygon points="0,7 224,7 216,16 0,16" fill="url(#bpDiagBack1)" />
                  <polygon points="229,0 330,0 330,16 218,16" fill="url(#bpDiagBack1)" />
                </svg>
              </div>
            </div>
          ) : (
          <div
            ref={backRef}
            className="relative flex h-[524px] w-[330px] flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
          >
            {/* Top Strip with Centered Logo */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="h-2 w-full shrink-0" style={gradientStyle} />
              <div className="flex shrink-0 flex-col items-center border-b border-slate-100 px-4 py-2.5 text-center">
                <img
                  src={BIOPULSE_LOGO}
                  alt="BioPulse"
                  className="h-11 w-11 rounded-full bg-white object-contain p-0.5 shadow-sm ring-2 ring-[#164a75]/20"
                />
                <span
                  className="mt-1 text-xs font-extrabold tracking-widest"
                  style={{ color: template.primaryColor }}
                >
                  {template.brandTitle}
                </span>
                <span
                  className="font-mono text-[11px] font-bold"
                  style={{ color: template.primaryColor }}
                >
                  {displayCode}
                </span>
              </div>

              {/* Verification & Details */}
              <div className="flex-1 space-y-2 overflow-hidden px-4 py-2.5">
                <div
                  className="rounded-xl border p-2.5"
                  style={{
                    borderColor: `${template.secondaryColor}40`,
                    backgroundColor: `${template.secondaryColor}12`,
                  }}
                >
                  <div
                    className="flex items-center gap-1.5 text-[11px] font-bold"
                    style={{ color: template.primaryColor }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" style={{ color: template.secondaryColor }} />
                    Official Credentials
                  </div>
                  <div className="mt-1 space-y-0.5 text-[10px] leading-snug text-slate-600">
                    <p>
                      <span className="font-semibold text-slate-800">Holder:</span> {displayName}
                    </p>
                    {template.showDesignation && (
                      <p>
                        <span className="font-semibold text-slate-800">Role:</span>{' '}
                        {displayDesignation}
                      </p>
                    )}
                    {template.showDepartment && (
                      <p>
                        <span className="font-semibold text-slate-800">Dept:</span>{' '}
                        {displayDepartment}
                      </p>
                    )}
                    {template.showIssuedDate && (
                      <p>
                        <span className="font-semibold text-slate-800">Issued:</span>{' '}
                        {customIssuedDate}
                      </p>
                    )}
                    {template.customDetails.map((d) => (
                      <p key={d.id}>
                        <span className="font-semibold text-slate-800">{d.label}:</span> {d.value}
                      </p>
                    ))}
                  </div>
                </div>

                {template.showTerms && (
                  <div className="space-y-0.5 text-[9.5px] leading-snug text-slate-600">
                    <p className="font-bold tracking-wider text-slate-800 uppercase">
                      Terms &amp; Return Notice
                    </p>
                    <p>{template.termsText}</p>
                  </div>
                )}

                {/* Company Contact & Address Info */}
                {(template.showEmail || template.showPhone || template.showAddress) && (
                  <div className="space-y-0.5 rounded-xl border border-slate-200 bg-slate-50 p-2 text-[9.5px] leading-snug text-slate-700">
                    {template.showEmail && template.email && (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3 w-3 shrink-0" style={{ color: template.accentColor }} />
                        <span className="truncate">{template.email}</span>
                      </p>
                    )}
                    {template.showPhone && template.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone
                          className="h-3 w-3 shrink-0"
                          style={{ color: template.primaryColor }}
                        />
                        <span>{template.phone}</span>
                      </p>
                    )}
                    {template.showAddress && template.address && (
                      <p className="flex items-start gap-1.5">
                        <MapPin
                          className="mt-0.5 h-3 w-3 shrink-0"
                          style={{ color: template.secondaryColor }}
                        />
                        <span>{template.address}</span>
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <Globe
                        className="h-3 w-3 shrink-0"
                        style={{ color: template.primaryColor }}
                      />
                      <span className="truncate">{template.tagline}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Authorized Signatory & Bottom Gradient */}
            <div className="shrink-0">
              {template.showSignatory && (
                <div className="px-4 pb-1.5 text-center">
                  {template.signatureImage && (
                    <img
                      src={template.signatureImage}
                      alt="Founder and Chairman Signature"
                      className="mx-auto mb-0.5 h-7 max-w-[140px] object-contain"
                    />
                  )}
                  <div className="mx-auto w-52 border-t border-slate-300 pt-1">
                    <p className="text-[9.5px] font-bold tracking-wider text-slate-700 uppercase">
                      {template.signatoryTitle}
                    </p>
                    <p className="text-[8px] leading-tight text-slate-400">
                      {template.signatorySubtitle}
                    </p>
                  </div>
                </div>
              )}
              <div
                style={gradientStyle}
                className="px-4 py-2 text-center text-[9px] font-bold tracking-wider text-white uppercase"
              >
                {template.brandTitle} Official Identity Card
              </div>
            </div>
          </div>
          )}

          <button
            type="button"
            onClick={() => handleDownloadPng('back')}
            disabled={downloadingSide !== null}
            style={{ borderColor: template.primaryColor, color: template.primaryColor }}
            className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-xs font-bold shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
          >
            {downloadingSide === 'back' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : downloadedSide === 'back' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#48a583]" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download Back PNG
          </button>
        </div>
      </div>

      {/* PDF, Print, Admin-Only HTML Export & Email Member Actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloadingSide !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D9488] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
        >
          {downloadingSide === 'pdf' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FileDown className="h-4 w-4" />
          )}
          Download PDF
        </button>

        <button
          type="button"
          onClick={handlePrintCard}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <Printer className="h-4 w-4 text-[#164a75]" />
          Print ID Card
        </button>

        {canEdit && (
            <button
              type="button"
              onClick={() =>
                downloadMemberIdHtml({
                  member: {
                    ...currentMember,
                    name: displayName,
                    designation: displayDesignation,
                    department: displayDepartment,
                    member_code: displayCode,
                    photo_url: displayPhoto,
                  },
                  brandTitle: template.brandTitle,
                  badgeText: template.badgeText,
                  tagline: template.tagline,
                  termsText: template.termsText,
                  signatoryTitle: template.signatoryTitle,
                  signatorySubtitle: template.signatorySubtitle,
                  address: template.showAddress ? template.address : '',
                  phone: template.showPhone ? template.phone : '',
                  email: template.showEmail ? template.email : '',
                  issuedDate: customIssuedDate,
                  primaryColor: template.primaryColor,
                  secondaryColor: template.secondaryColor,
                  accentColor: template.accentColor,
                  customDetails: template.customDetails,
                })
              }
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <FileCode2 className="h-4 w-4 text-[#0D9488]" />
              Download ID Card HTML
            </button>
          )}

          {memberEmail && (
            <a
              href={`mailto:${memberEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[#48a583] bg-[#48a583]/10 px-5 py-2.5 text-sm font-semibold text-[#164a75] transition hover:bg-[#48a583]/20"
            >
              <Mail className="h-4 w-4 text-[#48a583]" />
              Email ID Card to {memberEmail}
            </a>
          )}
        </div>

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
};
