# Glyph

Glyph é um estúdio web que converte qualquer imagem em arte tipográfica nítida sobre fundo escuro. A luminosidade de cada região vira densidade e brilho de caracteres, para o assunto emergir do preto com alinhamento monoespaçado.

A interface está em português. Todo o processamento acontece no navegador. A página é servida pelo Astro; o estúdio interativo roda como ilha React (`client:only="react"`), porque a pré-visualização usa Canvas e outras APIs do navegador.

## Recursos

- **Binário**: `0` e `1` esculpidos por luminosidade — destaques em `0` branco, meios-tons mistos, sombras em marcas fracas e fundo preto puro
- **ANSI**: blocos e sombras (`█ ▓ ▒ ░`) e meios-blocos (`▀ ▄`), com paletas de 16 cores, 256 cores e truecolor
- **ASCII**: rampas Padrão, Detalhada e Mínima, com inversão
- Cor personalizada dos caracteres, com atalhos branco, verde terminal, âmbar e ciano
- Cor de fundo personalizada, padrão preto puro
- Modo **cores originais**, que pinta cada caractere com a cor amostrada da imagem
- Upload por arrastar e soltar, seletor de arquivo e colar da área de transferência
- Três imagens de exemplo incluídas no projeto
- Pré-visualização em Canvas em tempo real
- Controles de densidade, contraste, brilho e inversão
- Exportação PNG em 2× ou 4×, cópia de texto e download `.txt` / `.ans`

## Capturas

### Estúdio

![Estúdio Glyph com o exemplo Retrato carregado](docs/screenshots/studio-ui.png)

### Binário

![Resultado binário em 0 e 1 sobre fundo preto](docs/screenshots/binary-output.png)

### ANSI

![Resultado ANSI com meios-blocos e cores da imagem](docs/screenshots/ansi-output.png)

### ASCII

![Resultado ASCII com rampa de luminosidade](docs/screenshots/ascii-output.png)

### Cores personalizadas

![Binário em âmbar sobre fundo personalizado](docs/screenshots/colors-custom.png)

### Cores originais

![ANSI do exemplo Neon com cores originais](docs/screenshots/colors-original.png)

### Morango em Binário

![Morango convertido em arte binária](docs/screenshots/strawberry-binary.png)

### Estúdio com o morango

![Estúdio Glyph com o morango carregado em modo Binário](docs/screenshots/strawberry-studio.png)

### Morango em ANSI

![Morango em ANSI com cores originais](docs/screenshots/strawberry-ansi.png)

### Morango em ASCII

![Morango em ASCII](docs/screenshots/strawberry-ascii.png)

## Como rodar

```bash
npm install
npm run dev
```

Abra o endereço indicado pelo Astro. Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

## Testes

O motor de conversão (binário, ANSI, ASCII e mapeamento de cores) tem testes unitários:

```bash
npm test
```

A checagem de tipos do Astro e o lint ficam em:

```bash
npm run check
npm run lint
```

## Exportação ANSI

No estilo ANSI, o arquivo `.ans` usa sequências de escape válidas:

- 16 cores: `ESC[31m`, `ESC[91m` e equivalentes de fundo
- 256 cores: `ESC[38;5;Nm` e `ESC[48;5;Nm`
- Truecolor: `ESC[38;2;R;G;Bm` e `ESC[48;2;R;G;Bm`

## Stack

Astro, `@astrojs/react`, React, TypeScript, Tailwind CSS v4 e Canvas 2D. O motor de conversão permanece em `src/engine/`. As imagens de exemplo ficam em `public/samples/`.
