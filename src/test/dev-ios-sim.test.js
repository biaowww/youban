import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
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

  it('Tauri web-dist 包含入口引用的全部文件与在线内容加载器', () => {
    const src = path.resolve(__dirname, '..');
    execFileSync(process.execPath, [path.join(src, 'scripts/stage-web.js'), '--no-build'], {
      cwd: src,
      env: { ...process.env, YB_DEV_BFF: '' },
      stdio: 'pipe',
    });
    const out = path.join(src, 'web-dist');
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1])
      .filter(url => !/^(https?:|data:|#)/.test(url));
    expect(refs.filter(url => !fs.existsSync(path.join(out, url)))).toEqual([]);
    expect(fs.readFileSync(path.join(out, 'content.js'), 'utf8')).toBe(fs.readFileSync(path.join(src, 'renderer/content.js'), 'utf8'));
  });
});
