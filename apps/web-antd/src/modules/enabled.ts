import adminWeb from '@flexboot4/admin-web';
import cmsWeb from '@flexboot4/cms-web';
import mediaWeb from '@flexboot4/media-web';
import sms4jWeb from '@flexboot4/sms4j-web';

const enabledFlexbootModuleNames: readonly string[] = [
  'admin',
  'cms',
  'media',
  'sms4j',
];
const enabledFlexbootModules = [adminWeb, cmsWeb, mediaWeb, sms4jWeb];

export { enabledFlexbootModuleNames, enabledFlexbootModules };
