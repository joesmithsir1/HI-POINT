export interface OutLink {
  label: string;
  href: string;
}

export const MENU_LINK: OutLink = { label: 'Hi-Pointe menu', href: 'https://hi-pointecannabis.com/shop/' };

export const STATE_LINKS: OutLink[] = [
  { label: 'Missouri Division of Cannabis Regulation', href: 'https://health.mo.gov/safety/cannabis' },
  { label: 'The state’s rules and law page', href: 'https://health.mo.gov/business-professionals/cannabis-regulation/rules-and-law' },
];
