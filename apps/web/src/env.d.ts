/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string;
  readonly VITE_BRAND_TAGLINE?: string;
  readonly VITE_BRAND_DESCRIPTION?: string;
  readonly VITE_BRAND_EMAIL?: string;
  readonly VITE_BRAND_GITHUB?: string;
  readonly VITE_APP_STORAGE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
