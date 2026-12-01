import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import { Linking, Platform } from "react-native";
import { getBootId, isPlayUpdateAvailable } from "../modules/play-update";
import { applyAvailableOtaUpdate } from "../src/services/otaUpdateService";
import {
  checkForUserUpdate,
  openPlayStoreListing,
  resolvePlayUpdatePrompt,
  shouldCheckPlayThisLaunch,
  shouldPromptPlayUpdate,
} from "../src/services/playUpdateService";

jest.mock("expo-application", () => ({
  __esModule: true,
  applicationId: "com.primedeploy.openzerolauncher",
}));

jest.mock("expo-updates", () => ({
  isEnabled: true,
  isEmergencyLaunch: false,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("../modules/play-update", () => ({
  getBootId: jest.fn(),
  isPlayUpdateAvailable: jest.fn(),
}));

const mockUpdates = Updates as jest.Mocked<
  Omit<typeof Updates, "isEnabled" | "isEmergencyLaunch">
> & {
  isEnabled: boolean;
  isEmergencyLaunch: boolean;
};
const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockBootId = getBootId as jest.MockedFunction<typeof getBootId>;
const mockPlayUpdate = isPlayUpdateAvailable as jest.MockedFunction<
  typeof isPlayUpdateAvailable
>;

const OTA_RESTART_KEY = "@open_fast_launcher:ota_restart_pending";
const PROMPTED_KEY = "@open_fast_launcher:play_update_prompted_boot";
const CHECKED_KEY = "@open_fast_launcher:play_update_checked_boot";

describe("startup updates", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = "android";
    mockUpdates.isEnabled = true;
    mockUpdates.isEmergencyLaunch = false;
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
    mockStorage.removeItem.mockResolvedValue(undefined);
  });

  describe("applyAvailableOtaUpdate", () => {
    it("downloads and reloads when an update exists", async () => {
      mockUpdates.checkForUpdateAsync.mockResolvedValue({
        isAvailable: true,
      } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
      mockUpdates.fetchUpdateAsync.mockResolvedValue({
        isNew: true,
      } as Awaited<ReturnType<typeof Updates.fetchUpdateAsync>>);
      mockUpdates.reloadAsync.mockResolvedValue(undefined);

      const restarted = await applyAvailableOtaUpdate(false);

      expect(restarted).toBe(true);
      expect(mockStorage.setItem).toHaveBeenCalledWith(OTA_RESTART_KEY, "1");
      expect(mockUpdates.reloadAsync).toHaveBeenCalled();
    });

    it("leaves the launcher running when there is no update", async () => {
      mockUpdates.checkForUpdateAsync.mockResolvedValue({
        isAvailable: false,
      } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);

      const restarted = await applyAvailableOtaUpdate(false);

      expect(restarted).toBe(false);
      expect(mockUpdates.fetchUpdateAsync).not.toHaveBeenCalled();
      expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
    });

    it("does not reload a bundle that is already running", async () => {
      mockUpdates.checkForUpdateAsync.mockResolvedValue({
        isAvailable: true,
      } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
      mockUpdates.fetchUpdateAsync.mockResolvedValue({
        isNew: false,
      } as Awaited<ReturnType<typeof Updates.fetchUpdateAsync>>);

      const restarted = await applyAvailableOtaUpdate(false);

      expect(restarted).toBe(false);
      expect(mockUpdates.reloadAsync).not.toHaveBeenCalled();
      expect(mockStorage.setItem).not.toHaveBeenCalledWith(OTA_RESTART_KEY, "1");
    });

    it("skips the check in development, when updates are disabled, and after an emergency launch", async () => {
      expect(await applyAvailableOtaUpdate(true)).toBe(false);

      mockUpdates.isEnabled = false;
      expect(await applyAvailableOtaUpdate(false)).toBe(false);

      mockUpdates.isEnabled = true;
      mockUpdates.isEmergencyLaunch = true;
      expect(await applyAvailableOtaUpdate(false)).toBe(false);
      expect(mockStorage.removeItem).toHaveBeenCalledWith(OTA_RESTART_KEY);
      expect(mockUpdates.checkForUpdateAsync).not.toHaveBeenCalled();
    });

    it("clears the restart flag when reload fails", async () => {
      mockUpdates.checkForUpdateAsync.mockResolvedValue({
        isAvailable: true,
      } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
      mockUpdates.fetchUpdateAsync.mockResolvedValue({
        isNew: true,
      } as Awaited<ReturnType<typeof Updates.fetchUpdateAsync>>);
      mockUpdates.reloadAsync.mockRejectedValue(new Error("reload failed"));

      const restarted = await applyAvailableOtaUpdate(false);

      expect(restarted).toBe(false);
      expect(mockStorage.removeItem).toHaveBeenCalledWith(OTA_RESTART_KEY);
    });
  });

  describe("shouldPromptPlayUpdate", () => {
    const base = {
      updateAvailable: true,
      bootId: "4",
      promptedBootId: null,
      restartedFromOta: false,
    };

    it("shows after the OTA restart when Play has a newer version", () => {
      expect(
        shouldPromptPlayUpdate({ ...base, restartedFromOta: true }),
      ).toBe(true);
    });

    it("shows again after the device boots", () => {
      expect(shouldPromptPlayUpdate({ ...base, promptedBootId: "3" })).toBe(true);
    });

    it("stays hidden for the rest of the same boot", () => {
      expect(shouldPromptPlayUpdate({ ...base, promptedBootId: "4" })).toBe(false);
      expect(
        shouldPromptPlayUpdate({
          ...base,
          promptedBootId: "4",
          restartedFromOta: true,
        }),
      ).toBe(false);
    });

    it("does nothing when Play has no newer version or this is a normal launch", () => {
      expect(
        shouldPromptPlayUpdate({
          ...base,
          updateAvailable: false,
          restartedFromOta: true,
        }),
      ).toBe(false);
      expect(shouldPromptPlayUpdate(base)).toBe(false);
    });
  });

  describe("shouldCheckPlayThisLaunch", () => {
    it("asks Play only once per boot", () => {
      expect(
        shouldCheckPlayThisLaunch({
          bootId: "4",
          promptedBootId: null,
          checkedBootId: "4",
          restartedFromOta: true,
        }),
      ).toBe(false);
      expect(
        shouldCheckPlayThisLaunch({
          bootId: "5",
          promptedBootId: null,
          checkedBootId: "4",
          restartedFromOta: true,
        }),
      ).toBe(true);
    });
  });

  describe("resolvePlayUpdatePrompt", () => {
    function storageValues(values: Record<string, string | null>) {
      mockStorage.getItem.mockImplementation(async (key) => values[key] ?? null);
    }

    it("records the boot and clears the OTA flag when Play has an update", async () => {
      storageValues({ [OTA_RESTART_KEY]: "1" });
      mockBootId.mockResolvedValue("8");
      mockPlayUpdate.mockResolvedValue(true);

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(true);
      expect(mockStorage.setItem).toHaveBeenCalledWith(PROMPTED_KEY, "8");
      expect(mockStorage.setItem).toHaveBeenCalledWith(CHECKED_KEY, "8");
      expect(mockStorage.removeItem).toHaveBeenCalledWith(OTA_RESTART_KEY);
    });

    it("stops asking once Play reports this install is current", async () => {
      storageValues({ [PROMPTED_KEY]: "7" });
      mockBootId.mockResolvedValue("8");
      mockPlayUpdate.mockResolvedValue(false);

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockStorage.removeItem).toHaveBeenCalledWith(PROMPTED_KEY);
      expect(mockStorage.setItem).not.toHaveBeenCalledWith(PROMPTED_KEY, "8");
    });

    it("does nothing on a normal launch", async () => {
      storageValues({});
      mockBootId.mockResolvedValue("8");

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockPlayUpdate).not.toHaveBeenCalled();
    });

    it("keeps the OTA flag when the Play check fails so the next boot can retry", async () => {
      storageValues({ [OTA_RESTART_KEY]: "1" });
      mockBootId.mockResolvedValue("8");
      mockPlayUpdate.mockRejectedValue(new Error("play unavailable"));

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockStorage.setItem).toHaveBeenCalledWith(CHECKED_KEY, "8");
      expect(mockStorage.removeItem).not.toHaveBeenCalledWith(OTA_RESTART_KEY);
      expect(mockStorage.setItem).not.toHaveBeenCalledWith(PROMPTED_KEY, "8");
    });

    it("does nothing off Android", async () => {
      Platform.OS = "ios";
      storageValues({ [OTA_RESTART_KEY]: "1" });

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockBootId).not.toHaveBeenCalled();
      expect(mockStorage.removeItem).not.toHaveBeenCalled();
    });

    it("drops the OTA flag when this launch has no boot id", async () => {
      storageValues({ [OTA_RESTART_KEY]: "1" });
      mockBootId.mockResolvedValue(null);

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockStorage.removeItem).toHaveBeenCalledWith(OTA_RESTART_KEY);
      expect(mockPlayUpdate).not.toHaveBeenCalled();
    });

    it("clears the OTA flag without asking Play again on the same boot", async () => {
      storageValues({ [OTA_RESTART_KEY]: "1", [PROMPTED_KEY]: "8" });
      mockBootId.mockResolvedValue("8");

      await expect(resolvePlayUpdatePrompt()).resolves.toBe(false);
      expect(mockPlayUpdate).not.toHaveBeenCalled();
      expect(mockStorage.removeItem).toHaveBeenCalledWith(OTA_RESTART_KEY);
    });
  });

  describe("openPlayStoreListing", () => {
    const packageId = "com.primedeploy.openzerolauncher";
    const application = Application as { applicationId: string | null };

    afterEach(() => {
      application.applicationId = packageId;
    });

    it("opens the store listing for this app and falls back to the web page", async () => {
      const openURL = jest
        .spyOn(Linking, "openURL")
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error("no market"))
        .mockResolvedValueOnce(undefined);

      application.applicationId = "com.example.other";
      await openPlayStoreListing();
      expect(openURL).toHaveBeenCalledTimes(1);
      expect(openURL).toHaveBeenCalledWith(
        "market://details?id=com.example.other",
      );

      application.applicationId = null;
      await openPlayStoreListing();
      expect(openURL).toHaveBeenNthCalledWith(
        2,
        `market://details?id=${packageId}`,
      );
      expect(openURL).toHaveBeenNthCalledWith(
        3,
        `https://play.google.com/store/apps/details?id=${packageId}`,
      );
    });
  });
});

