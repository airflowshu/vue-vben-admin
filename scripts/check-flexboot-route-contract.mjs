import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

const ALL_MODULES = [
  {
    name: 'admin',
    packagePath: 'packages/business/admin-web',
    required: true,
    starterPath: 'flexboot4-admin-starter',
  },
  {
    name: 'cms',
    packagePath: 'packages/business/cms-web',
    required: false,
    starterPath: 'flexboot4-cms-starter',
  },
  {
    name: 'media',
    packagePath: 'packages/business/media-web',
    required: false,
    starterPath: 'flexboot4-media-starter',
  },
  {
    name: 'sms4j',
    packagePath: 'packages/business/sms4j-web',
    required: false,
    starterPath: 'flexboot4-sms4j-starter',
  },
];

const MODULE_MAP = new Map(ALL_MODULES.map((m) => [m.name, m]));

function parseCliArgs(argv) {
  const result = {
    backendRoot: undefined,
    database: process.env.FLEXBOOT4_FLYWAY_DATABASE || 'postgresql',
    modules: undefined,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--backend-root' && argv[i + 1]) {
      result.backendRoot = argv[++i];
    } else if (arg?.startsWith('--backend-root=')) {
      result.backendRoot = arg.slice('--backend-root='.length);
    } else if (arg === '--modules' && argv[i + 1]) {
      result.modules = argv[++i];
    } else if (arg?.startsWith('--modules=')) {
      result.modules = arg.slice('--modules='.length);
    } else if (arg === '--database' && argv[i + 1]) {
      result.database = argv[++i];
    } else if (arg?.startsWith('--database=')) {
      result.database = arg.slice('--database='.length);
    }
  }

  return result;
}

function resolveBackendRoot(explicitRoot) {
  const candidates = [
    explicitRoot,
    process.env.FLEXBOOT4_BACKEND_ROOT,
    join(repoRoot, '..', 'flexboot4'),
    join(repoRoot, '..', '..', 'flexboot4'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (existsSync(join(resolved, 'flexboot4-admin-starter'))) {
      return resolved;
    }
  }

  throw new Error(
    `Unable to locate flexboot4 backend repository. Checked: ${candidates.map((c) => resolve(c)).join(', ')}. Pass --backend-root <path> or set FLEXBOOT4_BACKEND_ROOT.`,
  );
}

function resolveTargetModules(rawModules) {
  const raw =
    rawModules ??
    process.env.FLEXBOOT4_MODULES ??
    process.env.VITE_ENABLED_MODULES;

  if (!raw || !raw.trim()) {
    return ALL_MODULES;
  }

  const names = raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const selected = new Set(['admin']);
  const unknown = [];
  for (const name of names) {
    if (!MODULE_MAP.has(name)) {
      unknown.push(name);
      continue;
    }
    selected.add(name);
  }

  if (unknown.length > 0) {
    throw new Error(
      `Unknown FlexBoot4 module(s): ${unknown.join(', ')}. Supported modules: ${ALL_MODULES.map((m) => m.name).join(', ')}.`,
    );
  }

  return ALL_MODULES.filter((module) => selected.has(module.name));
}

function walkFiles(dir, predicate, files = []) {
  if (!existsSync(dir)) {
    return files;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, predicate, files);
      continue;
    }
    if (entry.isFile() && predicate(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function parseProperties(content) {
  const props = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) {
      continue;
    }
    const sepIndex = line.search(/[=:]/);
    if (sepIndex === -1) {
      continue;
    }
    const key = line.slice(0, sepIndex).trim();
    const value = line.slice(sepIndex + 1).trim();
    props[key] = value;
  }
  return props;
}

function resolveFlywaySqlFiles(backendRoot, module, targetDatabase) {
  const resourcesDir = join(
    backendRoot,
    module.starterPath,
    'src',
    'main',
    'resources',
  );
  const descriptorPath = join(
    resourcesDir,
    'META-INF',
    'flexboot4',
    'flyway-module.properties',
  );

  if (!existsSync(descriptorPath)) {
    return {
      error: `${module.name}: missing Flyway descriptor ${descriptorPath}`,
      sqlFiles: [],
    };
  }

  const props = parseProperties(readFileSync(descriptorPath, 'utf8'));
  if (props.module !== module.name) {
    return {
      error: `${module.name}: descriptor module mismatch (expected "${module.name}", got "${props.module ?? ''}")`,
      sqlFiles: [],
    };
  }

  if (
    props.database &&
    props.database.toLowerCase() !== targetDatabase.toLowerCase()
  ) {
    return {
      error: `${module.name}: descriptor database mismatch (expected "${targetDatabase}", got "${props.database}")`,
      sqlFiles: [],
    };
  }

  const locations = (props.locations || '')
    .split(',')
    .map((loc) => loc.trim())
    .filter(Boolean);

  if (locations.length === 0) {
    return {
      error: `${module.name}: empty locations in ${descriptorPath}`,
      sqlFiles: [],
    };
  }

  const sqlFiles = [];
  for (const location of locations) {
    const relativePath = location
      .replace(/^classpath\*?:/, '')
      .replace(/^\/+/, '');
    const migrationDir = join(resourcesDir, relativePath);
    if (!existsSync(migrationDir)) {
      return {
        error: `${module.name}: migration directory does not exist ${migrationDir}`,
        sqlFiles: [],
      };
    }
    const matched = walkFiles(migrationDir, (name) =>
      /^V\d+__.*\.sql$/i.test(name),
    );
    sqlFiles.push(...matched);
  }

  if (sqlFiles.length === 0) {
    return {
      error: `${module.name}: no Flyway SQL files found under ${locations.join(', ')}`,
      sqlFiles: [],
    };
  }

  return {
    error: null,
    sqlFiles: sqlFiles.toSorted((a, b) => a.localeCompare(b)),
  };
}

function stripSqlComments(sql) {
  let result = '';
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inSingleQuote) {
      result += ch;
      if (ch === "'" && next === "'") {
        result += next;
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      result += ch;
      continue;
    }

    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') {
        i++;
      }
      result += '\n';
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        i++;
      }
      i++;
      result += ' ';
      continue;
    }

    result += ch;
  }
  return result;
}

