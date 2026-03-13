import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./extension-relay.js", () => ({
  getChromeExtensionRelayAuthHeaders: () => ({}),
}));

const { chromium } = await import("playwright-core");
const chromeModule = await import("./chrome.js");
const { closePlaywrightBrowserConnection, getPageForTargetId } = await import("./pw-session.js");

const connectOverCdpSpy = vi.spyOn(chromium, "connectOverCDP");
const getChromeWebSocketUrlSpy = vi.spyOn(chromeModule, "getChromeWebSocketUrl");

afterEach(async () => {
  connectOverCdpSpy.mockClear();
  getChromeWebSocketUrlSpy.mockClear();
  await closePlaywrightBrowserConnection().catch(() => {});
});

describe("pw-session getPageForTargetId", () => {
  it("retries when the browser disconnects before the initial relay setup finishes", async () => {
    const pageOn = vi.fn();
    const contextOn = vi.fn();
    const firstBrowserOn = vi.fn();
    const firstBrowserOff = vi.fn();
    const secondBrowserOn = vi.fn();
    const secondBrowserOff = vi.fn();
    const firstBrowserClose = vi.fn(async () => {});
    const secondBrowserClose = vi.fn(async () => {});
    const deferredVersion = Promise.withResolvers<Response>();

    const firstContext = {
      pages: () => [],
      on: contextOn,
      newCDPSession: vi.fn(async () => {
        throw new Error("Not allowed");
      }),
    } as unknown as import("playwright-core").BrowserContext;
    const firstPageEmulateMedia = vi.fn(async () => {});
    const firstPage = {
      on: pageOn,
      context: () => firstContext,
      url: () => "https://alpha.example",
      emulateMedia: firstPageEmulateMedia,
    } as unknown as import("playwright-core").Page;
    (firstContext as unknown as { pages: () => unknown[] }).pages = () => [firstPage];

    const secondContext = {
      pages: () => [],
      on: contextOn,
      newCDPSession: vi.fn(async () => {
        throw new Error("Not allowed");
      }),
    } as unknown as import("playwright-core").BrowserContext;
    const secondPageEmulateMedia = vi.fn(async () => {});
    const secondPage = {
      on: pageOn,
      context: () => secondContext,
      url: () => "https://beta.example",
      emulateMedia: secondPageEmulateMedia,
    } as unknown as import("playwright-core").Page;
    (secondContext as unknown as { pages: () => unknown[] }).pages = () => [secondPage];

    let firstDisconnectedHandler: (() => void) | undefined;
    const firstBrowser = {
      contexts: () => [firstContext],
      on: firstBrowserOn.mockImplementation((event: string, handler: () => void) => {
        if (event === "disconnected") {
          firstDisconnectedHandler = handler;
        }
      }),
      off: firstBrowserOff,
      close: firstBrowserClose,
    } as unknown as import("playwright-core").Browser;
    const secondBrowser = {
      contexts: () => [secondContext],
      on: secondBrowserOn,
      off: secondBrowserOff,
      close: secondBrowserClose,
    } as unknown as import("playwright-core").Browser;

    connectOverCdpSpy.mockResolvedValueOnce(firstBrowser).mockResolvedValueOnce(secondBrowser);
    getChromeWebSocketUrlSpy.mockResolvedValue(null);

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy
      .mockReturnValueOnce(deferredVersion.promise)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ Browser: "OpenClaw/extension-relay" }),
      } as Response);

    const pending = getPageForTargetId({
      cdpUrl: "http://127.0.0.1:19994",
    });

    await vi.waitFor(() => {
      expect(firstBrowserOn).toHaveBeenCalledWith("disconnected", expect.any(Function));
    });
    firstDisconnectedHandler?.();
    deferredVersion.resolve({
      ok: true,
      json: async () => ({ Browser: "OpenClaw/extension-relay" }),
    } as Response);

    try {
      const resolved = await pending;
      expect(resolved).toBe(secondPage);
      expect(connectOverCdpSpy).toHaveBeenCalledTimes(2);
      expect(firstBrowserOff).toHaveBeenCalledWith("disconnected", expect.any(Function));
      expect(secondPageEmulateMedia).toHaveBeenCalledWith({ colorScheme: null });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("falls back to the only page when CDP session attachment is blocked (extension relays)", async () => {
    connectOverCdpSpy.mockClear();
    getChromeWebSocketUrlSpy.mockClear();

    const pageOn = vi.fn();
    const contextOn = vi.fn();
    const browserOn = vi.fn();
    const browserClose = vi.fn(async () => {});

    const context = {
      pages: () => [],
      on: contextOn,
      newCDPSession: vi.fn(async () => {
        throw new Error("Not allowed");
      }),
    } as unknown as import("playwright-core").BrowserContext;

    const page = {
      on: pageOn,
      context: () => context,
    } as unknown as import("playwright-core").Page;

    // Fill pages() after page exists.
    (context as unknown as { pages: () => unknown[] }).pages = () => [page];

    const browser = {
      contexts: () => [context],
      on: browserOn,
      close: browserClose,
    } as unknown as import("playwright-core").Browser;

    connectOverCdpSpy.mockResolvedValue(browser);
    getChromeWebSocketUrlSpy.mockResolvedValue(null);

    const resolved = await getPageForTargetId({
      cdpUrl: "http://127.0.0.1:18792",
      targetId: "NOT_A_TAB",
    });
    expect(resolved).toBe(page);

    await closePlaywrightBrowserConnection();
    expect(browserClose).toHaveBeenCalled();
  });

  it("uses the shared HTTP-base normalization when falling back to /json/list for direct WebSocket CDP URLs", async () => {
    const pageOn = vi.fn();
    const contextOn = vi.fn();
    const browserOn = vi.fn();
    const browserClose = vi.fn(async () => {});

    const context = {
      pages: () => [],
      on: contextOn,
      newCDPSession: vi.fn(async () => {
        throw new Error("Not allowed");
      }),
    } as unknown as import("playwright-core").BrowserContext;

    const pageAEmulateMedia = vi.fn(async () => {});
    const pageBEmulateMedia = vi.fn(async () => {});
    const pageA = {
      on: pageOn,
      context: () => context,
      url: () => "https://alpha.example",
      emulateMedia: pageAEmulateMedia,
    } as unknown as import("playwright-core").Page;
    const pageB = {
      on: pageOn,
      context: () => context,
      url: () => "https://beta.example",
      emulateMedia: pageBEmulateMedia,
    } as unknown as import("playwright-core").Page;

    (context as unknown as { pages: () => unknown[] }).pages = () => [pageA, pageB];

    const browser = {
      contexts: () => [context],
      on: browserOn,
      close: browserClose,
    } as unknown as import("playwright-core").Browser;

    connectOverCdpSpy.mockResolvedValue(browser);
    getChromeWebSocketUrlSpy.mockResolvedValue(null);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [
        { id: "TARGET_A", url: "https://alpha.example" },
        { id: "TARGET_B", url: "https://beta.example" },
      ],
    } as Response);

    try {
      const resolved = await getPageForTargetId({
        cdpUrl: "ws://127.0.0.1:18792/devtools/browser/SESSION?token=abc",
        targetId: "TARGET_B",
      });
      expect(resolved).toBe(pageB);
      expect(fetchSpy).toHaveBeenCalledWith(
        "http://127.0.0.1:18792/json/list?token=abc",
        expect.any(Object),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("resolves extension-relay pages from /json/list without probing page CDP sessions first", async () => {
    const pageOn = vi.fn();
    const contextOn = vi.fn();
    const browserOn = vi.fn();
    const browserClose = vi.fn(async () => {});
    const newCDPSession = vi.fn(async () => {
      throw new Error("Target.attachToBrowserTarget: Not allowed");
    });

    const context = {
      pages: () => [],
      on: contextOn,
      newCDPSession,
    } as unknown as import("playwright-core").BrowserContext;

    const pageAEmulateMedia = vi.fn(async () => {});
    const pageBEmulateMedia = vi.fn(async () => {});
    const pageA = {
      on: pageOn,
      context: () => context,
      url: () => "https://alpha.example",
      emulateMedia: pageAEmulateMedia,
    } as unknown as import("playwright-core").Page;
    const pageB = {
      on: pageOn,
      context: () => context,
      url: () => "https://beta.example",
      emulateMedia: pageBEmulateMedia,
    } as unknown as import("playwright-core").Page;

    (context as unknown as { pages: () => unknown[] }).pages = () => [pageA, pageB];

    const browser = {
      contexts: () => [context],
      on: browserOn,
      close: browserClose,
    } as unknown as import("playwright-core").Browser;

    connectOverCdpSpy.mockResolvedValue(browser);
    getChromeWebSocketUrlSpy.mockResolvedValue(null);

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ Browser: "OpenClaw/extension-relay" }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: "TARGET_A", url: "https://alpha.example" },
          { id: "TARGET_B", url: "https://beta.example" },
        ],
      } as Response);

    try {
      const resolved = await getPageForTargetId({
        cdpUrl: "http://127.0.0.1:19993",
        targetId: "TARGET_B",
      });
      expect(resolved).toBe(pageB);
      expect(newCDPSession).not.toHaveBeenCalled();
      expect(pageAEmulateMedia).toHaveBeenCalledWith({ colorScheme: null });
      expect(pageBEmulateMedia).toHaveBeenCalledWith({ colorScheme: null });
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
