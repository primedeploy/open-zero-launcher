import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkFirstLaunch,
  setFirstLaunchComplete,
  getSavedWidgetPages,
  getOtaRestartPending,
  markOtaRestartPending,
  clearOtaRestartPending,
  getPlayUpdatePromptedBootId,
  setPlayUpdatePromptedBootId,
  clearPlayUpdatePromptedBootId,
  getPlayUpdateCheckedBootId,
  setPlayUpdateCheckedBootId,
  LEGACY_WIDGETS_STORAGE_KEY,
  WIDGET_PAGES_STORAGE_KEY,
} from '../src/services/storageService';
import { HomeWidget } from '../src/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockAsyncStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe('storageService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkFirstLaunch', () => {
    it('should return true if no value is stored', async () => {
      mockAsyncStorage.getItem.mockResolvedValue(null);

      const result = await checkFirstLaunch();

      expect(result).toBe(true);
      expect(mockAsyncStorage.getItem).toHaveBeenCalledWith('@open_fast_launcher:first_launch_complete');
    });

    it('should return true if value is not "true"', async () => {
      mockAsyncStorage.getItem.mockResolvedValue('false');

      const result = await checkFirstLaunch();

      expect(result).toBe(true);
    });

    it('should return false if value is "true"', async () => {
      mockAsyncStorage.getItem.mockResolvedValue('true');

      const result = await checkFirstLaunch();

      expect(result).toBe(false);
    });

    it('should return true on error', async () => {
      mockAsyncStorage.getItem.mockRejectedValue(new Error('Storage error'));

      const result = await checkFirstLaunch();

      expect(result).toBe(true);
    });
  });

  describe('setFirstLaunchComplete', () => {
    it('should set the value to "true"', async () => {
      await setFirstLaunchComplete();

      expect(mockAsyncStorage.setItem).toHaveBeenCalledWith('@open_fast_launcher:first_launch_complete', 'true');
    });

    it('should not throw on error', async () => {
      mockAsyncStorage.setItem.mockRejectedValue(new Error('Storage error'));

      await expect(setFirstLaunchComplete()).resolves.not.toThrow();
    });
  });

  describe('getSavedWidgetPages', () => {
    const clock: HomeWidget = {
      appWidgetId: 7,
      provider: 'com.clock/.Widget',
      label: 'Clock',
      heightDp: 96,
    };
    const calendar: HomeWidget = {
      appWidgetId: 8,
      provider: 'com.calendar/.Widget',
      label: 'Calendar',
      heightDp: 192,
    };

    function rememberStorage() {
      const memory = new Map<string, string>();
      mockAsyncStorage.getItem.mockImplementation(async (key: string) => memory.get(key) ?? null);
      mockAsyncStorage.setItem.mockImplementation(async (key: string, value: string) => {
        memory.set(key, value);
      });
      mockAsyncStorage.removeItem.mockImplementation(async (key: string) => {
        memory.delete(key);
      });
      return memory;
    }

    it('starts with one empty page when nothing is saved', async () => {
      mockAsyncStorage.getItem.mockResolvedValue(null);

      const pages = await getSavedWidgetPages();

      expect(pages).toHaveLength(1);
      expect(pages[0].widgets).toEqual([]);
      expect(pages[0].id.length).toBeGreaterThan(0);
      expect(mockAsyncStorage.setItem).toHaveBeenCalledWith(
        WIDGET_PAGES_STORAGE_KEY,
        JSON.stringify(pages),
      );
      expect(mockAsyncStorage.removeItem).not.toHaveBeenCalled();
    });

    it('turns the legacy list into page 1 and stops using the old key', async () => {
      const memory = rememberStorage();
      memory.set(LEGACY_WIDGETS_STORAGE_KEY, JSON.stringify([clock, { label: 'broken' }, calendar]));

      const first = await getSavedWidgetPages();
      const second = await getSavedWidgetPages();

      expect(first).toHaveLength(1);
      expect(first[0].widgets).toEqual([clock, calendar]);
      expect(second).toEqual(first);
      expect(memory.has(LEGACY_WIDGETS_STORAGE_KEY)).toBe(false);
      expect(JSON.parse(memory.get(WIDGET_PAGES_STORAGE_KEY) ?? '[]')).toEqual(first);
    });

    it('keeps an already saved set of pages and does not merge the old key again', async () => {
      const saved = [{ id: 'page-a', widgets: [clock] }];
      mockAsyncStorage.getItem.mockImplementation(async (key: string) => {
        if (key === WIDGET_PAGES_STORAGE_KEY) return JSON.stringify(saved);
        if (key === LEGACY_WIDGETS_STORAGE_KEY) return JSON.stringify([calendar]);
        return null;
      });

      const pages = await getSavedWidgetPages();

      expect(pages).toEqual(saved);
      expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith(LEGACY_WIDGETS_STORAGE_KEY);
      expect(mockAsyncStorage.setItem).not.toHaveBeenCalled();
    });

    it('keeps the legacy key when the new key cannot be saved', async () => {
      mockAsyncStorage.getItem.mockImplementation(async (key: string) =>
        key === LEGACY_WIDGETS_STORAGE_KEY ? JSON.stringify([clock]) : null,
      );
      mockAsyncStorage.setItem.mockRejectedValue(new Error('full'));

      const pages = await getSavedWidgetPages();

      expect(pages[0].widgets).toEqual([clock]);
      expect(mockAsyncStorage.removeItem).not.toHaveBeenCalled();
    });
  });

  describe('update flags', () => {
    it('remembers an OTA restart until it is cleared', async () => {
      mockAsyncStorage.getItem.mockResolvedValueOnce(null).mockResolvedValueOnce('1');

      expect(await getOtaRestartPending()).toBe(false);
      await markOtaRestartPending();
      expect(mockAsyncStorage.setItem).toHaveBeenCalledWith(
        '@open_fast_launcher:ota_restart_pending',
        '1',
      );
      expect(await getOtaRestartPending()).toBe(true);

      await clearOtaRestartPending();
      expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith(
        '@open_fast_launcher:ota_restart_pending',
      );
    });

    it('stores the Play boot ids and ignores storage failures', async () => {
      mockAsyncStorage.getItem.mockImplementation(async (key: string) => {
        if (key === '@open_fast_launcher:play_update_prompted_boot') return '9';
        if (key === '@open_fast_launcher:play_update_checked_boot') return '4';
        return null;
      });

      expect(await getPlayUpdatePromptedBootId()).toBe('9');
      expect(await getPlayUpdateCheckedBootId()).toBe('4');

      await setPlayUpdatePromptedBootId('9');
      await setPlayUpdateCheckedBootId('4');
      expect(mockAsyncStorage.setItem).toHaveBeenCalledWith(
        '@open_fast_launcher:play_update_prompted_boot',
        '9',
      );
      expect(mockAsyncStorage.setItem).toHaveBeenCalledWith(
        '@open_fast_launcher:play_update_checked_boot',
        '4',
      );

      mockAsyncStorage.setItem.mockRejectedValue(new Error('full'));
      mockAsyncStorage.removeItem.mockRejectedValue(new Error('full'));
      await expect(setPlayUpdatePromptedBootId('9')).resolves.toBeUndefined();
      await expect(setPlayUpdateCheckedBootId('4')).resolves.toBeUndefined();
      await expect(clearPlayUpdatePromptedBootId()).resolves.toBeUndefined();
      await expect(markOtaRestartPending()).resolves.toBeUndefined();
      await expect(clearOtaRestartPending()).resolves.toBeUndefined();
    });
  });
});