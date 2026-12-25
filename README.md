# Glyph

Glyph é um estúdio web que converte qualquer imagem em arte tipográfica nítida sobre fundo escuro. A luminosidade de cada região vira densidade e brilho de caracteres, para o assunto emergir do preto com alinhamento monoespaçado.

A visualização principal é **3D**: cada caractere ocupado ganha volume por relevo de luminosidade, com perspetiva real, câmara interativa e animações de rotação.

A interface está em português. Todo o processamento acontece no navegador. A página é servida pelo Astro; o estúdio interativo roda como ilha React (`client:only="react"`), porque a pré-visualização usa WebGL, Canvas e outras APIs do navegador.

## Recursos

- **Binário**: `0` e `1` esculpidos por luminosidade — destaques em `0` branco, meios-tons mistos, sombras em marcas fracas e fundo preto puro
- **ANSI**: blocos e sombras (`█ ▓ ▒ ░`) e meios-blocos (`▀ ▄`), com paletas de 16 cores, 256 cores e truecolor
- **ASCII**: rampas Padrão, Detalhada e Mínima, com inversão
- **Volume 3D**: relevo por luminosidade, arrastar para girar, scroll para aproximar
- Animações configuráveis: auto-rotação, modos Girar / Oscilar / Órbita, velocidade, sentido horário ou anti-horário, eixo X/Y/Z e repor perspetiva
- Cor personalizada dos caracteres, com atalhos branco, verde terminal, âmbar e ciano
- Cor de fundo personalizada, padrão preto puro
- Modo **cores originais**, que pinta cada caractere com a cor amostrada da imagem
- Upload por arrastar e soltar, seletor de arquivo e colar da área de transferência
- Três imagens de exemplo incluídas no projeto
- Controles de densidade, contraste, brilho, inversão e profundidade do relevo
- Exportação PNG 3D em 2× ou 4× da vista atual, cópia de texto e download `.txt` / `.ans`

## Capturas

### Estúdio 3D

![Estúdio Glyph com visualização 3D e controlos de animação](docs/screenshots/studio-3d.png)

### Rotação

![Retrato binário 3D na perspetiva inicial](docs/screenshots/rotate-front.png)

![O mesmo retrato 3D noutro ângulo de rotação](docs/screenshots/rotate-angle.png)

![Retrato 3D visto de lado, com o volume do relevo](docs/screenshots/rotate-side.png)

### Binário

![Resultado binário 3D em 0 e 1](docs/screenshots/binary-3d.png)

### ANSI

![Resultado ANSI 3D com cores originais](docs/screenshots/ansi-3d.png)

### ASCII

![Resultado ASCII 3D com rampa de luminosidade](docs/screenshots/ascii-3d.png)

### Cores personalizadas

![Binário 3D em âmbar sobre fundo personalizado](docs/screenshots/colors-custom-3d.png)

### Cores originais

![ANSI 3D do exemplo Neon com cores originais](docs/screenshots/colors-original-3d.png)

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

O motor de conversão (binário, ANSI, ASCII e mapeamento de cores) e o relevo 3D têm testes unitários:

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

O PNG exporta a vista 3D atual, no ângulo e zoom em que a escultura estiver.

## Stack

Astro, `@astrojs/react`, React, TypeScript, Tailwind CSS v4, Three.js e Canvas 2D. O motor de conversão permanece em `src/engine/`. As imagens de exemplo ficam em `public/samples/`.
