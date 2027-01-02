import { describe, expect, it } from 'vitest';
import { barcodeSupport, parseShareTarget } from '../src/engine/scan';

const SHARE = 'a1b2c3d4e5f60718';
const TOKEN = 'eyJ2IjoxLCJpZCI6ImFiYyIsIm1vZGUiOiJwdWJsaWMifQ';

describe('a scanned code or a pasted link becomes a validated class link', () => {
  it('reads the link the server puts in the QR', () => {
    const target = parseShareTarget(`https://class.example.edu?view=student&room=7&relay=https://class.example.edu#s=${SHARE}`);
    expect(target).toMatchObject({ origin: 'https://class.example.edu', room: '7', share: SHARE });
    expect(target?.url).toBe(
      `https://class.example.edu?view=student&room=7&relay=https%3A%2F%2Fclass.example.edu#s=${SHARE}`,
    );
  });

  it('keeps a self-contained share token, not only a 16-hex server id', () => {
    const target = parseShareTarget(`http://192.168.0.12:12000?view=student&room=lesson#s=${TOKEN}`);
    expect(target?.share).toBe(TOKEN);
    expect(target?.url).toContain(`#s=${TOKEN}`);
  });

  it('fills in the page origin for a partial link a student pasted', () => {
    const target = parseShareTarget(`?view=student&room=l9#s=${SHARE}`, 'https://vclass.local');
    expect(target).toMatchObject({ origin: 'https://vclass.local', room: 'l9' });
  });

  it('takes a bare link with whitespace around it, as a scanner usually returns', () => {
    expect(parseShareTarget(`  http://10.0.0.5:12000/?view=student&room=a#s=${SHARE}\n`)?.room).toBe('a');
  });

  it('prefers the relay the link names, so the classroom server is reachable on the LAN', () => {
    const target = parseShareTarget(`https://vclass.local/?view=student&room=a&relay=http://192.168.0.12:12000#s=${SHARE}`);
    expect(target?.origin).toBe('http://192.168.0.12:12000');
    expect(target?.url.startsWith('http://192.168.0.12:12000')).toBe(true);
  });

  it('never runs what the code says', () => {
    expect(parseShareTarget('javascript:alert(1)')).toBeNull();
    expect(parseShareTarget('javascript:location=1#s=' + SHARE)).toBeNull();
    expect(parseShareTarget('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(parseShareTarget('file:///etc/passwd#s=' + SHARE)).toBeNull();
  });

  it('refuses a code that is not a class link', () => {
    expect(parseShareTarget('')).toBeNull();
    expect(parseShareTarget('https://example.com/hello')).toBeNull();
    expect(parseShareTarget('https://example.com/?view=student#s=' + SHARE)).toBeNull();
    expect(parseShareTarget(`https://example.com/?room=../etc#s=${SHARE}`)).toBeNull();
    expect(parseShareTarget('https://example.com/?room=a#s=short')).toBeNull();
    expect(parseShareTarget('https://example.com/?room=a#s=' + 'z'.repeat(5000))).toBeNull();
  });

  it('ignores a relay that is not http(s)', () => {
    const target = parseShareTarget(`https://class.example.edu/?room=a&relay=javascript:alert(1)#s=${SHARE}`);
    expect(target?.origin).toBe('https://class.example.edu');
    expect(target?.url.startsWith('https://class.example.edu')).toBe(true);
  });
});

describe('the scanner is offered only where the browser has one', () => {
  it('detects the barcode API', () => {
    expect(barcodeSupport({ BarcodeDetector: function BarcodeDetector() {} })).toBe(true);
    expect(barcodeSupport({})).toBe(false);
    expect(barcodeSupport({ BarcodeDetector: 'not a constructor' })).toBe(false);
  });
});

describe('a printed card carries the code, and only a real one', () => {
  it('keeps a well-formed code in the rebuilt link', () => {
    const target = parseShareTarget(
      `https://class.example.edu?view=student&room=7&code=AB2CD3&relay=https://class.example.edu#s=${SHARE}`,
    );
    expect(target?.code).toBe('AB2CD3');
    // the code rides in the query, before the fragment, and survives the rebuild
    expect(target?.url).toContain('code=AB2CD3');
    expect(target?.url.endsWith(`#s=${SHARE}`)).toBe(true);
  });

  it('drops a code that is not six characters of the roll alphabet', () => {
    for (const bad of ['ABC', 'ABCDEFG', 'ABCDE1', 'ABCDEI', 'ABCDEL', 'ABCDEO', 'ABCDE0']) {
      const target = parseShareTarget(
        `https://class.example.edu?view=student&room=7&code=${bad}&relay=https://class.example.edu#s=${SHARE}`,
      );
      expect(target).not.toBeNull();
      expect(target?.code).toBeUndefined();
      expect(target?.url).not.toContain('code=');
    }
  });

  it('normalises the case of a code off a card', () => {
    const target = parseShareTarget(
      `https://class.example.edu?view=student&room=7&code=ab2cd3&relay=https://class.example.edu#s=${SHARE}`,
    );
    expect(target?.code).toBe('AB2CD3');
  });
});
