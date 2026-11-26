import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const client = new Client({
  name: 'ark-backend',
  version: '1.0.0',
})

let connectionPromise = null

async function connectJobMcp() {
  if (!connectionPromise) {
    connectionPromise = (async () => {
      const transport = new StdioClientTransport({
        command: 'E:\\ARK\\.venv\\Scripts\\python.exe',
        args: [
          'E:\\ARK\\ark_job_mcp_mvp\\ark_job_mcp\\server.py',
        ],
      })

      await client.connect(transport)
      console.log('Ark Job MCP connected!')
    })()
  }

  await connectionPromise
}

async function callJobTool(toolName, args = {}) {
  await connectJobMcp()

  return await client.callTool({
    name: toolName,
    arguments: args,
  })
}

export { callJobTool, connectJobMcp }