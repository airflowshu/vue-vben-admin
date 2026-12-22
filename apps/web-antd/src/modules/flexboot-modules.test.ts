import { describe, expect, it } from 'vitest';

import {
  generateEnabledModulesCode,
  parseEnabledFlexbootModules,
} from './registry';

describe('flexboot4 module selection', () => {
  it('enables all built-in modules by default when env is empty', () => {
    expect(parseEnabledFlexbootModules().map((item) => item.name)).toEqual([
      'admin',
      'cms',
      'media',
      'sms4j',
    ]);
    expect(parseEnabledFlexbootModules('   ').map((item) => item.name)).toEqual(
      ['admin', 'cms', 'media', 'sms4j'],
    );
  });

  it('always includes required admin module and preserves canonical order', () => {
    const selected = parseEnabledFlexbootModules('sms4j, CMS, cms');
    expect(selected.map((item) => item.name)).toEqual([
      'admin',
      'cms',
      'sms4j',
    ]);
  });

  it('rejects unknown module names', () => {
    expect(() => parseEnabledFlexbootModules('admin,unknown')).toThrow(
      /Unknown FlexBoot4 web module\(s\): unknown/,
    );
  });

  it('generates ESM code importing only selected modules', () => {
    const code = generateEnabledModulesCode(
      parseEnabledFlexbootModules('admin,cms'),
    );

    expect(code).toContain("import adminWeb from '@flexboot4/admin-web';");
    expect(code).toContain("import cmsWeb from '@flexboot4/cms-web';");
    expect(code).not.toContain('@flexboot4/media-web');
    expect(code).not.toContain('@flexboot4/sms4j-web');
    expect(code).toContain(
      'const enabledFlexbootModuleNames = ["admin","cms"];',
    );
    expect(code).toContain(
      'const enabledFlexbootModules = [adminWeb, cmsWeb];',
    );
  });
});
