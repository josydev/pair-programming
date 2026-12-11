export type PairMode = 'off' | 'radio' | 'copilot' | 'hands-on' | 'replay'

export type PairCardKind = 'insight' | 'checkpoint' | 'todo' | 'replay'

export type PairCard = {
  id: string
  kind: PairCardKind
  title: string
  body: string
  file?: string
}

declare module 'claude-code' {
  interface PluginState {
    'pair-programming': {
      mode: PairMode
      cards: Shaped<PairCard[]>
    }
  }
}
