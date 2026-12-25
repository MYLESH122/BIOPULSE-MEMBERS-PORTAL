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
import { db, isFirebaseConfigured } from '../lib/firebase-config';
import {
  doc,
  serverTimestamp,
  updateDoc,
  uploadFileToStorage,
} from '../lib/firebaseService';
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
  brandTitle: string;
  badgeText: string;
  tagline: string;
  termsText: string;
  signatoryTitle: string;
  signatorySubtitle: string;
  address: string;
  phone: string;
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
  brandTitle: 'BIOPULSE',
  badgeText: 'VERIFIED',
  tagline: 'Pulse of Innovation • Future of Technology',
  termsText:
    'This card is the property of BioPulse and is valid only for the authorized member listed on the front. Non-transferable.',
  signatoryTitle: 'Authorized Signatory',
  signatorySubtitle: 'Founder / Co-Founder / CEO',
  address: 'Biomedical & AI Research Hub',
  phone: '+1 (555) 019-2040',
  email: 'contact@biopulse.tech',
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

const TEMPLATE_STORAGE_KEY = 'biopulse_id_card_template_v2';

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
  contactEmail = 'contact@biopulse.tech',
  contactLocation = 'Biomedical & AI Research Hub',
  canEdit = false,
  onMemberUpdated,
}) => {
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  const [currentMember, setCurrentMember] = useState<Member>(member);
  const [template, setTemplate] = useState<CardTemplate>(() =>
    loadSavedTemplate(contactEmail, contactLocation)
  );
  const [customIssuedDate, setCustomIssuedDate] = useState(() =>
    new Date(member.created_at || Date.now()).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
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

  const [newDetailLabel, setNewDetailLabel] = useState('');
  const [newDetailValue, setNewDetailValue] = useState('');

  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | 'pdf' | null>(null);
  const [downloadedSide, setDownloadedSide] = useState<'front' | 'back' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentMember(member);
    setEditName(member.name);
    setEditDesignation(member.designation);
    setEditDepartment(member.department);
    setEditCode(member.member_code);
    setEditPhotoPreview(member.photo_url);
    setEditPhotoFile(null);
    setCustomIssuedDate(
      new Date(member.created_at || Date.now()).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    );
  }, [member]);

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
    setSavingEdit(true);
    setError(null);

    try {
      localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(template));

      let nextPhotoUrl = currentMember.photo_url;
      if (editPhotoFile) {
        if (!isFirebaseConfigured) {
          nextPhotoUrl = await fileToDataUrl(editPhotoFile);
        } else {
          const ext = editPhotoFile.name.split('.').pop() || 'jpg';
          const path = `public-media/members/${Date.now()}-${crypto.randomUUID()}.${ext}`;
          nextPhotoUrl = await uploadFileToStorage(path, editPhotoFile);
        }
      }

      let updated: Member;
      if (!isFirebaseConfigured || !db) {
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
        await updateDoc(doc(db, 'users', currentMember.id), {
          member_code: editCode.trim(),
          full_name: editName.trim(),
          designation: editDesignation.trim(),
          department: editDepartment.trim(),
          photo_url: nextPhotoUrl,
          updated_at: serverTimestamp(),
        });

        updated = {
          ...currentMember,
          member_code: editCode.trim(),
          name: editName.trim(),
          designation: editDesignation.trim(),
          department: editDepartment.trim(),
          photo_url: nextPhotoUrl,
          updated_at: new Date().toISOString(),
        };
      }

      setCurrentMember(updated);
      setEditPhotoPreview(updated.photo_url);
      setEditPhotoFile(null);
      setEditing(false);
      onMemberUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ID card changes.');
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

      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      // Place Front & Back cards side by side on A4
      pdf.setFontSize(14);
      pdf.text(`BioPulse Official Member ID — ${displayCode}`, 14, 16);
      pdf.addImage(frontPng, 'PNG', 20, 26, 86, 140);
      pdf.addImage(backPng, 'PNG', 120, 26, 86, 140);

      const slugName = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      pdf.save(`${displayCode}-${slugName}-id-card.pdf`);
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
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setEditing(true)}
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
                      Issued Date
                    </label>
                    <input
                      type="text"
                      value={customIssuedDate}
                      onChange={(e) => setCustomIssuedDate(e.target.value)}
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

              <div className="flex justify-end pt-1">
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
            Front Side
          </span>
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
            Back Side
          </span>
          <div
            ref={backRef}
            className="relative flex h-[540px] w-[330px] flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
          >
            {/* Top Strip with Centered Large Logo */}
            <div>
              <div className="h-2.5 w-full" style={gradientStyle} />
              <div className="flex flex-col items-center border-b border-slate-100 px-6 py-3.5 text-center">
                <img
                  src={BIOPULSE_LOGO}
                  alt="BioPulse"
                  className="h-14 w-14 rounded-full bg-white object-contain p-0.5 shadow-sm ring-2 ring-[#164a75]/20"
                />
                <span
                  className="mt-1 text-sm font-extrabold tracking-widest"
                  style={{ color: template.primaryColor }}
                >
                  {template.brandTitle}
                </span>
                <span
                  className="font-mono text-xs font-bold"
                  style={{ color: template.primaryColor }}
                >
                  {displayCode}
                </span>
              </div>

              {/* Verification & Details */}
              <div className="space-y-3 px-6 py-3.5">
                <div
                  className="rounded-2xl border p-3"
                  style={{
                    borderColor: `${template.secondaryColor}40`,
                    backgroundColor: `${template.secondaryColor}12`,
                  }}
                >
                  <div
                    className="flex items-center gap-2 text-xs font-bold"
                    style={{ color: template.primaryColor }}
                  >
                    <ShieldCheck className="h-4 w-4" style={{ color: template.secondaryColor }} />
                    Official Credentials
                  </div>
                  <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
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
                  <div className="space-y-1 text-[10.5px] leading-relaxed text-slate-600">
                    <p className="font-bold tracking-wider text-slate-800 uppercase">
                      Terms &amp; Return Notice
                    </p>
                    <p>{template.termsText}</p>
                  </div>
                )}

                {/* Company Contact & Address Info */}
                {(template.showEmail || template.showPhone || template.showAddress) && (
                  <div className="space-y-1 rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-[10.5px] text-slate-700">
                    {template.showEmail && template.email && (
                      <p className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: template.accentColor }} />
                        <span className="truncate">{template.email}</span>
                      </p>
                    )}
                    {template.showPhone && template.phone && (
                      <p className="flex items-center gap-1.5">
                        <Phone
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: template.primaryColor }}
                        />
                        <span>{template.phone}</span>
                      </p>
                    )}
                    {template.showAddress && template.address && (
                      <p className="flex items-start gap-1.5">
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          style={{ color: template.secondaryColor }}
                        />
                        <span>{template.address}</span>
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <Globe
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: template.primaryColor }}
                      />
                      <span className="truncate">{template.tagline}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Authorized Signatory & Bottom Gradient */}
            <div>
              {template.showSignatory && (
                <div className="px-6 pb-2.5 text-center">
                  <div className="mx-auto w-40 border-t border-slate-300 pt-1">
                    <p className="text-[10px] font-bold tracking-wider text-slate-700 uppercase">
                      {template.signatoryTitle}
                    </p>
                    <p className="text-[9px] text-slate-400">{template.signatorySubtitle}</p>
                  </div>
                </div>
              )}
              <div
                style={gradientStyle}
                className="px-6 py-2.5 text-center text-[9px] font-semibold tracking-widest text-white uppercase"
              >
                {template.brandTitle} Official Identity Card
              </div>
            </div>
          </div>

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
