import { Plugin } from "@opencode/plugin/tui"

const FORM_SOURCE = "limits-plugin"

export default Plugin.define({
  id: "limits.tui",
  setup(context) {
    const shown = new Set<string>()

    const stop = context.data.on("form.created", (event: any) => {
      const form = event?.data?.form
      if (!form || form?.metadata?.source !== FORM_SOURCE) return
      if (shown.has(form.id)) return

      const route = context.ui.router.current() as any
      if (route?.type === "session" && route.sessionID && route.sessionID !== form.sessionID) {
        return
      }

      shown.add(form.id)

      const field = Array.isArray(form.fields) ? form.fields[0] : undefined
      const rawOptions = Array.isArray(field?.options) ? field.options : []
      const options =
        rawOptions.length > 0
          ? rawOptions.map((opt: any) => ({
              title: String(opt.label ?? opt.value ?? ""),
              value: String(opt.value ?? ""),
              ...(opt.description ? { description: String(opt.description) } : {}),
            }))
          : [{ title: "No limits data", value: "ok" }]

      void (async () => {
        try {
          await context.ui.dialog.select({
            title: String(form.title || "Provider Limits"),
            options,
          })
        } finally {
          shown.delete(form.id)
          try {
            const location = context.location ?? context.data.location.default()
            await context.data.session.form.cancel(
              { sessionID: form.sessionID, formID: form.id, message: "Dismissed" },
              location,
            )
          } catch {
            // Form was already dismissed or settled elsewhere.
          }
        }
      })()
    })

    return () => {
      stop()
      shown.clear()
    }
  },
})
