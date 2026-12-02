import { createApp } from './app.js';
import { config } from './config.js';
import { openDatabase } from './db.js';
import { createChatRoom } from './realtime/chat.js';
import { isEmpty, resetDatabase } from './seed.js';

const db = openDatabase(config.dbFile);
if (isEmpty(db)) {
  const counts = resetDatabase(db);
  console.log('Seeded empty database:', counts);
}

const chat = createChatRoom();
const app = createApp(db, chat);
const server = app.listen(config.port, () => {
  console.log(`TestLab running at http://localhost:${config.port}`);
});
server.on('upgrade', chat.handleUpgrade);

function shutdown() {
  // Open WebSockets and event streams would otherwise keep close() waiting forever.
  chat.close();
  server.closeAllConnections();
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
