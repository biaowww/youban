const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const SRC = path.resolve(__dirname, '..');
const WORKSPACE = path.resolve(SRC, '..', '..');
const DEFAULT_BFF = 'https://comfyui-internal.offcircle-studios.com/youban-api';

function simulatorConfig() {
  const cargoHome = path.join(WORKSPACE, '.toolchain', 'cargo');
  const rustupHome = path.join(WORKSPACE, '.toolchain', 'rustup');
  const xcodegenBin = path.join(WORKSPACE, '.toolchain', 'xcodegen', 'xcodegen', 'bin');
  const env = {
    ...process.env,
    RUSTUP_HOME: rustupHome,
    CARGO_HOME: cargoHome,
    YB_DEV_BFF: process.env.YB_DEV_BFF || DEFAULT_BFF,
    PATH: ['/opt/homebrew/bin', xcodegenBin, path.join(cargoHome, 'bin'), process.env.PATH || ''].join(path.delimiter),
  };
  delete env.RUSTUP_TOOLCHAIN;
  return {
    env,
    host: '127.0.0.1',
    device: process.env.YB_IOS_SIMULATOR || 'iPhone 18 Pro',
    bff: env.YB_DEV_BFF,
    rustupHome,
    cargoHome,
  };
}

function checkPrerequisites() {
  if (process.platform !== 'darwin') throw new Error('dev:ios-sim 需要 macOS 与 iOS Simulator');
  const developerDir = execFileSync('xcode-select', ['-p'], { encoding: 'utf8' }).trim();
  const xcodebuild = path.join(developerDir, 'usr', 'bin', 'xcodebuild');
  if (!fs.existsSync(xcodebuild)) throw new Error(`未找到完整 Xcode：${xcodebuild}`);
  const runtimes = execFileSync('xcrun', ['simctl', 'list', 'runtimes'], { encoding: 'utf8' });
  if (!runtimes.includes('iOS')) throw new Error('未安装 iOS Simulator Runtime，请先在 Xcode Components 中安装');
}

function main() {
  const armNode = '/opt/homebrew/bin/node';
  if (process.arch !== 'arm64' && fs.existsSync(armNode)) {
    const result = spawn(armNode, [__filename, ...process.argv.slice(2)], { stdio: 'inherit', env: process.env });
    result.on('exit', code => process.exit(code ?? 1));
    return;
  }
  if (process.arch !== 'arm64') throw new Error('请使用 ARM Node：/opt/homebrew/bin/node scripts/dev-ios-sim.js');

  const config = simulatorConfig();
  if (process.argv.includes('--check')) {
    console.log(JSON.stringify({ host: config.host, device: config.device, bff: config.bff, rustupHome: config.rustupHome, cargoHome: config.cargoHome }, null, 2));
    return;
  }

  checkPrerequisites();
  console.log(`启动 iOS 模拟器「${config.device}」，后端：${config.bff}`);
  const child = spawn('npm', ['run', 'tauri', 'ios', 'dev', '--', '--host', config.host, config.device], {
    cwd: SRC,
    env: config.env,
    stdio: 'inherit',
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => child.kill(signal));
  }
  child.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

if (require.main === module) main();

module.exports = { simulatorConfig, DEFAULT_BFF };
