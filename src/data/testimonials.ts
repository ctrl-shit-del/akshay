export interface Testimonial {
  id: string;
  quote: string;
  name: string;
  role: string;
  organisation: string;
  /** How this person knows Akshay. */
  relationship: string;
  /** True for dummy content. The section refuses to render placeholders in production builds. */
  placeholder: boolean;
}

// PLACEHOLDER content only. Replace with real, attributed quotes before setting
// SHOW_TESTIMONIALS to true in config.ts.
export const testimonials: Testimonial[] = [
  {
    id: 'placeholder-1',
    quote:
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
    name: 'Name Surname',
    role: 'Role',
    organisation: 'Organisation',
    relationship: 'Relationship to Akshay',
    placeholder: true,
  },
  {
    id: 'placeholder-2',
    quote:
      'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    name: 'Name Surname',
    role: 'Role',
    organisation: 'Organisation',
    relationship: 'Relationship to Akshay',
    placeholder: true,
  },
  {
    id: 'placeholder-3',
    quote:
      'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
    name: 'Name Surname',
    role: 'Role',
    organisation: 'Organisation',
    relationship: 'Relationship to Akshay',
    placeholder: true,
  },
];
