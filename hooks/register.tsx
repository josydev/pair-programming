import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { PairCard, PairCardKind, PairMode } from '../types'

const PANE = 'pair-programming'
const PANE_TITLE = 'Pair programming'
const INSIGHT_TOOL = 'mcp__pair-programming__insight'
const MAX_CARDS = 60

const mode = atom({ plugin: 'pair-programming', key: 'mode' } as const, 'off')
// Bump the tag when PairCard's fields change: a reload keeps what old code stored.
const cards = atom({ plugin: 'pair-programming', key: 'cards' } as const, [], {
  shape: 'cards-1',
})

type ModeInfo = {
  icon: string
  label: string
  pace: string
  summary: string
  instructions: string
}

const ORDER: readonly Exclude<PairMode, 'off'>[] = ['radio', 'copilot', 'hands-on', 'replay']

const MODES: Record<PairMode, ModeInfo> = {
  off: {
    icon: '○',
    label: 'Desligado',
    pace: 'Claude trabalha normalmente',
    summary: 'Escolha um ritmo para começar a parear.',
    instructions: '',
  },
  radio: {
    icon: '📻',
    label: 'Rádio ao vivo',
    pace: 'Velocidade máxima, sem pausas',
    summary:
      'Claude não para. Cada novidade (lib, padrão, trade-off) vira um card aqui enquanto ele codifica.',
    instructions: [
      'Modo pair programming: RÁDIO AO VIVO.',
      'Trabalhe na velocidade normal, sem pausar para perguntar.',
      `Sempre que usar algo que pode ser novidade para a pessoa (biblioteca, API, padrão de projeto, trade-off, comando pouco comum), chame a ferramenta ${INSIGHT_TOOL} com um título curto e 2 a 4 linhas de explicação.`,
      'Não explique boilerplate nem o óbvio. No chat, mantenha o texto curto: a explicação vai no card.',
    ].join('\n'),
  },
  copilot: {
    icon: '🧭',
    label: 'Co-piloto',
    pace: 'Alta, com checkpoints',
    summary:
      'Boilerplate passa direto. Arquivo novo, dependência nova ou arquivo de configuração param e pedem o seu ok.',
    instructions: [
      'Modo pair programming: CO-PILOTO.',
      'Boilerplate segue direto. Antes de uma decisão de arquitetura ou de escolher entre caminhos, apresente 2 opções curtas e pergunte qual seguir.',
      `Registre cada decisão importante com a ferramenta ${INSIGHT_TOOL} (título + por quê).`,
      'Se uma ação for recusada com pedido de explicação, explique em poucas linhas o que ela faz e por quê, e tente de novo só depois da resposta da pessoa.',
    ].join('\n'),
  },
  'hands-on': {
    icon: '✋',
    label: 'Mão na massa',
    pace: 'Média, você escreve uma parte',
    summary:
      'Claude monta a estrutura e os testes e deixa um bloco TODO(human) para você escrever. Os TODOs aparecem aqui.',
    instructions: [
      'Modo pair programming: MÃO NA MASSA.',
      'Monte a estrutura e os testes, mas deixe UM bloco central, pequeno e didático, para a pessoa escrever, marcado com um comentário TODO(human) que diz o que fazer e qual teste deve passar.',
      `Chame ${INSIGHT_TOOL} com kind "todo", o arquivo e uma dica (sem entregar a resposta). Depois pare e espere a pessoa dizer que terminou; então revise o que ela escreveu.`,
    ].join('\n'),
  },
  replay: {
    icon: '🎬',
    label: 'Replay',
    pace: 'Velocidade máxima, tour no fim',
    summary:
      'Claude entrega tudo sem interrupção e, no fim, deixa aqui um tour guiado só do que é novo.',
    instructions: [
      'Modo pair programming: REPLAY.',
      'Entregue a tarefa inteira sem pausas nem explicações no meio.',
      `Ao terminar, chame ${INSIGHT_TOOL} uma vez por parada do tour (kind "replay", de 3 a 6 paradas, na ordem de leitura): cada uma com o arquivo, o que mudou e o conceito novo por trás. Pule o que for trivial.`,
    ].join('\n'),
  },
}

const KIND: Record<PairCardKind, { icon: string; color: string; label: string }> = {
  insight: { icon: '💡', color: 'claude', label: 'Insight' },
  checkpoint: { icon: '🧭', color: 'permission', label: 'Checkpoint' },
  todo: { icon: '✋', color: 'warning', label: 'Sua vez' },
  replay: { icon: '🎬', color: 'suggestion', label: 'Tour' },
}

const PACKAGE_INSTALL =
  /\b(npm (i|install|add)|pnpm (add|install)|yarn add|bun add|pip3? install|uv (add|pip install)|poetry add|cargo add|go get|brew install|gem install)\b/
const KEY_FILE =
  /(^|\/)(package\.json|tsconfig[^/]*\.json|.*\.config\.[cm]?[jt]s|Dockerfile|docker-compose[^/]*|.*\.ya?ml|.*\.sql|schema\.[a-z]+|migrations?\/.*)$/
