import { Router } from 'express';
import { z } from 'zod';
import { createRandom } from '../seed.js';
import { parse, toPrice } from '../validation.js';

/**
 * `GET /api/stream/ticker`: server-sent events with made-up prices.
 *
 * The prices come from a seeded sequence, so tick N has the same prices on every run. Each event
 * is `id: N`, `event: tick`, `data: { seq, prices: [{ symbol, price, change }] }`. With `limit`,
 * a final `event: end` follows tick `limit` and the server closes the stream; without it the
 * stream runs until the client disconnects.
 *
 * Resuming: a reconnecting EventSource sends `Last-Event-ID`, and the stream carries on from the
 * next tick. `?lastEventId=` does the same for a first connection.
 */

const SYMBOLS = [
  { symbol: 'TLAB', startCents: 10_000, swingCents: 150 },
  { symbol: 'BUGS', startCents: 4_250, swingCents: 80 },
  { symbol: 'FLKY', startCents: 1_337, swingCents: 400 },
  { symbol: 'WAIT', startCents: 25_000, swingCents: 60 },
];

/** Resuming fast-forwards the sequence tick by tick, so the starting point is capped. */
const MAX_RESUME_ID = 1_000_000;

const tickerQuery = z.object({
  interval: z.coerce.number().int().min(100).max(10_000).default(1000),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
  lastEventId: z.coerce.number().int().min(0).max(MAX_RESUME_ID).optional(),
});

/** An endless, deterministic price sequence: call `next()` for tick 1, 2, 3, ... */
function priceSequence() {
  const random = createRandom(7);
  const cents = SYMBOLS.map((s) => s.startCents);
  let seq = 0;
  return {
    next() {
      seq += 1;
      const prices = SYMBOLS.map((s, i) => {
        const change = random.int(-s.swingCents, s.swingCents);
        const before = cents[i];
        cents[i] = Math.max(100, before + change);
        return {
          symbol: s.symbol,
          price: toPrice(cents[i]),
          change: toPrice(cents[i] - before),
        };
      });
      return { seq, prices };
    },
  };
}

export function createStreamRouter() {
  const router = Router();

  router.get('/stream/ticker', (req, res) => {
    const query = parse(tickerQuery, req.query);
    const header = Number(req.get('Last-Event-ID'));
    // An out-of-range header is ignored rather than refused: browsers send it by themselves.
    const lastId =
      Number.isInteger(header) && header >= 0 && header <= MAX_RESUME_ID
        ? header
        : (query.lastEventId ?? 0);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    // Ask EventSource to wait 2 s before reconnecting after a drop.
    res.write('retry: 2000\n\n');

    const sequence = priceSequence();
    for (let i = 0; i < lastId; i += 1) sequence.next();

    const finish = () => {
      res.write(`event: end\ndata: ${JSON.stringify({ seq: query.limit })}\n\n`);
      res.end();
    };
    if (query.limit !== undefined && lastId >= query.limit) {
      finish();
      return;
    }

    const timer = setInterval(() => {
      const tick = sequence.next();
      res.write(`id: ${tick.seq}\nevent: tick\ndata: ${JSON.stringify(tick)}\n\n`);
      if (query.limit !== undefined && tick.seq >= query.limit) {
        clearInterval(timer);
        finish();
      }
    }, query.interval);
    req.on('close', () => clearInterval(timer));
  });

  return router;
}
