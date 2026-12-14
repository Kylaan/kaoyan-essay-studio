/**
 * essay-bridge — 给作文工作台一个本机投递口。
 *
 * 只监听 127.0.0.1 的一个独立端口（不经 Web 的 /api 鉴权），用 token 保护，
 * 收到 POST /submit 后调用 DSH 的 sessionController.prompt，把文本作为
 * 用户消息投进指定会话，和用户自己在输入框里发送等价。
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');

function readToken(file) {
  try {
    const token = fs.readFileSync(file, 'utf8').trim();
    if (token) return token;
  } catch {
    /* first run */
  }
  const token = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return token;
}

export default {
  name: 'essay-bridge',
  apply(root, config = {}) {
    root.inject(['sessionController'], (ctx) => {
      const port = Number(config.port || 5190);
      const tokenFile = config.tokenFile || path.join(DSH_HOME, 'essay-bridge.token');
      const token = readToken(tokenFile);

      const server = http.createServer(async (req, res) => {
        const reply = (code, body) => {
          res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(body));
        };

        if (req.method === 'GET' && req.url === '/health') {
          reply(200, { ok: true, service: 'essay-bridge' });
          return;
        }
        if (req.method !== 'POST' || !req.url.startsWith('/submit')) {
          reply(404, { error: 'not found' });
          return;
        }
        if (req.headers['x-essay-token'] !== token) {
          reply(403, { error: 'forbidden' });
          return;
        }

        let body = '';
        try {
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 512 * 1024) throw new Error('too large');
          }
        } catch (err) {
          reply(400, { error: String(err && err.message) });
          return;
        }

        let data;
        try {
          data = JSON.parse(body || '{}');
        } catch {
          reply(400, { error: 'invalid json' });
          return;
        }

        const sessionId = String(data.sessionId || '').trim();
        const text = String(data.text || '').trim();
        if (!sessionId || !text) {
          reply(400, { error: 'sessionId and text are required' });
          return;
        }

        const requestId = crypto.randomUUID();
        const clientTimeZone = 'Asia/Shanghai';
        try {
          await ctx.sessionController.prompt(
            {
              requestId,
              sessionId,
              mode: 'queue',
              content: [{ type: 'text', text }],
              clientTimeZone,
            },
            new AbortController().signal,
          );
          reply(200, { ok: true, requestId });
        } catch (err) {
          reply(500, {
            ok: false,
            code: String((err && err.code) || 'prompt-failed'),
            message: String((err && err.message) || err),
          });
        }
      });

      server.listen(port, '127.0.0.1', () => {
        console.log(`[essay-bridge] listening on 127.0.0.1:${port}`);
      });

      root.effect(() => () => {
        try {
          server.close();
        } catch {
          /* ignore */
        }
      });
    });
  },
};