const TODO_HUMAN = /TODO\(human\)/

const parseMode = (args: string): PairMode | undefined => {
  const word = args.trim().toLowerCase()
  if (word === '') return undefined
  if (['radio', 'rádio', 'live'].includes(word)) return 'radio'
  if (['copiloto', 'copilot', 'co-piloto'].includes(word)) return 'copilot'
  if (['mao', 'mão', 'hands-on', 'handson', 'todo'].includes(word)) return 'hands-on'
  if (['replay', 'tour'].includes(word)) return 'replay'
  if (['off', 'desligar', 'desligado', 'stop'].includes(word)) return 'off'
  return undefined
}

const isKind = (value: unknown): value is PairCardKind =>
  value === 'insight' || value === 'checkpoint' || value === 'todo' || value === 'replay'

const text = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback

const addCard = async ($: EngineInterface, card: Omit<PairCard, 'id'>) => {
  const id = `${await $.clock.now()}-${Math.random().toString(36).slice(2, 8)}`
  await update($, cards, list => [...list, { ...card, id }].slice(-MAX_CARDS))
}

const openPane = ($: EngineInterface) => $.ui.open({ id: PANE, title: PANE_TITLE })

const setMode = async ($: EngineInterface, next: PairMode) => {
  await update($, mode, () => next)
  $.ui.status(next === 'off' ? undefined : `Pair: ${MODES[next].icon} ${MODES[next].label}`)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'pair',
      description: 'Pair programming: /pair [radio | copiloto | mao | replay | off]',
      argumentHint: 'radio | copiloto | mao | replay | off',
    })
    await $.tool.register({
      name: 'insight',
      title: 'Pair insight',
      isDeferred: false,
      isConcurrencySafe: true,
      description:
        'Shows a short card in the pair programming pane beside the chat. Use it for what is likely new to the person (a library, pattern, trade-off, decision, a TODO(human) for them, or a replay tour stop). Never for boilerplate.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Up to 8 words.' },
          body: { type: 'string', description: '2 to 4 lines, markdown allowed.' },
          kind: { type: 'string', enum: ['insight', 'checkpoint', 'todo', 'replay'] },
          file: { type: 'string', description: 'Related file path, if any.' },
        },
        required: ['title', 'body'],
      },
    })
    const current = await read($, mode)
    if (current !== 'off') $.ui.status(`Pair: ${MODES[current].icon} ${MODES[current].label}`)

    return next(e)
  })

  on('command.run', { command: 'pair' }, async ($, e) => {
    const wanted = parseMode(e.args)
    if (e.args.trim() !== '' && wanted === undefined) {
      return { text: 'Modos: radio, copiloto, mao, replay, off.', isTextDisplayOnly: true }
    }
    if (wanted !== undefined) await setMode($, wanted)
    await openPane($)
    const now = await read($, mode)

    return {
      text: `Pair programming: ${MODES[now].icon} ${MODES[now].label}. ${MODES[now].summary}`,
      isTextDisplayOnly: true,
    }
  })

  // Every turn carries the current pace, so a switch mid-session lands next turn.
  on('prompt.submit', async ($, e, next) => {
    if (e.command !== undefined) return next(e)
    const current = await read($, mode)
    if (current === 'off') return next(e)

    return next({ ...e, context: [...(e.context ?? []), MODES[current].instructions] })
  })

  on('tool.run', { tool: INSIGHT_TOOL }, async ($, e) => {
    const input = e as unknown as Record<string, unknown>
    const file = text(input.file)
    await addCard($, {
      kind: isKind(input.kind) ? input.kind : 'insight',
      title: text(input.title, 'Insight').slice(0, 120),
      body: text(input.body).slice(0, 4000),
      ...(file === '' ? {} : { file }),
    })

    // A registered tool's output is an MCP result: a string, not an object.
    return { result: 'Card shown in the pair programming pane.' }
  })

  on('tool.call', async ($, e, next) => {
    if (e.tool === INSIGHT_TOOL) return next(e)
    const current = await read($, mode)
    if (current === 'off') return next(e)

    // Hands-on: every TODO(human) written becomes a "your turn" card.
    if (e.tool === 'Write' || e.tool === 'Edit') {
      const written = e.tool === 'Write' ? e.content : e.new_string
      if (TODO_HUMAN.test(written)) {
        const line = written.split('\n').find(one => TODO_HUMAN.test(one)) ?? ''
        await addCard($, {
          kind: 'todo',
          title: 'Sua vez de escrever',
          body: line.trim().slice(0, 300),
          file: e.file_path,
        })
      }
    }

    if (current !== 'copilot') return next(e)

    const moment =
      e.tool === 'Bash' && PACKAGE_INSTALL.test(e.command)
        ? { title: 'Dependência nova', detail: e.command.slice(0, 200), file: undefined }
        : e.tool === 'Write'
          ? { title: 'Arquivo novo ou reescrito', detail: e.file_path, file: e.file_path }
          : e.tool === 'Edit' && KEY_FILE.test(e.file_path)
            ? { title: 'Arquivo de configuração', detail: e.file_path, file: e.file_path }
            : undefined
    if (moment === undefined) return next(e)

    let answer = 'Seguir'
    try {
      answer = await $.ui.ask(`Checkpoint: ${moment.title} (${moment.detail}). Como seguimos?`, {
        header: 'Co-piloto',
        options: ['Seguir', 'Explicar antes', 'Quero escrever essa parte'],
      })
    } catch {
      // Dismissed or nobody to ask: keep the pace.
    }
    await addCard($, {
      kind: 'checkpoint',
      title: `${moment.title}: ${answer}`,
      body: moment.detail,
      ...(moment.file === undefined ? {} : { file: moment.file }),
    })

    if (answer === 'Explicar antes') {
      return {
        deny: `${$.plugin.name}: a pessoa pediu explicação antes desta ação. Explique em poucas linhas o que ela faz e por quê, e espere a resposta antes de tentar de novo.`,
      }
    }
    if (answer === 'Quero escrever essa parte') {
      return {
        deny: `${$.plugin.name}: a pessoa quer escrever esta parte. Não faça a mudança: diga em poucas linhas o que precisa ser escrito, onde e qual teste deve passar, e espere ela avisar que terminou.`,
      }
    }
    if (answer !== 'Seguir') {
      return { deny: `${$.plugin.name}: a pessoa respondeu no checkpoint: "${answer}". Leve isso em conta antes de seguir.` }
    }

    return next(e)
  })

  // The band above the prompt: current pace and a one-press switch.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const current = await read($, mode)
    const { Box, Button, Text } = $.ui.resolve(e)
    const following = ORDER[(ORDER.indexOf(current as Exclude<PairMode, 'off'>) + 1) % ORDER.length] ?? 'radio'

    return (
      <Box flexDirection="row" gap={1} alignItems="center">
        <Text color={current === 'off' ? 'inactive' : 'claude'} bold>
          {MODES[current].icon} Pair · {MODES[current].label}
        </Text>
        <Button key="pair-next" plain onPress={() => setMode($, current === 'off' ? 'radio' : following)}>
          <Text dimColor>{current === 'off' ? 'ligar' : `→ ${MODES[following].label}`}</Text>
        </Button>
        <Button key="pair-pane" plain onPress={() => openPane($)}>
          <Text dimColor>painel</Text>
        </Button>
      </Box>
    )
  })

  // The pane beside the chat: pace picker on top, cards below, newest first.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Markdown, Text } = $.ui.resolve(e)
    const current = await read($, mode)
    const list = await read($, cards)
    const info = MODES[current]

    if (e.props.placement === 'widget') {
      const last = list[list.length - 1]
      return (
        <Box flexDirection="column" paddingX={1}>
          <Text bold color="claude">
            {info.icon} {info.label}
          </Text>
          <Text dimColor maxLines={2}>
            {last === undefined ? info.summary : `${KIND[last.kind].icon} ${last.title}`}
          </Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1} paddingX={1}>
        <Box flexDirection="column">
          <Text bold>Ritmo</Text>
          <Text dimColor>{info.pace}</Text>
        </Box>

        <Box flexDirection="row" flexWrap="wrap" gap={1}>
          {ORDER.map(m => (
            <Button
              key={`mode-${m}`}
              variant={m === current ? 'primary' : 'secondary'}
              onPress={() => setMode($, m === current ? 'off' : m)}
            >
              {MODES[m].icon} {MODES[m].label}
            </Button>
          ))}
        </Box>

        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={current === 'off' ? 'inactive' : 'claude'}
          paddingX={1}
        >
          <Text bold color={current === 'off' ? 'inactive' : 'claude'}>
            {info.icon} {info.label}
          </Text>
          <Text>{info.summary}</Text>
        </Box>

        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text bold>
            Cards <Text dimColor>({list.length})</Text>
          </Text>
          {list.length > 0 && (
            <Button key="clear" plain onPress={() => update($, cards, () => [])}>
              <Text dimColor>limpar</Text>
            </Button>
          )}
        </Box>

        {list.length === 0 && (
          <Text dimColor>
            {current === 'off'
              ? 'Escolha um ritmo acima. Os insights do Claude aparecem aqui.'
              : 'Nada ainda. Os cards aparecem aqui enquanto o Claude trabalha.'}
          </Text>
        )}

        {[...list].reverse().map(card => (
          <Box
            key={card.id}
            flexDirection="column"
            borderStyle="round"
            borderColor={KIND[card.kind].color}
            paddingX={1}
          >
            <Text bold color={KIND[card.kind].color}>
              {KIND[card.kind].icon} {card.title}
            </Text>
            {card.file !== undefined && (
              <Text dimColor mono wrap="truncate-start">
                {card.file}
              </Text>
            )}
            {card.body !== '' && <Markdown text={card.body} />}
          </Box>
        ))}
      </Box>
    )
  })
}
