# DEGEN // LAB v4.0 PRO STUDIO

## Como Executar Localmente (Mac ou Windows)

- **Modo Modular:** Abra `index.html` diretamente no navegador (Chrome, Edge, Brave ou Firefox) ou sirva via HTTP (`python3 -m http.server 8080`).
- **Modo Portátil (Arquivo Único):** Abra `DEGEN-LAB-v4-Portable.html` diretamente em qualquer navegador — todos os estilos e motores já estão embutidos nele.

---

## Ecossistema Figma (Plugin + Shader GPU + AI Skill)

- **Plugin `DEGEN // LAB Studio`** (`26e4b9c8-84aa-4e6c-8bd0-151e77c19ceb`): Transforma camadas selecionadas em Vetor/Tipografia editável ou PNG 2× HD com suporte a fundo transparente e máscara de foco.
- **Shader WebGPU `DEGEN // LAB FX`** (`1638ad42-c7fb-40d1-ab30-95285122ae00`): Efeito não-destrutivo em tempo real na aba *Effects* do Figma (Bayer Dither, Halftone, VHS Chroma, RGB Glitch e Oscilloscope Lines).
- **AI Skill `degen-lab`** (`figma/skill/SKILL.md`): Guia de automação via Figma MCP (`use_figma`) para agentes como **Antigravity** e **Claude**.

---

## Estrutura de Arquivos do Projeto

```text
DEGEN-LAB/
├── index.html                  # Aplicação principal (Layout Dual-Sidebar v4.0)
├── styles.css                  # Design System industrial escuro
├── DEGEN-LAB-v4-Portable.html  # Versão portátil em arquivo único (100% offline)
├── DEGEN-LAB-v4-Studio.zip     # Pacote compactado do projeto
├── .gitignore                  # Regras de exclusão Git (macOS / Windows)
├── .nojekyll                   # Otimização para publicação estática no GitHub Pages
├── .github/workflows/pages.yml # Workflow de deploy automático para GitHub Pages
├── figma/                      # Integração nativa com Figma & Agentes de IA
│   ├── plugin/                 # Plugin DEGEN // LAB Studio (code.ts + ui.html)
│   ├── shader/                 # Shader WebGPU DEGEN // LAB FX (main.ts)
│   └── skill/SKILL.md          # Skill Figma MCP para Antigravity & Claude
└── js/
    ├── app.js                  # Controlador principal, presets, undo, zoom/pan e atalhos
    ├── preprocess.js           # LUT de brilho/contraste/gamma, sharpen 3x3 e amostras
    ├── postfx.js               # Histograma ao vivo, Duotone, Máscara de Foco e Alpha Cutout
    ├── audio.js                # Sintetizador reativo a áudio (Synth Beat 122 BPM, Mic e MP3)
    ├── exporters.js            # Exportação PNG 2x, Clipboard PNG, SVG, TXT, HTML e Vídeo MP4/WebM
    └── engines/                # Os 12 Motores Generativos
        ├── ascii.js            # 01. ASCII Art
        ├── bitmap.js           # 02. Bitmap 1-Bit & Multi-Paleta (GameBoy, CGA, PICO-8, C64)
        ├── halftone.js         # 03. Halftone / Retícula & CMYK Offset
        ├── lumamesh.js         # 04. Luma Mesh 3D (Light Grid + SVG)
        ├── plexus.js           # 05. Plexus / Voronoi Constellation (+ SVG)
        ├── waves.js            # 06. Osciloscópio / Rutt-Etra Wave Lines (+ SVG)
        ├── datamosh.js         # 07. Data Mosh (P-Frame Motion Glitch)
        ├── feedback.js         # 08. Feedback Loop (Temporal Motion Trails)
        ├── vhs.js              # 09. VHS Analog Tape Deck (NTSC Chroma Bleed & OSD)
        ├── decimate.js         # 10. Decimate (Multi-Pass Quadtree & XOR + SVG)
        ├── glitch.js           # 11. Glitch Digital & CRT
        └── pixelsort.js        # 12. Pixel Sorting
```
