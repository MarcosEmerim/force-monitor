# Force Monitor

Painel local de instrumentação para **ESP32 + FSR402**, em **React + TypeScript + Vite**. Interface em pt-BR, escura e responsiva. Sem backend, conta, banco de dados ou necessidade de deploy. O firmware existente continua responsável por calcular força e massa equivalente.

## Começar no PC

1. Instale o [Node.js](https://nodejs.org/) compatível: **20.19+ na linha 20 ou 22.12+ nas linhas 22 e superiores**. A linha 22 é a referência do arquivo `.nvmrc`. O npm acompanha o Node.
2. Extraia o ZIP inteiro. Abra um terminal **dentro da pasta `force-monitor`**, onde fica `package.json`.
3. Execute:

```sh
npm install
npm run dev
```

4. Abra a URL **Local** mostrada no terminal, normalmente `http://localhost:5173`, no Chrome ou Edge compatível com Web Serial.
5. Para testar sem dispositivo, clique em **Experimentar demo**. Ela começa em uma região de alta força e percorre repouso, faixa nominal, baixa sensibilidade, fora da faixa e ausência de sinal.

Mantenha o terminal aberto enquanto usa o app. Para encerrar, pressione `Ctrl+C`. Para iniciar outra vez, basta `npm run dev`. Não abra `index.html` diretamente pelo explorador de arquivos.

O ZIP inclui `package-lock.json`; `npm ci` também pode ser usado para instalar exatamente as versões verificadas. A instalação inicial requer internet. Depois de instaladas as dependências, o painel usa somente arquivos locais: não carrega fontes, imagens ou bibliotecas de CDN.

## Conectar o ESP32

1. Conecte o dispositivo com um **cabo USB de dados**. O firmware já instalado deve usar **GPIO27**, emitir uma linha JSON a cada **500 ms** e comunicar a **115200 baud**.
2. **Feche o Monitor Serial e o Plotter Serial do Arduino**, outras abas do Force Monitor e qualquer programa que use a mesma porta. Só um leitor deve controlar a porta por vez.
3. Clique em **Conectar ESP32**. Esse clique abre o seletor nativo de portas do navegador. Escolha a porta do seu ESP32 e autorize.
4. Aguarde um pacote JSON válido. Abertura da porta pode reiniciar algumas placas; o painel lida com reinício do relógio e linhas de boot.
5. Use **Desconectar** antes de reabrir o Monitor Serial do Arduino.

**Porta autorizada** tenta reabrir uma porta já permitida por `getPorts()`, sem mostrar um novo seletor. A reconexão automática vem habilitada, pode ser desativada e é tentada na abertura do app e em eventos USB `connect`. Com várias portas autorizadas e nenhuma porta anterior identificável, o app pede uma escolha pelo botão Conectar. Depois de um erro, é possível tentar novamente manualmente.

Isso **não detecta o FSR402 automaticamente**, não verifica a montagem elétrica e não comprova que uma porta USB pertence a esse sensor. A conexão indica uma porta serial aberta; os valores só aparecem depois de pacotes válidos.

### Navegadores e celular

- O fluxo principal é **Chrome/Edge no PC, em localhost**, em contexto seguro. A disponibilidade é verificada em tempo de execução.
- A interface se adapta a celular, mas **Web Serial/USB não é garantido em celulares**, mesmo que o layout funcione. Navegador, sistema e hardware precisam oferecer suporte. A demo independe de USB.
- `localhost` em um celular aponta para o próprio celular. O servidor deste projeto escuta apenas no PC local. Abrir o endereço IP do PC via HTTP pode não oferecer o contexto seguro necessário para Web Serial.
- Permissões são associadas à origem: mudar host ou porta pode exigir autorizar novamente.
- O app não instala drivers. No Linux, pode ser necessário ajustar a permissão da porta serial; no Windows, confira o driver do conversor USB da placa se ela não aparecer.

## Recursos do painel

- Força **estimada** em N, frequência em Hz com **4 casas decimais**, massa equivalente em g, status e amostras do último pacote.
- Gráficos SVG separados de força e frequência; pontos recebidos unidos por segmentos retos, sem suavização. `null`, ausência de sinal, reinícios e interrupções quebram a curva. Nada é extrapolado para preencher lacunas.
- Força com escala fixa **0–9,81 N** ou automática. A autoescala inclui todos os extremos finitos visíveis, margem nominal de 12% por lado, limite inferior não negativo e amplitude mínima de **1 N**. Para frequência, amplitude mínima de **0,1 Hz**. A margem é calculada sobre a amplitude mínima quando a variação é pequena.
- Janelas temporais de **10/30/60/120 s**. O eixo X usa o tempo monotônico local de **recebimento** dos pacotes. Não presume sincronização com o ESP32 e não confunde seu reinício com retorno no tempo da sessão.
- Zoom de frequência **23,6–24,5 Hz**. Pontos externos ao enquadramento são contados e sinalizados; os dados brutos continuam no histórico e no CSV.
- **Pausar gráficos** congela somente a visualização. Aquisição, cartões, estatísticas e exportação continuam. Retomar volta à janela ao vivo.
- **Limpar** reinicia histórico e estatísticas da sessão atual. A conexão permanece aberta. Exporte antes de limpar para guardar os dados.
- Estatísticas cumulativas de força (mínima, média e máxima), pacotes, duração e reinícios. Valores de força `null` e status `SEM_SINAL` não participam; zero em repouso participa.
- Até **7.200 registros** em memória (aproximadamente uma hora a 2 pacotes/s, um pouco menos com lacunas). Os mais antigos são removidos. Estatísticas permanecem cumulativas desde a limpeza/troca de modo. O CSV contém o histórico **retido**, não um arquivo ilimitado de toda a sessão.
- Registro dos **200 eventos mais recentes**, com mudanças de status, conexão, erros, reinício e perda de dados. Exportação própria de eventos.
- Ao trocar entre demo e serial, a porta é encerrada e uma **nova sessão** é criada. Os dados anteriores são descartados; exporte primeiro se precisar guardá-los. A fonte é identificada na interface e no CSV.

Os dados existem **somente na memória da aba**. Não há persistência após recarregar/fechar. O tempo da sessão começa ao abrir, trocar a fonte ou limpar, e inclui períodos desconectados. A aba deve permanecer ativa; suspensão do PC e limitação de tarefas em segundo plano podem interromper atualizações e atrasar o recebimento.

## Protocolo e tratamento de dados

Formato esperado, uma linha por pacote, terminada em `\n` (CRLF também é aceito):

```json
{
  "timestamp_ms": 35533,
  "frequency_hz": 24.0958,
  "force_n": 5.29,
  "mass_g": 539,
  "status": "BAIXA_SENSIBILIDADE",
  "samples": 48
}
```

Todos os campos são obrigatórios. `timestamp_ms` e `samples` precisam ser inteiros seguros, não negativos. `frequency_hz`, `force_n` e `mass_g` precisam ser números finitos não negativos **ou `null`**. Números em strings e status desconhecidos são rejeitados. Campos extras não interferem.

Status reconhecidos:

| Valor do firmware     | Exibição            |
| --------------------- | ------------------- |
| `REPOUSO`             | Repouso             |
| `SEM_SINAL`           | Sem sinal do sensor |
| `ABAIXO_DA_FAIXA`     | Abaixo da faixa     |
| `ACIMA_DA_FAIXA`      | Acima da faixa      |
| `BAIXA_SENSIBILIDADE` | Baixa sensibilidade |
| `NORMAL`              | Faixa nominal       |

O parser recebe chunks arbitrários e mantém fragmentos entre leituras. Linhas de boot e JSON inválido são ignorados e contados. Linhas acima de 4.096 caracteres são descartadas até o próximo newline, com recuperação na próxima linha. Um JSON sem newline ainda não é um pacote completo. Fragmentos não atravessam conexões.

**`null` não vira zero.** Para `SEM_SINAL`, força e massa ficam indisponíveis nos cartões e todos os canais recebem lacuna nos gráficos. Se o firmware enviar frequência numérica nesse status, o cartão de frequência ainda exibe o valor recebido. O CSV preserva os campos brutos do pacote, inclusive zero. Para outros status, valores numéricos recebidos são preservados; o painel não muda seu significado por conta própria.

Após **2 segundos sem pacote válido**, os cartões atuais ficam indisponíveis e é registrada uma lacuna. A porta pode continuar aberta: ausência de pacotes é diferente de desconexão USB e de `SEM_SINAL` informado pelo firmware. Intervalos de recebimento acima de **1,5 s** também quebram a curva mesmo se o watchdog não executou durante a pausa.

Quando `timestamp_ms` diminui, uma nova época é marcada e uma lacuna é inserida. Isso inclui reinício e eventual rollover do contador. O valor original continua no CSV. A sessão não reordena pacotes pelo relógio do dispositivo.

O controlador cancela leituras pendentes, libera o lock do reader e fecha a porta nessa ordem. Erros de leitura encerram a conexão de forma controlada; a reconexão pode ser solicitada. Nenhum comando é enviado ao ESP32. Abrir ou fechar uma porta pode afetar os sinais de controle da placa conforme o driver.

Se o cancelamento ocorrer durante uma abertura ainda pendente no navegador, a interface mostra **Encerrando** até a operação terminar. Se o seletor de portas ainda estiver aberto, cancele também nele. Isso evita iniciar duas aberturas concorrentes da mesma porta.

## Calibração e limitações físicas

Quando o firmware informa `ACIMA_DA_FAIXA` ou `ABAIXO_DA_FAIXA` e envia força/massa `null`, os cartões mostram **Fora da faixa**, com o respectivo limite calibrado como referência. Esse limite não é uma medição da carga aplicada. Os dados brutos, as lacunas nos gráficos e a exportação permanecem preservados.

**Não há recálculo de força para dados seriais.** `force_n` e `mass_g` reais vêm do firmware. A função de interpolação no navegador é usada somente para a demonstração.

- Faixa nominal: **100–1000 g**, equivalente a **0,981–9,81 N**, com referência gravitacional de 9,81 m/s².
- Referência sem carga: **0,7489 Hz**. Repouso provisório: **0,73–0,77 Hz**.
- Fora da faixa abaixo de **17,7627 Hz** (exceto repouso) e acima de **24,4787 Hz**.
- Baixa sensibilidade a partir de **23,6379 Hz**, dentro da faixa.

A tela **Calibração** e `src/domain/calibration.ts` contêm as duas rodadas completas fornecidas e o ajuste em tabelas separadas. A primeira rodada tem janela de 5 s. Os pontos **550 g / 24,11505 Hz** e **850 g / 24,3916 Hz** são **agrupados matematicamente, não medições**. O ponto 50 g está fora do ajuste. O ponto de 100 g da segunda rodada tem reteste instável (houve leitura anterior de 7,4927 Hz).

A inversão experimental entre 500/600 g e a proximidade entre 800/900 g indicam baixa repetibilidade e sensibilidade física limitada. **Zoom não aumenta precisão**. Quatro casas na frequência não comprovam resolução física, exatidão de carga ou incerteza conhecida. O projeto não fornece uma especificação de erro metrológico nem supõe que os pontos experimentais sejam universais para todos os FSR402.

### Pressão opcional

O painel só mostra pressão estimada após informar uma **área efetiva conhecida em cm²**, na seção opcional. Usa `P = F / A` e exibe kPa. Não usa uma área presumida do encapsulamento. O valor é derivado da força estimada e herda suas limitações; sem área, não há uma medição de pressão apresentada.

## Exportação CSV

Separador `;`, UTF-8 com BOM e decimais com ponto, para preservar os números recebidos. Se o Excel interpretar uma coluna como texto, importe pelo assistente de texto/CSV e escolha a localidade apropriada para números com ponto. `null` fica vazio e **zero fica `0`**.

Colunas: `origem`, `tipo`, `recebido_em_utc`, `tempo_sessao_ms`, `epoca_esp32`, `timestamp_ms`, `frequency_hz`, `force_n`, `mass_g`, `status`, `samples`, `motivo_lacuna`.

`tipo` distingue `measurement` de `gap`. `origem` identifica `serial` ou `demo`. Lacunas têm campos de medição vazios. `tempo_sessao_ms` é relativo ao relógio local monotônico; `timestamp_ms` é o contador bruto do ESP32; `recebido_em_utc` é a hora de recepção no computador. Timestamps de lacunas são marcadores locais, não medições reconstruídas.

## Editar e verificar

### Depurar no VS Code com F5

Com as dependências instaladas, abra esta pasta (a que contém `package.json`) no VS Code e pressione **F5**. Se aparecer uma escolha, selecione **Force Monitor: Chrome (F5)**. A tarefa inicia o Vite, aguarda a URL local ficar pronta e abre o Chrome com o depurador. Também há uma configuração **Force Monitor: Edge**, caso prefira esse navegador instalado.

Coloque breakpoints na margem esquerda dos arquivos `.ts` e `.tsx`. Use **F10** para avançar, **F11** para entrar em uma função e **F5** para continuar. A demo permite testar sem hardware. Para USB, feche o Monitor Serial e autorize o ESP32 no navegador aberto pelo depurador; o perfil de depuração pode exigir uma autorização própria.

**Shift+F5** encerra a depuração do navegador. O Vite permanece na tarefa do terminal para os próximos testes; para encerrá-lo, use **Terminal → Terminate Task** e selecione **Force Monitor: iniciar Vite**. Se já houver um servidor manual na porta 5173, encerre-o antes do F5. A configuração usa porta fixa e `--strictPort` para não abrir por engano outro aplicativo quando a porta estiver ocupada.

O depurador de Chrome/Edge é integrado ao VS Code, sem extensão adicional. As configurações estão em `.vscode/launch.json` e `.vscode/tasks.json`.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

`typecheck` verifica TypeScript, `test` executa Vitest, `build` gera `dist/` e `preview` abre o resultado compilado localmente. `npm run test:watch` acompanha mudanças nos testes. `dist/` e `node_modules/` são gerados localmente e não fazem parte do ZIP.

Os testes cobrem fracionamento de JSON, boot e linhas excessivas, esquema, null/zero, pontos de calibração, limites e não extrapolação, reinícios de relógio, perdas e retenção, estatísticas, CSV, cancelamento e abertura de porta, locks, remoção USB e reconexão durante fechamento. A interface foi conferida em larguras de desktop e celular, incluindo demo, pausa, escalas, CSV e área opcional.

```text
force-monitor/
  public/favicon.svg
  src/
    components/Calibration.tsx     dados experimentais e ajuste
    components/ConnectionHelp.tsx  ajuda em diálogo acessível
    components/TimeChart.tsx       gráfico temporal SVG com lacunas
    domain/calibration.ts         constantes, experimentos e demo
    domain/csv.ts                 exportação de dados e eventos
    domain/parser.ts              esquema e parser incremental
    domain/session.ts             relógio local, retenção e estatísticas
    domain/types.ts               protocolo e tipos do domínio
    hooks/useMonitor.ts           orquestração de aquisição e estado
    serial/SerialConnection.ts    Web Serial e ciclo de vida dos streams
    App.tsx                       interface e controles
    main.tsx                      ponto de entrada
    styles.css                    tema e layouts responsivos
  tests/                          parser, calibração, sessão e serial
  examples/serial-output.ndjson    exemplos de pacotes e null/zero
  index.html
  package.json
  package-lock.json
  tsconfig.json
  vite.config.ts
```

Não há vínculo com repositórios Futrox/amigo secreto nem dependência de código desses projetos. O código é modular e pode ser editado em qualquer editor. O ZIP é a raiz de um projeto pronto para versionamento; não contém metadados `.git`. Nada foi publicado no GitHub.

## Referências de implementação

- [Web Serial: permissões, streams e eventos USB (Chrome Developers)](https://developer.chrome.com/docs/capabilities/serial)
- [Vite: requisitos do Node e execução local](https://vite.dev/guide/)

Os dados de calibração e o protocolo foram fornecidos para este projeto. A verificação automatizada usa uma porta simulada; a validação final com a montagem física precisa ser feita com o seu ESP32 conectado.
