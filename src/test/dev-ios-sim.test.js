import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const script = path.resolve(__dirname, '../scripts/dev-ios-sim.js');
const check = env => JSON.parse(execFileSync(process.execPath, [script, '--check'], {
  encoding: 'utf8',
  env: { ...process.env, ...env },
}));

describe('免实体 iPhone 的模拟器开发入口', () => {
  it('默认使用生产后端与回环地址，不暴露设备或密钥', () => {
    const config = check({ YB_DEV_BFF: '', YB_IOS_SIMULATOR: '' });
    expect(config.host).toBe('127.0.0.1');
    expect(config.device).toBe('iPhone 18 Pro');
    expect(config.bff).toBe('https://comfyui-internal.offcircle-studios.com/youban-api');
    expect(config.bff.startsWith('https://')).toBe(true);
    expect(config).not.toHaveProperty('STEAM_API_KEY');
    expect(config.rustupHome.endsWith('/.toolchain/rustup')).toBe(true);
    expect(config.cargoHome.endsWith('/.toolchain/cargo')).toBe(true);
  });

  it('允许指定后端和模拟器设备', () => {
    const config = check({ YB_DEV_BFF: 'http://127.0.0.1:18792', YB_IOS_SIMULATOR: 'iPhone QA' });
    expect(config.bff).toBe('http://127.0.0.1:18792');
    expect(config.device).toBe('iPhone QA');
  });
});
