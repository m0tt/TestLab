import crypto from 'node:crypto';
import path from 'node:path';
import { Router, type RequestHandler } from 'express';
import type { Database } from 'better-sqlite3';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { ApiError } from '../middleware/errors.js';
import { optionalAuth } from '../middleware/auth.js';
import { booleanQuery } from '../listing.js';
import { parse } from '../validation.js';
import { FILE_ID_PATTERN, removeUpload, saveUpload, uploadPath } from '../uploads.js';

/**
 * `/api/files`: multipart upload, download and delete.
 *
 * - Upload needs no login; when logged in, the file is recorded as yours. Send the files in the
 *   multipart field `file` (1 to `maxFilesPerUpload` of them). Each file is checked by extension
 *   and declared Content-Type (415) and size (413). `application/octet-stream` counts as "type
 *   unknown" and is accepted (curl sends it for most files); the file is then stored with the
 *   extension's usual type. One bad file rejects the whole request.
 * - Anyone with a file's ID can download it. `?inline=true` shows it in the browser instead of
 *   saving it.
 * - Deleting a file you uploaded while logged in needs that login (or an admin). A file
 *   uploaded anonymously can be deleted by anyone with its ID.
 */

/** Allowed extensions and the Content-Types accepted for each (browsers vary for CSV). The first is stored for octet-stream uploads. */
const ALLOWED_TYPES: Record<string, string[]> = {
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'text/plain', 'application/vnd.ms-excel'],
  '.json': ['application/json'],
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
};
const UNKNOWN_TYPE = 'application/octet-stream';

/** The declared Content-Type, or the extension's usual type when the client sent octet-stream. */
function storedType(file: Express.Multer.File): string {
  if (file.mimetype !== UNKNOWN_TYPE) return file.mimetype;
  return ALLOWED_TYPES[path.extname(file.originalname).toLowerCase()][0];
}

const ALLOWED_LIST = Object.keys(ALLOWED_TYPES).join(', ');

interface FileRow {
  id: string;
  user_id: number | null;
  original_name: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

function toFile(row: FileRow) {
  return {
    id: row.id,
    name: row.original_name,
    mimeType: row.mime_type,
    size: row.size_bytes,
    userId: row.user_id,
    url: `/api/files/${row.id}`,
    createdAt: row.created_at,
  };
}

const idSchema = z.object({ id: z.string().regex(FILE_ID_PATTERN, 'Must be a file ID (UUID)') });
const downloadQuery = z.object({ inline: booleanQuery.optional() });

/** Keeps just the file name (no folders), without control characters, at most 255 characters. */
function cleanName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const base = path.basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '');
  return base.slice(-255) || 'file';
}

const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: { fileSize: config.maxUploadBytes, files: config.maxFilesPerUpload, fields: 20 },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowed = ALLOWED_TYPES[extension];
    if (!allowed) {
      cb(
        new ApiError(
          415,
          'UNSUPPORTED_FILE_TYPE',
          `File type "${extension || 'none'}" is not allowed`,
          [{ field: 'file', message: `Allowed extensions: ${ALLOWED_LIST}` }],
        ),
      );
    } else if (file.mimetype !== UNKNOWN_TYPE && !allowed.includes(file.mimetype)) {
      cb(
        new ApiError(415, 'UNSUPPORTED_FILE_TYPE', `Content-Type does not match the extension`, [
          {
            field: 'file',
            message: `"${file.originalname}" was sent as ${file.mimetype}; expected ${allowed.join(' or ')}`,
          },
        ]),
      );
    } else {
      cb(null, true);
    }
  },
});

