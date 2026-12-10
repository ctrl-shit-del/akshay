export interface Experience {
  id: string;
  org: string;
  location?: string;
  role: string;
  focus?: string;
  /** Short highlighted label shown beside the organisation (e.g. "Co-Founder"). */
  badge?: string;
  /** Human-readable period. `null` = PLACEHOLDER, not supplied. */
  period: string | null;
  /** Compact year label for the row. */
  yearLabel: string | null;
  /** Detailed points, shown on /about. */
  highlights: string[];
  /**
   * Logo for the home "Where I've worked" strip (SVG or raster under public/).
   * Until the file exists, a Space Grotesk text wordmark of `logoText` is shown.
   */
  logo: string;
  logoText: string;
  /** One-line mono caption under the logo. */
  caption: string;
}

export const experience: Experience[] = [
  {
    id: 'drdo',
    org: 'DRDO',
    logo: '/images/logos/drdo.svg',
    logoText: 'DRDO',
    caption: 'Research Intern · 2025',
    location: 'New Delhi',
    role: 'Research Intern',
    focus: 'Firmware & Hardware Systems',
    period: 'Jun–Jul 2025',
    yearLabel: '2025',
    highlights: [
      'Designed and validated embedded hardware prototypes for defence control systems.',
      '+30% system performance; 95% reliability against acceptance criteria.',
      'Validation cycle time cut by 25%.',
      'Multi-protocol data handling over UART, SPI and CAN.',
    ],
  },
  {
    id: 'namo-nirvana',
    org: 'Namo Nirvana',
    logo: '/images/logos/namo-nirvana.svg',
    logoText: 'Namo Nirvana',
    caption: 'Co-Founder · 2024–Now',
    location: 'VIT Chennai',
    role: 'Co-Founder / Vice-Captain',
    badge: 'Co-Founder',
    focus: 'Robotics & Controls',
    period: 'Nov 2024–present',
    yearLabel: '2024–Now',
    highlights: [
      'Owns PCB design, bring-up and hardware test workflows.',
      'Motor control, sensor interfacing and UART/SPI/I2C links.',
      'Control-loop performance improved by 40%.',
      'Integration across 2 robot platforms.',
    ],
  },
  {
    id: 'national-plastic',
    org: 'National Plastic India Ltd',
    logo: '/images/logos/national-plastic.svg',
    logoText: 'National Plastic India',
    caption: 'Intern · 2026',
    location: 'Patna',
    role: 'Intern',
    focus: 'Machine Control & Industrial Automation',
    period: 'May–Jun 2026',
    yearLabel: '2026',
    highlights: [
      'Worked with PLCs on injection-moulding machines.',
      'Operating logic and maintenance SOPs.',
    ],
  },
  {
    id: 'ieee-ras',
    org: 'IEEE RAS',
    logo: '/images/logos/ieee-ras.svg',
    logoText: 'IEEE RAS',
    caption: 'Projects Dept · RASCADE Organising',
    location: 'VIT Chennai Chapter',
    role: 'Projects Department Member',
    focus: 'Organizing Committee, RASCADE Hackathon',
    period: null,
    yearLabel: null,
    highlights: ['Projects Department Member.', 'Organizing Committee, RASCADE Hackathon.'],
  },
];
