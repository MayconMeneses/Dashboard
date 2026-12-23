# Como contribuir | Contributing

## Português

1. Escolha uma [tarefa aberta](../../issues) ou abra uma nova descrevendo o problema ou a ideia.
2. Faça um *fork* do repositório e crie um ramo para a sua mudança.
3. No Dashboard Universal, instale e confira antes de enviar:

```bash
cd universal
npm install --no-workspaces
npm run lint && npm run typecheck && npm test && npm run build
```

4. Abra um *pull request* explicando o que mudou e como testar.

**Regras importantes**

- Nunca envie dados reais (de pessoas, saúde ou campanhas). Use somente dados fictícios.
- Os arquivos do usuário não podem sair do computador dele.
- Célula vazia não é zero: continua como “sem dado”.
- Mudou a leitura de um arquivo? Inclua um teste.

As contribuições são distribuídas sob a licença [MIT](LICENSE).

## English

1. Pick an [open issue](../../issues) or open a new one describing the problem or idea.
2. Fork the repository and create a branch.
3. Run the commands above inside `universal/` before sending.
4. Open a pull request explaining what changed and how to test it.

**Important rules:** never commit real data (people, health or campaigns); user files must stay on the user's computer; an empty cell is not zero; add a test when you change how a file is read.

Contributions are released under the [MIT](LICENSE) license.
