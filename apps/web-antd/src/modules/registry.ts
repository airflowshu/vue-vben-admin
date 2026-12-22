export interface FlexbootWebModuleSpec {
  identifier: string;
  name: string;
  packageName: string;
  required?: boolean;
}

export const FLEXBOOT4_WEB_MODULE_REGISTRY: readonly FlexbootWebModuleSpec[] = [
  {
    identifier: 'adminWeb',
    name: 'admin',
    packageName: '@flexboot4/admin-web',
    required: true,
  },
  {
    identifier: 'cmsWeb',
    name: 'cms',
    packageName: '@flexboot4/cms-web',
  },
  {
    identifier: 'mediaWeb',
    name: 'media',
    packageName: '@flexboot4/media-web',
  },
  {
    identifier: 'sms4jWeb',
    name: 'sms4j',
    packageName: '@flexboot4/sms4j-web',
  },
];

const REGISTRY_BY_NAME = new Map(
  FLEXBOOT4_WEB_MODULE_REGISTRY.map((spec) => [spec.name, spec]),
);

export function parseEnabledFlexbootModules(
  rawModules?: string,
): FlexbootWebModuleSpec[] {
  if (!rawModules || rawModules.trim().length === 0) {
    return [...FLEXBOOT4_WEB_MODULE_REGISTRY];
  }

  const tokens = rawModules
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return [...FLEXBOOT4_WEB_MODULE_REGISTRY];
  }

  const selectedNames = new Set<string>(
    FLEXBOOT4_WEB_MODULE_REGISTRY.filter((spec) => spec.required).map(
      (spec) => spec.name,
    ),
  );
  const unknownNames: string[] = [];

  for (const token of tokens) {
    if (!REGISTRY_BY_NAME.has(token)) {
      unknownNames.push(token);
      continue;
    }
    selectedNames.add(token);
  }

  if (unknownNames.length > 0) {
    const supported = FLEXBOOT4_WEB_MODULE_REGISTRY.map(
      (spec) => spec.name,
    ).join(', ');
    throw new Error(
      `Unknown FlexBoot4 web module(s): ${unknownNames.join(', ')}. Supported modules: ${supported}.`,
    );
  }

  return FLEXBOOT4_WEB_MODULE_REGISTRY.filter((spec) =>
    selectedNames.has(spec.name),
  );
}

export function generateEnabledModulesCode(
  modules: readonly FlexbootWebModuleSpec[],
): string {
  const imports = modules
    .map(
      (module) => `import ${module.identifier} from '${module.packageName}';`,
    )
    .join('\n');
  const names = JSON.stringify(modules.map((module) => module.name));
  const identifiers = modules.map((module) => module.identifier).join(', ');

  return [
    imports,
    '',
    `const enabledFlexbootModuleNames = ${names};`,
    `const enabledFlexbootModules = [${identifiers}];`,
    '',
    'export { enabledFlexbootModuleNames, enabledFlexbootModules };',
    '',
  ].join('\n');
}
