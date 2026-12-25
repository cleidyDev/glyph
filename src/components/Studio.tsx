import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  convertImage,
  DEFAULT_OPTIONS,
  exportPngBlob,
  exportText,
  renderToCanvas,
  type ConvertOptions,
  type ConvertStyle,
} from "../engine";
import { useStudioImage } from "../hooks/useStudioImage";

const SAMPLES = [
  { id: "retrato", name: "Retrato", url: "/samples/retrato.png" },
  { id: "paisagem", name: "Paisagem", url: "/samples/paisagem.png" },
  { id: "neon", name: "Neon", url: "/samples/neon.png" },
] as const;

const FG_PRESETS = [
  { id: "branco", label: "Branco", value: "#FFFFFF" },
  { id: "verde", label: "Verde", value: "#39FF14" },
  { id: "ambar", label: "Âmbar", value: "#FFB000" },
  { id: "ciano", label: "Ciano", value: "#22D3EE" },
] as const;

const STYLES: { id: ConvertStyle; label: string; hint: string }[] = [
  { id: "binary", label: "Binário", hint: "0 e 1" },
  { id: "ansi", label: "ANSI", hint: "blocos" },
  { id: "ascii", label: "ASCII", hint: "rampa" },
];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadText(text: string, filename: string, type: string) {
  downloadBlob(new Blob([text], { type }), filename);
}

