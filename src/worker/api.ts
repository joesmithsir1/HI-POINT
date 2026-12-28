import { aiRoute } from './ai';
import { deskRoute } from './desk';
import { areaEventsRoute } from './area-events';
import { readCityEvents } from './city-events';
import { centralDay } from './daily-reads';
import { readUpdates } from './updates';
import { readBestTargets } from './best-targets';
import { organizationsRoute } from './organizations';
import { contactsRoute } from './contacts';
import { scenariosRoute } from './scenarios';
import { crosswordRoute } from './crossword';
import { readyProjectsRoute } from './ready-projects';
import { picturesRoute } from './pictures';
import { addCalendarItem, updateCalendarItem } from './calendar';
import { readCompany, writeCompany } from './company';
import { readCultivationStrains, readCustomerReviews, readHeadToHead, readReviews } from './competitors';
import { readEdibleValue } from './edible-value';
import { readMenuFit } from './menu-fit';
import { readMenuChanges } from './menu-changes';
import { readCustomerGroups } from './customer-groups';
import { readDemographics } from './demographics';
import { readTeams } from './teams';
import { searchWorkspace } from './search';
import { listDeals } from './deals';
import type { Env } from './env';
import { ideaCardsRoute } from './idea-cards';
import { isSameOrigin, json, readJsonObject } from './http';
import { badRequest, notFound, removeRow, type AccountTable } from './input';
import { addJournalEntry, updateJournalEntry } from './journal';
import { housePromotionsRoute } from './house-promotions';
import { listsRoute } from './lists';
import { readMarket } from './market';
import { readNews, refreshNextSource } from './news';
import { markRegulationRow, readRegulations, readRuleText } from './regulations';
import { changePassword, confirmPassword } from './password-change';
import { savedAnswer } from './saved-answers';
import { markWelcomePlayed, type Session } from './sessions';
import { peopleRoute } from './people';
import { priceHistoryRoute } from './price-history';
import { plansRoute } from './plans';
import { listAccountNames, projectsRoute, readDeadlines } from './projects';
import { copyWorkspace, findRecipient, readExtras } from './sharing';
import { readCompanyDirectory, readStLouisMarket, writeDispensaryDetails } from './st-louis';
import { named } from './scheduled';
import { readStateChanges } from './state-checks';
import { readStatus } from './status';
import { readStoreMatches } from './store-matches';
import { readStoreSales, storeSalesRoute } from './store-sales';
import { listStores, storeRoute } from './stores';
import { readTodaysPromotions } from './todays-promotions';
import { readTraffic } from './traffic';
import { readWeather, refreshWeather } from './weather';
import { addTodo, readWorkspace, savePin, updatePin, updateTodo } from './workspace';

const MAX_BODY_CHARACTERS = 16384;
const RULE_TEXT_PATH = /^\/api\/regulations\/rules\/[1-9]$/;
const ITEM_PATH = /^\/api\/(pins|todos|calendar|journal)\/([1-9][0-9]{0,14})$/;
const TABLES: Record<string, AccountTable> = { pins: 'pins', todos: 'todos', calendar: 'calendar_items', journal: 'journal_entries' };

const notAllowed = (allow: string): Response => json({ error: 'method_not_allowed' }, 405, { Allow: allow });

