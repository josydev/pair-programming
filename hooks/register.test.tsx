import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'pair-programming',
  component: 'Pane',
  requestId: 'pair-programming',
  props: {
    title: 'Pair programming',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const RUN = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 100 },
} as const

// Each hook here stands for the engine beneath the mod.
const engine = (on: On, answer: string) => {
  on('command.register', () => ({ value: { command: 'pair' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__pair-programming__insight' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 1_700_000_000_000 }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    const question = (e as unknown as { questions: { question: string }[] }).questions[0]?.question ?? ''
    return { result: { questions: [], answers: { [question]: answer } } }
  })
  on('tool.call', () => ({ result: {} }))
}

test('co-pilot stops a new dependency and explains first, but lets a plain command run', async ($, on) => {
  // Arrange
  engine(on, 'Explicar antes')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'pair', args: 'copiloto', ...RUN })

  // Act
  const install = await $.tool.call({ tool: 'Bash', command: 'npm install zod' })
  const plain = await $.tool.call({ tool: 'Bash', command: 'ls -la' })

  // Assert
  expect(install.deny).toContain('explicação')
  expect(plain.deny).toBeUndefined()
})

test('an insight the model sends shows as a card in the pane, on every surface', async ($, on) => {
  // Arrange
  engine(on, 'Seguir')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'pair', args: 'radio', ...RUN })

  // Act
  await $.tool.call({
    tool: 'mcp__pair-programming__insight',
    title: 'Zod valida na borda',
    body: 'Schema único para tipo e validação.',
  })

  // Assert
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Zod valida na borda/ }))?.text).toContain('💡')
    await ui.unmount()
  }
})
