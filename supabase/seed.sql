-- ============================================================================
-- BioPulse Seed Data (Projects & Initial Sample Content)
-- ============================================================================
-- Run this AFTER running schema.sql in the Supabase SQL Editor.

insert into public.projects (slug, title, tagline, description, category, status, highlights, is_featured)
values
  (
    'red-lens-ai',
    'RED LENS AI',
    'Precision Computer Vision for Next-Gen Diagnostics & Visual Intelligence',
    'RED LENS AI is BioPulse''s flagship computer vision platform engineered to detect subtle anomalies in high-resolution medical, biometric, and industrial imaging. Combining multi-spectral feature extraction with low-latency edge inference, RED LENS AI empowers clinicians and engineers with real-time visual clarity.',
    'Computer Vision',
    'Active',
    array['Real-time multi-spectral anomaly detection', 'Edge-optimized neural inference pipeline', 'HIPAA-conscious privacy-first architecture'],
    true
  ),
  (
    'neurovoice-ai',
    'NEUROVOICE AI',
    'Neural Speech Synthesis & Biomarker Acoustic Intelligence',
    'NEUROVOICE AI bridges human vocal expression and neural signal processing. Built for assistive communication, clinical voice biomarker screening, and natural multilingual synthesis, it transforms subtle acoustic patterns into actionable insights and lifelike speech.',
    'Speech & Neural AI',
    'Active',
    array['Sub-150ms conversational voice synthesis', 'Vocal biomarker & stress-pattern analysis', 'Adaptive speaker personalization'],
    true
  ),
  (
    'rehaviox',
    'REHAVIOX',
    'Intelligent Rehabilitation & Adaptive Bio-Feedback Platform',
    'REHAVIOX is an adaptive neuro-rehabilitation and physical recovery ecosystem that pairs wearable motion telemetry with AI-driven coaching. It tracks micro-improvements in motor recovery and dynamically tailors therapy protocols for clinics and home care.',
    'BioTech & Rehab',
    'Active',
    array['Adaptive closed-loop bio-feedback', 'Real-time kinematic posture & gait tracking', 'Clinician progress analytics dashboard'],
    true
  )
on conflict (slug) do nothing;
