import type { LongPlan, OwnIdea, Plans, PlanStep, ProjectSummary } from '../../src/shared/api';

export const PLANS_PATH = '/workspace/plans';
export const START_PATH = '/workspace/start';

export interface IdeaPlace {
  plan: LongPlan;
  step: PlanStep;
}

export function ideaPlaces(plans: LongPlan[], ideaId: number): IdeaPlace[] {
  return plans.flatMap((plan) => plan.steps.filter((step) => step.items.some((item) => item.ideaId === ideaId)).map((step) => ({ plan, step })));
}

export function projectPlaces(plans: LongPlan[], projectId: number): IdeaPlace[] {
  return plans.flatMap((plan) => plan.steps.filter((step) => step.items.some((item) => item.projectId === projectId)).map((step) => ({ plan, step })));
}

export function sortedIdeas({ ideas, plans }: Plans): { loose: OwnIdea[]; used: OwnIdea[] } {
  const isUsed = (idea: OwnIdea): boolean => idea.projectIds.length > 0 || ideaPlaces(plans, idea.id).length > 0;
  return { loose: ideas.filter((idea) => !isUsed(idea)), used: ideas.filter(isUsed) };
}

export const linksIn = (note: string): string[] => [...new Set(note.match(/https:\/\/[^\s,]+/g) ?? [])];

export function builtFrom(ideas: OwnIdea[], projectId: number): string[] {
  return ideas.filter((idea) => idea.projectIds.includes(projectId)).map((idea) => idea.title);
}

export function addable(plans: Plans, projects: ProjectSummary[], step: PlanStep): { ideas: OwnIdea[]; projects: ProjectSummary[] } {
  return {
    ideas: plans.ideas.filter((idea) => !step.items.some((item) => item.ideaId === idea.id)),
    projects: projects.filter((project) => !project.archived && !step.items.some((item) => item.projectId === project.id)),
  };
}
