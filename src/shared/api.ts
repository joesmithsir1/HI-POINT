import type { CrosswordLine, CrosswordRules } from './crossword';

export interface SessionInfo {
  username: string;
  displayName: string;
  expiresAt: number;
  welcomeDue: boolean;
  managesAccounts: boolean;
}

export interface Person {
  id: number;
  username: string;
  name: string;
  manages: boolean;
  isSelf: boolean;
  createdAt: number;
  lastSignIn: number | null;
}

export interface NewPassword {
  username: string;
  password: string;
  people: Person[];
}

export interface VersionInfo {
  version: string;
}

export type SignInError = 'wrong_credentials' | 'locked' | 'bad_request';

export interface SignInFailure {
  error: SignInError;
  retryAfterSeconds?: number;
}

export interface Fact {
  slug: string;
  category: string;
  path: string;
  label: string;
  value: string;
  basis: string;
}

export interface Pin {
  id: number;
  itemKey: string;
  title: string;
  detail: string;
  path: string;
  note: string;
  createdAt: number;
  doneAt: number | null;
  copiedFrom: string;
}

export interface Todo {
  id: number;
  text: string;
  createdAt: number;
  doneAt: number | null;
  copiedFrom: string;
}

export type CalendarKind = 'event' | 'reminder';

export interface CalendarItem {
  id: number;
  kind: CalendarKind;
  title: string;
  onDate: string;
  atTime: string | null;
  note: string;
  createdAt: number;
  doneAt: number | null;
  copiedFrom: string;
}

export interface CalendarInput {
  kind: CalendarKind;
  title: string;
  onDate: string;
  atTime: string | null;
  note: string;
}

export interface JournalEntry {
  id: number;
  entryDate: string;
  text: string;
  createdAt: number;
  copiedFrom: string;
}

export interface Workspace {
  pins: Pin[];
  todos: Todo[];
  calendar: CalendarItem[];
  journal: JournalEntry[];
}

export interface Deal {
  id: number;
  category: string;
  brand: string;
  productName: string;
  formWeight: string;
  listPrice: number;
  promoPrice: number;
  percentOff: number;
  outTheDoorAdultUse: number;
  outTheDoorMedical: number;
}

export interface StoreDeals {
  store: string;
  milesFromHiPointe: number;
  singleItemsOnPromotion: number;
  productsListed: number;
  productsOnPromotion: number;
  productsOnOtherSale: number | null;
  menuAsOf: string | null;
  deepestPercentOff: number;
  alsoAtHiPointe: number;
  noSaleAtHiPointe: number;
  lowerThanHiPointeSale: number;
  deals: Deal[];
}

export interface StoreDeal extends Deal {
  store: string;
}

export interface CarriedDeal extends StoreDeal {
  hiPointeProducts: number;
  hiPointeListPrices: number[];
  hiPointePromoPrices: number[];
}

export interface DealsReport {
  capturedOn: string | null;
  stores: StoreDeals[];
  hiPointe: { productsListed: number; productsOnPromotion: number; productsOnOtherSale: number | null; menuAsOf: string | null } | null;
  largest: StoreDeal[];
  carried: CarriedDeal[];
  carriedTotal: number;
}

export interface StoreSummary {
  id: number;
  name: string;
  isHiPointe: boolean;
  address: string;
  milesFromHiPointe: number;
  servesMedical: boolean;
  hasPickup: boolean;
  hasDelivery: boolean;
  googleRating: number | null;
  googleReviewCount: number | null;
  googleRatingOn: string | null;
  menuCapturedOn: string | null;
  taxArea: string;
  adultUseTaxRate: number;
  medicalTaxRate: number;
  productsListed: number;
  productsOnPromotion: number;
  productsOnOtherSale: number | null;
  categories: Array<{ category: string; products: number }>;
}

export interface PricePoint {
  price: number;
  outTheDoorAdultUse: number;
  outTheDoorMedical: number;
  products: number;
}

export interface PricePointGroup {
  formWeight: string;
  list: PricePoint[];
  promotional: PricePoint[];
}

export interface PricePointCategory {
  category: string;
  groups: PricePointGroup[];
}

export interface MenuProduct {
  id: number;
  listingKey: string;
  category: string;
  brand: string;
  productName: string;
  form: string;
  weightOrSize: string;
  extractTier: string;
  flowerGrade: string;
  strainType: string;
  thc: number | null;
  thcUnit: string;
  isSingle: boolean;
  packCount: number | null;
  listPrice: number;
  promoPrice: number | null;
  listOutTheDoorAdultUse: number;
  listOutTheDoorMedical: number;
}

export interface MenuPage {
  total: number;
  page: number;
  pageSize: number;
  products: MenuProduct[];
}

export interface PromotionRow extends Deal {
  isSingle: boolean;
  onPromotion: boolean;
}

export interface PromotionPage {
  total: number;
  page: number;
  pageSize: number;
  promotions: PromotionRow[];
}

export type ProjectKind = 'event' | 'project';
export type ProjectStage = 'brainstorm' | 'plan' | 'final';
export type IdeaStatus = 'open' | 'kept' | 'set_aside';

export interface AccountName {
  id: number;
  name: string;
  isSelf: boolean;
}

export type ListKind = 'collaborators' | 'events';

export interface WorkListItem {
  id: number;
  name: string;
  about: string;
  contact: string;
  place: string;
  held: string;
  attendance: string;
  audience: string;
  link: string;
  note: string;
  doneAt: number | null;
}

export interface WorkList {
  id: number;
  kind: ListKind;
  title: string;
  copiedFrom: string;
  createdAt: number;
  updatedAt: number;
  items: WorkListItem[];
}

export type WorkspaceExtra = 'todos' | 'reminders' | 'events' | 'journal' | 'contacts';

export interface WorkspaceCopy {
  to: string;
  projects: number;
  lists: number;
  pins: number;
  todos: number;
  reminders: number;
  events: number;
  journal: number;
  contacts: number;
}

