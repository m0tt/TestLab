import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import { ROOT_DIR } from '../config.js';

/**
 * API documentation: Swagger UI at `/api-docs`, the spec at `/api-docs/openapi.yaml` (as
 * written, for Postman import) and `/api-docs/openapi.json`. The spec is read once at start-up
 * from `server/openapi.yaml` (the same path in dev and in the build).
 */
export const OPENAPI_FILE = path.join(ROOT_DIR, 'server', 'openapi.yaml');

export function createDocsRouter() {
  const router = Router();
  const yamlText = fs.readFileSync(OPENAPI_FILE, 'utf8');
  const spec = parseYaml(yamlText) as Record<string, unknown> & { servers?: unknown[] };

  router.get('/openapi.yaml', (_req, res) => {
    res.type('application/yaml; charset=utf-8').send(yamlText);
  });
  router.get('/openapi.json', (_req, res) => {
    res.json(spec);
  });

  // In Swagger UI, "Try it out" defaults to whichever host and port served the page.
  const uiSpec = {
    ...spec,
    servers: [{ url: '/api', description: 'This server' }, ...(spec.servers ?? [])],
  };
  router.use(
    '/',
    swaggerUi.serve,
    swaggerUi.setup(uiSpec, {
      customSiteTitle: 'TestLab API',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        withCredentials: true,
        docExpansion: 'none',
      },
    }),
  );

  return router;
}
