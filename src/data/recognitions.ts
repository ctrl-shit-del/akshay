export interface Recognition {
  /** Also the optional image slug: /images/recognitions/<id>.jpg */
  id: string;
  /** Gold mono label above the title, e.g. "1st Place". */
  result: string;
  /** Card title: the event. */
  title: string;
  /**
   * Large outlined numeral behind the title. `null` = PLACEHOLDER, year not
   * supplied. A trailing "*" marks a running total ("to date").
   */
  year: string | null;
}

export const recognitions: Recognition[] = [
  { id: 'ingenium', result: '1st Place', title: "NIT Trichy, Pragyan '24", year: '2024' },
  { id: 'sih', result: 'National Finalist', title: 'Smart India Hackathon 2026', year: '2026' },
  { id: 'techfest-isro', result: 'Finalist', title: 'IIT Bombay Techfest, ISRO Robotics Challenge', year: '2024' },
  { id: 'technovation', result: '3rd Place', title: 'Technovation, Anna University', year: '2025' },
  { id: 'e-codathon', result: 'Winner', title: 'E-Codathon, Inter-VIT', year: '2025' },
  { id: 'digikey', result: 'Top 30', title: 'DigiKey Electronics Wings', year: '2025' },
  { id: 'research-ip', result: '5 Filed · 3 Published', title: 'Patents & Springer publication', year: '2026*' },
];
