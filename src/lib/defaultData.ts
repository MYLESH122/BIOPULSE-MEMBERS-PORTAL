import type { Project } from '../types/database';

export const DEFAULT_PROJECTS: Project[] = [
  {
    id: 'default-red-lens-ai',
    slug: 'red-lens-ai',
    title: 'RED LENS AI',
    tagline: 'Precision Computer Vision for Next-Gen Diagnostics & Visual Intelligence',
    description:
      'RED LENS AI is BioPulse’s flagship computer vision platform engineered to detect subtle anomalies in high-resolution medical, biometric, and industrial imaging. Combining multi-spectral feature extraction with low-latency edge inference, RED LENS AI empowers clinicians and engineers with real-time visual clarity.',
    category: 'Computer Vision',
    status: 'Active',
    image_url: null,
    highlights: [
      'Real-time multi-spectral anomaly detection',
      'Edge-optimized neural inference pipeline',
      'Privacy-first clinical imaging architecture',
    ],
    is_featured: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'default-neurovoice-ai',
    slug: 'neurovoice-ai',
    title: 'NEUROVOICE AI',
    tagline: 'Neural Speech Synthesis & Biomarker Acoustic Intelligence',
    description:
      'NEUROVOICE AI bridges human vocal expression and neural signal processing. Built for assistive communication, clinical voice biomarker screening, and natural multilingual synthesis, it transforms subtle acoustic patterns into actionable insights and lifelike speech.',
    category: 'Speech & Neural AI',
    status: 'Active',
    image_url: null,
    highlights: [
      'Sub-150ms conversational voice synthesis',
      'Vocal biomarker & stress-pattern analysis',
      'Adaptive speaker personalization',
    ],
    is_featured: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'default-rehaviox',
    slug: 'rehaviox',
    title: 'REHAVIOX',
    tagline: 'Intelligent Rehabilitation & Adaptive Bio-Feedback Platform',
    description:
      'REHAVIOX is an adaptive neuro-rehabilitation and physical recovery ecosystem that pairs wearable motion telemetry with AI-driven coaching. It tracks micro-improvements in motor recovery and dynamically tailors therapy protocols for clinics and home care.',
    category: 'BioTech & Rehab',
    status: 'Active',
    image_url: null,
    highlights: [
      'Adaptive closed-loop bio-feedback',
      'Real-time kinematic posture & gait tracking',
      'Clinician progress analytics dashboard',
    ],
    is_featured: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];
