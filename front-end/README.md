# Frontend React + Strapi

Use Node.js 22, instale as dependências com `npm ci` e copie `.env.example` para `.env.local` se precisar alterar o endereço do backend:

```dotenv
REACT_APP_STRAPI_URL=http://localhost:1337
```

A URL não inclui `/api`. Essa variável é pública e é incorporada no build do React. As chaves privadas e os tokens administrativos permanecem exclusivamente no backend. Reinicie `npm start` depois de mudar `.env.local`; na Vercel, configure a URL HTTPS do Strapi e faça um novo deploy. O backend deve permitir a origem do frontend em `CORS_ORIGINS`.

Com MySQL configurado, inicie o backend e importe o conteúdo existente com `npm run seed` na pasta `back-end`. Depois execute `npm start` aqui. Tutoriais publicados, partes, vídeos, imagens, idiomas e navegação são carregados pela Content API; o JSON local serve apenas como fonte da importação e dos testes, sem fallback nas telas. Carregamento, conteúdo ausente e indisponibilidade possuem estados próprios e opção de tentar novamente.

O texto rico é sanitizado com DOMPurify. Imagens relativas são resolvidas contra a URL do Strapi. Os textos dos controles e rótulos da interface continuam nas traduções locais. A paginação segue os tutoriais publicados e sua ordem no CMS.

## Conta e preferências

Abra **Conta** no canto superior esquerdo para entrar, cadastrar uma conta do aplicativo ou consultar seu perfil. Em **Editar perfil**, você pode mudar o nome de usuário e enviar uma foto PNG, JPEG ou WebP de até 5 MB. A foto aparece no botão de Conta assim que o Strapi confirma o salvamento.

A conta do aplicativo é diferente da conta de administração do Strapi. O JWT fica no `sessionStorage` da aba, é validado em `/account/profile` ao recarregar e é enviado nas requisições privadas. Sair remove a sessão e os dados pessoais do cache. Trocar de usuário reinicia a partida em memória.

Em desenvolvimento local, **Esqueci minha senha** solicita o e-mail da conta, a nova senha e a confirmação. O Strapi atualiza a senha diretamente, sem envio de e-mail. O servidor só aceita conexões locais em desenvolvimento ou teste. Use `LOCAL_PASSWORD_RESET=false` no ambiente do backend para ocultar e desativar esse recurso também localmente.

O idioma muda imediatamente na interface e é sincronizado com `user-settings` quando há login. Visitantes mantêm o idioma no `localStorage`. Leituras usam SWR com cache separado por usuário e idioma; alterações revalidam as coleções correspondentes.

O menu também oferece temas escuro, claro e personalizado (fundo, painéis, texto e destaque), remapeamento das seis faces e das quatro rotações de visualização e restauração dos atalhos padrão. Para atribuir um comando, foque o campo e pressione uma letra, número ou seta. Uma tecla já usada troca de posição com o comando anterior; Shift continua reservado aos movimentos inversos das faces. A página `/tutorial` mostra sempre os atalhos atuais.

O modo dicas mostra as teclas das faces, a etapa atual da resolução e um atalho para o tutorial. Tema, cores personalizadas, teclado e modo dicas ficam em `localStorage` para visitantes e em `user-settings` para contas autenticadas.

## Cubo e persistência

Os atalhos padrão correspondem às faces do menu: **U** (cima), **D** (base), **L** (esquerda), **R** (direita), **F** (frente) e **B** (trás). **Shift** faz o movimento inverso; as setas giram a visualização com animação. O mouse move apenas as camadas, clicando e arrastando uma peça. Digitar em formulários não move o cubo. O cubo se ajusta ao espaço disponível para manter os controles e o menu na tela. Os controles adicionais ficam em **Partidas e aparência**:

