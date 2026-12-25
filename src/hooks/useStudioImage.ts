import { useCallback, useEffect, useState } from "react";
import type { RasterImage } from "../engine/types";

export interface StudioImage {
  name: string;
  url: string;
  raster: RasterImage;
}

function rasterFromImage(image: HTMLImageElement): RasterImage {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Não foi possível ler a imagem.");
  }
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: pixels.width, height: pixels.height, data: pixels.data };
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Falha ao carregar a imagem."));
    image.src = url;
  });
}

export async function rasterFromUrl(url: string): Promise<RasterImage> {
  const image = await loadHtmlImage(url);
  return rasterFromImage(image);
}

export async function rasterFromFile(file: File): Promise<StudioImage> {
  const url = URL.createObjectURL(file);
  try {
    const raster = await rasterFromUrl(url);
    return { name: file.name, url, raster };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export function useStudioImage(initialUrl: string, initialName: string) {
  const [image, setImage] = useState<StudioImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const replaceImage = useCallback((next: StudioImage) => {
    setImage((prev) => {
      if (prev?.url.startsWith("blob:")) URL.revokeObjectURL(prev.url);
      return next;
    });
    setError(null);
  }, []);

  const loadUrl = useCallback(
    async (url: string, name: string) => {
      setLoading(true);
      try {
        const raster = await rasterFromUrl(url);
        replaceImage({ name, url, raster });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao abrir a imagem.");
      } finally {
        setLoading(false);
      }
    },
    [replaceImage],
  );

  const loadFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError("Envie um arquivo de imagem.");
        return;
      }
      setLoading(true);
      try {
        const next = await rasterFromFile(file);
        replaceImage(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao abrir a imagem.");
      } finally {
        setLoading(false);
      }
    },
    [replaceImage],
  );

  useEffect(() => {
    void loadUrl(initialUrl, initialName);
  }, [initialName, initialUrl, loadUrl]);

  return { image, error, loading, loadUrl, loadFile, setError };
}
