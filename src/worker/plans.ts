import { LIMITS, type LongPlan, type OwnIdea, type Plans, type PlanItem, type PlanStep } from '../shared/api';
import { isIsoDate } from '../shared/dates';
import { json, readJsonObject } from './http';
import { badRequest, limitReached, notFound, text } from './input';
import { layOutDesk } from './project-desk';
import { laySpots } from './project-space';
import { readShape, shapeStatements } from './project-shape';
import type { Session } from './sessions';

const MAX_BODY_CHARACTERS = 32768;
const PATH = /^\/api\/plans(?:\/(ideas|steps|items)(?:\/([1-9][0-9]{0,9})(?:\/(items))?)?|\/([1-9][0-9]{0,9})(?:\/(steps))?)?$/;

type Body = Record<string, unknown>;

const STEP_OWNER = 'SELECT plan_steps.id AS id, plan_steps.plan_id AS planId FROM plan_steps JOIN plans ON plans.id = plan_steps.plan_id WHERE plan_steps.id = ?1 AND plans.owner_id = ?2';
const MEMBER = 'SELECT projects.id AS id FROM projects JOIN project_members ON project_members.project_id = projects.id WHERE projects.id = ?1 AND project_members.account_id = ?2';

export async function readPlans(db: D1Database, session: Session): Promise<Plans> {
  const [ideas, links, plans, steps, items] = await db.batch([
    db.prepare('SELECT id, title, note, created_at AS createdAt FROM own_ideas WHERE owner_id = ?1 ORDER BY created_at, id').bind(session.accountId),
    db
      .prepare(
        `SELECT link.idea_id AS ideaId, link.project_id AS projectId FROM own_ideas JOIN own_idea_projects AS link ON link.idea_id = own_ideas.id
         JOIN project_members AS mine ON mine.project_id = link.project_id AND mine.account_id = ?1 WHERE own_ideas.owner_id = ?1 ORDER BY link.project_id`,
      )
      .bind(session.accountId),
    db.prepare('SELECT id, title, goal FROM plans WHERE owner_id = ?1 ORDER BY created_at, id').bind(session.accountId),
    db.prepare('SELECT plan_steps.id AS id, plan_id AS planId, plan_steps.title AS title, period FROM plans JOIN plan_steps ON plan_steps.plan_id = plans.id WHERE owner_id = ?1 ORDER BY plan_id, position, plan_steps.id').bind(session.accountId),
    db
      .prepare(
        `SELECT item.id AS id, item.step_id AS stepId, item.idea_id AS ideaId, item.project_id AS projectId
         FROM plans JOIN plan_steps ON plan_steps.plan_id = plans.id JOIN plan_items AS item ON item.step_id = plan_steps.id
         LEFT JOIN project_members AS mine ON mine.project_id = item.project_id AND mine.account_id = ?1
         WHERE plans.owner_id = ?1 AND (item.project_id IS NULL OR mine.project_id IS NOT NULL) ORDER BY item.id`,
      )
      .bind(session.accountId),
  ]);
  const linked = (links?.results ?? []) as Array<{ ideaId: number; projectId: number }>;
  const placed = (items?.results ?? []) as Array<PlanItem & { stepId: number }>;
  const parts = (steps?.results ?? []) as Array<Omit<PlanStep, 'items'> & { planId: number }>;
  return {
    ideas: ((ideas?.results ?? []) as Array<Omit<OwnIdea, 'projectIds'>>).map((idea) => ({ ...idea, projectIds: linked.filter((link) => link.ideaId === idea.id).map((link) => link.projectId) })),
    plans: ((plans?.results ?? []) as Array<Omit<LongPlan, 'steps'>>).map((plan) => ({
      ...plan,
      steps: parts
        .filter((step) => step.planId === plan.id)
        .map(({ planId: _plan, ...step }) => ({ ...step, items: placed.filter((item) => item.stepId === step.id).map(({ stepId: _step, ...item }) => item) })),
    })),
  };
}

const count = async (db: D1Database, sql: string, id: number): Promise<number> => (await db.prepare(sql).bind(id).first<{ total: number }>())?.total ?? 0;

const wholeId = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

async function startPlan(db: D1Database, session: Session, projectId: number, title: string, goal: string, now: number): Promise<void> {
  const plan = await db.prepare('INSERT INTO plans (owner_id, title, goal, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING id').bind(session.accountId, title, goal, now).first<{ id: number }>();
  const step = await db.prepare("INSERT INTO plan_steps (plan_id, position, title, period) VALUES (?1, 1, 'The first step', '') RETURNING id").bind(plan!.id).first<{ id: number }>();
  await db.prepare('INSERT INTO plan_items (step_id, project_id) VALUES (?1, ?2)').bind(step!.id, projectId).run();
}

