import { vi } from "vitest";
import type { Mock } from "vitest";

type MatrixBotSdkMockParams = {
  matrixClient?: unknown;
  simpleFsStorageProvider?: unknown;
  rustSdkCryptoStorageProvider?: unknown;
  includeVerboseLogService?: boolean;
};

type ConsoleLoggerMock = {
  trace: Mock;
  debug: Mock;
  info: Mock;
  warn: Mock;
  error: Mock;
};

export function createMatrixBotSdkMock(params: MatrixBotSdkMockParams = {}): {
  ConsoleLogger: new () => ConsoleLoggerMock;
  MatrixClient: unknown;
  LogService: { setLogger: Mock; warn?: Mock; info?: Mock; debug?: Mock };
  SimpleFsStorageProvider: unknown;
  RustSdkCryptoStorageProvider: unknown;
} {
  return {
    ConsoleLogger: class {
      trace: Mock = vi.fn();
      debug: Mock = vi.fn();
      info: Mock = vi.fn();
      warn: Mock = vi.fn();
      error: Mock = vi.fn();
    },
    MatrixClient: params.matrixClient ?? class {},
    LogService: {
      setLogger: vi.fn() as Mock,
      ...(params.includeVerboseLogService
        ? {
            warn: vi.fn() as Mock,
            info: vi.fn() as Mock,
            debug: vi.fn() as Mock,
          }
        : {}),
    },
    SimpleFsStorageProvider: params.simpleFsStorageProvider ?? class {},
    RustSdkCryptoStorageProvider: params.rustSdkCryptoStorageProvider ?? class {},
  };
}
