export interface LinkGroup {
  title: string;
  links: Array<{ label: string; href: string }>;
}

export const LINK_GROUPS: LinkGroup[] = [
  {
    title: 'Hi-Pointe Cannabis',
    links: [
      { label: 'Website', href: 'https://hi-pointecannabis.com/' },
      { label: 'Menu', href: 'https://hi-pointecannabis.com/shop/' },
    ],
  },
  {
    title: 'Missouri Division of Cannabis Regulation',
    links: [
      { label: 'Division home page', href: 'https://health.mo.gov/safety/cannabis' },
      { label: 'Rules and law', href: 'https://health.mo.gov/business-professionals/cannabis-regulation/rules-and-law' },
    ],
  },
];