- **Salvar partida** cria ou atualiza o mesmo documento, com movimentos, duração, estado lógico, aparência e rotação visual. O tempo começa no primeiro movimento e inclui o tempo transcorrido durante a sessão aberta; retomar preserva o tempo acumulado e continua a contagem no próximo movimento.
- **Retomar** reconstrói o estado visual salvo imediatamente, sem reproduzir a animação de todo o histórico. Os movimentos anteriores são preservados nos salvamentos seguintes.
- **Partidas salvas** mostra nome, tempo decorrido e número de movimentos em páginas de cinco. Use **Renomear** para alterar apenas o nome da partida.
- **Nova partida** embaralha o cubo com o preset ativo e começa com zero movimentos do jogador, inclusive durante a pausa. Salve a partida atual antes de começar outra ou recarregar a página.
- **Resolver cubo** volta o cubo ao estado resolvido, congela o cronômetro no tempo atual e marca a partida como assistida. Você pode salvar e retomar a partida assistida para praticar.
- O cronômetro abaixo dos controles mostra o tempo da sessão. Use o botão ou a tecla **P** para pausar e retomar. A pausa congela a contagem e bloqueia os movimentos e a rotação da visualização. Você pode trocar a tecla em **Comandos do teclado**.
- Presets permitem editar as seis cores, o tamanho geral e a duração da animação. O arredondamento das peças acompanha a escala do cubo. Aplicar um preset inicia uma nova partida. Partidas já salvas conservam sua aparência original.
- **Registrar tentativa resolvida** envia o replay ao backend quando o cubo termina resolvido apenas com os comandos do jogador. Tentativas e partidas salvas podem ser consultadas e excluídas pela conta proprietária.
- **Tentativas concluídas** mostra cinco registros por página. Clique fora de **Partidas e aparência** para fechar o painel.
- **Jogo livre** abre uma prática separada da partida atual. Durante a prática, o jogo fica sem cronômetro, contador de movimentos e gravação de partidas no Strapi.
- Os botões no canto inferior do cubo alternam entre **3×3**, **4×4** e **5×5**. Nos cubos maiores, escolha a camada antes de girar. O tutorial permite selecionar os três tamanhos e traz o conteúdo do 3×3.
- O menu compacto flutua abaixo do cubo, com espaço reservado para não cobrir as peças nem as dicas. Ele traz giros horários e inversos, **Desfazer** e a opção de ocultar os movimentos. Abrir ou fechar o menu mantém o tamanho do painel. Tutorial, cubo e ranking usam as mesmas dimensões de painel, ajustadas à tela. Arrastar uma peça gira a camada; arrastar o fundo não altera a visualização. As setas do teclado giram a visão do cubo.
- **Nova partida** anima o embaralhamento. **Resolver cubo** reproduz os movimentos inversos do histórico até a solução e mantém a partida marcada como assistida. Sequências automáticas usam até 250 ms por giro. A opção de movimento reduzido do navegador desativa essas animações.
- **Ranking** lista dez jogadores por página. O filtro seleciona o tamanho do cubo e a ordenação escolhe a melhor tentativa por tempo ou por quantidade de movimentos.

O 3×3 usa `cubejs-1.3.2`. Os cubos maiores compartilham o motor de camadas em `shared/cube-engine` entre o navegador e o Strapi. O replay usa a ordem URFDLB e restaura o estado lógico antes de renderizar as peças.

## Organização dos componentes

| Pasta                       | Responsabilidade                                                            |
| --------------------------- | --------------------------------------------------------------------------- |
| `src/app/`                  | Composição da aplicação, layout e rotas                                     |
| `src/features/account/`     | Autenticação, perfil e modal da conta                                       |
| `src/features/cube/`        | Tela do cubo, controles, motor visual, sessão e persistência de partidas    |
| `src/features/preferences/` | Configurações de idioma, tema, teclado e dicas                              |
| `src/features/tutorial/`    | Páginas, navegação, carrossel e consulta de conteúdo do tutorial            |
| `src/shared/`               | Cliente Strapi e componentes de interface usados por várias funcionalidades |
| `src/types/`                | Declarações de bibliotecas externas                                         |
| `tests/`                    | Testes de navegador com Playwright                                          |

As rotas compartilham o layout com `Outlet`; páginas do cubo e dos carrosséis são carregadas sob demanda com `React.lazy` e `Suspense`. Menu e paginação são derivados da rota e dos tutoriais publicados, sem cópias em estado ou funções vazias de navegação.

`Disclosure` controla os painéis de idiomas e vídeos com estado React e atributos de acessibilidade. Configurações permitem acesso pelo teclado, Escape, retorno e contenção do foco. `TutorialCarousel` concentra as opções compartilhadas do Swiper e reage às mudanças de largura. `SavedGames` e `PresetEditor` separam a apresentação do fluxo de persistência em `CubeControls`.

Os contextos do cubo criam instâncias por sessão. O modelo e os testes unitários ficam junto à funcionalidade que exercitam. Os dados iniciais do tutorial ficam em `back-end/seed-data/tutorials/` e são usados tanto pelo importador do Strapi quanto pelos testes com respostas simuladas.

## Verificação

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:ci
npm run build
npm run test:e2e
```

Instale o navegador antes da primeira execução: `npx playwright install chromium`. A suíte padrão usa respostas de API controladas para verificar a interface sem exigir MySQL. O Playwright inicia o preview na porta `4173`.

Para testar contra o backend real, configure um MySQL exclusivo cujo nome termine em `_test`, informe as variáveis `DATABASE_*` e execute `npm run test:serve` em `back-end`. Aguarde `FULLSTACK TEST READY`. Esse servidor gera chaves de teste, importa os tutoriais e usa a porta `1340` por padrão. Em `front-end`, defina `REACT_APP_STRAPI_URL=http://127.0.0.1:1340` antes de gerar o build e `STRAPI_E2E_URL=http://127.0.0.1:1340` antes de executar o Playwright. Sem `STRAPI_E2E_URL`, os cenários reais são ignorados.

Os cenários reais criam contas e dados no banco de testes. O workflow `fullstack-quality.yml` automatiza o processo com um MySQL descartável.
