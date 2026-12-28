import { runPhase02BusinessModelMigration } from '../migrations/phase02-business-model';
import { runDatabaseCliTask } from './cli-runner';

async function main(): Promise<void> {
  const applyChanges = process.argv.includes('--apply');
  await runDatabaseCliTask('migrate-phase02', async ({ connection, logger }) => {
    if (!connection.db) {
      throw new Error('MongoDB native database handle is unavailable');
    }
    const result = await runPhase02BusinessModelMigration({
      db: connection.db,
      logger,
      dryRun: !applyChanges,
    });
    logger.info('cli.migration.phase02.completed', { ...result });
  });
}

if (require.main === module) {
  void main();
}
