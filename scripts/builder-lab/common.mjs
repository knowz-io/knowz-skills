import { createHash } from 'node:crypto';
import { join } from 'node:path';
export const digest = value => createHash('sha256').update(value).digest('hex');
export const vault = 'a0000000-0000-4000-8000-000000000001';
export const localEnv = (root) => ({
  PATH: process.env.PATH,
  HOME: root,
  USERPROFILE: root,
  KNOWZ_CONFIG_DIR: join(root, '.knowz'),
  KNOWZ_FORCE_FILE_KEYSTORE: '1',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  NODE_NO_WARNINGS: '1',
});
