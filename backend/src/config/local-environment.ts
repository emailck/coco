import { config } from 'dotenv';

export function loadLocalEnvironment() {
  return config({
    path: process.env.DOTENV_CONFIG_PATH || '.env',
    override: true,
  });
}
