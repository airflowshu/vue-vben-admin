import { useFlexbootRequestClient } from '@flexboot4/web-kit';

export interface OpsModuleStatus {
  appliedCount?: number;
  builtIn?: boolean;
  displayName?: string;
  flywayLocation?: string;
  hasHistory?: boolean;
  latestDescription?: null | string;
  latestInstalledOn?: null | string;
  latestVersion?: null | string;
  loaded: boolean;
  missingWarning?: boolean;
  module: string;
  order?: number;
}

export interface OpsFlywayMigration {
  checksum?: null | number;
  description: string;
  executionTime?: number;
  installedBy?: string;
  installedOn?: string;
  installedRank?: null | number;
  module?: string;
  script?: string;
  state?: string;
  success?: boolean;
  type?: string;
  version?: null | string;
}

export interface OpsVersionOverview {
  appliedMigrations?: number;
  appVersion: string;
  buildTime?: null | string;
  enabledModules?: string[];
  failedMigrations?: number;
  flywaySource?: string;
  hasModuleShrinkWarning?: boolean;
  javaVersion: string;
  migrations: OpsFlywayMigration[];
  missingHistoricalModules?: string[];
  modules: OpsModuleStatus[];
  pendingMigrations?: number;
  springBootVersion: string;
  startTime?: null | string;
  totalMigrations?: number;
  uptimeSeconds: number;
}

export function getVersionOverview() {
  return useFlexbootRequestClient().get<OpsVersionOverview>(
    '/admin/ops/version/overview',
  );
}
