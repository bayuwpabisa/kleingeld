/**
 * @jest-environment node
 */
import { ChildProcess, spawn, spawnSync } from "node:child_process";
import { withNextServer } from "./next-server";

jest.mock("node:child_process", () => ({
  ...jest.requireActual<object>("node:child_process"),
  spawn: jest.fn(),
  spawnSync: jest.fn(),
}));

const PORT = 3200;
const BASE_URL = "http://localhost:3200";
const PID = 4321;

let server: ChildProcess;
let kill: jest.SpyInstance;
let fetchMock: jest.SpyInstance;

const ownPlatform = process.platform;

/** `process.platform` is read-only, so jest.replaceProperty cannot undo it. */
function setPlatform(value: NodeJS.Platform) {
  Object.defineProperty(process, "platform", { value });
}

/** Nothing on the port at first; the started server answers after that. */
function answerOnceStarted() {
  fetchMock
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockResolvedValue(new Response("ok"));
}

beforeEach(() => {
  setPlatform("linux");
  server = Object.assign(new ChildProcess(), { pid: PID, exitCode: null });
  kill = jest.spyOn(server, "kill").mockReturnValue(true);
  jest.mocked(spawn).mockReset().mockReturnValue(server);
  jest.mocked(spawnSync).mockReset();
  fetchMock = jest.spyOn(globalThis, "fetch");
});

afterEach(() => {
  jest.restoreAllMocks();
  setPlatform(ownPlatform);
});

describe("withNextServer", () => {
  it("refuses a port that already answers, and starts nothing", async () => {
    fetchMock.mockResolvedValue(new Response("old build", { status: 500 }));
    const run = jest.fn();

    await expect(withNextServer(PORT, run)).rejects.toThrow(
      "Port 3200 is already in use",
    );

    expect(spawn).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("starts next on the port, with Better Auth on the same address", async () => {
    answerOnceStarted();
    const run = jest.fn().mockResolvedValue(7);

    await expect(withNextServer(PORT, run)).resolves.toBe(7);

    expect(spawn).toHaveBeenCalledTimes(1);
    expect(spawn).toHaveBeenCalledWith(
      process.execPath,
      [expect.stringMatching(/next$/), "start", "-p", "3200"],
      expect.objectContaining({
        env: expect.objectContaining({ BETTER_AUTH_URL: BASE_URL }),
      }),
    );
    expect(run).toHaveBeenCalledWith(BASE_URL);
  });

  it("keeps the server up until the run has finished", async () => {
    answerOnceStarted();
    let finish = () => {};
    let started = () => {};
    const running = new Promise<void>((resolve) => (started = resolve));
    const done = withNextServer(PORT, () => {
      started();
      return new Promise<void>((resolve) => (finish = resolve));
    });

    await running;
    // Lets a `finally` that did not wait for the run stop the server.
    await new Promise((resolve) => setImmediate(resolve));
    expect(kill).not.toHaveBeenCalled();

    finish();
    await done;
    expect(kill).toHaveBeenCalledTimes(1);
  });

  it("stops the server when the run fails, and passes the error on", async () => {
    answerOnceStarted();

    await expect(
      withNextServer(PORT, () => Promise.reject(new Error("run failed"))),
    ).rejects.toThrow("run failed");

    expect(kill).toHaveBeenCalledTimes(1);
  });

  it("gives up when next exits before it answers", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    Object.assign(server, { exitCode: 1 });
    const run = jest.fn();

    await expect(withNextServer(PORT, run)).rejects.toThrow(
      "next start exited with code 1",
    );

    expect(run).not.toHaveBeenCalled();
  });

  it("stops the whole process tree on Windows", async () => {
    setPlatform("win32");
    answerOnceStarted();

    await withNextServer(PORT, () => Promise.resolve());

    expect(spawnSync).toHaveBeenCalledWith("taskkill", [
      "/PID",
      String(PID),
      "/T",
      "/F",
    ]);
    expect(kill).not.toHaveBeenCalled();
  });

  it("sends SIGTERM on other systems", async () => {
    answerOnceStarted();

    await withNextServer(PORT, () => Promise.resolve());

    expect(kill).toHaveBeenCalledWith("SIGTERM");
    expect(spawnSync).not.toHaveBeenCalled();
  });
});