function splitTupleValues(tupleBody) {
  const values = [];
  let current = '';
  let inSingleQuote = false;
  let parenDepth = 0;

  for (let i = 0; i < tupleBody.length; i++) {
    const ch = tupleBody[i];
    const next = tupleBody[i + 1];

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
    } else if (ch === '(') {
      parenDepth++;
      current += ch;
    } else if (ch === ')') {
      parenDepth--;
      current += ch;
    } else if (ch === ',' && parenDepth === 0) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.trim().length > 0) {
    values.push(current.trim());
  }

  return values;
}

function parseValueTuples(valuesSection) {
  const tuples = [];
  let inSingleQuote = false;
  let depth = 0;
  let start = -1;

  for (let i = 0; i < valuesSection.length; i++) {
    const ch = valuesSection[i];
    const next = valuesSection[i + 1];

    if (inSingleQuote) {
      if (ch === "'" && next === "'") {
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
    } else if (ch === '(') {
      if (depth === 0) {
        start = i + 1;
      }
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0 && start !== -1) {
        tuples.push(splitTupleValues(valuesSection.slice(start, i)));
        start = -1;
      }
    }
  }

  return tuples;
}

function unquoteSqlString(token) {
  if (
    !token ||
    token.length < 2 ||
    !token.startsWith("'") ||
    !token.endsWith("'")
  ) {
    return null;
  }
  return token.slice(1, -1).replaceAll("''", "'");
}

function normalizeComponentPath(path) {
  if (!path || path === 'BasicLayout' || path === 'IFrameView') {
    return null;
  }
  if (!path.startsWith('/')) {
    return null;
  }
  return path.endsWith('.vue') ? path.slice(0, -4) : path;
}

function extractSqlComponents(sqlPath) {
  const cleaned = stripSqlComments(readFileSync(sqlPath, 'utf8'));
  const components = new Set();

  const insertRegex =
    /INSERT\s+INTO\s+(?:[\w."]+\.)?sys_menu\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?)(?=ON\s+CONFLICT|;|$)/gi;

  for (const match of cleaned.matchAll(insertRegex)) {
    const columns = match[1].split(',').map((col) =>
      col
        .trim()
        .replaceAll(/^["`]|["`]$/g, '')
        .toLowerCase(),
    );
    const componentIndex = columns.indexOf('component');
    if (componentIndex === -1) {
      continue;
    }

    for (const tuple of parseValueTuples(match[2])) {
      const rawValue = unquoteSqlString(tuple[componentIndex]);
      const component = normalizeComponentPath(rawValue);
      if (component) {
        components.add(component);
      }
    }
  }

  return [...components].toSorted((a, b) => a.localeCompare(b));
}

function collectPageKeys(packagePath) {
  const viewsDir = join(repoRoot, packagePath, 'src', 'views');
  return new Set(
    walkFiles(viewsDir, (name) => name.endsWith('.vue'))
      .map(
        (file) =>
          `/${relative(viewsDir, file)
            .replaceAll('\\', '/')
            .replace(/\.vue$/, '')}`,
      )
      .toSorted((a, b) => a.localeCompare(b)),
  );
}

const cli = parseCliArgs(process.argv.slice(2));
const backendRoot = resolveBackendRoot(cli.backendRoot);
const targetModules = resolveTargetModules(cli.modules);

const missing = [];
let totalCheckedComponents = 0;

for (const module of targetModules) {
  const { error, sqlFiles } = resolveFlywaySqlFiles(
    backendRoot,
    module,
    cli.database,
  );
  if (error) {
    missing.push(error);
    continue;
  }

  const pageKeys = collectPageKeys(module.packagePath);
  for (const sqlPath of sqlFiles) {
    for (const component of extractSqlComponents(sqlPath)) {
      totalCheckedComponents++;
      if (!pageKeys.has(component)) {
        missing.push(
          `${module.name}: ${component} (from ${relative(backendRoot, sqlPath)})`,
        );
      }
    }
  }
}

if (missing.length > 0) {
  console.error('FlexBoot route contract check failed:');
  for (const item of missing) {
    console.error(`- ${item}`);
  }
  process.exit(1);
}

console.log(
  `FlexBoot route contract check passed (${targetModules.map((m) => m.name).join(', ')}; ${totalCheckedComponents} routes verified).`,
);