async function build(db: D1Database, session: Session, body: Body, now: number): Promise<Response> {
  const asked = body.ideaIds;
  if (!Array.isArray(asked) || asked.length > LIMITS.ideasPerBuild) return badRequest();
  const ids = [...new Set(asked.map(wholeId))];
  if (ids.includes(null)) return badRequest();
  const known = body.projectId === undefined ? undefined : wholeId(body.projectId);
  const title = known === undefined ? text(body.title, LIMITS.projectTitle) : '';
  const goal = text(body.goal ?? '', LIMITS.projectGoal, 0);
  const eventDate = body.eventDate === undefined || body.eventDate === '' ? '' : typeof body.eventDate === 'string' && isIsoDate(body.eventDate) ? body.eventDate : null;
  const shape = body.shape === undefined ? undefined : readShape(body.shape);
  const longTerm = body.longTerm ?? false;
  if (known === null || title === null || goal === null || eventDate === null || shape === null || typeof longTerm !== 'boolean') return badRequest();
  if (known !== undefined && (ids.length === 0 || shape !== undefined || longTerm)) return badRequest();
  const { results: ideas } = await db
    .prepare(`SELECT id FROM own_ideas WHERE owner_id = ?1 AND id IN (${ids.map((_id, index) => `?${index + 2}`).join(', ')}) ORDER BY created_at, id`)
    .bind(session.accountId, ...ids)
    .all<{ id: number }>();
  if (ideas.length !== ids.length) return notFound();
  if (longTerm && (await count(db, 'SELECT COUNT(*) AS total FROM plans WHERE owner_id = ?1', session.accountId)) >= LIMITS.plansPerAccount) return limitReached();
  let projectId: number;
  if (known === undefined) {
    if ((await count(db, 'SELECT COUNT(*) AS total FROM projects WHERE owner_id = ?1', session.accountId)) >= LIMITS.projectsPerAccount) return limitReached();
    const created = await db
      .prepare("INSERT INTO projects (owner_id, kind, title, goal, stage, event_date, created_at, updated_at) VALUES (?1, 'project', ?2, ?4, 'brainstorm', ?5, ?3, ?3) RETURNING id")
      .bind(session.accountId, title, now, goal, eventDate)
      .first<{ id: number }>();
    projectId = created!.id;
  } else {
    if ((await db.prepare(MEMBER).bind(known, session.accountId).first()) === null) return notFound();
    projectId = known;
  }
  const { results: linked } = await db.prepare('SELECT idea_id AS id FROM own_idea_projects WHERE project_id = ?1').bind(projectId).all<{ id: number }>();
  const fresh = JSON.stringify(ideas.filter((idea) => !linked.some((link) => link.id === idea.id)).map((idea) => idea.id));
  const chosen = 'FROM own_ideas WHERE id IN (SELECT value FROM json_each(?2)) ORDER BY created_at, id';
  const marks = ideas.map((_idea, index) => `?${index + 3}`).join(', ');
  const from = `FROM plan_items AS item JOIN plan_steps ON plan_steps.id = item.step_id JOIN plans ON plans.id = plan_steps.plan_id WHERE plans.owner_id = ?1 AND item.idea_id IN (${marks})`;
  const bound = [session.accountId, projectId, ...ideas.map((idea) => idea.id)];
  await db.batch([
    ...(known === undefined ? [db.prepare('INSERT INTO project_members (project_id, account_id, added_at) VALUES (?1, ?2, ?3)').bind(projectId, session.accountId, now), laySpots(db, projectId, shape)] : []),
    ...(fresh === '[]'
      ? []
      : [
          db
            .prepare(`INSERT INTO project_ideas (project_id, text, status, created_by, created_at) SELECT ?1, title, 'kept', ?3, ?4 ${chosen}`)
            .bind(projectId, fresh, session.displayName, now),
          db
            .prepare(
              `INSERT INTO project_sections (project_id, position, heading, body, created_at)
               SELECT ?1, (SELECT COALESCE(MAX(position), 0) FROM project_sections WHERE project_id = ?1) + ROW_NUMBER() OVER (ORDER BY created_at, id), SUBSTR(title, 1, ?4), note, ?3
               FROM own_ideas WHERE id IN (SELECT value FROM json_each(?2)) AND note <> ''`,
            )
            .bind(projectId, fresh, now, LIMITS.sectionHeading),
          db.prepare(`INSERT INTO own_idea_projects (idea_id, project_id) SELECT id, ?1 ${chosen}`).bind(projectId, fresh),
        ]),
    ...(ideas.length === 0
      ? []
      : [
          db
            .prepare(
              `INSERT INTO plan_items (step_id, project_id)
               SELECT step_id, ?2 FROM (SELECT item.step_id AS step_id, plans.id AS plan_id, ROW_NUMBER() OVER (PARTITION BY plans.id ORDER BY plan_steps.position, plan_steps.id) AS place ${from})
               WHERE place = 1 AND plan_id NOT IN (SELECT held.plan_id FROM plan_items JOIN plan_steps AS held ON held.id = plan_items.step_id WHERE plan_items.project_id = ?2)`,
            )
            .bind(...bound),
          db.prepare(`DELETE FROM plan_items WHERE ?2 = ?2 AND id IN (SELECT item.id ${from})`).bind(...bound),
        ]),
    ...(shape === undefined ? [] : await shapeStatements(db, session, projectId, shape, now)),
    db.prepare('UPDATE projects SET updated_at = ?2 WHERE id = ?1').bind(projectId, now),
  ]);
  if (longTerm) await startPlan(db, session, projectId, title, goal, now);
  if (known === undefined) await layOutDesk(db, projectId, now).run();
  return json({ projectId, ...(await readPlans(db, session)) }, 201);
}

