import React, { useState } from 'react';
import {
  UserPlus,
  Upload,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
  Loader2,
  Lock,
} from 'lucide-react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  uploadFileToBucket,
} from '../lib/supabase';
import { demoStore, fileToDataUrl } from '../lib/localDemoStore';
import { DEPARTMENTS } from '../types/database';
import {
  generateMathChallenge,
  markSubmissionTimestamp,
  validateSpamChecks,
} from '../lib/spamProtection';

export const JoinPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [department, setDepartment] = useState<string>(DEPARTMENTS[0]);
  const [collegeName, setCollegeName] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('1st Year');
  const [qualification, setQualification] = useState('');
  const [skills, setSkills] = useState('');
  const [interests, setInterests] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [honeypot, setHoneypot] = useState('');
  const [formLoadedAt] = useState(() => Date.now());
  const [challenge, setChallenge] = useState(() => generateMathChallenge());
  const [challengeInput, setChallengeInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be under 5 MB.');
      return;
    }

    setError(null);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const spamError = validateSpamChecks({
      formKey: 'join_request',
      honeypotValue: honeypot,
      formLoadedAt,
      challengeExpected: challenge.answer,
      challengeInput,
    });
    if (spamError) {
      setError(spamError);
      return;
    }

    if (!photoFile) {
      setError('Please upload a clear portrait photo for your BioPulse ID card.');
      return;
    }

    setSubmitting(true);
    try {
      if (!isSupabaseConfigured || !supabase) {
        const photoDataUrl = await fileToDataUrl(photoFile);
        demoStore.addRequest({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          department,
          college_name: collegeName.trim(),
          year_of_study: yearOfStudy,
          photo_path: photoDataUrl,
          introduction: introduction.trim(),
          password,
        });
      } else {
        // 1. Upload portrait photo to Supabase Storage
        const ext = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const storagePath = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
        const photoUrl = await uploadFileToBucket('profile-photos', storagePath, photoFile);

        // 2. Atomically create pending auth account + profile + join request via RPC
        const { error: rpcErr } = await supabase.rpc('submit_join_request_rpc', {
          p_full_name: name.trim(),
          p_email: email.trim(),
          p_password: password,
          p_phone: phone.trim(),
          p_emergency_phone: emergencyPhone.trim() || phone.trim(),
          p_blood_group: bloodGroup.trim() || 'O+',
          p_category: department,
          p_college_name: collegeName.trim() || null,
          p_year_of_study: yearOfStudy || null,
          p_qualification: qualification.trim() || null,
          p_skills: skills.trim() || null,
          p_interests: interests.trim() || null,
          p_introduction: introduction.trim(),
          p_photo_url: photoUrl,
        });
        if (rpcErr) throw rpcErr;
      }

      markSubmissionTimestamp('join_request');
      setSubmitted(true);
      setName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setCollegeName('');
      setQualification('');
      setSkills('');
      setInterests('');
      setIntroduction('');
      setPhotoFile(null);
      setPhotoPreview(null);
      setChallengeInput('');
      setChallenge(generateMathChallenge());
    } catch (err) {
      setError(formatSupabaseError(err, 'Unable to submit application.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white py-14">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d9786c]/10 px-3.5 py-1 text-xs font-bold text-[#d9786c] uppercase">
            <UserPlus className="h-3.5 w-3.5" />
            Membership Application
          </span>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900">
            Join With Us
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Apply to become an official BioPulse member. Your status remains{' '}
            <strong>pending</strong> until approved by our Founder, Co-Founder, or CEO.
          </p>
        </div>

        <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          {submitted ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-14 w-14 text-[#48a583]" />
              <h2 className="mt-4 text-2xl font-extrabold text-slate-900">
                Application Submitted!
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
                Your join request is now <strong>pending admin review</strong> (and a verification
                email has been sent if Supabase Auth is active). Once approved, you can sign in
                and access your <span className="font-mono font-bold">BP-YYYY-XXXX</span> ID card.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-6 rounded-xl bg-[#164a75] px-6 py-2.5 text-sm font-semibold text-white"
              >
                Submit Another Application
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="hidden" aria-hidden="true">
                <label htmlFor="company-fax">Company Fax</label>
                <input
                  id="company-fax"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dr. Maya Lin"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maya@example.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Portal Password * (used to log in after admin approval)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a password (min 6 characters)"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Emergency Phone</label>
                  <input
                    type="tel"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Blood Group *</label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 234 5678"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Department *</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">College Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="e.g., Anna University / MIT"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Year of Study *</label>
                  <select
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="Postgraduate / PhD">Postgraduate / PhD</option>
                    <option value="Graduate / Professional">Graduate / Professional</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Qualification</label>
                  <input
                    type="text"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="e.g., B.E. Biomedical"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Skills</label>
                  <input
                    type="text"
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="Python, AI, Sensors"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Interests</label>
                  <input
                    type="text"
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder="Medical Imaging, R&D"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Portrait Photo * (JPG/PNG/WebP, max 5 MB)
                </label>
                <div className="mt-2 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt="Applicant preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Upload className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="block w-full text-xs text-slate-600 file:mr-4 file:rounded-xl file:border-0 file:bg-[#164a75]/10 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#164a75] hover:file:bg-[#164a75]/20"
                    />
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Lock className="h-3.5 w-3.5 text-[#48a583]" />
                      Stored securely in Supabase Storage—only BioPulse admins can review your
                      private contact details.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Introduction &amp; Background * (min 15 characters)
                </label>
                <textarea
                  required
                  minLength={15}
                  maxLength={2000}
                  rows={4}
                  value={introduction}
                  onChange={(e) => setIntroduction(e.target.value)}
                  placeholder="Share your skills, research interests, and why you want to join BioPulse..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <ShieldAlert className="h-4 w-4 text-[#d9786c]" />
                    Spam Protection: What is {challenge.question}? *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setChallenge(generateMathChallenge());
                      setChallengeInput('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#164a75] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" /> Refresh
                  </button>
                </div>
                <input
                  type="number"
                  required
                  value={challengeInput}
                  onChange={(e) => setChallengeInput(e.target.value)}
                  placeholder="Answer"
                  className="mt-2 w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#164a75] focus:outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="bp-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting Application...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Submit Join Request
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
