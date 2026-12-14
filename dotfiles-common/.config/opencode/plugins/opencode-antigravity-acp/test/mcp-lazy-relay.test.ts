import { describe, expect, test } from "bun:test"
import { McpRelayServer } from "../src/mcp-relay.js"
import { isRelayedOcToolCall } from "../src/session-bridge.js"

describe("McpRelayServer eager alwaysLoad metadata", () => {
  test("attaches _meta['antigravity/alwaysLoad']: true to core oc tools only", async () => {
    const relay = new McpRelayServer({
      getTools: () => [
        { name: "execute", description: "run code", inputSchema: { type: "object", properties: {} } },
        { name: "subagent", description: "run subagent", inputSchema: { type: "object", properties: {} } },
        { name: "question", description: "ask user", inputSchema: { type: "object", properties: {} } },
        { name: "skill", description: "load skill", inputSchema: { type: "object", properties: {} } },
        { name: "webfetch", description: "fetch url", inputSchema: { type: "object", properties: {} } },
        { name: "websearch", description: "search web", inputSchema: { type: "object", properties: {} } },
        { name: "gpt_imagegen", description: "generate image", inputSchema: { type: "object", properties: {} } },
        { name: "custom_other_tool", description: "custom", inputSchema: { type: "object", properties: {} } },
      ],
      callTool: async () => ({ content: [{ type: "text", text: "ok" }] }),
    })

    await relay.start()
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" }
      for (const h of relay.authHeaders()) headers[h.name] = h.value

      const resp = await fetch(relay.urlForSession("sess-1"), {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      })
      expect(resp.status).toBe(200)
      const json: any = await resp.json()
      const tools: any[] = json.result.tools

      for (const core of [
        "execute",
        "subagent",
        "question",
        "skill",
        "webfetch",
        "websearch",
        "gpt_imagegen",
      ]) {
        const t = tools.find((x) => x.name === core)
        expect(t?._meta).toEqual({ "antigravity/alwaysLoad": true })
      }
      const custom = tools.find((x) => x.name === "custom_other_tool")
      expect(custom?._meta).toBeUndefined()
    } finally {
      await relay.stop()
    }
  })
})

describe("isRelayedOcToolCall", () => {
  test("matches eager mcp_oc_* and lazy call_mcp_tool targeting ServerName 'oc'", () => {
    expect(isRelayedOcToolCall({ name: "mcp_oc_execute" })).toBe(true)
    expect(isRelayedOcToolCall({ title: "mcp_oc_skill" })).toBe(true)
    expect(
      isRelayedOcToolCall({
        name: "call_mcp_tool",
        rawInput: { ServerName: "oc", ToolName: "skill", Arguments: { name: "test" } },
      }),
    ).toBe(true)
    expect(
      isRelayedOcToolCall({
        kind: "other",
        args: { ServerName: "oc", ToolName: "question" },
      }),
    ).toBe(true)
    expect(
      isRelayedOcToolCall({
        name: "list_resources",
        rawInput: { ServerName: "oc" },
      }),
    ).toBe(true)
    expect(
      isRelayedOcToolCall({
        name: "call_mcp_tool",
        rawInput: { ServerName: "github", ToolName: "list_prs" },
      }),
    ).toBe(false)
    expect(isRelayedOcToolCall({ name: "run_command", rawInput: { CommandLine: "ls" } })).toBe(false)
  })
})
