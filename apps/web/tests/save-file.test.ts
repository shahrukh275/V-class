// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { printPageNative, saveBlob } from '../src/save-file';

afterEach(() => {
  delete (window as unknown as { VClassHost?: unknown }).VClassHost;
});

describe('saving a file on the Android shell', () => {
  it('hands the bytes and mime type to VClassHost instead of a vanished download', async () => {
    const saveData = vi.fn();
    (window as unknown as { VClassHost: unknown }).VClassHost = { saveData };

    const target = await saveBlob(new Blob(['hello'], { type: 'text/plain' }), 'hello.txt');

    expect(target).toBe('native');
    expect(saveData).toHaveBeenCalledWith('hello.txt', 'text/plain', btoa('hello'));
  });

  it('prints through the shell when it has a print service', () => {
    const printPage = vi.fn();
    (window as unknown as { VClassHost: unknown }).VClassHost = { printPage };

    expect(printPageNative()).toBe(true);
    expect(printPage).toHaveBeenCalledOnce();
  });

  it('reports no native print path on a plain browser', () => {
    expect(printPageNative()).toBe(false);
  });
});
