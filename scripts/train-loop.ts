import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DATA_DIR, parseArgs, argInt } from './config';

const TRAINING_LOG = path.join(DATA_DIR, 'training-log.jsonl');

function run(script: string, scriptArgs: string[]): void {
  const result = spawnSync('node', [path.join(__dirname, script), ...scriptArgs], {
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error(`${script} exited with ${result.status}`);
}

function log(entry: Record<string, unknown>): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.appendFileSync(
    TRAINING_LOG,
    JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n',
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const smoke = Boolean(args.smoke);
  const iterations = smoke ? 1 : argInt(args, 'iterations', 1);
  const games = argInt(args, 'games', smoke ? 2 : 50);
  const sims = argInt(args, 'simulations', smoke ? 20 : 200);
  const steps = argInt(args, 'steps', smoke ? 10 : 1000);
  const evalGames = argInt(args, 'eval-games', smoke ? 2 : 40);

  let stopping = false;
  process.on('SIGINT', () => {
    console.error('\nSIGINT received — finishing the current phase, then stopping.');
    stopping = true;
  });

  for (let i = 0; i < iterations && !stopping; i++) {
    console.error(`\n=== training cycle ${i + 1}/${iterations} ===`);
    log({ phase: 'cycle-start', cycle: i + 1, games, sims, steps, evalGames });

    run('self-play.js', smoke ? ['--smoke'] : ['--games', `${games}`, '--simulations', `${sims}`]);
    if (stopping) break;
    run('rl-train.js', smoke ? ['--smoke'] : ['--steps', `${steps}`]);
    if (stopping) break;
    run(
      'evaluate.js',
      smoke ? ['--smoke'] : ['--games', `${evalGames}`, '--simulations', `${sims}`],
    );

    log({ phase: 'cycle-end', cycle: i + 1 });
  }
  console.error('\nTraining loop finished.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
