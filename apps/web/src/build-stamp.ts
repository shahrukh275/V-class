/** The build the page is running, stamped by `vite.config.ts` at build time. */
declare const __VCLASS_VERSION__: string | undefined;
declare const __VCLASS_BUILD__: string | undefined;

export const buildStamp = (): string =>
  `${typeof __VCLASS_VERSION__ === 'string' ? __VCLASS_VERSION__ : 'dev'} · ${
    typeof __VCLASS_BUILD__ === 'string' ? __VCLASS_BUILD__ : 'dev'
  }`;
