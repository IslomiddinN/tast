const { spawn } = require('child_process');

const processes = [
  ['backend', 'node', ['backend/server.js']],
  ['expo', 'npm.cmd', ['run', 'start', '--', '--localhost']],
];

const children = [];

for (const [name, command, args] of processes) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    env: process.env,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  children.push(child);

  child.stdout.on('data', data => {
    process.stdout.write(`[${name}] ${data}`);
  });

  child.stderr.on('data', data => {
    process.stderr.write(`[${name}] ${data}`);
  });

  child.on('exit', code => {
    console.log(`[${name}] exited with code ${code}`);
  });
}

process.on('SIGINT', () => {
  for (const child of children) child.kill();
  process.exit(0);
});
