import React, { useEffect, useState } from 'react';
import { Mail, MapPin, Phone, Send, CheckCircle2, RefreshCw } from 'lucide-react';
import { formatSupabaseError, isSupabaseConfigured, supabase } from '../lib/supabase';
import { DEFAULT_CONTACT_INFO, demoStore } from '../lib/localDemoStore';
import type { ContactInfo } from '../types/database';
import {
  generateMathChallenge,
  markSubmissionTimestamp,
  validateSpamChecks,
} from '../lib/spamProtection';

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [formLoadedAt] = useState(() => Date.now());
  const [challenge, setChallenge] = useState(() => generateMathChallenge());
  const [challengeInput, setChallengeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contactInfo, setContactInfo] = useState<ContactInfo>(DEFAULT_CONTACT_INFO);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setContactInfo(demoStore.getContactInfo());
      return;
    }
    const client = supabase;
    const loadContact = () => {
      client
        .from('company_settings')
        .select('*')
        .eq('id', 'contact_info')
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setContactInfo({ ...DEFAULT_CONTACT_INFO, ...(data as Partial<ContactInfo>) });
          }
        });
    };

    loadContact();
    const channel = client
      .channel('contact-settings-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'company_settings' }, loadContact)
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const spamError = validateSpamChecks({
      formKey: 'contact',
      honeypotValue: honeypot,
      formLoadedAt,
      challengeExpected: challenge.answer,
      challengeInput,
    });
    if (spamError) {
      setError(spamError);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      demoStore.addContactMessage({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
    } else {
      setSubmitting(true);
      try {
        const { error: insertErr } = await supabase.from('contact_messages').insert([
          {
            name: name.trim(),
            email: email.trim(),
            subject: subject.trim(),
            message: message.trim(),
          },
        ]);
        if (insertErr) throw insertErr;
      } catch (err) {
        setSubmitting(false);
        setError(formatSupabaseError(err, 'Failed to send message.'));
        return;
      }
      setSubmitting(false);
    }

    markSubmissionTimestamp('contact');
    setSubmitted(true);
    setName('');
    setEmail('');
    setSubject('');
    setMessage('');
    setChallengeInput('');
    setChallenge(generateMathChallenge());
  };

  return (
    <div className="bg-white py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <p className="text-xs font-bold tracking-widest text-[#48a583] uppercase">
              Get In Touch
            </p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">
              Contact BioPulse
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Have a partnership inquiry, research collaboration, or question about RED LENS AI,
              NEUROVOICE AI, or REHAVIOX? Send us a message.
            </p>

            <div className="mt-8 space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4">
                <Mail className="mt-0.5 h-5 w-5 text-[#164a75]" />
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">Email</p>
                  <p className="text-sm font-semibold text-slate-900">{contactInfo.email}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4">
                <Phone className="mt-0.5 h-5 w-5 text-[#48a583]" />
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">
                    {contactInfo.office_label}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{contactInfo.phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4">
                <MapPin className="mt-0.5 h-5 w-5 text-[#d9786c]" />
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">Location</p>
                  <p className="text-sm font-semibold text-slate-900">{contactInfo.location}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              {submitted ? (
                <div className="py-10 text-center">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-[#48a583]" />
                  <h2 className="mt-4 text-2xl font-bold text-slate-900">Message Received</h2>
                  <p className="mt-2 text-sm text-slate-600">
                    Thank you for reaching out to BioPulse. Our leadership team will review your
                    message shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-6 rounded-xl bg-[#164a75] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Honeypot */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="contact-website">Website</label>
                    <input
                      id="contact-website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alex@example.com"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Subject *</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Research collaboration / Product inquiry"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Message *</label>
                    <textarea
                      required
                      minLength={10}
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us how we can collaborate..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#164a75] focus:outline-none"
                    />
                  </div>

                  {/* Spam Math Verification */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Human Verification: What is {challenge.question}? *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setChallenge(generateMathChallenge());
                          setChallengeInput('');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#164a75] hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" /> New
                      </button>
                    </div>
                    <input
                      type="number"
                      required
                      value={challengeInput}
                      onChange={(e) => setChallengeInput(e.target.value)}
                      placeholder="Enter answer"
                      className="mt-2 w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#164a75] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <p className="rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="bp-gradient inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Sending...' : 'Send Message'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
