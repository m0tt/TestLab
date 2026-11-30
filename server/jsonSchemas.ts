/**
 * JSON Schemas served by `GET /api/schema/*`, for practising response-schema assertions
 * (e.g. Postman's `pm.response.to.have.jsonSchema`). Draft-07, which every common validator
 * supports. Keep them in step with the response shapes in `routes/`.
 */

const timestamp = { type: 'string', format: 'date-time' } as const;
const name = { type: 'string', minLength: 1, maxLength: 100 } as const;

/** `GET /api/users`; validate a single user (`GET /api/users/:id`) with `#/definitions/user`. */
export const usersSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: '/api/schema/users',
  title: 'User list',
  description:
    'Response body of GET /api/users. A single user (GET /api/users/:id) matches #/definitions/user.',
  type: 'object',
  required: ['data', 'pagination'],
  additionalProperties: false,
  properties: {
    data: { type: 'array', items: { $ref: '#/definitions/user' } },
    pagination: { $ref: '#/definitions/pagination' },
  },
  definitions: {
    user: {
      type: 'object',
      required: [
        'id',
        'email',
        'firstName',
        'lastName',
        'role',
        'isLocked',
        'failedLoginAttempts',
        'createdAt',
        'updatedAt',
      ],
      additionalProperties: false,
      properties: {
        id: { type: 'integer', minimum: 1 },
        email: { type: 'string', format: 'email', maxLength: 254 },
        firstName: name,
        lastName: name,
        role: { type: 'string', enum: ['admin', 'user'] },
        isLocked: { type: 'boolean' },
        failedLoginAttempts: { type: 'integer', minimum: 0 },
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    },
    pagination: {
      type: 'object',
      required: ['page', 'limit', 'total', 'totalPages'],
      additionalProperties: false,
      properties: {
        page: { type: 'integer', minimum: 1 },
        limit: { type: 'integer', minimum: 1, maximum: 100 },
        total: { type: 'integer', minimum: 0 },
        totalPages: { type: 'integer', minimum: 0 },
      },
    },
  },
} as const;