export function Studio() {
  const { image, error, loading, loadUrl, loadFile, setError } = useStudioImage(
    SAMPLES[0].url,
    SAMPLES[0].name,
  );
  const [options, setOptions] = useState<ConvertOptions>(DEFAULT_OPTIONS);
  const [pngScale, setPngScale] = useState<2 | 4>(2);
  const [status, setStatus] = useState("Pronto");
  const [dragging, setDragging] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const grid = useMemo(() => {
    if (!image) return null;
    return convertImage(image.raster, options);
  }, [image, options]);

  const patch = useCallback((partial: Partial<ConvertOptions>) => {
    setOptions((prev) => ({ ...prev, ...partial }));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = previewRef.current;
    if (!canvas || !grid || !frame) return;
    const maxWidth = Math.max(280, frame.clientWidth - 32);
    const maxHeight = Math.max(280, frame.clientHeight - 32);
    const rawWidth = grid.columns * 0.6 * 13;
    const rawHeight = grid.rows * 13;
    const fit = Math.min(maxWidth / rawWidth, maxHeight / rawHeight, 1.8);
    const fontSize = Math.max(6, 13 * fit);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderToCanvas(canvas, grid, fontSize, ratio);
  }, [grid]);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const item = [...(event.clipboardData?.items ?? [])].find((entry) =>
        entry.type.startsWith("image/"),
      );
      const file = item?.getAsFile();
      if (file) {
        event.preventDefault();
        void loadFile(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  useEffect(() => {
    const onResize = () => {
      const canvas = canvasRef.current;
      const frame = previewRef.current;
      if (!canvas || !grid || !frame) return;
      const maxWidth = Math.max(280, frame.clientWidth - 32);
      const maxHeight = Math.max(280, frame.clientHeight - 32);
      const rawWidth = grid.columns * 0.6 * 13;
      const rawHeight = grid.rows * 13;
      const fit = Math.min(maxWidth / rawWidth, maxHeight / rawHeight, 1.8);
      renderToCanvas(canvas, grid, Math.max(6, 13 * fit), Math.min(window.devicePixelRatio || 1, 2));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [grid]);

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void loadFile(file);
  };

  const copyText = async () => {
    if (!grid) return;
    await navigator.clipboard.writeText(exportText(grid));
    setStatus(options.style === "ansi" ? "ANSI copiado" : "Texto copiado");
  };

  const saveText = () => {
    if (!grid) return;
    const ansi = options.style === "ansi";
    downloadText(
      exportText(grid),
      ansi ? "glyph.ans" : "glyph.txt",
      ansi ? "text/plain;charset=utf-8" : "text/plain;charset=utf-8",
    );
    setStatus(ansi ? "Arquivo .ans baixado" : "Arquivo .txt baixado");
  };

  const savePng = async () => {
    if (!grid) return;
    const blob = await exportPngBlob(grid, pngScale);
    downloadBlob(blob, `glyph-${options.style}-${pngScale}x.png`);
    setStatus(`PNG ${pngScale}× exportado`);
  };

  return (
    <div className="min-h-svh bg-[#070708] text-zinc-100">
      <header className="flex items-center justify-between border-b border-white/8 px-5 py-4 md:px-8">
        <div className="flex items-baseline gap-3">
          <p className="font-mono text-xl tracking-[0.28em] text-white">GLYPH</p>
          <p className="hidden text-sm text-zinc-500 sm:block">estúdio de arte tipográfica</p>
        </div>
        <p className="font-mono text-xs text-zinc-500">{status}</p>
      </header>

      <main className="grid min-h-[calc(100svh-65px)] lg:grid-cols-[340px_1fr]">
        <aside className="border-b border-white/8 bg-[#0c0c0e] p-5 lg:border-r lg:border-b-0">
          <section
            className={`rounded-2xl border border-dashed p-4 transition ${
              dragging ? "border-white bg-white/6" : "border-white/15 bg-white/2"
            }`}
            onDragOver={(event: DragEvent<HTMLDivElement>) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <p className="text-sm font-medium text-white">Enviar imagem</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Arraste e solte, escolha um arquivo ou cole com Ctrl+V.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="rounded-lg bg-white px-3 py-2 text-xs font-medium text-black"
                onClick={() => fileRef.current?.click()}
              >
                Escolher arquivo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void loadFile(file);
                  event.target.value = "";
                }}
              />
            </div>
            {error ? <p className="mt-2 text-xs text-rose-400">{error}</p> : null}
          </section>

          <section className="mt-5">
            <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">Exemplos</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  data-sample={sample.id}
                  onClick={() => void loadUrl(sample.url, sample.name)}
                  className={`overflow-hidden rounded-xl border ${
                    image?.name === sample.name ? "border-white" : "border-white/10"
                  }`}
                >
                  <img src={sample.url} alt={sample.name} className="h-16 w-full object-cover" />
                  <span className="block bg-black/60 py-1 text-[11px] text-zinc-300">{sample.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="mt-5">
            <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">Estilo</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  data-style={style.id}
                  onClick={() => patch({ style: style.id })}
                  className={`rounded-xl border px-2 py-2 text-left ${
                    options.style === style.id
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-white/3 text-zinc-300"
                  }`}
                >
                  <span className="block text-sm font-medium">{style.label}</span>
                  <span className="block text-[11px] opacity-70">{style.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="mt-5 space-y-4">
            <label className="block">
              <span className="flex justify-between text-xs text-zinc-400">
                Densidade <span className="font-mono text-zinc-200">{options.columns} colunas</span>
              </span>
              <input
                data-control="density"
                type="range"
                min={40}
                max={220}
                value={options.columns}
                onChange={(event) => patch({ columns: Number(event.target.value) })}
                className="mt-2 w-full accent-white"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-xs text-zinc-400">
                Contraste <span className="font-mono text-zinc-200">{options.contrast}</span>
              </span>
              <input
                type="range"
                min={-80}
                max={80}
                value={options.contrast}
                onChange={(event) => patch({ contrast: Number(event.target.value) })}
                className="mt-2 w-full accent-white"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-xs text-zinc-400">
                Brilho <span className="font-mono text-zinc-200">{options.brightness}</span>
              </span>
              <input
                type="range"
                min={-60}
                max={60}
                value={options.brightness}
                onChange={(event) => patch({ brightness: Number(event.target.value) })}
                className="mt-2 w-full accent-white"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm">
              Inverter
              <input
                data-control="invert"
                type="checkbox"
                checked={options.invert}
                onChange={(event) => patch({ invert: event.target.checked })}
              />
            </label>
          </section>

          {options.style === "ascii" ? (
            <section className="mt-5">
              <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">Rampa ASCII</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    ["standard", "Padrão"],
                    ["detailed", "Detalhada"],
                    ["minimal", "Mínima"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ asciiRamp: id })}
                    className={`rounded-lg border px-2 py-2 text-xs ${
                      options.asciiRamp === id ? "border-white bg-white text-black" : "border-white/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          {options.style === "ansi" ? (
            <section className="mt-5 space-y-3">
              <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">ANSI</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["16", "16 cores"],
                    ["256", "256 cores"],
                    ["truecolor", "Truecolor"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    data-ansi-mode={id}
                    onClick={() => patch({ ansiColorMode: id })}
                    className={`rounded-lg border px-2 py-2 text-xs ${
                      options.ansiColorMode === id ? "border-white bg-white text-black" : "border-white/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["halfblock", "Meios-blocos"],
                    ["shade", "Sombras"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => patch({ ansiCharset: id })}
                    className={`rounded-lg border px-2 py-2 text-xs ${
                      options.ansiCharset === id ? "border-white bg-white text-black" : "border-white/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-5 space-y-3">
            <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">Cores</p>
            <label className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2 text-sm">
              Cores originais
              <input
                data-control="original-colors"
                type="checkbox"
                checked={options.originalColors}
                onChange={(event) => patch({ originalColors: event.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              Caracteres
              <input
                data-control="foreground"
                type="color"
                value={options.foreground}
                onChange={(event) => patch({ foreground: event.target.value.toUpperCase() })}
                className="h-8 w-12 cursor-pointer rounded border border-white/10 bg-transparent"
              />
            </label>
            <div className="grid grid-cols-4 gap-2">
              {FG_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-preset={preset.id}
                  onClick={() => patch({ foreground: preset.value, originalColors: false })}
                  className="rounded-full border border-white/10 px-2 py-1 text-[11px] text-zinc-300"
                  style={{ boxShadow: `inset 0 0 0 1px ${preset.value}33` }}
                >
                  <span
                    className="mr-1 inline-block h-2 w-2 rounded-full"
                    style={{ background: preset.value }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between gap-3 text-sm">
              Fundo
              <input
                data-control="background"
                type="color"
                value={options.background}
                onChange={(event) => patch({ background: event.target.value.toUpperCase() })}
                className="h-8 w-12 cursor-pointer rounded border border-white/10 bg-transparent"
              />
            </label>
          </section>

          <section className="mt-5 space-y-2">
            <p className="text-xs tracking-[0.18em] text-zinc-500 uppercase">Exportar</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPngScale(2)}
                className={`rounded-lg border px-2 py-2 text-xs ${pngScale === 2 ? "border-white" : "border-white/10"}`}
              >
                PNG 2×
              </button>
              <button
                type="button"
                onClick={() => setPngScale(4)}
                className={`rounded-lg border px-2 py-2 text-xs ${pngScale === 4 ? "border-white" : "border-white/10"}`}
              >
                PNG 4×
              </button>
            </div>
            <button
              type="button"
              data-export="png"
              onClick={() => void savePng()}
              className="w-full rounded-lg bg-white px-3 py-2 text-sm font-medium text-black"
            >
              Baixar PNG em alta resolução
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-export="copy"
                onClick={() => void copyText().catch(() => setError("Não foi possível copiar."))}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs"
              >
                Copiar texto
              </button>
              <button
                type="button"
                data-export="text"
                onClick={saveText}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs"
              >
                {options.style === "ansi" ? "Baixar .ans" : "Baixar .txt"}
              </button>
            </div>
          </section>
        </aside>

        <section className="flex min-h-[70vh] flex-col">
          <div className="flex items-center justify-between border-b border-white/8 px-5 py-3 text-xs text-zinc-500">
            <p>
              {image ? image.name : "Nenhuma imagem"} · {options.style === "binary" ? "Binário" : options.style.toUpperCase()}
            </p>
            <p className="font-mono">
              {grid ? `${grid.columns} × ${grid.rows}` : "—"} {loading ? "· carregando" : ""}
            </p>
          </div>
          <div
            ref={previewRef}
            data-preview="studio"
            className="flex flex-1 items-center justify-center overflow-auto p-4"
            style={{ background: options.background }}
          >
            <canvas
              ref={canvasRef}
              data-canvas="preview"
              className="max-h-full max-w-full shadow-[0_0_80px_rgba(255,255,255,0.04)]"
            />
          </div>
        </section>
      </main>
    </div>
  );
}
