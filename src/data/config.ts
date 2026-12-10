/**
 * Site-wide switches. Keep content in the other data files.
 */

/** Testimonials are placeholders. Leave false until real quotes are in testimonials.ts. */
export const SHOW_TESTIMONIALS = false;

export const site = {
  title: 'Akshay Thakur — Engineer',
  description:
    'Portfolio of Thakur Akshayakumar Raj (Akshay), an electronics and computer engineer building intelligent systems across circuits, robotics and AI.',
  /** Theme colour for browser UI. */
  themeColor: '#060608',
};

/** The gold dot in the nav. Set `show: false` to hide it. */
export const availability = {
  show: true,
  label: 'Open to opportunities',
};

export interface NavLink {
  label: string;
  href: string;
  /** Section id on the home page this link targets, if any. */
  section?: string;
}

export const navLinks: NavLink[] = [
  { label: 'About', href: '/about' },
  { label: 'Work', href: '/#work', section: 'work' },
  { label: 'Contact', href: '/#contact', section: 'contact' },
];

/**
 * PCB background intensity (0–1) per section, keyed by the section's
 * `data-pcb-intensity` attribute value.
 */
export const pcbIntensity = {
  hero: 1,
  enter: 0.22,
  rails: 0.6,
  experience: 0.38,
  testimonials: 0.3,
  contact: 1,
  about: 0.7,
} as const;

export type PcbSection = keyof typeof pcbIntensity;
