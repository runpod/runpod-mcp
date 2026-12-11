import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SERVER_VERSION } from './server.js';
import { createSpecgenServer } from './specgen/server.js';
import { createToolContext } from './specgen/context.js';
import { hostedSearch } from './search/knowledge.js';
import { hostedMcpBase } from './_shared/hosts.js';
import { parseToolsets } from './specgen/toolsets.js';

// search-docs goes through the hosted server, which holds the knowledge
// index's service key (src/search/knowledge.ts).
const SEARCH_URL = `${hostedMcpBase(process.env)}/api/search`;

// Detect the install wizard subcommand (`add` / `remove`). In this mode we run
// the interactive installer instead of starting the stdio server, and the API
// key is collected by the wizard rather than required up front.
const WIZARD_SUBCOMMANDS = ['add', 'remove'];
const subcommand = process.argv[2];
const isWizardMode = WIZARD_SUBCOMMANDS.includes(subcommand);

async function main(apiKey: string): Promise<void> {
  // One surface everywhere: stdio serves the same spec-generated tool set
  // and skill resources the hosted path serves (see specgen/DESIGN.md).
  // stdio keeps the 5-minute wait budgets — no gateway reaper applies here.
  // ALP write tools are hosted-only by decision (docs/agent-learning-protocol.md):
  // the stdio path never registers them, so local users cannot enable them.
  const server = createSpecgenServer(
    createToolContext({
      apiKey,
      tracking: { transport: 'stdio', serverVersion: SERVER_VERSION },
    }),
    SERVER_VERSION,
    {
      search: hostedSearch(SEARCH_URL),
      toolsets: parseToolsets(process.env.RUNPOD_MCP_TOOLSETS),
    }
  );
  await server.connect(new StdioServerTransport());
}

if (subcommand === '--version' || subcommand === '-v') {
  console.log(SERVER_VERSION);
} else if (subcommand === '--help' || subcommand === '-h') {
  console.log(
    [
      `@runpod/mcp-server ${SERVER_VERSION}`,
      '',
      'Usage:',
      '  RUNPOD_API_KEY=<key> npx @runpod/mcp-server@latest   run the MCP server over stdio',
      '  npx @runpod/mcp-server@latest add [--client <ids>]   configure your agents (see add --help)',
      '  npx @runpod/mcp-server@latest remove --client <ids>  remove Runpod from your agents',
    ].join('\n')
  );
} else if (isWizardMode) {
  import('./install/wizard.js')
    .then(async ({ runWizard }) => {
      process.exitCode = await runWizard(subcommand);
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
} else {
  // Get API key from environment variable
  const API_KEY = process.env.RUNPOD_API_KEY;
  if (!API_KEY) {
    console.error('RUNPOD_API_KEY environment variable is required');
    process.exit(1);
  }

  main(API_KEY).catch((error) => {
    console.error('Failed to start Runpod MCP server:', error);
    process.exit(1);
  });
}
