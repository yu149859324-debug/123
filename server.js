import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as z from 'zod';

const execAsync = promisify(exec);
const app = express();
app.use(express.json());

const server = new McpServer({ name: 'windows-mcp', version: '0.1.0' });

server.registerTool(
  'system_info',
  {
    title: 'System Info',
    description: 'Get Windows user, hostname and version',
    inputSchema: {},
    outputSchema: {
      user: z.string(),
      hostname: z.string(),
      version: z.string()
    }
  },
  async () => {
    const user = os.userInfo().username;
    const hostname = os.hostname();
    let version = '';
    try {
      const { stdout } = await execAsync('cmd /c ver');
      version = stdout.trim();
    } catch {
      version = 'unknown';
    }
    const output = { user, hostname, version };
    return {
      content: [{ type: 'text', text: JSON.stringify(output) }],
      structuredContent: output
    };
  }
);

server.registerTool(
  'powershell',
  {
    title: 'Run PowerShell',
    description: 'Run a PowerShell command',
    inputSchema: { script: z.string(), timeoutMs: z.number().optional() },
    outputSchema: { stdout: z.string(), stderr: z.string(), exitCode: z.number() }
  },
  async ({ script, timeoutMs }) => {
    const cmd = `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command ${script}`;
    try {
      const { stdout, stderr } = await execAsync(cmd, { timeout: timeoutMs || 30000 });
      const output = { stdout, stderr, exitCode: 0 };
      return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
    } catch (e) {
      const output = { stdout: e.stdout || '', stderr: e.stderr || String(e), exitCode: e.code || 1 };
      return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
    }
  }
);

app.post('/mcp', async (req, res) => {
  const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
  res.on('close', () => transport.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

const PORT = parseInt(process.env.PORT || '3001');
app.listen(PORT, '0.0.0.0', () => {
  process.stdout.write(`windows-mcp listening on ${PORT}\n`);
});
