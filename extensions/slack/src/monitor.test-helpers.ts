import { vi } from "vitest";
import type { Mock } from "vitest";
import type { MonitorSlackOpts, SlackBoltConstructors } from "./monitor/types.js";

type SlackHandler = (args: unknown) => Promise<void>;
type SlackProviderMonitor = (params: MonitorSlackOpts) => Promise<unknown>;

type SlackTestState = {
  config: Record<string, unknown>;
  sendMock: Mock<(...args: unknown[]) => Promise<unknown>>;
  replyMock: Mock<(...args: unknown[]) => unknown>;
  updateLastRouteMock: Mock<(...args: unknown[]) => unknown>;
  reactMock: Mock<(...args: unknown[]) => unknown>;
  readAllowFromStoreMock: Mock<(...args: unknown[]) => Promise<unknown>>;
  upsertPairingRequestMock: Mock<(...args: unknown[]) => Promise<unknown>>;
};

const slackTestState: SlackTestState = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  sendMock: vi.fn(),
  replyMock: vi.fn(),
  updateLastRouteMock: vi.fn(),
  reactMock: vi.fn(),
  readAllowFromStoreMock: vi.fn(),
  upsertPairingRequestMock: vi.fn(),
}));

export const getSlackTestState = (): SlackTestState => slackTestState;

type SlackClient = {
  auth: { test: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>> };
  conversations: {
    info: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
    replies: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
    history: Mock<(...args: unknown[]) => Promise<Record<string, unknown>>>;
  };
  users: {
    info: Mock<(...args: unknown[]) => Promise<{ user: { profile: { display_name: string } } }>>;
  };
  assistant: {
    threads: {
      setStatus: Mock<(...args: unknown[]) => Promise<{ ok: boolean }>>;
    };
  };
  reactions: {
    add: (...args: unknown[]) => unknown;
  };
};

const slackHandlers = new Map<string, SlackHandler>();
const slackClient: SlackClient = {
  auth: { test: vi.fn().mockResolvedValue({ user_id: "bot-user" }) },
  conversations: {
    info: vi.fn().mockResolvedValue({
      channel: { name: "dm", is_im: true },
    }),
    replies: vi.fn().mockResolvedValue({ messages: [] }),
    history: vi.fn().mockResolvedValue({ messages: [] }),
  },
  users: {
    info: vi.fn().mockResolvedValue({
      user: { profile: { display_name: "Ada" } },
    }),
  },
  assistant: {
    threads: {
      setStatus: vi.fn().mockResolvedValue({ ok: true }),
    },
  },
  reactions: {
    add: (...args: unknown[]) => slackTestState.reactMock(...args),
  },
};

(globalThis as { __slackHandlers?: typeof slackHandlers }).__slackHandlers = slackHandlers;
(globalThis as { __slackClient?: SlackClient }).__slackClient = slackClient;

class SlackTestApp {
  client = slackClient;

  // Match the Slack Bolt constructor shape used by monitor/provider.
  constructor(_options?: unknown) {}

  event(name: string, handler: SlackHandler) {
    slackHandlers.set(name, handler);
  }

  command() {
    /* no-op */
  }

  start = vi.fn().mockResolvedValue(undefined);
  stop = vi.fn().mockResolvedValue(undefined);
}

class SlackTestHTTPReceiver {
  requestListener = vi.fn();

  constructor(_options?: unknown) {}
}

const slackBoltTestConstructors: SlackBoltConstructors = {
  App: SlackTestApp as unknown as typeof import("@slack/bolt").App,
  HTTPReceiver: SlackTestHTTPReceiver as unknown as typeof import("@slack/bolt").HTTPReceiver,
};

export const getSlackHandlers = () =>
  (
    globalThis as {
      __slackHandlers?: Map<string, SlackHandler>;
    }
  ).__slackHandlers;

export const getSlackClient = () => (globalThis as { __slackClient?: SlackClient }).__slackClient;

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

export async function waitForSlackEvent(name: string) {
  for (let i = 0; i < 10; i += 1) {
    if (getSlackHandlers()?.has(name)) {
      return;
    }
    await flush();
  }
}

export function startSlackMonitor(
  monitorSlackProvider: SlackProviderMonitor,
  opts?: { botToken?: string; appToken?: string },
) {
  const controller = new AbortController();
  const run = monitorSlackProvider({
    botToken: opts?.botToken ?? "bot-token",
    appToken: opts?.appToken ?? "app-token",
    abortSignal: controller.signal,
    boltConstructors: slackBoltTestConstructors,
  });
  return { controller, run };
}

