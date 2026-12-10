/**
 * /about page content. Written only from the verified facts in person.ts,
 * projects.ts, recognitions.ts and experience.ts.
 */

export interface Trait {
  id: string;
  word: string;
  /** Mono proof tag shown in the detail column, e.g. "DRDO · PCB · FIRMWARE". */
  tag: string;
  /** Two to three lines in the detail column. */
  description: string;
}

export const traits: Trait[] = [
  {
    id: 'engineer',
    word: 'Engineer',
    tag: 'DRDO · PCB · FIRMWARE',
    description:
      'I design and bring up hardware end to end: analog and digital circuits, PCBs in KiCad, firmware on STM32 and ESP32, validated on the bench and in the field.',
  },
  {
    id: 'innovator',
    word: 'Innovator',
    tag: '5 PATENTS FILED · 3 PUBLISHED',
    description:
      'Terrain Scout started as a first-year build and became a design patent and a utility patent. Five patents filed so far, three of them published.',
  },
  {
    id: 'problem-solver',
    word: 'Problem Solver',
    tag: 'SIH 2026 · NATIONAL FINALIST',
    description:
      'Hackathons taught me to scope fast and ship under pressure, from 1st place at NIT Trichy to the Smart India Hackathon national finals.',
  },
  {
    id: 'researcher',
    word: 'Researcher',
    tag: 'DRDO · SPRINGER',
    description:
      'At DRDO I validated defence control prototypes, raising performance by 30% and cutting validation time by 25%. My smart parking paper is published by Springer.',
  },
  {
    id: 'team-builder',
    word: 'Team Builder',
    tag: 'CO-FOUNDER · NAMO NIRVANA',
    description:
      'I co-founded Namo Nirvana and lead its robotics and controls work, building a team that ships across two robot platforms.',
  },
];

/** One line of a typographic card. */
export interface PanelLine {
  text: string;
  /**
   * outline: huge outlined numeral (copper stroke) · big: large display text
   * code: large mono (patent numbers) · caption: mono label
   */
  kind: 'outline' | 'big' | 'code' | 'caption';
}

/** Typographic face of a timeline card. Sits below the photo when there is one. */
export type JourneyPanel =
  | { type: 'stats'; items: { value: string; label: string }[] }
  | { type: 'type'; lines: PanelLine[] }
  | {
      type: 'ip';
      filed: number;
      published: number;
      patents: { kind: string; number: string }[];
      patentNote: string;
      publication: { title: string; venue: string };
    };

export interface JourneyStep {
  /** Also the photo slug: /images/timeline/<id>.jpg (+ .webp, .avif) */
  id: string;
  /** Display date, e.g. "2024" or "Nov 2024". Also the card strip's year. */
  when: string;
  title: string;
  detail: string;
  /** Short caption on the card's bottom strip. */
  caption: string;
  /** Landscape photo across the top of the card, at its intrinsic size. */
  photo?: {
    width: number;
    height: number;
    alt: string;
    /** Small logo: centred on a white plate instead of filling the width. */
    logo?: boolean;
  };
  panel: JourneyPanel;
}

export const journey: JourneyStep[] = [
  {
    id: 'vit',
    when: '2023',
    title: 'Joined VIT Chennai',
    detail: 'Began a B.Tech in Electronics and Computer Engineering.',
    caption: 'VIT Chennai',
    photo: { width: 716, height: 462, alt: 'VIT Chennai campus entrance' },
    panel: {
      type: 'type',
      lines: [
        { text: '2023', kind: 'outline' },
        { text: 'VIT CHENNAI · ECE', kind: 'caption' },
      ],
    },
  },
  {
    id: 'terrain-scout',
    when: '2024',
    title: 'Terrain Scout takes 1st place',
    detail:
      "A first-year autonomous rover wins the Ingenium Hardware Hackathon at NIT Trichy (Pragyan '24). Finalist in the ISRO Robotics Challenge at IIT Bombay Techfest.",
    caption: "1st · Pragyan '24",
    photo: { width: 896, height: 600, alt: 'Team receiving an award on stage at Pragyan, NIT Trichy' },
    panel: {
      type: 'type',
      lines: [
        { text: '1st', kind: 'big' },
        { text: "PRAGYAN '24 · NIT TRICHY", kind: 'caption' },
      ],
    },
  },
  {
    id: 'namo-nirvana',
    when: 'Nov 2024',
    title: 'Co-founded Namo Nirvana',
    detail: 'Robotics and controls at VIT Chennai: PCB design, bring-up, motor control and hardware test workflows.',
    caption: 'Co-founder',
    photo: { width: 720, height: 343, alt: 'The Namo Nirvana team in matching shirts' },
    panel: {
      type: 'type',
      lines: [
        { text: 'Namo Nirvana', kind: 'big' },
        { text: 'CO-FOUNDER · ROBOTICS & CONTROLS', kind: 'caption' },
      ],
    },
  },
  {
    id: 'drdo',
    when: 'Jun 2025',
    title: 'Research Intern, DRDO',
    detail: 'Firmware and hardware systems in New Delhi: embedded prototypes for defence control systems.',
    caption: 'DRDO',
    photo: { width: 470, height: 284, alt: 'DRDO emblem over an aerial view with fighter jets' },
    panel: {
      type: 'stats',
      items: [
        { value: '+30%', label: 'system performance' },
        { value: '95%', label: 'reliability' },
        { value: '−25%', label: 'validation time' },
      ],
    },
  },
  {
    id: 'research',
    when: '2025',
    title: 'Published and patented',
    detail:
      'Springer-published paper presented at CVR Conference 2025, NIT Goa. Five patents filed, three published.',
    caption: 'Patents & Springer',
    panel: {
      type: 'ip',
      filed: 5,
      published: 3,
      patents: [
        { kind: 'Design', number: '411148-001' },
        { kind: 'Utility', number: '202541073102' },
      ],
      patentNote: 'Terrain Scout, navigation architecture',
      publication: { title: 'Smart Parking System', venue: 'Springer · CVR Conference 2025, NIT Goa' },
    },
  },
  {
    id: 'sih-2025',
    when: '2025',
    title: 'Smart India Hackathon national finalist',
    detail: 'Reached the national finals of the Smart India Hackathon 2025.',
    caption: 'National finalist',
    photo: { width: 898, height: 599, alt: 'Team and mentors behind the SPARC demo table at the Smart India Hackathon' },
    panel: {
      type: 'type',
      lines: [
        { text: 'SIH 2025', kind: 'big' },
        { text: 'NATIONAL FINALIST', kind: 'caption' },
      ],
    },
  },
  {
    id: 'national-plastic',
    when: 'May 2026',
    title: 'Intern, National Plastic India Ltd, Patna',
    detail:
      'Machine control and industrial automation: PLCs on injection-moulding machines, operating logic and maintenance SOPs.',
    caption: 'National Plastic India',
    photo: { width: 161, height: 112, alt: 'National Plastic logo', logo: true },
    panel: {
      type: 'type',
      lines: [{ text: 'PLC · INJECTION MOULDING', kind: 'code' }],
    },
  },
];