/** Runs multer and turns its errors into the API's error format. */
const receiveFiles: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Send the files as multipart/form-data', [
      { field: 'file', message: 'Use a multipart/form-data body with the files in field "file"' },
    ]);
  }
  upload.array('file')(req, res, (err: unknown) => {
    if (!(err instanceof multer.MulterError)) return next(err);
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new ApiError(
          413,
          'FILE_TOO_LARGE',
          `Each file must be at most ${config.maxUploadBytes} bytes`,
          [{ field: 'file', message: `Larger than ${config.maxUploadBytes} bytes` }],
        ),
      );
    }
    const messages: Partial<Record<multer.ErrorCode, string>> = {
      LIMIT_FILE_COUNT: `Send at most ${config.maxFilesPerUpload} files`,
      LIMIT_UNEXPECTED_FILE: `Unexpected file field "${err.field}"; use "file"`,
    };
    next(
      new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: err.field ?? 'file', message: messages[err.code] ?? err.message },
      ]),
    );
  });
};

export function createFilesRouter(db: Database) {
  const router = Router();

  function findFile(params: unknown): FileRow {
    const { id } = parse(idSchema, params);
    const row = db.prepare('SELECT * FROM files WHERE id = ?').get(id) as FileRow | undefined;
    if (!row) throw new ApiError(404, 'NOT_FOUND', `File ${id} not found`);
    return row;
  }

  router.post('/files', optionalAuth(db), receiveFiles, (req, res) => {
    const files = (req.files ?? []) as Express.Multer.File[];
    if (files.length === 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { field: 'file', message: 'Attach at least one file in field "file"' },
      ]);
    }
    const empty = files.filter((f) => f.size === 0);
    if (empty.length) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Request validation failed',
        empty.map((f) => ({ field: 'file', message: `"${f.originalname}" is empty` })),
      );
    }

    const now = new Date().toISOString();
    const insert = db.prepare(
      `INSERT INTO files (id, user_id, original_name, stored_name, mime_type, size_bytes, created_at)
       VALUES (@id, @user_id, @original_name, @stored_name, @mime_type, @size_bytes, @created_at)`,
    );
    const rows: FileRow[] = files.map((f) => {
      const id = crypto.randomUUID();
      return {
        id,
        user_id: req.user?.id ?? null,
        original_name: cleanName(f.originalname),
        stored_name: id,
        mime_type: storedType(f),
        size_bytes: f.size,
        created_at: now,
      };
    });

    try {
      rows.forEach((row, i) => saveUpload(row.stored_name, files[i].buffer));
      db.transaction(() => rows.forEach((row) => insert.run(row)))();
    } catch (err) {
      rows.forEach((row) => removeUpload(row.stored_name));
      throw err;
    }

    if (rows.length === 1) res.location(`/api/files/${rows[0].id}`);
    res.status(201).json({ data: rows.map(toFile) });
  });

  router.get('/files/:id', (req, res, next) => {
    const row = findFile(req.params);
    const { inline } = parse(downloadQuery, req.query);
    res.attachment(row.original_name);
    if (inline) {
      res.set(
        'Content-Disposition',
        res.get('Content-Disposition')!.replace(/^attachment/, 'inline'),
      );
    }
    res.sendFile(
      uploadPath(row.stored_name),
      { headers: { 'Content-Type': row.mime_type, 'X-Content-Type-Options': 'nosniff' } },
      (err) => {
        if (!err) return;
        if ((err as NodeJS.ErrnoException).code === 'ENOENT' && !res.headersSent) {
          return next(new ApiError(404, 'NOT_FOUND', `File ${row.id} is missing from storage`));
        }
        next(err);
      },
    );
  });

  router.delete('/files/:id', optionalAuth(db), (req, res) => {
    const row = findFile(req.params);
    if (row.user_id !== null) {
      // Owned files need the owner's (or an admin's) login.
      if (!req.user) {
        throw new ApiError(
          401,
          'UNAUTHORIZED',
          'This file has an owner; log in or send a Bearer token',
        );
      }
      if (req.user.id !== row.user_id && req.user.role !== 'admin') {
        throw new ApiError(403, 'FORBIDDEN', 'This file belongs to another user');
      }
    }
    db.prepare('DELETE FROM files WHERE id = ?').run(row.id);
    removeUpload(row.stored_name);
    res.status(204).end();
  });

  return router;
}
