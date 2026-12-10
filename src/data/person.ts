import portraitImg from '@/assets/portrait.png';
import portraitHeadImg from '@/assets/portrait-head.png';
export interface SocialLink {
  id: 'linkedin' | 'github';
  label: string;
  handle: string;
  href: string;
}

export interface Resume {
  id: 'hardware' | 'general' | 'product';
  /** Short label used on buttons. */
  label: string;
  /** Full descriptive title. */
  title: string;
  href: string;
}

export const person = {
  fullName: 'Thakur Akshayakumar Raj',
  shortName: 'Akshay',
  /** Nav/footer wordmark: name + mono "08" superscript. `short` is the <640px nav form. */
  wordmark: { name: 'Akshay Thakur', short: 'Akshay', num: '08' },
  /** Hero name, one entry per line. */
  nameLines: ['THAKUR', 'AKSHAYAKUMAR', 'RAJ.'],

  /** Used on /about. */
  eyebrow: 'ENGINEER / BUILDER / INNOVATOR',
  /** Home hero eyebrow: rendered as a pipeline with arrows between the steps. */
  pipeline: ['Circuits', 'Firmware', 'Intelligence'],
  positioning: 'Circuits → Firmware → Intelligence',
  heroIntro:
    'I build intelligent systems at the intersection of electronics, robotics and AI. From designing circuits and autonomous machines to developing data-driven products, I turn complex ideas into working solutions.',

  education: {
    degree: 'B.Tech Electronics and Computer Engineering',
    institution: 'VIT Chennai',
    period: '2023–2027',
    gpa: '8.05/10',
  },

  email: 'akshayk1129@gmail.com',

  socials: [
    {
      id: 'linkedin',
      label: 'LinkedIn',
      handle: 'thakur-akshayakumar-raj',
      href: 'https://www.linkedin.com/in/thakur-akshayakumar-raj',
    },
    {
      id: 'github',
      label: 'GitHub',
      handle: 'Akshayk1129',
      href: 'https://github.com/Akshayk1129',
    },
  ] satisfies SocialLink[],

  portrait: {
    // Transparent cut-out masters in src/assets; Astro builds sized WebP copies.
    src: portraitImg,
    head: portraitHeadImg,
    alt: 'Portrait of Thakur Akshayakumar Raj',
  },

  enter: {
    tagline: 'An engineer who thinks beyond conventional boundaries.',
    // After the tagline (the stage introduction), Enter Akshay speaks in first person.
    statement: 'I build things end to end, from the first circuit to the finished product.',
    summary: [
      "Most real engineering problems don't respect department boundaries. A rover that has to see needs a circuit, firmware and a model working as one, and that's the kind of problem I go looking for. I built my first one, Terrain Scout, in my first semester. It took 1st place at NIT Trichy and is now protected by two patents.",
      "Since then I've co-founded Namo Nirvana and taught a team to build robots together, validated defence hardware at DRDO, and filed five patents along the way. Circuits, firmware, intelligence, product: I work across the whole chain, because that's where things actually get built.",
    ],
  },

  /** /about hero statement (third person, under "Who is Akshay"). */
  aboutStatement: 'Meet the engineer behind the circuits, the intelligent machines and the products.',

  resumes: [
    {
      id: 'hardware',
      label: 'Hardware',
      title: 'Hardware / Electronics',
      href: '/resumes/Akshay_Resume_Hardware_Electronics.pdf',
    },
    {
      id: 'general',
      label: 'General',
      title: 'General (AI & Embedded)',
      href: '/resumes/Akshay_Resume_General_AI_Embedded.pdf',
    },
    {
      id: 'product',
      label: 'Product',
      title: 'Product Management',
      href: '/resumes/Akshay_Resume_Product_Management.pdf',
    },
  ] satisfies Resume[],
} as const;

export type Person = typeof person;
