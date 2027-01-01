import { MAIN_MENU, MODULES, registryModule } from './module-registry';

describe('module registry', () => {
  it('has Money, Documents, Tasks, Home, People, Inbox, Calendar and Journal at their routes', () => {
    expect(MODULES.map((module) => [module.name, module.route])).toEqual([
      ['Money', '/money'],
      ['Documents', '/documents'],
      ['Tasks', '/tasks'],
      ['Home', '/home'],
      ['People', '/people'],
      ['Inbox', '/inbox'],
      ['Calendar', '/calendar'],
      ['Journal', '/journal'],
    ]);
  });

  it('gives each module its own id and its own absolute route', () => {
    const ids = MODULES.map((module) => module.id);
    const routes = MODULES.map((module) => module.route);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(routes).size).toBe(routes.length);
    for (const route of routes) expect(route).toMatch(/^\/[a-z-]+$/);
  });

  it('finds a module by its server name', () => {
    expect(registryModule('Money')?.route).toBe('/money');
    expect(registryModule('System')).toBeUndefined();
  });

  it('has the main menu of D11, with Capture as the centre action', () => {
    expect(MAIN_MENU.map((item) => [item.label, item.route, item.primary ?? false])).toEqual([
      ['Today', '/today', false],
      ['Timeline', '/timeline', false],
      ['Capture', '/capture', true],
      ['Modules', '/modules', false],
      ['Search', '/search', false],
    ]);
  });
});
