import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

/** Uploaded files are stored flat in `config.uploadDir`, each named by its file ID (a UUID). */

export const FILE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function uploadPath(storedName: string): string {
  return path.join(config.uploadDir, storedName);
}

export function saveUpload(storedName: string, data: Buffer): void {
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.writeFileSync(uploadPath(storedName), data);
}

export function removeUpload(storedName: string): void {
  fs.rmSync(uploadPath(storedName), { force: true });
}

/** Deletes every stored upload. Only UUID-named files are touched, so a shared folder is safe. */
export function clearUploads(): void {
  if (!fs.existsSync(config.uploadDir)) return;
  for (const name of fs.readdirSync(config.uploadDir)) {
    if (FILE_ID_PATTERN.test(name)) removeUpload(name);
  }
}
