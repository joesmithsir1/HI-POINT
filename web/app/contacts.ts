import type { Contact, ContactInput, Organization, OrganizationKind, PinInput } from '../../src/shared/api';

export const STARTER_KINDS = ['Artist', 'Brand representative', 'Chief executive', 'Community organizer', 'Government official', 'Media', 'Musician', 'Property owner', 'Vendor'];

export const BLANK_CONTACT: ContactInput = { name: '', role: '', organization: '', phone: '', email: '', website: '', address: '', other: '', note: '', kinds: [] };

export const NO_LETTER = '#';

export function letterOf(contact: Pick<Contact, 'name'>): string {
  const first = contact.name.trim().charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : NO_LETTER;
}

export function lettersUsed(contacts: Contact[]): string[] {
  return [...new Set(contacts.map(letterOf))].sort((a, b) => (a === NO_LETTER ? 1 : b === NO_LETTER ? -1 : a.localeCompare(b)));
}

export const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', NO_LETTER];

function sameKind(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

export function kindsInUse(contacts: Contact[]): Array<{ kind: string; total: number }> {
  const totals: Array<{ kind: string; total: number }> = [];
  for (const contact of contacts) {
    for (const kind of contact.kinds) {
      const found = totals.find((entry) => sameKind(entry.kind, kind));
      if (found === undefined) totals.push({ kind, total: 1 });
      else found.total += 1;
    }
  }
  return totals.sort((a, b) => b.total - a.total || a.kind.localeCompare(b.kind));
}

export function kindChoices(contacts: Contact[], chosen: string[]): string[] {
  const all = [...kindsInUse(contacts).map((entry) => entry.kind)];
  for (const kind of STARTER_KINDS) if (!all.some((entry) => sameKind(entry, kind))) all.push(kind);
  return all.filter((kind) => !chosen.some((entry) => sameKind(entry, kind))).sort((a, b) => a.localeCompare(b));
}

export function withKind(kinds: string[], typed: string): string[] {
  const kind = typed.trim().replace(/\s+/g, ' ');
  return kind === '' || kinds.some((entry) => sameKind(entry, kind)) ? kinds : [...kinds, kind];
}

export function withoutKind(kinds: string[], kind: string): string[] {
  return kinds.filter((entry) => !sameKind(entry, kind));
}

export interface ContactFilter {
  query: string;
  kind: string;
  letter: string;
}

export function search(contacts: Contact[], filter: ContactFilter): Contact[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter((word) => word !== '');
  return contacts.filter((contact) => {
    if (filter.kind !== '' && !contact.kinds.some((kind) => sameKind(kind, filter.kind))) return false;
    if (filter.letter !== '' && letterOf(contact) !== filter.letter) return false;
    const hay = [contact.name, contact.role, contact.organization, contact.phone, contact.email, contact.website, contact.address, contact.other, contact.note, ...contact.kinds].join(' ').toLowerCase();
    return words.every((word) => hay.includes(word));
  });
}

export function headline(contact: Pick<Contact, 'role' | 'organization'>): string {
  return [contact.role, contact.organization].filter((part) => part !== '').join(', ');
}

export function reachText(contact: Pick<Contact, 'phone' | 'email' | 'website' | 'other'>): string {
  return [contact.phone, contact.email, contact.website, contact.other].filter((part) => part !== '').join(' · ');
}

export function phoneHref(phone: string): string {
  const digits = phone.replace(/[^0-9+]/g, '');
  return digits.length >= 7 ? `tel:${digits}` : '';
}

export function partnerInput(contact: Contact): { name: string; organization: string; role: string; contact: string } {
  return { name: contact.name, organization: contact.organization, role: contact.role, contact: reachText(contact).slice(0, 200) };
}

export function pinInput(contact: Contact, path: string): PinInput {
  return { itemKey: `contact:${contact.id}`, title: [contact.name, headline(contact)].filter((part) => part !== '').join(', '), detail: [reachText(contact), contact.kinds.join(', ')].filter((part) => part !== '').join('. '), path };
}

export function inputOf(contact: Contact): ContactInput {
  const { name, role, organization, phone, email, website, address, other, note, kinds } = contact;
  return { name, role, organization, phone, email, website, address, other, note, kinds };
}

export const ORGANIZATION_CONTACT_KINDS: Record<OrganizationKind, string> = {
  community: 'Community organization',
  business: 'Business',
  person: 'Person',
  school: 'College',
  culture: 'Arts, science or parks',
  publication: 'Media',
  cannabis: 'Cannabis organization',
  government: 'Government office',
};

export function fromOrganization(organization: Organization): ContactInput {
  return {
    ...BLANK_CONTACT,
    name: organization.name.slice(0, 200),
    phone: organization.phone.slice(0, 200),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organization.email) ? organization.email : '',
    website: /^https:\/\/\S+$/.test(organization.link) ? organization.link.slice(0, 200) : '',
    address: organization.place.slice(0, 200),
    other: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organization.email) ? '' : organization.email.slice(0, 200),
    note: organization.about.slice(0, 4000),
    kinds: [ORGANIZATION_CONTACT_KINDS[organization.kind]],
  };
}

export function alreadySaved(contacts: Contact[], input: Pick<ContactInput, 'name' | 'organization'>): boolean {
  return contacts.some((contact) => contact.name.toLowerCase() === input.name.toLowerCase() && contact.organization.toLowerCase() === input.organization.toLowerCase());
}

export function contactsOfIdea(contacts: Contact[], ideaId: number): Contact[] {
  return contacts.filter((contact) => contact.ideas.some((idea) => idea.id === ideaId));
}

export function validate(input: ContactInput): string {
  if (input.name.trim() === '') return 'Enter the name.';
  if (input.email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return 'The email address is not complete.';
  if (input.website.trim() !== '' && !/^https:\/\/\S+$/.test(input.website.trim())) return 'The website must start with https://';
  return '';
}
