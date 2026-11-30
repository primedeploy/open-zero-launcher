import { getJson, HttpStatusError } from "../src/services/httpService";

type FakeXhr = {
  open: jest.Mock;
  setRequestHeader: jest.Mock;
  send: jest.Mock;
  status: number;
  responseText: string;
  timeout: number;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
};

const mockFetch = jest.fn();
let xhrBehavior: (xhr: FakeXhr) => void;
let xhrInstances: FakeXhr[];

beforeEach(() => {
  mockFetch.mockReset();
  xhrInstances = [];
  xhrBehavior = (xhr) => {
    xhr.status = 200;
    xhr.responseText = '{"via":"xhr"}';
    xhr.onload?.();
  };
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  globalThis.XMLHttpRequest = jest.fn(() => {
    const xhr: FakeXhr = {
      open: jest.fn(),
      setRequestHeader: jest.fn(),
      send: jest.fn(() => xhrBehavior(xhr)),
      status: 0,
      responseText: "",
      timeout: 0,
      onload: null,
      onerror: null,
      ontimeout: null,
    };
    xhrInstances.push(xhr);
    return xhr;
  }) as unknown as typeof XMLHttpRequest;
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("getJson", () => {
  it("returns JSON from fetch", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ via: "fetch" }),
    });

    await expect(getJson("https://example.test/a")).resolves.toEqual({
      via: "fetch",
    });
    expect(xhrInstances).toHaveLength(0);
  });

  it("does not retry when the server answers with an HTTP error", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 400, json: jest.fn() });

    await expect(getJson("https://example.test/a")).rejects.toBeInstanceOf(
      HttpStatusError,
    );
    expect(xhrInstances).toHaveLength(0);
  });

  it("falls back to XMLHttpRequest when fetch throws", async () => {
    mockFetch.mockRejectedValue(new Error("Cannot find native module"));

    await expect(getJson("https://example.test/a")).resolves.toEqual({
      via: "xhr",
    });
    expect(xhrInstances).toHaveLength(1);
    expect(xhrInstances[0].open).toHaveBeenCalledWith(
      "GET",
      "https://example.test/a",
    );
  });

  it("falls back to XMLHttpRequest when fetch is missing", async () => {
    globalThis.fetch = undefined as unknown as typeof fetch;

    await expect(getJson("https://example.test/a")).resolves.toEqual({
      via: "xhr",
    });
  });

  it("rejects when both fetch and XMLHttpRequest fail", async () => {
    mockFetch.mockRejectedValue(new Error("offline"));
    xhrBehavior = (xhr) => xhr.onerror?.();

    await expect(getJson("https://example.test/a")).rejects.toThrow(
      "Network request failed",
    );
  });

  it("rejects with HttpStatusError when XMLHttpRequest gets an HTTP error", async () => {
    mockFetch.mockRejectedValue(new Error("offline"));
    xhrBehavior = (xhr) => {
      xhr.status = 503;
      xhr.onload?.();
    };

    await expect(getJson("https://example.test/a")).rejects.toBeInstanceOf(
      HttpStatusError,
    );
  });
});