export async function getSlackHandlerOrThrow(name: string) {
  await waitForSlackEvent(name);
  const handler = getSlackHandlers()?.get(name);
  if (!handler) {
    throw new Error(`Slack ${name} handler not registered`);
  }
  return handler;
}

export async function stopSlackMonitor(params: {
  controller: AbortController;
  run: Promise<unknown>;
}) {
  await flush();
  params.controller.abort();
  await params.run;
}

export async function runSlackEventOnce(
  monitorSlackProvider: SlackProviderMonitor,
  name: string,
  args: unknown,
  opts?: { botToken?: string; appToken?: string },
) {
  const { controller, run } = startSlackMonitor(monitorSlackProvider, opts);
  const handler = await getSlackHandlerOrThrow(name);
  await handler(args);
  await stopSlackMonitor({ controller, run });
}

export async function runSlackMessageOnce(
  monitorSlackProvider: SlackProviderMonitor,
  args: unknown,
  opts?: { botToken?: string; appToken?: string },
) {
  await runSlackEventOnce(monitorSlackProvider, "message", args, opts);
}

export const defaultSlackTestConfig = () => ({
  messages: {
    responsePrefix: "PFX",
    ackReaction: "👀",
    ackReactionScope: "group-mentions",
  },
  channels: {
    slack: {
      dm: { enabled: true, policy: "open", allowFrom: ["*"] },
      groupPolicy: "open",
    },
  },
});

export function resetSlackTestState(config: Record<string, unknown> = defaultSlackTestConfig()) {
  slackTestState.config = config;
  slackTestState.sendMock.mockReset().mockResolvedValue(undefined);
  slackTestState.replyMock.mockReset();
  slackTestState.updateLastRouteMock.mockReset();
  slackTestState.reactMock.mockReset();
  slackTestState.readAllowFromStoreMock.mockReset().mockResolvedValue([]);
  slackTestState.upsertPairingRequestMock.mockReset().mockResolvedValue({
    code: "PAIRCODE",
    created: true,
  });
  const handlers = getSlackHandlers();
  handlers?.clear();

  const client = getSlackClient();
  client?.auth.test.mockReset().mockResolvedValue({ user_id: "bot-user" });
  client?.conversations.info.mockReset().mockResolvedValue({
    channel: { name: "dm", is_im: true },
  });
  client?.conversations.replies.mockReset().mockResolvedValue({ messages: [] });
  client?.conversations.history.mockReset().mockResolvedValue({ messages: [] });
  client?.users.info.mockReset().mockResolvedValue({
    user: { profile: { display_name: "Ada" } },
  });
  client?.assistant.threads.setStatus.mockReset().mockResolvedValue({ ok: true });
}

let slackMonitorTestMocksInstalled = false;

export function installSlackMonitorTestMocks() {
  if (slackMonitorTestMocksInstalled) {
    return;
  }
  slackMonitorTestMocksInstalled = true;

  // Ensure monitor/provider and its transitive modules are loaded after mocks are installed.
  vi.resetModules();

  vi.doMock("../../../src/config/config.js", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../../src/config/config.js")>();
    return {
      ...actual,
      loadConfig: () => slackTestState.config,
    };
  });

  vi.doMock("../../../src/auto-reply/reply.js", () => ({
    getReplyFromConfig: (...args: unknown[]) => slackTestState.replyMock(...args),
  }));

  vi.doMock("./resolve-channels.js", () => ({
    resolveSlackChannelAllowlist: async ({ entries }: { entries: string[] }) =>
      entries.map((input) => ({ input, resolved: false })),
  }));

  vi.doMock("./resolve-users.js", () => ({
    resolveSlackUserAllowlist: async ({ entries }: { entries: string[] }) =>
      entries.map((input) => ({ input, resolved: false })),
  }));

  vi.doMock("./send.js", () => ({
    sendMessageSlack: (...args: unknown[]) => slackTestState.sendMock(...args),
  }));

  vi.doMock("../../../src/pairing/pairing-store.js", () => ({
    readChannelAllowFromStore: (...args: unknown[]) =>
      slackTestState.readAllowFromStoreMock(...args),
    upsertChannelPairingRequest: (...args: unknown[]) =>
      slackTestState.upsertPairingRequestMock(...args),
  }));

  vi.doMock("../../../src/config/sessions.js", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../../src/config/sessions.js")>();
    return {
      ...actual,
      resolveStorePath: vi.fn(() => "/tmp/openclaw-sessions.json"),
      updateLastRoute: (...args: unknown[]) => slackTestState.updateLastRouteMock(...args),
      resolveSessionKey: vi.fn(),
      readSessionUpdatedAt: vi.fn(() => undefined),
      recordSessionMetaFromInbound: vi.fn().mockResolvedValue(undefined),
    };
  });
}
