import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadHeroModel(file: string) {
  const url = new URL(`${import.meta.env.BASE_URL}assets/models/${file}`, document.baseURI);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return new GLTFLoader().parseAsync(await response.arrayBuffer(), new URL('.', url).href);
}
