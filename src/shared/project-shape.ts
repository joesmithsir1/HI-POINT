import type { ProjectShape } from './api';

export interface ShapeOption {
  label: string;
  hint: string;
}

export interface ShapePart extends ShapeOption {
  prompts: string[];
  material?: { itemKey: string; title: string; detail: string; path: string };
}

export const EVENT_TYPE = 'An event';
export const YEARS_SCALE = 'Several years';

export const SHAPE_TYPES: ShapeOption[] = [
  { label: EVENT_TYPE, hint: 'It happens on a day, and people come' },
  { label: 'Something for the community', hint: 'It helps people or adds to St. Louis' },
  { label: 'Working with someone', hint: 'Another business, an artist or a group' },
  { label: 'A product or release', hint: 'Something made and sold' },
  { label: 'Something in the store', hint: 'What people see or do when they come in' },
];

export const SHAPE_SCALES: ShapeOption[] = [
  { label: 'One day', hint: 'One date and a short list' },
  { label: 'A few weeks', hint: 'A start and an end' },
  { label: 'A few months', hint: 'Time to plan and prepare' },
  { label: 'A year', hint: 'It grows as it goes' },
  { label: YEARS_SCALE, hint: 'Steps, each one its own project' },
];

export const SHAPE_REACHES: ShapeOption[] = [
  { label: 'Our store', hint: 'Customers and staff' },
  { label: 'The neighborhood', hint: 'Hi-Pointe and Dogtown' },
  { label: 'St. Louis', hint: 'The whole city' },
  { label: 'Beyond St. Louis', hint: 'The region, the state or farther' },
];

export const SHAPE_PURPOSES: ShapeOption[] = [
  { label: 'Help people', hint: '' },
  { label: 'Make St. Louis better', hint: '' },
  { label: 'Build relationships', hint: '' },
  { label: 'Support artists', hint: '' },
  { label: 'Support small businesses', hint: '' },
  { label: 'Get people talking', hint: '' },
  { label: 'Bring new people in', hint: '' },
  { label: 'Thank our customers', hint: '' },
  { label: 'Sell something', hint: '' },
];

const PARTS_FIRST: Record<string, string[]> = {
  [EVENT_TYPE]: ['A public event', 'Artists', 'Music', 'Food and drink', 'Our staff', 'Our customers'],
  'Something for the community': ['Our staff', 'Our customers', 'Another business', 'Raising money', 'Artists', 'A public event'],
  'Working with someone': ['Another business', 'Artists', 'Our staff', 'A product', 'A public event', 'Press and social media'],
  'A product or release': ['A product', 'Another business', 'Artists', 'Press and social media', 'Our customers', 'Something free or discounted'],
  'Something in the store': ['Our customers', 'Our staff', 'Artists', 'Another business', 'Something free or discounted', 'A product'],
};

const ALLIES = (detail: string) => ({ itemKey: 'shape:allies', title: 'Allies and offices', detail, path: '/organizations' });

export const SHAPE_PARTS: ShapePart[] = [
  { label: 'Artists', hint: '', prompts: ['Who', 'What they make', 'What they get'], material: ALLIES('People, businesses, charities and offices, with contacts') },
  { label: 'Music', hint: '', prompts: ['Who plays', 'Where', 'What they need'] },
  { label: 'Food and drink', hint: '', prompts: ['Who makes it', 'What is served', 'What they need'] },
  { label: 'Another business', hint: '', prompts: ['Who', 'What they need', 'What we need'], material: ALLIES('People, businesses, charities and offices, with contacts') },
  { label: 'Our staff', hint: '', prompts: ['Who', 'What they do', 'When'] },
  { label: 'Our customers', hint: '', prompts: ['How they find out', 'What they do', 'What they remember'] },
  { label: 'Raising money', hint: '', prompts: ['What it is for', 'How people give', 'What we publish'] },
  {
    label: 'A public event',
    hint: '',
    prompts: ['Where', 'When', 'How many people', 'Permits'],
    material: { itemKey: 'shape:city-events', title: 'City rules for events on streets and in parks', detail: 'When a permit is needed, how early to apply, and insurance', path: '/missouri-regulations/city-of-st-louis/public-events' },
  },
  {
    label: 'Marijuana at the event',
    hint: '',
    prompts: ['What is planned', 'Where', 'What the rules allow'],
    material: { itemKey: 'shape:events', title: 'Events and consumption rules', detail: 'What each kind of event allows', path: '/missouri-regulations/events-and-consumption' },
  },
  {
    label: 'Something free or discounted',
    hint: '',
    prompts: ['What', 'Who gets it', 'What it costs us'],
    material: { itemKey: 'shape:promotions', title: 'Promotions, discounts and free product rules', detail: 'What Missouri allows', path: '/missouri-regulations/promotions-discounts-and-free-product' },
  },
  {
    label: 'A product',
    hint: '',
    prompts: ['What it is', 'Who makes it', 'How many', 'What it costs'],
    material: { itemKey: 'shape:packaging', title: 'Packaging, labeling and product design rules', detail: 'What a package can look like, and state approval', path: '/missouri-regulations/packaging-labeling-and-product-design' },
  },
  {
    label: 'Press and social media',
    hint: '',
    prompts: ['The story in one sentence', 'Who to tell first', 'When'],
    material: { itemKey: 'shape:advertising', title: 'Advertising and marketing rules', detail: 'What an ad may say', path: '/missouri-regulations/advertising-and-marketing' },
  },
];

export const partsFor = (type: string): ShapePart[] => {
  const first = PARTS_FIRST[type] ?? [];
  return [...first.flatMap((label) => SHAPE_PARTS.filter((part) => part.label === label)), ...SHAPE_PARTS.filter((part) => !first.includes(part.label))];
};

export const EMPTY_SHAPE: ProjectShape = { type: '', scale: '', reach: '', purposes: [], parts: [] };

export const isShaped = (shape: ProjectShape): boolean => shape.type !== '' || shape.scale !== '' || shape.reach !== '' || shape.purposes.length > 0 || shape.parts.length > 0;

export const partOf = (label: string): ShapePart | undefined => SHAPE_PARTS.find((part) => part.label === label);

export const blankSection = (label: string): string => (partOf(label)?.prompts ?? []).map((prompt) => `${prompt}:`).join('\n\n');

export function shapeChanges(before: ProjectShape, after: ProjectShape): string[] {
  const lines: string[] = [];
  const single = (name: string, from: string, to: string): void => {
    if (from === to) return;
    lines.push(from === '' ? `${name}: ${to}` : to === '' ? `${name}: no longer ${from}` : `${name}: from ${from} to ${to}`);
  };
  const several = (name: string, from: string[], to: string[]): void => {
    const added = to.filter((entry) => !from.includes(entry));
    const gone = from.filter((entry) => !to.includes(entry));
    if (added.length > 0) lines.push(`${name} added: ${added.join(', ')}`);
    if (gone.length > 0) lines.push(`${name} taken out: ${gone.join(', ')}`);
  };
  single('Kind', before.type, after.type);
  single('Length', before.scale, after.scale);
  single('Reach', before.reach, after.reach);
  several('Purpose', before.purposes, after.purposes);
  several('Pieces', before.parts, after.parts);
  return lines;
}
