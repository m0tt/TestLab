import { config } from './config.js';
import { openDatabase } from './db.js';
import { resetDatabase } from './seed.js';

const db = openDatabase(config.dbFile);
const counts = resetDatabase(db);
db.close();
console.log(`Database reset at ${config.dbFile}:`, counts);