export interface ProjectSummary {
  id: number;
  kind: ProjectKind;
  title: string;
  goal: string;
  stage: ProjectStage;
  eventDate: string;
  copiedFrom: string;
  copyUnseen: boolean;
  ownerName: string;
  isOwner: boolean;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  ideas: number;
  materials: number;
  tasksDone: number;
  tasksTotal: number;
  budgetCents: number | null;
  memberNames: string[];
}

export interface ProjectMember {
  accountId: number;
  name: string;
  isOwner: boolean;
  isSelf: boolean;
}

export interface ProjectPartner {
  id: number;
  name: string;
  organization: string;
  role: string;
  contact: string;
}

export interface ProjectIdea {
  id: number;
  text: string;
  status: IdeaStatus;
  createdBy: string;
  createdAt: number;
}

export interface ProjectMaterial {
  id: number;
  itemKey: string;
  title: string;
  detail: string;
  path: string;
  note: string;
  addedBy: string;
  createdAt: number;
}

export interface ShoppingItem {
  id: number;
  name: string;
  url: string;
  priceCents: number | null;
  quantity: number;
  note: string;
  boughtAt: number | null;
  addedBy: string;
  createdAt: number;
}

export interface Picture {
  id: number;
  title: string;
  note: string;
  width: number;
  height: number;
  size: number;
  createdAt: number;
}

export const PICTURE_REF = (id: number): string => `picture:${id}`;
export const PICTURE_PATH = (id: number): string => `/api/pictures/${id}/image`;

export function pictureIdOf(refKey: string): number | null {
  const match = /^picture:([1-9][0-9]{0,9})$/.exec(refKey);
  return match === null ? null : Number(match[1]);
}

export interface ProjectSection {
  id: number;
  heading: string;
  body: string;
}