async function ideaRoute(method: string, db: D1Database, session: Session, id: number | null, body: Body, now: number): Promise<Response> {
  const own = 'FROM own_ideas WHERE id = ?1 AND owner_id = ?2';
  if (id === null) {
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    if (body.ideaIds !== undefined) return build(db, session, body, now);
    const title = text(body.title, LIMITS.ownIdeaTitle);
    const note = text(body.note ?? '', LIMITS.sectionBody, 0);
    if (title === null || note === null) return badRequest();
    if ((await count(db, 'SELECT COUNT(*) AS total FROM own_ideas WHERE owner_id = ?1', session.accountId)) >= LIMITS.ownIdeasPerAccount) return limitReached();
    await db.prepare('INSERT INTO own_ideas (owner_id, title, note, created_at) VALUES (?1, ?2, ?3, ?4)').bind(session.accountId, title, note, now).run();
    return json(await readPlans(db, session), 201);
  }
  if (method === 'DELETE') {
    const gone = await db.prepare(`DELETE ${own}`).bind(id, session.accountId).run();
    return gone.meta.changes === 0 ? notFound() : json(await readPlans(db, session));
  }
  if (method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const title = text(body.title, LIMITS.ownIdeaTitle);
  const note = text(body.note, LIMITS.sectionBody, 0);
  if (title === null || note === null) return badRequest();
  const changed = await db.prepare('UPDATE own_ideas SET title = ?3, note = ?4 WHERE id = ?1 AND owner_id = ?2').bind(id, session.accountId, title, note).run();
  return changed.meta.changes === 0 ? notFound() : json(await readPlans(db, session));
}

async function putOnStep(db: D1Database, session: Session, step: { id: number; planId: number }, body: Body): Promise<Response> {
  const ideaId = body.ideaId === undefined ? null : wholeId(body.ideaId);
  const projectId = body.projectId === undefined ? null : wholeId(body.projectId);
  if ((ideaId === null) === (projectId === null)) return badRequest();
  const held = ideaId === null ? await db.prepare(MEMBER).bind(projectId, session.accountId).first() : await db.prepare('SELECT id FROM own_ideas WHERE id = ?1 AND owner_id = ?2').bind(ideaId, session.accountId).first();
  if (held === null) return notFound();
  if ((await count(db, 'SELECT COUNT(*) AS total FROM plan_items WHERE step_id = ?1', step.id)) >= LIMITS.itemsPerStep) return limitReached();
  await db.batch([
    db.prepare('DELETE FROM plan_items WHERE step_id IN (SELECT id FROM plan_steps WHERE plan_id = ?1) AND (idea_id = ?2 OR project_id = ?3)').bind(step.planId, ideaId, projectId),
    db.prepare('INSERT INTO plan_items (step_id, idea_id, project_id) VALUES (?1, ?2, ?3)').bind(step.id, ideaId, projectId),
  ]);
  return json(await readPlans(db, session), 201);
}

async function changeStep(db: D1Database, session: Session, step: { id: number; planId: number }, body: Body): Promise<Response> {
  if (body.move !== undefined) {
    if (body.move !== 'earlier' && body.move !== 'later') return badRequest();
    const { results } = await db.prepare('SELECT id FROM plan_steps WHERE plan_id = ?1 ORDER BY position, id').bind(step.planId).all<{ id: number }>();
    const order = results.map((row) => row.id);
    const at = order.indexOf(step.id);
    const to = Math.min(order.length - 1, Math.max(0, at + (body.move === 'earlier' ? -1 : 1)));
    order.splice(to, 0, ...order.splice(at, 1));
    await db.batch(order.map((id, index) => db.prepare('UPDATE plan_steps SET position = ?2 WHERE id = ?1').bind(id, index + 1)));
    return json(await readPlans(db, session));
  }
  const title = text(body.title, LIMITS.projectTitle);
  const period = text(body.period, LIMITS.planPeriod, 0);
  if (title === null || period === null) return badRequest();
  await db.prepare('UPDATE plan_steps SET title = ?2, period = ?3 WHERE id = ?1').bind(step.id, title, period).run();
  return json(await readPlans(db, session));
}

async function planRoute(method: string, db: D1Database, session: Session, id: number, steps: boolean, body: Body): Promise<Response> {
  const plan = await db.prepare('SELECT id FROM plans WHERE id = ?1 AND owner_id = ?2').bind(id, session.accountId).first();
  if (plan === null) return notFound();
  if (steps) {
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
    const title = text(body.title, LIMITS.projectTitle);
    const period = text(body.period ?? '', LIMITS.planPeriod, 0);
    if (title === null || period === null) return badRequest();
    if ((await count(db, 'SELECT COUNT(*) AS total FROM plan_steps WHERE plan_id = ?1', id)) >= LIMITS.stepsPerPlan) return limitReached();
    await db.prepare('INSERT INTO plan_steps (plan_id, position, title, period) VALUES (?1, (SELECT COALESCE(MAX(position), 0) + 1 FROM plan_steps WHERE plan_id = ?1), ?2, ?3)').bind(id, title, period).run();
    return json(await readPlans(db, session), 201);
  }
  if (method === 'DELETE') {
    await db.prepare('DELETE FROM plans WHERE id = ?1').bind(id).run();
    return json(await readPlans(db, session));
  }
  if (method !== 'PATCH') return json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
  const title = text(body.title, LIMITS.projectTitle);
  const goal = text(body.goal, LIMITS.projectGoal, 0);
  if (title === null || goal === null) return badRequest();
  await db.prepare('UPDATE plans SET title = ?2, goal = ?3 WHERE id = ?1').bind(id, title, goal).run();
  return json(await readPlans(db, session));
}

export async function plansRoute(request: Request, db: D1Database, session: Session, now: number, path: string): Promise<Response> {
  const match = PATH.exec(path);
  if (match === null) return notFound();
  const method = request.method;
  const [, group, groupId, inside, planId, steps] = match;
  if (path === '/api/plans' && (method === 'GET' || method === 'HEAD')) return json(await readPlans(db, session));
  const body = method === 'DELETE' ? {} : await readJsonObject(request, MAX_BODY_CHARACTERS);
  if (body === null) return badRequest();
  if (planId !== undefined) return planRoute(method, db, session, Number(planId), steps !== undefined, body);
  if (group === undefined) {
    if (method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST' });
    const title = text(body.title, LIMITS.projectTitle);
    if (title === null) return badRequest();
    if ((await count(db, 'SELECT COUNT(*) AS total FROM plans WHERE owner_id = ?1', session.accountId)) >= LIMITS.plansPerAccount) return limitReached();
    await db.prepare("INSERT INTO plans (owner_id, title, goal, created_at) VALUES (?1, ?2, '', ?3)").bind(session.accountId, title, now).run();
    return json(await readPlans(db, session), 201);
  }
  const id = groupId === undefined ? null : Number(groupId);
  if (group === 'ideas') return inside === undefined ? ideaRoute(method, db, session, id, body, now) : notFound();
  if (id === null) return notFound();
  if (group === 'items') {
    if (inside !== undefined) return notFound();
    if (method !== 'DELETE') return json({ error: 'method_not_allowed' }, 405, { Allow: 'DELETE' });
    const gone = await db
      .prepare('DELETE FROM plan_items WHERE id = ?1 AND step_id IN (SELECT plan_steps.id FROM plan_steps JOIN plans ON plans.id = plan_steps.plan_id WHERE plans.owner_id = ?2)')
      .bind(id, session.accountId)
      .run();
    return gone.meta.changes === 0 ? notFound() : json(await readPlans(db, session));
  }
  const step = await db.prepare(STEP_OWNER).bind(id, session.accountId).first<{ id: number; planId: number }>();
  if (step === null) return notFound();
  if (inside !== undefined) return method === 'POST' ? putOnStep(db, session, step, body) : json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  if (method === 'DELETE') {
    await db.prepare('DELETE FROM plan_steps WHERE id = ?1').bind(step.id).run();
    return json(await readPlans(db, session));
  }
  return method === 'PATCH' ? changeStep(db, session, step, body) : json({ error: 'method_not_allowed' }, 405, { Allow: 'PATCH, DELETE' });
}
