# AGENTS.md

This file provides guidance for agentic coding agents working in this Vue Vben Admin monorepo.

## Project Overview

Vue Vben Admin is a Vue 3 admin template monorepo supporting multiple UI frameworks (Ant Design Vue, Element Plus, Naive UI, TDesign). Built with Vite, TypeScript, Pinia, and Turbo.

**Node**: >=20.12.0 | **pnpm**: >=10.0.0  
**Documentation**: https://doc.vben.pro/

## Build/Lint/Test Commands

```bash
# Development
pnpm dev                  # All apps
pnpm dev:antd             # Ant Design version only
pnpm dev:ele              # Element Plus version only
pnpm dev:naive            # Naive UI version only
pnpm dev:tdesign          # TDesign version only

# Building
pnpm build                # All packages (8GB memory limit)
pnpm build:analyze        # Bundle analysis
pnpm build:antd           # Specific UI framework
pnpm build:ele            # Element Plus version
pnpm build:naive          # Naive UI version
pnpm build:tdesign        # TDesign version

# Testing
pnpm test:unit            # Unit tests (Vitest)
pnpm test:e2e             # E2E tests (Playwright)
pnpm vitest run path/to/test.spec.ts  # Single test file
pnpm vitest                # Watch mode

# Linting & Checking
pnpm lint                 # Run all linters (ESLint, Stylelint)
pnpm format               # Format with Prettier
pnpm check                # Type, circular deps, cspell
pnpm check:type           # TypeScript checking only
pnpm check:circular       # Circular dependency检查
pnpm check:dep            # Dependency checking
pnpm check:cspell         # Spell checking
```

## Architecture

```
apps/                    # Host shell app (web-antd)
packages/@core/          # UI-agnostic core (base, ui-kit, composables)
packages/business/       # FlexBoot4 companion business packages (*-web + web-kit)
packages/effects/        # State/feature packages (access, layouts, request, etc.)
packages/utils/          # Utilities (use es-toolkit, not lodash)
packages/stores/         # Pinia stores with persistence
internal/                # Internal configs (eslint, vite, tailwind, etc.)
```

## Code Style Guidelines

### Import Patterns & Aliases

```typescript
// App-level imports (use #/ prefix)
import { router } from './router';
import { $t } from '#/locales';
import { useVbenForm } from '#/adapter/form';

// Package-level imports (use @vben/ prefix)
import { preferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';
import { Button } from '@vben/common-ui';
```

### TypeScript Conventions

- **Strict mode enabled**: All files must pass TypeScript strict checks
- **Explicit types**: Use explicit return types for functions and interfaces
- **No any types**: Forbidden to use `any`, `@ts-ignore`, `@ts-expect-error`
- **Type imports**: Use `import type` for type-only imports

```typescript
// ✅ Good
import type { ComponentType } from './types';
import { defineComponent, ref } from 'vue';

interface UserData {
  id: string;
  name: string;
}

const fetchData = async (): Promise<UserData[]> => {
  // implementation
};

// ❌ Bad
import { any } from 'some-lib';
const data: any = await fetchData();
```

### Component Structure

```typescript
<script lang="ts" setup>
import { computed, ref } from 'vue';

// Define component name
defineOptions({ name: 'ComponentName' });

// Props (if needed)
interface Props {
  title: string;
  disabled?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
});

// Emits (if needed)
interface Emits {
  update: [value: string];
  change: [event: Event];
}

const emit = defineEmits<Emits>();

// Reactive state
const isLoading = ref(false);
const localValue = ref('');

// Computed properties
const computedValue = computed(() => {
  return props.title.toUpperCase();
});

// Methods
const handleClick = () => {
  emit('update', localValue.value);
};
</script>

<template>
  <div class="component-name">
    <h1>{{ computedValue }}</h1>
    <button @click="handleClick" :disabled="props.disabled">
      Click me
    </button>
  </div>
</template>
```

### Naming Conventions

- **Components**: PascalCase (UserProfile, DataTable)
- **Files**: kebab-case for folders, PascalCase for component files
- **Variables**: camelCase (userName, isLoading)
- **Constants**: UPPER_SNAKE_CASE (API_BASE_URL, MAX_ITEMS)
- **Functions**: camelCase with descriptive names (fetchUserData, validateForm)

### Error Handling

```typescript
// ✅ Good - Proper error handling
try {
  const response = await api.getData();
  return response.data;
} catch (error) {
  console.error('Failed to fetch data:', error);
  throw new Error(
    `Data fetch failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
  );
}

