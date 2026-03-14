import { describe, expect, it } from "vitest";
import {
      validateConfigObjectTolerantWithPlugins,
        validateConfigObjectWithPlugins,
} from "./validation.js";

/**
 *  * Tests for tolerant config validation mode (Issue #40317).
 *  *
 *  * The gateway must remain resilient when a config file contains keys that are
 *  * unknown to the current schema version - e.g., keys written by a newer or
 *  * older version of OpenClaw. In strict mode (CLI operations, config writes)
 *  * these keys are rejected. In tolerant mode (gateway startup) they are
 *  * downgraded to non-fatal warnings so the gateway can start up.
 *  */
describe("config tolerant validation mode", () => {
      const BASE_VALID_CONFIG = {};

        describe("validates correctly in strict mode (existing behavior unchanged)", () => {
                it("succeeds on a minimal valid config", () => {
                          const result = validateConfigObjectWithPlugins(BASE_VALID_CONFIG);
                                expect(result.ok).toBe(true);
                });

                    it("fails when config contains an unknown top-level key", () => {
                              const result = validateConfigObjectWithPlugins({
                                        ...BASE_VALID_CONFIG,
                                                unknownFutureKey: "some-future-value",
                              });
                                    expect(result.ok).toBe(false);
                                          if (!result.ok) {
                                                    expect(result.issues.length).toBeGreaterThan(0);
                                                            expect(result.issues.some((i) => i.message.toLowerCase().includes("unrecognized"))).toBe(true);
                                          }
                                        });
                                    });

                                      describe("validateConfigObjectTolerantWithPlugins (tolerant mode for gateway startup)", () => {
                                            it("succeeds on a minimal valid config", () => {
                                                      const result = validateConfigObjectTolerantWithPlugins(BASE_VALID_CONFIG);
                                                            expect(result.ok).toBe(true);
                                            });

                                                it("succeeds with a warning when config contains an unknown top-level key", () => {
                                                          const result = validateConfigObjectTolerantWithPlugins({
                                                                    ...BASE_VALID_CONFIG,
                                                                            unknownFutureKey: "some-future-value",
                                                          });
                                                                expect(result.ok).toBe(true);
                                                                      if (result.ok) {
                                                                                const warnTexts = result.warnings.map((w) => w.message.toLowerCase()).join(" ");
                                                                                        expect(warnTexts).toMatch(/unrecognized/);
                                                                      }
                                                                    });

                                                                        it("still fails hard on real type errors even in tolerant mode", () => {
                                                                                  const result = validateConfigObjectTolerantWithPlugins({
                                                                                            ...BASE_VALID_CONFIG,
                                                                                                    gateway: { bind: true },
                                                                                  });
                                                                                        expect(result.ok).toBe(false);
                                                                                });

                                                                                    it("preserves valid known fields when an unknown key is also present", () => {
                                                                                              const result = validateConfigObjectTolerantWithPlugins({
                                                                                                        ...BASE_VALID_CONFIG,
                                                                                                                gateway: { bind: "loopback" },
                                                                                                                        unknownFutureKey: "some-future-value",
                                                                                              });
                                                                                                    expect(result.ok).toBe(true);
                                                                                                          if (result.ok) {
                                                                                                                    expect(result.config.gateway?.bind).toBe("loopback");
                                                                                                          }
                                                                                                        });
                                                                                                    });
                                                                                                });
                                                                                                          }
                                                                                              })
                                                                                    })
                                                                                  })
                                                                        })
                                                                      }
                                                          })
                                                })
                                            })
                                      })
                                          }
                              })
                    })
                })
        })
})
 */
}
