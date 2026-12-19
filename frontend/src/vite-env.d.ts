/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Base URL of the NestJS API, e.g. https://inventory-api.onrender.com
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