// ❌ Bad - Empty catch blocks
try {
  await api.getData();
} catch (e) {
  // Do nothing
}
```

### Vue Composition API Patterns

```typescript
// ✅ Good - Use composition API consistently
<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@vben/stores';

const router = useRouter();
const userStore = useUserStore();

const data = ref([]);
const loading = ref(false);

const filteredData = computed(() => {
  return data.value.filter(item => item.active);
});

watch(() => props.userId, (newId) => {
  fetchData(newId);
});

onMounted(() => {
  fetchData();
});
</script>
```

### State Management (Pinia)

```typescript
// stores/example.ts
import { defineStore } from 'pinia';
import type { Ref } from 'vue';

interface ExampleState {
  data: any[];
  loading: boolean;
}

export const useExampleStore = defineStore('example', {
  state: (): ExampleState => ({
    data: [],
    loading: false,
  }),

  getters: {
    filteredData: (state) => state.data.filter((item) => item.active),
  },

  actions: {
    async fetchData() {
      this.loading = true;
      try {
        const response = await api.get('/example');
        this.data = response.data;
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        this.loading = false;
      }
    },
  },
});
```

### API Request Patterns

```typescript
import { request } from '@vben/request';

// ✅ Good - Use request client
export const getUserList = async (
  params: UserListParams,
): Promise<UserListResponse> => {
  return request.get('/api/users', { params });
};

export const createUser = async (userData: CreateUserData): Promise<User> => {
  return request.post('/api/users', userData);
};

export const updateUser = async (
  id: string,
  userData: UpdateUserData,
): Promise<User> => {
  return request.put(`/api/users/${id}`, userData);
};
```

### Form Patterns (VbenForm)

```typescript
import { useVbenForm, z } from '#/adapter/form';

const [Form] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelClass: 'w-2/6',
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'Input',
      fieldName: 'username',
      label: 'Username',
      rules: z.string().min(1, 'Username is required'),
    },
    {
      component: 'Select',
      fieldName: 'role',
      label: 'Role',
      componentProps: {
        options: [
          { label: 'Admin', value: 'admin' },
          { label: 'User', value: 'user' },
        ],
      },
      rules: z.string().min(1, 'Role is required'),
    },
  ],
  handleSubmit: onSubmit,
});
```

## Testing Guidelines

### Test Structure

```typescript
// Example test file: user.test.ts
import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import UserProfile from './UserProfile.vue';

describe('UserProfile', () => {
  it('renders user name correctly', () => {
    const wrapper = mount(UserProfile, {
      props: {
        user: { name: 'John Doe', email: 'john@example.com' },
      },
    });

    expect(wrapper.find('.user-name').text()).toBe('John Doe');
  });

  it('emits update event when form is submitted', async () => {
    const wrapper = mount(UserProfile);

    await wrapper.find('form').trigger('submit');

    expect(wrapper.emitted('update')).toBeTruthy();
  });
});
```

## Important Rules

### DO NOT MODIFY

- **Never modify code in `internal/` directory**
- **Never modify code in `packages/@core/` or `packages/effects/`** (business development belongs in `packages/business/<module>-web`)

## FlexBoot4 Companion Business Module Conventions

> Full workspace prompt templates and backend rules live in `../AGENTS.md` and `../PROMPT_NEW_BUSINESS_MODULE.md`.

### 1. Host vs Business Package Boundary

- `apps/web-antd` is the **host shell** (login, layout, request client, route guard, dynamic menu loading, component/form/table adapters). Do **not** add domain business views or domain locales directly under `apps/web-antd/src/views` or `apps/web-antd/src/locales/langs`.
- Each backend starter `flexboot4-<module>-starter` maps 1:1 to a frontend companion package `packages/business/<module>-web` (`@flexboot4/<module>-web`, `"private": true`, exporting source `./src/index.ts`).
- Every business package MUST:
  - Register via `defineFlexbootWebModule` from `@flexboot4/web-kit`, exporting `name`, `pages` (`import.meta.glob('./views/**/*.vue')`), `componentKeys`, and `locales` (`zh-CN` & `en-US`).
  - Perform all HTTP calls through `useFlexbootRequestClient()` / `useFlexbootBaseRequestClient()` from `@flexboot4/web-kit`. **Never import host `#/` aliases from inside `packages/business/*`.**
  - Align every view path (`src/views/<module>/<page>/index.vue`) with the backend Flyway menu SQL `component` column (`/<module>/<page>/index`).