describe("checkForUserUpdate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdates.isEnabled = true;
    mockUpdates.isEmergencyLaunch = false;
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
    mockStorage.removeItem.mockResolvedValue(undefined);
  });

  it("downloads the OTA update and does not ask Play", async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: true,
    } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
    mockUpdates.fetchUpdateAsync.mockResolvedValue({
      isNew: true,
    } as Awaited<ReturnType<typeof Updates.fetchUpdateAsync>>);
    mockUpdates.reloadAsync.mockResolvedValue(undefined);

    await expect(checkForUserUpdate(false)).resolves.toBe("ota");
    expect(mockUpdates.reloadAsync).toHaveBeenCalled();
    expect(mockPlayUpdate).not.toHaveBeenCalled();
  });

  it("offers the Play Store when there is no OTA update", async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: false,
    } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
    mockPlayUpdate.mockResolvedValue(true);

    await expect(checkForUserUpdate(false)).resolves.toBe("play");
  });

  it("reports the installed version as current when nothing is newer", async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: false,
    } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
    mockPlayUpdate.mockResolvedValue(false);

    await expect(checkForUserUpdate(false)).resolves.toBe("current");
  });

  it("reports a failed check when Play cannot be reached", async () => {
    mockUpdates.checkForUpdateAsync.mockResolvedValue({
      isAvailable: false,
    } as Awaited<ReturnType<typeof Updates.checkForUpdateAsync>>);
    mockPlayUpdate.mockRejectedValue(new Error("play unavailable"));

    await expect(checkForUserUpdate(false)).resolves.toBe("failed");
  });
});
