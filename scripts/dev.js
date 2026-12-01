import { spawn } from 'child_process';

console.log('🚀 Starting LeadFinder development environment...');

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

const api = spawn(npmCmd, ['--workspace=@leadfinder/api', 'run', 'dev'], {
  stdio: 'inherit',
  shell: true,
});

const web = spawn(npmCmd, ['--workspace=@leadfinder/web', 'run', 'dev'], {
  stdio: 'inherit',
  shell: true,
});

function cleanup() {
  console.log('\nShutting down dev processes...');
  api.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
