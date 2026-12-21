import type { Organization, OrganizationKind, PinInput } from '../../src/shared/api';
import type { ListEntry } from './area-events';

export const KIND_TITLES: Record<OrganizationKind, string> = {
  community: 'Nonprofits, charities and community organizations',
  business: 'Cannabis-friendly businesses',
  publication: 'Local publications',
  cannabis: 'Cannabis organizations',
  government: 'Government offices and authorities',
};

export const COLLABORATOR_KINDS: OrganizationKind[] = ['community', 'business', 'publication', 'cannabis'];

export interface OrganizationGroup {
  kind: OrganizationKind;
  title: string;
  organizations: Organization[];
}

export function search(organizations: Organization[], typed: string): Organization[] {
  const words = typed.toLowerCase().split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return organizations;
  return organizations.filter((organization) => {
    const text = [organization.name, organization.about, organization.place, organization.phone, organization.email, KIND_TITLES[organization.kind]].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function grouped(organizations: Organization[]): OrganizationGroup[] {
  return COLLABORATOR_KINDS.map((kind) => ({ kind, title: KIND_TITLES[kind], organizations: organizations.filter((organization) => organization.kind === kind) })).filter(
    (group) => group.organizations.length > 0,
  );
}

export function offices(organizations: Organization[]): Organization[] {
  return organizations.filter((organization) => organization.kind === 'government');
}

export function emails(text: string): string[] {
  return (text.match(/[^\s@:;,]+@[^\s@:;,]+\.[A-Za-z]{2,}/g) ?? []).map((address) => address.replace(/\.$/, ''));
}

export function phoneHref(text: string): string | null {
  const full = /\b(\d{3})-(\d{3})-(\d{4})\b/.exec(text);
  const short = /\b[39]11\b/.exec(text);
  if (short !== null && (full === null || short.index < full.index)) return `tel:${short[0]}`;
  return full === null ? null : `tel:+1${full[1]}${full[2]}${full[3]}`;
}

export interface LinkedPart {
  text: string;
  href: string | null;
}

export function linked(text: string): LinkedPart[] {
  const pattern = /\b\d{3}-\d{3}-\d{4}\b|\b[39]11\b|[^\s@:;,]+@[^\s@:;,]+\.[A-Za-z]{2,}/g;
  const parts: LinkedPart[] = [];
  let from = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > from) parts.push({ text: text.slice(from, match.index), href: null });
    parts.push({ text: match[0], href: match[0].includes('@') ? `mailto:${match[0]}` : phoneHref(match[0]) });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), href: null });
  return parts;
}

export function contactText(organization: Organization): string {
  return [organization.phone, organization.email].filter((part) => part !== '').join('. ');
}

export function listEntry(organization: Organization): ListEntry {
  return {
    name: organization.name,
    about: organization.about,
    contact: contactText(organization).slice(0, 300),
    place: organization.place,
    held: '',
    attendance: '',
    audience: '',
    link: organization.link,
    note: '',
  };
}

export function pinInput(organization: Organization): PinInput {
  return {
    itemKey: `organization:${organization.id}`,
    title: organization.name.slice(0, 200),
    detail: [organization.about, organization.place, contactText(organization)].filter((part) => part !== '').join(' ').slice(0, 1000),
    path: '/',
  };
}