export async function apiRoute(request: Request, env: Env, session: Session, now: number, path: string): Promise<Response> {
  const method = request.method;
  const db = env.DB;
  const account = session.accountId;
  const version = env.VERSION?.id ?? '';

  if (method === 'GET' || method === 'HEAD') {
    if (path === '/api/ai' || path.startsWith('/api/ai/')) return aiRoute(request, env, session, now, path);
    if (path === '/api/desk') return deskRoute(request, db, session, now, path);
    if (path === '/api/workspace') return readWorkspace(db, account);
    if (path === '/api/deals') return savedAnswer(db, version, path, listDeals);
    if (path === '/api/todays-promotions') return savedAnswer(db, version, path, readTodaysPromotions);
    if (path === '/api/status') return readStatus(db, now);
    if (path === '/api/updates') return readUpdates(db, now);
    if (path === '/api/best-targets') return savedAnswer(db, version, path, readBestTargets);
    if (path === '/api/store-sales') return readStoreSales(db);
    if (path === '/api/store-matches') return savedAnswer(db, version, path, readStoreMatches);
    if (path === '/api/city-events') return readCityEvents(db, centralDay(now).date);
    if (path === '/api/state-changes') return readStateChanges(db, centralDay(now).date);
    if (path === '/api/news') return json(await readNews(db, now));
    if (path === '/api/weather') return json(await readWeather(db, now));
    if (path === '/api/company') return readCompany(db);
    if (path === '/api/head-to-head') return savedAnswer(db, version, path, readHeadToHead);
    if (path === '/api/edible-value') return savedAnswer(db, version, path, readEdibleValue);
    if (path === '/api/menu-changes') {
      const days = new URL(request.url).searchParams.get('days') === 'all' ? 'all' : 'newest';
      return savedAnswer(db, version, `${path}?days=${days}`, (reader) => readMenuChanges(reader, days));
    }
    if (path === '/api/menu-fit') return savedAnswer(db, version, path, readMenuFit);
    if (path === '/api/reviews') return readReviews(db);
    if (path === '/api/customer-reviews') return readCustomerReviews(db);
    if (path === '/api/demographics') return savedAnswer(db, version, path, readDemographics);
    if (path === '/api/customer-groups') return savedAnswer(db, version, path, readCustomerGroups);
    if (path === '/api/teams') return readTeams(db);
    if (path === '/api/deadlines') return readDeadlines(db, session);
    if (path === '/api/search') return searchWorkspace(db, session, new URL(request.url).searchParams);
    if (path === '/api/traffic') return readTraffic(db);
    if (path === '/api/market') return readMarket(db);
    if (path === '/api/st-louis-market') return savedAnswer(db, version, path, readStLouisMarket);
    if (path === '/api/companies') return readCompanyDirectory(db);
    if (path === '/api/regulations') return readRegulations(db);
    if (RULE_TEXT_PATH.test(path)) return savedAnswer(db, version, path, (reader) => readRuleText(reader, Number(path.at(-1))));
    if (path === '/api/cultivation-strains') return savedAnswer(db, version, path, readCultivationStrains);
    if (path.startsWith('/api/price-history')) return priceHistoryRoute(db, path, new URL(request.url).searchParams, version);
    if (path === '/api/people') return peopleRoute(request, db, session, now, path);
    if (path === '/api/accounts') return listAccountNames(db, session);
    if (path === '/api/lists') return listsRoute(request, db, session, now, path);
    if (path === '/api/house-promotions') return housePromotionsRoute(request, db, session, now, path);
    if (path === '/api/events') return areaEventsRoute(request, db, session, now, path);
    if (path === '/api/organizations') return organizationsRoute(request, db, session, now, path);
    if (path === '/api/contacts') return contactsRoute(request, db, session, now, path);
    if (path === '/api/scenarios') return scenariosRoute(request, db, session, now, path);
    if (path === '/api/crossword' || path.startsWith('/api/crossword/')) return crosswordRoute(request, db, session, now, path);
    if (path === '/api/ready-projects') return readyProjectsRoute(request, db, session, now, path);
    if (path === '/api/plans') return plansRoute(request, db, session, now, path);
    if (path === '/api/pictures' || path.startsWith('/api/pictures/')) return picturesRoute(request, db, session, now, path);
    if (path === '/api/idea-cards') return ideaCardsRoute(request, db, session, now, path);
    if (path === '/api/projects' || path.startsWith('/api/projects/')) return projectsRoute(request, db, session, now, path);
    if (path === '/api/stores') return savedAnswer(db, version, path, listStores);
    if (path === '/api/stores' || path.startsWith('/api/stores/')) return storeRoute(db, path, new URL(request.url).searchParams);
    return notFound();
  }
  if (!isSameOrigin(request)) return json({ error: 'forbidden' }, 403);

  if (path === '/api/ai' || path.startsWith('/api/ai/')) return aiRoute(request, env, session, now, path);
  if (path === '/api/people' || path.startsWith('/api/people/')) return peopleRoute(request, db, session, now, path);
  if (path === '/api/store-sales' || path.startsWith('/api/store-sales/')) return storeSalesRoute(request, db, session, now, path);
  if (path === '/api/desk' || path.startsWith('/api/desk/')) return deskRoute(request, db, session, now, path);
  if (path.startsWith('/api/company/')) return writeCompany(request, db, session, now, path);
  if (path.startsWith('/api/companies/')) return writeDispensaryDetails(request, db, session, now, path);
  if (path === '/api/projects' || path.startsWith('/api/projects/')) return projectsRoute(request, db, session, now, path);
  if (path === '/api/idea-cards' || path.startsWith('/api/idea-cards/')) return ideaCardsRoute(request, db, session, now, path);
  if (path.startsWith('/api/regulations/')) return markRegulationRow(request, db, session, now, path);
  if (path === '/api/lists' || path.startsWith('/api/lists/')) return listsRoute(request, db, session, now, path);
  if (path === '/api/house-promotions' || path.startsWith('/api/house-promotions/')) return housePromotionsRoute(request, db, session, now, path);
  if (path === '/api/events' || path.startsWith('/api/events/')) return areaEventsRoute(request, db, session, now, path);
  if (path === '/api/organizations' || path.startsWith('/api/organizations/')) return organizationsRoute(request, db, session, now, path);
  if (path === '/api/contacts' || path.startsWith('/api/contacts/')) return contactsRoute(request, db, session, now, path);
  if (path === '/api/scenarios' || path.startsWith('/api/scenarios/')) return scenariosRoute(request, db, session, now, path);
  if (path === '/api/crossword' || path.startsWith('/api/crossword/')) return crosswordRoute(request, db, session, now, path);
  if (path === '/api/ready-projects' || path.startsWith('/api/ready-projects/')) return readyProjectsRoute(request, db, session, now, path);
  if (path === '/api/pictures' || path.startsWith('/api/pictures/')) return picturesRoute(request, db, session, now, path);
  if (path === '/api/plans' || path.startsWith('/api/plans/')) return plansRoute(request, db, session, now, path);

  const item = ITEM_PATH.exec(path);
  if (item !== null) {
    const collection = item[1]!;
    const id = Number(item[2]);
    if (method === 'DELETE') return removeRow(db, TABLES[collection]!, account, id);
    if (method !== 'PATCH') return notAllowed('PATCH, DELETE');
    const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
    if (body === null) return badRequest();
    if (collection === 'pins') return updatePin(db, account, id, body, now);
    if (collection === 'todos') return updateTodo(db, account, id, body, now);
    if (collection === 'calendar') return updateCalendarItem(db, account, id, body, now);
    return updateJournalEntry(db, account, id, body);
  }

  if (path === '/api/news/refresh') {
    if (method !== 'POST') return notAllowed('POST');
    await refreshNextSource(db, now, env.FETCH ?? ((url, init) => fetch(url, init)));
    return json(await readNews(db, now));
  }

  if (path === '/api/weather/refresh') {
    if (method !== 'POST') return notAllowed('POST');
    await refreshWeather(db, now, named(env.FETCH ?? ((url, init) => fetch(url, init))));
    return json(await readWeather(db, now));
  }

  if (!['/api/pins', '/api/todos', '/api/calendar', '/api/journal', '/api/password', '/api/password/confirm', '/api/welcome', '/api/workspace/send'].includes(path)) return notFound();
  if (method !== 'POST') return notAllowed('POST');
  const body = await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return badRequest();
  if (path === '/api/workspace/send') {
    const recipient = await findRecipient(db, account, body.accountId);
    const include = readExtras(body);
    return recipient === null || include === null ? badRequest() : json(await copyWorkspace(db, account, session.displayName, recipient, include, now), 201);
  }
  if (path === '/api/pins') return savePin(db, account, body, now);
  if (path === '/api/todos') return addTodo(db, account, body, now);
  if (path === '/api/calendar') return addCalendarItem(db, account, body, now);
  if (path === '/api/journal') return addJournalEntry(db, account, body, now);
  if (path === '/api/welcome') {
    await markWelcomePlayed(db, session, now);
    return json({ welcomeDue: false });
  }
  if (path === '/api/password/confirm') return confirmPassword(db, session, body, now);
  return changePassword(db, session, body, now);
}
