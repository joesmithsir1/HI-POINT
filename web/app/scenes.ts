export type Scene = 'basin' | 'museum' | 'history';

export const HOME_SCENE: Scene = 'basin';

const SCENES: Record<string, Scene> = {
  menus: 'museum',
  competitors: 'history',
  customers: 'basin',
  'st-louis-events': 'museum',
  'st-louis-cannabis-companies': 'history',
  'missouri-regulations': 'museum',
  organizations: 'basin',
  'government-offices': 'history',
};

export const sceneOf = (section: string | undefined): Scene => SCENES[section ?? ''] ?? HOME_SCENE;
