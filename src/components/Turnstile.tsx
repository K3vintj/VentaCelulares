import { useEffect, useRef, useState } from "react"

type Turnstile = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}

let loading: Promise<Turnstile> | undefined
function loadTurnstile() {
  if (!loading) {
    loading = new Promise<Turnstile>((resolve, reject) => {
      const script = document.createElement("script")
      const fail = () => {
        clearTimeout(timer)
        script.remove()
        loading = undefined
        reject(new Error("Turnstile unavailable"))
      }
      const timer = setTimeout(fail, 15000)
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      script.onload = () => {
        clearTimeout(timer)
        const api = (window as Window & { turnstile?: Turnstile }).turnstile
        if (api) resolve(api)
        else fail()
      }
      script.onerror = fail
      document.head.appendChild(script)
    })
  }
  return loading
}

export function useTurnstile(action: "login" | "order") {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  const container = useRef<HTMLDivElement>(null)
  const [token, setToken] = useState("")
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  function reset() {
    setToken("")
    setFailed(false)
    setAttempt((value) => value + 1)
  }

  useEffect(() => {
    if (local) return
    let active = true
    let remove: (() => void) | undefined
    const fail = () => {
      if (active) {
        setToken("")
        setFailed(true)
      }
    }
    loadTurnstile().then((api) => {
      const node = container.current
      if (!active || !node) return
      const id = api.render(node, {
        sitekey: "0x4AAAAAAG7AmG-GGDwaws6T",
        action,
        theme: "dark",
        language: "es",
        size: node.clientWidth < 320 ? "compact" : "flexible",
        retry: "never",
        "refresh-expired": "manual",
        callback: (value: string) => {
          if (active) {
            setToken(value)
            setFailed(false)
          }
        },
        "error-callback": fail,
        "timeout-callback": fail,
        "expired-callback": () => { if (active) reset() },
      })
      remove = () => api.remove(id)
    }).catch(fail)
    return () => {
      active = false
      remove?.()
    }
  }, [action, attempt, local])

  const widget = local ? null : (
    <div className="w-full min-w-0">
      <div ref={container} />
      {failed && (
        <p role="alert">
          No se pudo verificar el navegador.{" "}
          <button type="button" className="underline" onClick={reset}>Reintentar</button>
        </p>
      )}
    </div>
  )
  return { widget, token, ready: local || !!token, reset }
}