export const TASK_STATUSES = ['not_started', 'in_progress', 'waiting', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = { not_started: 'Not started', in_progress: 'In progress', waiting: 'Waiting', done: 'Done' };

export interface ProjectTask {
  id: number;
  text: string;
  ownerName: string;
  dueOn: string;
  status: TaskStatus;
  doneAt: number | null;
  createdAt: number;
}

export interface ProjectMilestone {
  id: number;
  title: string;
  onDate: string;
  doneAt: number | null;
  createdAt: number;
}

export interface ProjectCost {
  id: number;
  name: string;
  amountCents: number;
  paidAt: number | null;
  note: string;
  addedBy: string;
  createdAt: number;
}

export const SEARCH_KINDS = ['project', 'scenario', 'pin', 'list', 'contact', 'idea', 'picture', 'todo', 'reminder', 'event', 'journal'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export interface SearchHit {
  kind: SearchKind;
  key: string;
  title: string;
  detail: string;
  where: string;
  open: string;
  done: boolean;
}

export interface SearchResult {
  query: string;
  hits: SearchHit[];
  capped: SearchKind[];
}

export interface Deadline {
  kind: 'task' | 'milestone';
  id: number;
  projectId: number;
  projectTitle: string;
  title: string;
  onDate: string;
  ownerName: string;
}

export const PANEL_KINDS = ['note', 'plan', 'tasks', 'ideas', 'materials', 'material', 'partners', 'shopping', 'picture', 'timeline', 'budget'] as const;
export type PanelKind = (typeof PANEL_KINDS)[number];

export const BOARD = { columns: 12, minWidth: 2, minHeight: 2, maxHeight: 24, maxRow: 400 } as const;

export interface PanelRect {
  col: number;
  row: number;
  width: number;
  height: number;
}

export const DESK = { width: 4000, height: 3000, minWidth: 160, minHeight: 100, maxWidth: 1600, maxHeight: 1600 } as const;

export interface DeskPlace {
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}

export interface ProjectPanel extends PanelRect, DeskPlace {
  id: number;
  kind: PanelKind;
  refKey: string;
  title: string;
  body: string;
}

export const DESK_KINDS = ['note', 'pin', 'contact', 'idea', 'picture', 'list', 'scenario', 'promotion', 'project', 'todos', 'schedule'] as const;
export type DeskKind = (typeof DESK_KINDS)[number];

export interface DeskPiece extends DeskPlace {
  id: number;
  kind: DeskKind;
  refKey: string;
  title: string;
  body: string;
}

export interface Desk {
  pieces: DeskPiece[];
}

export interface ProjectShape {
  type: string;
  scale: string;
  reach: string;
  purposes: string[];
  parts: string[];
}

export interface ProjectShapeChange {
  id: number;
  text: string;
  changedBy: string;
  changedAt: number;
}

export type SpotKind = 'who' | 'where' | 'do' | 'promotion' | 'hear' | 'cost' | 'other';

export interface ProjectSpot {
  spot: number;
  kind: SpotKind;
  name: string;
}

export type ThingKind = 'material' | 'picture' | 'words';

export interface ProjectThing {
  id: number;
  spot: number | null;
  kind: ThingKind;
  refKey: string;
  title: string;
  detail: string;
}

export interface Project extends ProjectSummary {
  spots: ProjectSpot[];
  things: ProjectThing[];
  shape: ProjectShape | null;
  shapeChanges: ProjectShapeChange[];
  panels: ProjectPanel[];
  members: ProjectMember[];
  partners: ProjectPartner[];
  ideaList: ProjectIdea[];
  materialList: ProjectMaterial[];
  sections: ProjectSection[];
  tasks: ProjectTask[];
  shopping: ShoppingItem[];
  milestones: ProjectMilestone[];
  costs: ProjectCost[];
}

export interface PricePair {
  hiPointe: number;
  competitor: number;
}

export interface LowerPricedProduct {
  id: number;
  category: string;
  brand: string;
  formWeight: string;
  pieces: { hiPointe: number | null; competitor: number | null };
  list: PricePair;
  outTheDoorAdultUse: PricePair;
  outTheDoorMedical: PricePair;
}

export type MenuChangeKind = 'lower' | 'higher' | 'sale-started' | 'sale-changed' | 'sale-ended' | 'new' | 'back' | 'gone';

export interface MenuChange {
  id: number;
  store: string;
  onDate: string;
  kind: MenuChangeKind;
  category: string;
  brand: string;
  productName: string;
  formWeight: string;
  before: number | null;
  now: number | null;
  listPrice: number;
  hiPointeListPrice: number | null;
}

export interface MenuChangeStore {
  store: string;
  isHiPointe: boolean;
  milesFromHiPointe: number;
  menuAsOf: string;
  since: string | null;
  counts: Array<{ kind: MenuChangeKind; products: number; alsoHere: number }>;
}

export interface MenuChanges {
  days: number;
  stores: MenuChangeStore[];
  changes: MenuChange[];
}

export interface SaleMoves {
  storeId: number;
  days: number;
  moved: number;
}

export interface EdiblePrice {
  store: string;
  isHiPointe: boolean;
  milesFromHiPointe: number;
  menuAsOf: string;
  kind: string;
  thcMg: number;
  promotional: boolean;
  brand: string;
  productName: string;
  pieces: number | null;
  price: number;
  outTheDoorAdultUse: number;
  outTheDoorMedical: number;
  packages: number;
}

export interface EdibleValue {
  prices: EdiblePrice[];
  leftOut: Array<{ store: string; brand: string; productName: string; listed: string; pieces: number | null; price: number }>;
}

export interface HeadToHeadCategory {
  category: string;
  sharedProducts: number;
  hiPointeLower: number;
  samePrice: number;
  competitorLower: number;
}

export interface StrainComparison {
  hiPointe: number;
  competitor: number;
  shared: string[];
  onlyHiPointe: string[];
  onlyCompetitor: string[];
}

export interface HeadToHead {
  storeId: number;
  name: string;
  milesFromHiPointe: number;
  capturedOn: string;
  sharedProducts: number;
  hiPointeLower: number;
  samePrice: number;
  competitorLower: number;
  categories: HeadToHeadCategory[];
  lowerPriced: LowerPricedProduct[];
  strains: StrainComparison;
}

export type NeedId = 'ounce' | 'vape' | 'preRolls' | 'strong' | 'gram' | 'hash' | 'drinks' | 'cbn' | 'small' | 'late';

export interface MenuFitStore {
  id: number;
  name: string;
  isHiPointe: boolean;
  milesFromHiPointe: number;
  hasMenu: boolean;
  hours: string[] | null;
  needs: Record<Exclude<NeedId, 'late'>, number>;
  shelf: Record<string, { products: number; lowest: number }>;
}

export interface BuyingFactor {
  share: number;
  state: number;
  place: number;
}

export interface LocalBuying {
  district: number;
  districts: number;
  price: BuyingFactor;
  thc: BuyingFactor;
  strain: BuyingFactor;
}

export interface MenuFit {
  capturedOn: string | null;
  stores: MenuFitStore[];
  sales: { district: number; year: number; fromYear: number | null; categories: Array<{ category: string; share: number; change: number | null }> } | null;
  gaps: Array<{ category: string; brand: string; formWeight: string; price: number; lowest: number; lowestAt: string[] }>;
  missing: Array<{ category: string; brand: string; stores: number; products: number; lowest: number; carried: boolean }>;
  pricedOver: Array<{ category: string; share: number }>;
  bulk: Array<{ grams: number; off: number }>;
  ounces: Array<{ storeId: number; low: number; middle: number; high: number; lowest: number; highest: number }>;
  ounceBrands: Array<{ brand: string; products: number }>;
  buying: LocalBuying | null;
  priceComplaint: string;
  onlyHere: string[];
  drinks: Array<{ brand: string; products: number; lowest: number; highest: number }>;
  kinds: MenuKind[];
  selling: TypeSales[];
  best: BestSeller[];
  state: { month: string; categories: Array<{ category: string; sales: number; share: number; change: number }>; source: string; url: string } | null;
}

export interface PromotedProduct {
  storeId: number;
  category: string;
  brand: string;
  name: string;
  size: string;
  list: number;
  promo: number;
  percent: number;
}

export interface TodaysPromotions {
  stores: Array<{ id: number; name: string; isHiPointe: boolean; menuAsOf: string | null }>;
  products: PromotedProduct[];
}

export interface MenuKind {
  category: string;
  kind: string;
  size: string;
  at: Array<{ storeId: number; products: number; lowest: number; highest: number }>;
}

export interface TypeSales {
  category: string;
  split: string;
  label: string;
  share: number | null;
  change: number | null;
  area: string;
  period: string;
  source: string;
  url: string;
}

export interface BestSeller {
  category: string;
  rank: number;
  brand: string;
  product: string;
  kind: string;
  size: string;
  paid: number;
  asOf: string;
  source: string;
  url: string;
  at: Array<{ storeId: number; price: number }>;
  brandAt: number[];
}

export interface StoreSalesMonth {
  month: string;
  dollars: number;
  enteredBy: string;
}

export interface StoreMatches {
  lower: Array<{ storeId: number; category: string; brand: string; formWeight: string; price: number; theirs: number }>;
  brands: Array<{ storeId: number; category: string; brand: string; products: number; lowest: number; stores: number }>;
  names: Record<string, string>;
}

export interface ReviewMonth {
  month: string;
  reviewsToDate: number;
  ratingToDate: number;
}

export interface ReviewHistory {
  storeId: number;
  name: string;
  isHiPointe: boolean;
  googleRating: number | null;
  googleReviewCount: number | null;
  googleRatingOn: string | null;
  months: ReviewMonth[];
}

export interface CultivationLine {
  line: string;
  thcLow: number | null;
  thcHigh: number | null;
  eighthListPrice: number | null;
  listings: number;
}

export interface CultivationStrain {
  name: string;
  strainType: string;
  lines: CultivationLine[];
}

export interface CultivationStrains {
  brands: string[];
  capturedOn: string | null;
  strains: CultivationStrain[];
}

export interface CompanyRow {
  name: string;
  place: string;
  note: string;
}

export interface CompanyItem {
  id: number;
  label: string;
  value: string;
  detail: string;
  source: string;
  happenedOn: string;
  headline: boolean;
  rowsTitle: string;
  rows: CompanyRow[];
  updatedAt: number | null;
  updatedBy: string;
}

export interface CompanyItemInput {
  label: string;
  value: string;
  detail: string;
  source: string;
  happenedOn: string;
}

export interface CompanyChapter {
  slug: string;
  title: string;
  point: string;
  kind: 'facts' | 'timeline';
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
  items: CompanyItem[];
}

export type NewsScope = 'national' | 'missouri';

export interface NewsItem {
  id: number;
  source: string;
  title: string;
  url: string;
  publishedAt: number;
}

export interface NewsSourceState {
  name: string;
  attemptedAt: number | null;
  ok: boolean;
}

export interface NewsReport {
  national: NewsItem[];
  missouri: NewsItem[];
  sources: NewsSourceState[];
  stale: boolean;
}

export interface SiteStatus {
  checkedAt: number;
  database: { ok: boolean };
  menus: { ok: boolean; stores: number; storesCaptured: number; capturedOn: string | null };
  news: { ok: boolean; sources: number; sourcesRead: number; lastCheckedAt: number | null };
  daily: { ok: boolean; tried: number; current: number };
}

export interface UpdatePart {
  name: string;
  lastAt: number | null;
  loadedOn: string | null;
  triedAt: number | null;
  late: boolean;
}

export interface UpdateGroup {
  title: string;
  schedule: string;
  parts: UpdatePart[];
}

export interface Updates {
  groups: UpdateGroup[];
  byHand: Array<{ name: string; basis: string; on: string }>;
}

export interface CityEvent {
  key: string;
  name: string;
  place: string;
  cost: string;
  startsOn: string;
  endsOn: string;
  hours: string;
  repeats: boolean;
  festival: boolean;
  music: boolean;
  food: boolean;
  family: boolean;
  nearStore: boolean;
  link: string;
}

export interface CityEvents {
  readOn: string | null;
  events: CityEvent[];
}

export interface RegulationRow {
  id: number;
  cells: string[];
  doneAt: number | null;
  doneBy: string;
  factors: string[];
  filedBy: string;
  filedAt: number | null;
}

export const SCENARIO_LISTS = ['practice', 'documents', 'questions'] as const;
export type ScenarioList = (typeof SCENARIO_LISTS)[number];

export interface ScenarioItem {
  id: number;
  list: ScenarioList;
  text: string;
  doneAt: number | null;
  createdAt: number;
}

export interface SavedScenario {
  id: number;
  title: string;
  category: string;
  situation: string;
  factors: string[];
  notes: string;
  createdAt: number;
  updatedAt: number;
  items: ScenarioItem[];
}

export interface ScenarioFactor {
  slug: string;
  label: string;
}

export interface RegulationTopic {
  slug: string;
  title: string;
  point: string;
  basis: string;
  notes: string[];
  columns: string[];
  checkable: boolean;
  rows: RegulationRow[];
}

export interface RegulationArea {
  slug: string;
  title: string;
  point: string;
  basis: string;
  topics: RegulationTopic[];
}

export interface RegulationTerm {
  term: string;
  meaning: string;
  citedAs: string;
}

export interface RuleSummary {
  number: string;
  title: string;
}

export interface RuleSource {
  name: string;
  publishedOn: string;
  effectiveOn: string;
  url: string;
}

export interface Regulations {
  asOf: string;
  overview: string;
  citing: string;
  areas: RegulationArea[];
  terms: RegulationTerm[];
  rules: RuleSummary[];
  ruleSource: RuleSource | null;
  factors: ScenarioFactor[];
}

export interface RuleBlock {
  id: number;
  level: number;
  cite: string;
  kind: 'text' | 'note' | 'table';
  text: string;
  page: number;
}

export interface Rule extends RuleSummary {
  purpose: string;
  authority: string;
  page: number;
  sourceUrl: string;
  sourceNote: string;
  blocks: RuleBlock[];
}

export const RULE_PARTS: Array<[from: number, to: number]> = [
  [-99, 0],
  [1, 10],
  [11, 999],
];

export interface RuleText {
  rules: Rule[];
}

export interface PinInput {
  itemKey: string;
  title: string;
  detail: string;
  path: string;
}

export const LIMITS = {
  crosswordGames: 50,
  crosswordBoards: 500,
  crosswordTheme: 200,
  itemKey: 200,
  title: 200,
  detail: 1000,
  path: 600,
  note: 4000,
  todoText: 500,
  pinsPerAccount: 500,
  todosPerAccount: 500,
  calendarNote: 2000,
  calendarItemsPerAccount: 2000,
  journalText: 8000,
  journalEntriesPerAccount: 2000,
  journalEntriesShown: 100,
  dealsPerStore: 5,
  largestDeals: 10,
  carriedDeals: 12,
  newsShown: 12,
  pageSize: 30,
  phonePageSize: 12,
  exportPageSize: 100,
  searchText: 80,
  companyLabel: 120,
  companyValue: 600,
  companyDetail: 3000,
  companySource: 400,
  companyPoint: 600,
  companyItemsPerChapter: 200,
  promotionName: 120,
  promotionGives: 300,
  promotionWho: 300,
  promotionRules: 1000,
  housePromotions: 100,
  accounts: 20,
  displayName: 80,
  historyResults: 60,
  historyBeside: 24,
  areaEvents: 200,
  organizations: 300,
  projectTitle: 160,
  projectGoal: 2000,
  ideaText: 1000,
  sectionHeading: 160,
  sectionBody: 8000,
  taskText: 500,
  partnerField: 200,
  contactsPerAccount: 500,
  contactField: 200,
  contactNote: 4000,
  contactKind: 40,
  kindsPerContact: 8,
  projectsPerAccount: 200,
  listsPerAccount: 60,
  itemsPerList: 300,
  listTitle: 120,
  listText: 300,
  listNote: 1000,
  ideasPerProject: 500,
  ownIdeaTitle: 200,
  ownIdeasPerAccount: 500,
  ideasPerBuild: 20,
  plansPerAccount: 50,
  planPeriod: 60,
  shapeLabel: 60,
  shapeChoices: 20,
  spotsPerProject: 20,
  thingsPerProject: 300,
  stepsPerPlan: 12,
  itemsPerStep: 40,
  materialsPerProject: 300,
  sectionsPerProject: 60,
  startingItems: 20,
  tasksPerProject: 300,
  shoppingPerProject: 200,
  milestonesPerProject: 100,
  scenariosPerAccount: 100,
  scenarioItems: 300,
  scenarioSlug: 40,
  scenarioText: 500,
  searchMinimum: 2,
  searchHitsPerKind: 25,
  searchDetail: 160,
  costsPerProject: 200,
  priceCents: 100_000_000,
  quantity: 9999,
  picturesPerAccount: 100,
  pictureBytes: 300_000,
  pictureSide: 1600,
  partnersPerProject: 100,
  panelsPerProject: 40,
  deskPieces: 200,
  panelTitle: 120,
  panelBody: 4000,
  ideaCards: 400,
  ideaCardTitle: 120,
  ideaCardText: 600,
  passwordMin: 12,
  passwordMax: 200,
  aiKey: 400,
  aiModel: 200,
  aiMessage: 4000,
  aiChatsPerAccount: 200,
  aiMessagesPerChat: 200,
  aiTurnsSent: 20,
  aiChatTitle: 80,
  aiSuggestions: 20,
  aiScenarioRows: 400,
  aiScenarioBlocks: 60,
} as const;

export interface DistrictYear {
  year: number;
  sales: number;
  dispensaries: number;
  salesPerDispensary: number;
  concentration: number;
}

export interface DistrictCategory {
  year: number;
  category: string;
  salesMillions: number;
  share: number;
}

export interface District {
  district: number;
  area: string;
  holdsHiPointe: boolean;
  zipsOnMap: string[];
  years: DistrictYear[];
  categories: DistrictCategory[];
  factors: Record<string, number>;
  directJobs: number;
  supplierJobs: number;
  householdSpendingJobs: number;
  allJobs: number;
  tax2023Millions: number;
  tax2024Millions: number;
  tax2025Millions: number;
}

export interface PurchaseFactor {
  factor: string;
  share: number;
  mostImportant: number | null;
}

export interface MarketYear {
  year: number;
  dispensaries: number | null;
  dispensarySales: number | null;
  salesPerDispensary: number | null;
  cultivationGrams: number;
  cultivationLicenses: number;
  manufacturingSales: number;
  manufacturingLicenses: number;
  deliverySales: number | null;
  deliveryLicenses: number | null;
}

export interface MarketMonth {
  month: string;
  totalMillions: number;
  adultUseMillions: number;
  medicalMillions: number;
  basis: string;
}

export interface ConsumerSpending {
  category: string;
  allConsumers: number;
  adultUse: number | null;
  patients: number | null;
}

export interface SurveyAnswer {
  question: string;
  answers: string;
}

export interface Market {
  districts: District[];
  factors: PurchaseFactor[];
  years: MarketYear[];
  months: MarketMonth[];
  spending: ConsumerSpending[];
  survey: SurveyAnswer[];
}

export interface GroupSource {
  id: string;
  name: string;
  covers: string;
  url: string;
}

export interface GenerationSpending {
  name: string;
  born: string;
  ageFrom: number;
  ageTo: number;
  spendingShare: number;
  flower: number;
  vape: number;
  preRolls: number;
  concentrates: number;
  edibles: number;
  womenShare: number;
  sameBrandAgain: number;
  visitDollars: number | null;
  visitItems: number | null;
}

export interface AdultsByAge {
  ageGroup: string;
  thousands: number;
  women: number;
  men: number;
}

export interface GroupAnswer {
  who: 'all' | 'women' | 'men' | 'new';
  topic: string;
  answer: string;
  share: number;
  compared: number | null;
  sourceId: string;
}

export interface RivalCategory {
  store: string;
  milesFromHiPointe: number;
  menuAsOf: string | null;
  category: string;
  products: number;
  onPromotion: number;
  deepest: number;
}

export interface GroupOffer {
  matches: 'age' | 'category' | 'first visit' | 'ticket';
  value: string;
  name: string;
  gives: string;
  who: string;
}

export interface TargetFinding {
  topic: 'choose' | 'avoid' | 'when' | 'reach';
  sex: 'any' | 'women' | 'men';
  ageFrom: number;
  ageTo: number;
  finding: string;
  sourceId: string;
}

export interface PriceLine {
  category: string;
  brand: string;
  formWeight: string;
  listPrice: number;
  lowestPrice: number;
  lowestAt: string;
  products: number;
}

export interface RivalHours {
  latitude: number;
  longitude: number;
  hours: string[];
}

export interface ScheduledOffer {
  name: string;
  gives: string;
  days: string;
  startsAt: string;
  endsAt: string;
}

export interface BestTargetsData {
  findings: TargetFinding[];
  lines: PriceLine[];
  ownProducts: Record<string, number>;
  rivalHours: RivalHours[];
  offers: ScheduledOffer[];
  buying: LocalBuying | null;
  priceComplaint: string;
  onlyHere: number;
  patients: { patient: number; adultUse: number; month: string; share: number; monthBefore: string; shareBefore: number; patientTax: number; adultUseTax: number } | null;
}

export interface MenuForm {
  category: string;
  form: string;
  products: number;
}

export interface StoreStanding {
  store: string;
  isHiPointe: boolean;
  hours: string[] | null;
  flowers: number;
  flowersAt25: number;
  flowersAt30: number;
  strains: number;
  shared: number;
  hiPointeLower: number;
  samePrice: number;
  competitorLower: number;
}

export interface CustomerGroups {
  sources: GroupSource[];
  generations: GenerationSpending[];
  adults: AdultsByAge[];
  reasons: Array<{ reason: string; share: number }>;
  offers: GroupOffer[];
  menu: MenuForm[];
  menuAsOf: string | null;
  answers: GroupAnswer[];
  figures: Record<string, number>;
  firstVisitOffers: GroupOffer[];
  ticketOffers: GroupOffer[];
  standing: StoreStanding[];
  rivals: RivalCategory[];
}

export const OWN_IDEAS_THEME = 'Our own ideas';

export interface IdeaCard {
  id: number;
  theme: string;
  title: string;
  idea: string;
  basis: string;
  rule: string;
  path: string;
  origin: string;
  addedBy: string | null;
  setAside: boolean;
  pictureId: number | null;
}

export interface IdeaDeck {
  themes: string[];
  cards: IdeaCard[];
}

export interface AreaMeasures {
  population: number;
  adults21Plus: number;
  households: number;
  medianHouseholdIncome: number | null;
  perCapitaIncome: number | null;
  medianGrossRent: number | null;
  medianHomeValue: number | null;
  shareAdults2134: number | null;
  shareAdults3554: number | null;
  shareAdults5564: number | null;
  shareAdults65Plus: number | null;
  shareBachelorsOrHigher: number | null;
  shareHouseholdsIncome150kPlus: number | null;
  shareBelowPoverty: number | null;
  shareRenterHouseholds: number | null;
  shareHouseholdsNoVehicle: number | null;
  shareCommuteWalk: number | null;
  shareCommuteTransit: number | null;
  shareWorkFromHome: number | null;
  shareWhite: number | null;
  shareBlack: number | null;
  shareAsian: number | null;
  shareHispanic: number | null;
  estimatedConsumers: number;
  estimatedSpendSalesPerAdult: number;
  estimatedSpendSurvey: number;
  consumersSmoke: number | null;
  consumersVape: number | null;
  consumersDab: number | null;
  consumersEat: number | null;
  consumersDaily: number | null;
  consumers2134: number | null;
  consumers3554: number | null;
  consumers5564: number | null;
  consumers65Plus: number | null;
}

export type MeasureKey = keyof AreaMeasures;

export type UseRateKind = 'all' | 'age' | 'sex' | 'education' | 'race';

export interface UseRate {
  kind: UseRateKind;
  label: string;
  currentUse: number;
  dailyUse: number;
  smoke: number;
  eat: number;
  vape: number;
  dab: number;
}

export interface UseRateSource {
  name: string;
  surveyYear: number;
  publishedOn: string;
  covers: string;
  url: string;
}

export interface ZipArea extends AreaMeasures {
  zip: string;
  milesFromHiPointe: number;
  labelLatitude: number;
  labelLongitude: number;
}

export interface DemographicArea extends AreaMeasures {
  name: string;
  kind: 'area' | 'combined' | 'comparison';
  estimatedConsumersLow: number;
  estimatedConsumersHigh: number;
}

export interface MapDispensary {
  license: string;
  name: string;
  address: string;
  city: string;
  zip: string;
  latitude: number;
  longitude: number;
}

export interface MapStore {
  id: number;
  name: string;
  isHiPointe: boolean;
  latitude: number;
  longitude: number;
  miles: number;
}

export interface Demographics {
  zips: ZipArea[];
  areas: DemographicArea[];
  stores: MapStore[];
  dispensaries: MapDispensary[];
  dispensariesOnStateList: number;
  useRates: UseRate[];
  useSource: UseRateSource | null;
}

export interface ContactInput {
  name: string;
  role: string;
  organization: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  other: string;
  note: string;
  kinds: string[];
}

export interface ContactIdea {
  id: number;
  title: string;
}

export interface Contact extends ContactInput {
  id: number;
  copiedFrom: string;
  createdAt: number;
  updatedAt: number;
  ideas: ContactIdea[];
}

export const CONTACT_TEXT_FIELDS = ['role', 'organization', 'phone', 'email', 'website', 'address', 'other'] as const;

export type Sport = 'baseball' | 'hockey' | 'soccer';

export interface TeamGame {
  id: number;
  onDate: string;
  atTime: string | null;
  opponent: string;
  home: boolean;
  teamScore: number | null;
  opponentScore: number | null;
}

export interface TeamStanding {
  position: number;
  club: string;
  isTeam: boolean;
  wins: number;
  losses: number;
  extra: number | null;
  points: number | null;
}

export interface Team {
  id: number;
  key: string;
  name: string;
  sport: Sport;
  league: string;
  venue: string;
  season: string;
  scheduleBasis: string;
  scheduleUrl: string;
  standingsTitle: string;
  standingsReadOn: string;
  standingsBasis: string;
  rankedBy: 'points' | 'wins';
  extraLabel: string;
  games: TeamGame[];
  standings: TeamStanding[];
}

export interface MarketDispensary {
  name: string;
  storeName: string;
  ownershipGroup: string | null;
  isHiPointe: boolean;
  nearest: boolean;
  promotionPercent: number;
  discountLowPercent: number | null;
  discountHighPercent: number | null;
  flowerStrains: number;
  listings: number;
  capturedOn: string;
}

export interface MarketCategory {
  category: string;
  percent: number;
  listings: number | null;
}

export interface MarketFlowerPrice {
  weight: string;
  price: number;
  product: string;
  soldAt: string;
  standing: 'lowest' | 'between' | 'highest';
}

export interface FlowerSpan {
  weight: string;
  lowest: number;
  highest: number;
}

export interface StLouisMarket {
  capturedOn: string;
  listings: number;
  brands: number;
  commonBrandCount: number;
  commonBrandDispensaries: number;
  commonBrands: string[];
  commonBrandsNotHere: string[];
  dispensariesRead: number;
  dispensaries: MarketDispensary[];
  categories: MarketCategory[];
  flowerPrices: MarketFlowerPrice[];
  hiPointeFlower: FlowerSpan[];
}

export interface Company {
  id: number;
  company: string;
  tradesAs: string[];
  ownershipGroup: string;
  homeBase: string;
  brands: string[];
  cultivation: string;
  cultivationLocation: string;
  basis: string;
}

export interface AreaDispensary {
  id: number;
  license: string;
  nameOnStateRecord: string;
  tradesAs: string;
  ownershipGroup: string;
  operator: string;
  growsOwnFlower: string;
  address: string;
  city: string;
  county: string;
  phone: string;
  milesFromHiPointe: number | null;
  details: DispensaryDetails | null;
}

export const SERVICE_ANSWERS = ['yes', 'no', 'not stated'] as const;
export type ServiceAnswer = (typeof SERVICE_ANSWERS)[number];

export interface DispensaryDetailsInput {
  hours: string[] | null;
  driveThrough: ServiceAnswer;
  delivery: ServiceAnswer;
  deliveryArea: string;
  onlinePickup: ServiceAnswer;
}

export interface DispensaryDetails extends DispensaryDetailsInput {
  hoursConfirmed: boolean;
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
}

export const COMPANY_DETAIL_KINDS = ['leader', 'partnership', 'event'] as const;
export type CompanyDetailKind = (typeof COMPANY_DETAIL_KINDS)[number];

export interface CompanyDetail {
  id: number;
  companyId: number;
  kind: CompanyDetailKind;
  what: string;
  detail: string;
  asOf: string;
}

export interface CultivationLicense {
  id: number;
  originalLicensee: string;
  address: string;
  operatorToday: string;
  brandGrown: string;
}

export interface AreaBrand {
  id: number;
  brand: string;
  maker: string;
  ownershipGroup: string;
  makerGrowsInMissouri: string;
}

export interface CompanyDirectory {
  stateMapUpdatedOn: string | null;
  companies: Company[];
  dispensaries: AreaDispensary[];
  licenses: CultivationLicense[];
  brands: AreaBrand[];
  details: CompanyDetail[];
}

export type HousePromotionKind = 'schedule' | 'customer' | 'rewards' | 'bulk' | 'program';

export const HOUSE_PROMOTION_KINDS: HousePromotionKind[] = ['schedule', 'customer', 'rewards', 'bulk', 'program'];

export interface HousePromotionInput {
  kind: HousePromotionKind;
  name: string;
  gives: string;
  days: string;
  startsAt: string;
  endsAt: string;
  who: string;
  rules: string;
  source: string;
}

export interface HousePromotion extends HousePromotionInput {
  id: number;
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
}

export interface HousePromotionRule {
  id: number;
  rule: string;
  source: string;
  asOf: string;
}

export interface HousePromotions {
  promotions: HousePromotion[];
  rules: HousePromotionRule[];
}

export type ReviewTone = 'praise' | 'complaint';

export interface ReviewPoint {
  subject: string;
  mentions: number | null;
  detail: string;
}

export interface ReviewExample {
  summary: string;
  excerpt: string;
}

export interface StoreVoice {
  storeId: number;
  name: string;
  isHiPointe: boolean;
  reviewsRead: number;
  positive: number;
  negative: number;
  namingStaff: number;
  praisedMost: string;
  complainedMost: string;
  lead: string;
  praise: ReviewPoint[];
  complaints: ReviewPoint[];
  praiseExamples: ReviewExample[];
  complaintExamples: ReviewExample[];
}

export interface ReviewFinding {
  title: string;
  detail: string;
}

export interface CustomerReviews {
  throughOn: string | null;
  reviewsRead: number;
  stores: StoreVoice[];
  atEveryStore: ReviewFinding[];
  storeToStore: ReviewFinding[];
}

export type TrafficKind = 'highway' | 'ramp' | 'street';

export interface TrafficCount {
  id: number;
  kind: TrafficKind;
  road: string;
  stretch: string;
  milesFromStore: number;
  passesStore: boolean;
  vehiclesPerDay: number;
  directions: Array<{ name: string; vehiclesPerDay: number }>;
}

export interface TrafficHourRow {
  direction: 'Eastbound' | 'Westbound';
  weekday: number;
  days: number;
  vehicleSums: number[];
}

export interface TrafficCounter {
  road: string;
  place: string;
  milesFromStore: number;
  stations: string;
  firstDay: string;
  lastDay: string;
  days: number;
  monthsMissing: string;
  source: string;
  rows: TrafficHourRow[];
}

export interface Traffic {
  countYear: number | null;
  source: string;
  readOn: string | null;
  counts: TrafficCount[];
  counter: TrafficCounter | null;
}

export interface AreaEventInput {
  name: string;
  held: string;
  startsOn: string;
  endsOn: string;
  place: string;
  attendance: string;
  audience: string;
  about: string;
  organizer: string;
  cost: string;
  link: string;
  source: string;
  cannabis: boolean;
}

export interface AreaEvent extends AreaEventInput {
  id: number;
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
}

export const ORGANIZATION_KINDS = ['business', 'person', 'community', 'school', 'culture', 'cannabis', 'publication', 'government'] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

export const CANNABIS_TIES = ['worked', 'tied', 'unknown'] as const;
export type CannabisTie = (typeof CANNABIS_TIES)[number] | '';

export interface OrganizationInput {
  kind: OrganizationKind;
  name: string;
  about: string;
  place: string;
  phone: string;
  email: string;
  link: string;
  source: string;
  tie: CannabisTie;
  tieText: string;
  wayIn: string;
}

export interface Organization extends OrganizationInput {
  id: number;
  asOf: string;
  updatedAt: number | null;
  updatedBy: string;
}

export interface CrosswordGame {
  id: number;
  title: string;
  theme: string;
  rules: CrosswordRules;
  closedAt: number | null;
  createdBy: string;
  createdAt: number;
  boards: number;
}

export interface CrosswordBoard {
  id: number;
  gameId: number;
  lines: CrosswordLine[];
  player: string;
  addedBy: string;
  addedAt: number;
}

export interface CrosswordGames {
  games: CrosswordGame[];
}

export interface CrosswordGameDetail {
  game: CrosswordGame;
  boards: CrosswordBoard[];
}

export interface OwnIdea {
  id: number;
  title: string;
  note: string;
  projectIds: number[];
  createdAt: number;
}

export interface PlanItem {
  id: number;
  ideaId: number | null;
  projectId: number | null;
}

export interface PlanStep {
  id: number;
  title: string;
  period: string;
  items: PlanItem[];
}

export interface LongPlan {
  id: number;
  title: string;
  goal: string;
  steps: PlanStep[];
}

export interface Plans {
  ideas: OwnIdea[];
  plans: LongPlan[];
}

export interface ReadyProject {
  id: number;
  kind: 'event' | 'project';
  title: string;
  goal: string;
  sections: string[];
  materials: string[];
  projectId: number | null;
}

export const AI_PROVIDERS = [
  { id: 'openai', label: 'OpenAI (ChatGPT)' },
  { id: 'xai', label: 'xAI (Grok)' },
  { id: 'anthropic', label: 'Anthropic (Claude)' },
  { id: 'google', label: 'Google (Gemini)' },
  { id: 'meta', label: 'Meta' },
] as const;

export type AiProvider = (typeof AI_PROVIDERS)[number]['id'];

export interface AiSettings {
  serverReady: boolean;
  provider: AiProvider | null;
  keyEnd: string;
  model: string;
  webSearch: boolean;
  enabled: boolean;
}

export interface AiModel {
  id: string;
  name: string;
}

export interface AiModels {
  models: AiModel[];
}

export interface AiSource {
  title: string;
  url: string;
}

export interface AiMessage {
  id: number;
  role: 'person' | 'assistant';
  text: string;
  sources: AiSource[];
  dataUsed: string[];
  suggestions: AiSuggestion[];
  suggestionsUnread: number;
  provider: string;
  model: string;
  createdAt: number;
}

export const AI_SUGGESTION_KINDS = [
  'task', 'task_change', 'idea', 'note', 'section', 'milestone', 'cost', 'shopping', 'person', 'part',
  'todo', 'reminder', 'event', 'journal', 'contact', 'list_entry', 'place', 'idea_card', 'project',
] as const;
export type AiSuggestionKind = (typeof AI_SUGGESTION_KINDS)[number];

export interface AiSuggestion {
  kind: AiSuggestionKind;
  label: string;
  where: string;
  title: string;
  details: string[];
  state: 'open' | 'added' | 'declined';
  path: string;
}

export type AiDesk = '' | 'mine' | 'project';

export interface AiChatSummary {
  id: number;
  kind: 'chat' | 'scenario';
  desk: AiDesk;
  projectId: number | null;
  title: string;
  updatedAt: number;
}

export interface AiChats {
  chats: AiChatSummary[];
}

export interface AiScenarioSource {
  tag: string;
  label: string;
  path: string;
  blockId: number | null;
}

export interface AiScenarioInfo {
  label: string;
  endedAt: number | null;
  sources: AiScenarioSource[];
}

export interface AiChat {
  id: number;
  kind: 'chat' | 'scenario';
  desk: AiDesk;
  projectId: number | null;
  title: string;
  scenario: AiScenarioInfo | null;
  messages: AiMessage[];
}

export type AiFailure = 'project_gone' | 'already_added' | 'not_added' | 'ai_off' | 'scenario_ended' | 'server_not_ready' | 'key_unreadable' | 'key_refused' | 'model_missing' | 'provider_busy' | 'provider_failed' | 'provider_unreachable';

export interface TrackedListing {
  storeId: number;
  listingKey: string;
  category: string;
  brand: string;
  productName: string;
  formWeight: string;
  listPrice: number;
  promoPrice: number | null;
  firstSeenOn: string;
  goneOn: string | null;
  changes: number;
}

export interface PriceHistorySearch {
  total: number;
  listings: TrackedListing[];
}

export interface HistoryPrice {
  price: number;
  outTheDoorAdultUse: number;
  outTheDoorMedical: number;
}

export interface HistoryPoint {
  onDate: string;
  list: HistoryPrice;
  promo: HistoryPrice | null;
}

export interface HistoryLine extends TrackedListing {
  store: string;
  isHiPointe: boolean;
  seenThrough: string;
  points: HistoryPoint[];
}

export interface PriceHistory {
  chosen: HistoryLine;
  beside: HistoryLine[];
}

export interface LicenseChange {
  onDate: string;
  license: string;
  kind: 'new' | 'moved' | 'renamed' | 'gone' | 'back';
  name: string;
  place: string;
  inArea: boolean;
  before: string;
  now: string;
}

export interface StateDocument {
  title: string;
  link: string;
  firstSeenOn: string;
  isNew: boolean;
}

export interface StateRules {
  effectiveOn: string;
  link: string;
  draft: string;
  proposed: string;
  readOn: string;
  siteEffectiveOn: string;
}

export interface StateChanges {
  today: string;
  rules: StateRules | null;
  documents: StateDocument[];
  licenses: LicenseChange[];
}
