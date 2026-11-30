import { createApp } from './app.js';
import { config } from './config.js';
import { openDatabase } from './db.js';
import { isEmpty, resetDatabase } from './seed.js';

const db = openDatabase(config.dbFile);
if (isEmpty(db)) {
  const counts = resetDatabase(db);
  console.log('Seeded empty database:', counts);
}

const app = createApp(db);
const server = app.listen(config.port, () => {
  console.log(`TestLab running at http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
