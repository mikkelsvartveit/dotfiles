import plugin from "@opencode/plugin"

const modes = {
  auto: "Auto",
  "accept-edits": "Accept edits",
  default: "Ask",
  plan: "Plan",
}

interface State {
  mode: keyof typeof modes
  codeModeEnabled: boolean
  connected: boolean
  starting: boolean
  cooldownUntil: number | null
  lastError: string | null
}

export default plugin.defineWindow((ctx) => {
  const { Sessions, Composer, Server, Toast } = ctx.services
  const changed = ctx.CreateSignal()
  let current: Session | undefined
  let state: State | undefined
  let generation = 0
  let error = ""

  async function call<T>(session: Session | undefined, method: string, input: object): Promise<T> {
    const response = await Server.RpcAsync<{ output: T }>(ctx.id, method, input, {
      directory: session?.directory ?? Composer.Directory(),
      server: session?.serverId,
    })
    if (!response.ok || !response.json?.output) {
      throw new Error(response.error || `Antigravity ${method} failed (${response.status})`)
    }
    return response.json.output
  }

  async function update(session: Session, method: string, options = {}) {
    const request = ++generation
    try {
      const next = await call<State>(session, method, { sessionID: session.id, ...options })
      if (request !== generation) return
      state = next
      error = ""
      if (method === "resetSession") Toast.Success("Antigravity session reset")
      const delay = next.starting ? 0.5 : ((next.cooldownUntil ?? 0) - Date.now()) / 1000
      if (delay > 0) {
        task.delay(delay, () => {
          if (request === generation) return update(session, "getState")
        })
      }
    } catch (cause) {
      if (request !== generation) return
      error = String(cause)
      Toast.Error("Antigravity ACP", error)
    }
    changed.Fire()
  }

  function sync(connected = true) {
    const session = Sessions.Routed()
    const provider = Composer.Model()?.providerId ?? session?.providerId
    if (!connected || !session || provider !== ctx.id || !Server.IsLive()) {
      current = undefined
      state = undefined
      generation++
      return
    }
    const switched = current?.id !== session.id || current.serverId !== session.serverId
    const finished = current?.busy && !session.busy
    current = session
    if (switched) {
      state = undefined
      error = ""
      return update(session, "warmSession")
    }
    if (finished) return update(session, "getState")
  }

  Sessions.RoutedChanged.Connect(() => sync())
  Sessions.Changed.Connect((session) => {
    if (session.id === Sessions.Routed()?.id) return sync()
  })
  Server.Connected.Connect(sync)
  task.defer(() => sync())

  async function reload() {
    try {
      const result = await call<{ modelCount: number }>(Sessions.Routed() ?? undefined, "reloadModels", {})
      Toast.Success("Antigravity models refreshed", `${result.modelCount} models available`)
      if (current) await update(current, "getState")
    } catch (cause) {
      Toast.Error("Could not refresh Antigravity models", String(cause))
    }
  }

  ctx.AddComposerPill({
    id: "controls",
    order: -10,
    show({ sessionId }) {
      const session = Sessions.Routed()
      if (!session || session.id !== sessionId || (Composer.Model()?.providerId ?? session.providerId) !== ctx.id) return
      changed.Version()
      const rows: ComposerPillRow[] = []
      const busy = session.busy
      const message = error || state?.lastError
      const cooldown = state?.cooldownUntil && state.cooldownUntil > Date.now()
      const status = busy ? "Running" : cooldown ? "Cooldown" : message ? "Error"
        : state?.connected ? "Connected" : state?.starting || !state ? "Starting…" : "Standby"
      if (message) rows.push({ id: "error", label: message, tone: "danger" })
      if (state) {
        for (const mode of Object.keys(modes) as (keyof typeof modes)[]) {
          rows.push({
            id: mode,
            label: mode === "accept-edits" ? "Accept edits and commands" : modes[mode],
            detail: mode === state.mode ? "Selected" : undefined,
            run: () => update(session, "setMode", { mode }),
          })
        }
        const enabled = state.codeModeEnabled
        rows.push({
          id: "tools",
          label: enabled ? "Switch to Pure ACP" : "Enable Code Mode",
          detail: busy ? "Wait for turn to finish" : undefined,
          run: busy ? undefined : () => update(session, "setCodeMode", { codeModeEnabled: !enabled }),
        })
      }
      rows.push({ id: "refresh", label: "Refresh models", run: reload })
      return {
        label: ["ACP", state && modes[state.mode], status].filter(Boolean).join(" · "),
        title: "Antigravity ACP",
        tone: cooldown ? "warning" : message ? "danger" : state?.connected ? "success" : undefined,
        rows,
      }
    },
  })

  ctx.AddCommand({
    id: "reset",
    title: "Antigravity ACP: Reset session",
    requiresSession: true,
    slash: { name: "agy-reset" },
    run() {
      const session = Sessions.Routed()
      if (session) return update(session, "resetSession")
    },
  })
  ctx.AddCommand({
    id: "reload",
    title: "Antigravity ACP: Reload models",
    slash: { name: "agy-reload" },
    run: reload,
  })
})
