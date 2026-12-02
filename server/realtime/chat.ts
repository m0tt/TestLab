import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';

/**
 * The chat room behind `ws://<host>/ws/chat?name=<nickname>`: one shared room, so two tabs (or
 * two browser contexts) can talk. Every frame is JSON.
 *
 * Client → server: `{ "type": "message", "text": "hi" }`. Text starting with `/` is a command
 * for the bot (`/help`, `/users`, `/echo <text>`, `/slow`, `/time`); the bot answers only the
 * sender and nothing is stored.
 *
 * Server → client:
 * - `welcome` `{ you, users, history }` right after connecting (history: the last 50 messages)
 * - `message` `{ id, from: { id, name }, text, sentAt }` to everyone, sender included
 * - `join` / `leave` `{ user, users }` to everyone else
 * - `bot` `{ text, command }` to the sender of a command
 * - `system` `{ text }`, e.g. when `POST /api/reset` clears the history
 * - `error` `{ code, message }` for a frame that isn't a valid message (the socket stays open)
 *
 * History and IDs live in memory; `reset()` clears them (called by `POST /api/reset`).
 */

export const CHAT_PATH = '/ws/chat';
const HISTORY_SIZE = 50;
const MAX_TEXT = 500;
const SLOW_REPLY_MS = 2000;
const BOT_NAME = 'TestBot';

interface User {
  id: number;
  name: string;
}

interface ChatMessage {
  type: 'message';
  id: number;
  from: User;
  text: string;
  sentAt: string;
}

const incoming = z.object({
  type: z.literal('message'),
  text: z.string().trim().min(1, 'Is required').max(MAX_TEXT, `At most ${MAX_TEXT} characters`),
});

const HELP = [
  'Commands: /help, /users, /echo <text>, /slow (answers after 2 seconds), /time.',
  'Anything else goes to everyone in the room.',
].join(' ');

export function createChatRoom() {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const users = new Map<WebSocket, User>();
  let history: ChatMessage[] = [];
  let nextUserId = 1;
  let nextMessageId = 1;

  const userList = () => [...users.values()];

  function send(socket: WebSocket, data: object) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  }

  function broadcast(data: object, except?: WebSocket) {
    for (const socket of users.keys()) if (socket !== except) send(socket, data);
  }

  function answerCommand(socket: WebSocket, text: string) {
    const [command, ...rest] = text.split(/\s+/);
    const reply = (answer: string) =>
      send(socket, { type: 'bot', from: { id: 0, name: BOT_NAME }, command, text: answer });
    switch (command.toLowerCase()) {
      case '/help':
        return reply(HELP);
      case '/users':
        return reply(
          `In the room: ${userList()
            .map((u) => u.name)
            .join(', ')}.`,
        );
      case '/echo':
        return reply(rest.join(' ') || 'Nothing to echo. Try /echo hello.');
      case '/time':
        return reply(`The server time is ${new Date().toISOString()}.`);
      case '/slow':
        setTimeout(() => reply('Sorry for the wait: this answer took 2 seconds.'), SLOW_REPLY_MS);
        return undefined;
      default:
        return reply(`Unknown command ${command}. ${HELP}`);
    }
  }

  function onMessage(socket: WebSocket, user: User, raw: string) {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      send(socket, { type: 'error', code: 'INVALID_JSON', message: 'Frames must be JSON' });
      return;
    }
    const parsed = incoming.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      send(socket, {
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: `${issue.path.join('.') || 'message'}: ${issue.message}. Send { "type": "message", "text": "..." }.`,
      });
      return;
    }
    const { text } = parsed.data;
    if (text.startsWith('/')) {
      answerCommand(socket, text);
      return;
    }
    const message: ChatMessage = {
      type: 'message',
      id: nextMessageId++,
      from: user,
      text,
      sentAt: new Date().toISOString(),
    };
    history = [...history, message].slice(-HISTORY_SIZE);
    broadcast(message);
  }

  wss.on('connection', (socket: WebSocket, req: IncomingMessage) => {
    const asked = new URL(req.url ?? '', 'http://localhost').searchParams.get('name')?.trim();
    const id = nextUserId++;
    const user: User = { id, name: asked ? asked.slice(0, 30) : `Guest ${id}` };
    users.set(socket, user);

    send(socket, { type: 'welcome', you: user, users: userList(), history });
    broadcast({ type: 'join', user, users: userList() }, socket);

    // ws reports protocol errors (a frame over maxPayload, bad UTF-8) here and closes the
    // socket itself with the right code; unhandled, the error would crash the process.
    socket.on('error', () => {});
    socket.on('message', (raw, isBinary) => {
      if (isBinary) {
        send(socket, { type: 'error', code: 'INVALID_JSON', message: 'Send text frames' });
        return;
      }
      onMessage(socket, user, raw.toString());
    });
    socket.on('close', () => {
      users.delete(socket);
      broadcast({ type: 'leave', user, users: userList() });
    });
  });

  return {
    /** For `server.on('upgrade')`: takes `/ws/chat`, refuses every other path with a 404. */
    handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
      const { pathname } = new URL(req.url ?? '', 'http://localhost');
      if (pathname !== CHAT_PATH) {
        socket.on('error', () => socket.destroy());
        socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    },
    /**
     * Clears the history and tells everyone connected. Message IDs keep counting, so a page
     * that stays connected never shows two messages with the same ID (or test ID).
     */
    reset() {
      history = [];
      broadcast({
        type: 'system',
        text: 'The practice data was reset, so the chat history is cleared.',
      });
    },
    /** Closes every connection (server shutdown). */
    close() {
      // terminate, not close: a client that never answers the close frame would hold up exit.
      for (const socket of users.keys()) socket.terminate();
      wss.close();
    },
  };
}

export type ChatRoom = ReturnType<typeof createChatRoom>;
