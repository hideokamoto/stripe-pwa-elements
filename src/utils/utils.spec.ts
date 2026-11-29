import { checkPlatform } from './utils';

describe('utils', () => {
  describe('checkPlatform', () => {
    const originalNavigator = globalThis.navigator;

    afterEach(() => {
      vi.stubGlobal('navigator', originalNavigator);
    });

    it('returns ios for an iPhone user agent', () => {
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        platform: 'iPhone',
        maxTouchPoints: 5,
      });

      expect(checkPlatform()).toBe('ios');
    });

    it('returns ios for iPad on iOS 13+ desktop UA', () => {
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      });

      expect(checkPlatform()).toBe('ios');
    });

    it('returns android for an Android user agent', () => {
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      });

      expect(checkPlatform()).toBe('android');
    });

    it('returns undefined for a desktop user agent', () => {
      vi.stubGlobal('navigator', {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        platform: 'Win32',
        maxTouchPoints: 0,
      });

      expect(checkPlatform()).toBeUndefined();
    });
  });
});
