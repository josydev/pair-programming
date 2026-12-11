# pair-programming

Um mod para o Claude Code que transforma a sessão em pair programming. Você escolhe o ritmo: o Claude entrega rápido no que já é conhecido e explica, pausa ou passa a vez para você só no que é novidade. As explicações aparecem em cards num painel ao lado do chat, sem encher a conversa.

## Ritmos

| Ritmo | Velocidade | O que acontece |
|---|---|---|
| 📻 Rádio ao vivo | Máxima | O Claude não para. Cada novidade (biblioteca, padrão, trade-off) vira um card no painel. |
| 🧭 Co-piloto | Alta | Boilerplate passa direto. Dependência nova, arquivo novo ou reescrito e arquivos de configuração param e perguntam: **Seguir**, **Explicar antes** ou **Quero escrever essa parte**. |
| ✋ Mão na massa | Média | O Claude monta a estrutura e os testes e deixa um bloco `TODO(human)` para você escrever. Cada TODO vira um card "Sua vez". |
| 🎬 Replay | Máxima | O Claude entrega tudo sem pausa e deixa no painel um tour guiado só do que é novo. |

A troca de ritmo vale a partir do próximo turno, então você pode mudar no meio da sessão.

## Interface

- **Faixa acima do prompt:** mostra o ritmo atual, com um botão para ir ao próximo e outro para abrir o painel.
- **Painel:** botões para escolher o ritmo e a lista de cards, do mais novo para o mais antigo. **limpar** apaga os cards.
- **Comando:** `/pair` abre o painel. `/pair radio`, `/pair copiloto`, `/pair mao`, `/pair replay` e `/pair off` trocam o ritmo.

## Instalação

No prompt de uma sessão do Claude Code no terminal:

```
/plugin install pair-programming --marketplace josydev/pair-programming
```

Responda `y` para adicionar o marketplace e escolha o escopo (o de usuário vem primeiro).

Pelo shell:

```bash
claude plugin install pair-programming --marketplace josydev/pair-programming
```

No app desktop, onde `/plugin` não roda: clique em **+** ao lado da caixa do prompt, depois em **Plugins**, **Add marketplace** com `josydev/pair-programming` e então **Add plugin**.

## Como funciona

O mod usa os hooks de função do Claude Code (`hooks/register.tsx`):

- `prompt.submit` junta ao prompt as instruções do ritmo atual;
- uma ferramenta própria (`insight`) recebe os cards que o Claude manda;
- `tool.call` faz os checkpoints do Co-piloto e encontra os `TODO(human)`;
- `ui.render` desenha a faixa acima do prompt e o painel.

Testes: `claude plugin test .`

## Licença

[Apache-2.0](LICENSE)
