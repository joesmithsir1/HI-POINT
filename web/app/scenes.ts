export type Scene = 'basin' | 'museum' | 'history' | 'river';

export const HOME_SCENE: Scene = 'basin';

const SCENES: Record<string, [top: Scene, foot: Scene]> = {
  home: [HOME_SCENE, 'river'],
  'hi-pointe': ['river', 'history'],
  menus: ['museum', 'river'],
  competitors: ['history', 'basin'],
  customers: ['river', 'museum'],
  'st-louis-events': ['museum', 'basin'],
  'st-louis-cannabis-companies': ['history', 'river'],
  'missouri-regulations': ['museum', 'history'],
  organizations: ['river', 'basin'],
  'government-offices': ['history', 'museum'],
};

export const scenesOf = (section: string | undefined): [top: Scene, foot: Scene] => SCENES[section ?? ''] ?? ['basin', 'museum'];
