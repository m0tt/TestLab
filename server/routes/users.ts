import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import { z } from 'zod';
import { findUserByEmail, findUserById, toPublicUser, type UserRow } from '../auth.js';
import { likePattern, listQuery, orderBy, searchQuery, sendPage } from '../listing.js';
import { ApiError } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { emailField, nameField, nonEmpty, parse, parseId, passwordField } from '../validation.js';

const SORT_COLUMNS = {
  id: 'id',
  email: 'email',
  firstName: 'first_name',
  lastName: 'last_name',
  createdAt: 'created_at',
};

const listSchema = listQuery(SORT_COLUMNS, { q: searchQuery });

const role = z.enum(['admin', 'user']);

const createSchema = z.object({
  email: emailField,
  password: passwordField,
  firstName: nameField,
  lastName: nameField,
  role: role.default('user'),
});

/** PUT replaces every field; the password is the only optional one (omit it to keep the old one). */
const replaceSchema = z.object({
  email: emailField,
  password: passwordField.optional(),
  firstName: nameField,
  lastName: nameField,
  role,
  isLocked: z.boolean(),
});

const patchSchema = nonEmpty(replaceSchema.partial());

type UserChanges = z.infer<typeof patchSchema>;

/** Admins see the lockout counter too. */
const toAdminUser = (row: UserRow) => ({
  ...toPublicUser(row),
  failedLoginAttempts: row.failed_login_attempts,
});

const emailTaken = () =>
  new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists', [
    { field: 'email', message: 'Already registered' },
  ]);

/** `/api/users`: admin only. Regular users read their own profile at `/api/auth/me`. */
export function createUsersRouter(db: Database) {
  const router = Router();
  router.use('/users', requireAuth(db), requireRole('admin'));

  function getUser(id: number): UserRow {
    const user = findUserById(db, id);
    if (!user) throw new ApiError(404, 'NOT_FOUND', `User ${id} not found`);
    return user;
  }

  /** Applies PUT/PATCH changes on top of the stored user and returns the updated row. */
  async function updateUser(user: UserRow, changes: UserChanges): Promise<UserRow> {
    if (changes.email !== undefined) {
      const other = findUserByEmail(db, changes.email);
      if (other && other.id !== user.id) throw emailTaken();
    }
    const isLocked = changes.isLocked ?? user.is_locked === 1;
    db.prepare(
      `UPDATE users SET email = ?, password_hash = ?, first_name = ?, last_name = ?, role = ?,
         is_locked = ?, failed_login_attempts = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      changes.email ?? user.email,
      changes.password ? await bcrypt.hash(changes.password, 10) : user.password_hash,
      changes.firstName ?? user.first_name,
      changes.lastName ?? user.last_name,
      changes.role ?? user.role,
      isLocked ? 1 : 0,
      // Unlocking an account also clears its failed-login counter.
      isLocked ? user.failed_login_attempts : 0,
      new Date().toISOString(),
      user.id,
    );
    return getUser(user.id);
  }

  router.get('/users', (req, res) => {
    const { page, limit, sort, q } = parse(listSchema, req.query);
    const where = q
      ? `WHERE email LIKE @q ESCAPE '\\' OR first_name LIKE @q ESCAPE '\\' OR last_name LIKE @q ESCAPE '\\'`
      : '';
    const params = { q: q ? likePattern(q) : undefined, limit, offset: (page - 1) * limit };
    const { total } = db.prepare(`SELECT COUNT(*) AS total FROM users ${where}`).get(params) as {
      total: number;
    };
    const rows = db
      .prepare(
        `SELECT * FROM users ${where} ${orderBy(sort, SORT_COLUMNS)} LIMIT @limit OFFSET @offset`,
      )
      .all(params) as UserRow[];
    sendPage(res, rows.map(toAdminUser), { page, limit, total });
  });

  router.get('/users/:id', (req, res) => {
    res.json(toAdminUser(getUser(parseId(req.params))));
  });

  router.post('/users', async (req, res) => {
    const body = parse(createSchema, req.body);
    if (findUserByEmail(db, body.email)) throw emailTaken();
    const now = new Date().toISOString();
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO users (email, password_hash, first_name, last_name, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        body.email,
        await bcrypt.hash(body.password, 10),
        body.firstName,
        body.lastName,
        body.role,
        now,
        now,
      );
    res
      .status(201)
      .location(`/api/users/${lastInsertRowid}`)
      .json(toAdminUser(getUser(Number(lastInsertRowid))));
  });

  router.put('/users/:id', async (req, res) => {
    const user = getUser(parseId(req.params));
    res.json(toAdminUser(await updateUser(user, parse(replaceSchema, req.body))));
  });

  router.patch('/users/:id', async (req, res) => {
    const user = getUser(parseId(req.params));
    res.json(toAdminUser(await updateUser(user, parse(patchSchema, req.body))));
  });

  /** Deleting a user also deletes their orders and refresh tokens (ON DELETE CASCADE). */
  router.delete('/users/:id', (req, res) => {
    const user = getUser(parseId(req.params));
    if (user.id === req.user!.id) {
      throw new ApiError(409, 'CANNOT_DELETE_SELF', 'You cannot delete your own account');
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    res.status(204).end();
  });

  return router;
}