### 2. Module-Driven Build (`FLEXBOOT4_MODULES` / `VITE_ENABLED_MODULES`)

- `apps/web-antd/vite.config.ts` dynamically rewrites `apps/web-antd/src/modules/enabled.ts` at build time based on `VITE_ENABLED_MODULES` or `FLEXBOOT4_MODULES` (default: all registered modules; `admin` is always required; unknown module names fail the build).
- Keep static imports of all registered modules on disk in `apps/web-antd/src/modules/enabled.ts` so `vue-tsc`, `eslint`, `vitest`, and `pnpm check:dep` (`knip`) validate every workspace package without false warnings.
- When adding a new `<module>-web` package, register it in:
  1. `apps/web-antd/package.json` (`"@flexboot4/<module>-web": "workspace:*"`)
  2. `apps/web-antd/src/modules/registry.ts` and `apps/web-antd/src/modules/enabled.ts`
  3. `scripts/check-flexboot-route-contract.mjs` (`ALL_MODULES`)

### 3. Strict Offline / Air-Gapped Deployment Rules

- **Zero external CDN / analytics / placeholder URLs**: Never add public CDN scripts/fonts, analytics snippets (e.g., Baidu Tongji), or external avatar URLs (use local `apps/web-antd/public/logo/default-avatar.svg`).
- **Offline Iconify sets only**: `apps/web-antd/src/bootstrap.ts` preloads exactly 4 bundled collections (`ant-design`, `carbon`, `lucide`, `mdi`) and disables `@iconify/vue` remote fetch (`iconifyApi.setFetch`). Only use icons from these 4 prefixes, and **never** wrap `@iconify-json/*` imports with `/* @vite-ignore */`.
- **`IconPicker` offline mode**: Always keep `autoFetchApi: false` so icon pickers read from locally registered collections instead of calling `api.iconify.design`.
- **File access & preview**: Production defaults to `VITE_GLOB_API_URL=/api` behind Nginx (`scripts/deploy/default.conf.template`), which proxies `/api/`, `/static/cms-pages/`, optional read-only `/public-files/` (MinIO public bucket), and optional `/kkfileview/`. Never hardcode LAN/dev IPs for file preview; use `VITE_GLOB_FILE_PREVIEW_URL` / `VITE_GLOB_FILE_PREVIEW_SOURCE_BASE`.

### 4. FlexBoot4 Verification Commands

```bash
# Route contract check against backend Flyway SQL (supports FLEXBOOT4_MODULES filtering)
pnpm check:flexboot-routes
FLEXBOOT4_MODULES=admin,cms pnpm check:flexboot-routes

# Dependency, type, unit test, and selective production build
pnpm check:dep
pnpm -F @vben/web-antd run typecheck
pnpm vitest run apps/web-antd/src/modules/flexboot-modules.test.ts
FLEXBOOT4_MODULES=admin,cms pnpm build:antd
```

### MUST FOLLOW

- **Use Vue 3 Composition API** consistently
- **TypeScript strict mode** - no type suppression
- **Import aliases**: Use `#/` for app-level, `@vben/` for package-level
- **Error handling**: Always handle errors properly, no empty catch blocks
- **Form patterns**: Use `useVbenForm` for all forms
- **State management**: Use Pinia stores for global state

### FORMATTING

- **Date formatting**: Table time columns should display as `yyyy-MM-dd HH:mm:ss`
- **API docs**: Reference `docs/api-flexboot4-1.yaml` and `docs/api-1.yaml`

### COMMIT CONVENTION

Follow Angular convention: `type(scope): subject`

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `workflow`, `build`, `ci`, `chore`, `types`, `wip`
- Example: `feat(form): add cascader component`
- Use `pnpm commit` for interactive commits

### UI FRAMEWORK ADAPTERS

- Components must be registered in `apps/*/src/adapter/component/index.ts`
- Use `#/adapter/form` for form components
- Framework-specific adapters handle UI differences

## Development Workflow

1. **Setup**: `pnpm install`
2. **Development**: `pnpm dev:antd` (or other UI framework)
3. **Type checking**: `pnpm check:type`
4. **Linting**: `pnpm lint`
5. **Testing**: `pnpm test:unit`
6. **Building**: `pnpm build:antd`

Always run type checking and linting before committing changes.
