const DEFAULT_TIMEOUT_MS = 10000;

export class HttpStatusError extends Error {
  status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = "HttpStatusError";
    this.status = status;
  }
}

function logNetworkError(label: string, url: string, error: unknown) {
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.warn(`[http] ${label} failed for ${url}:`, error);
  }
}

async function getJsonWithFetch<T>(url: string, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
  });

  try {
    const response = await Promise.race([
      fetch(url, { headers: { Accept: "application/json" } }),
      timeout,
    ]);
    if (!response.ok) {
      throw new HttpStatusError(response.status);
    }
    return (await Promise.race([response.json(), timeout])) as T;
  } finally {
    clearTimeout(timer);
  }
}

function getJsonWithXhr<T>(url: string, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.timeout = timeoutMs;
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new HttpStatusError(xhr.status));
        return;
      }
      try {
        resolve(JSON.parse(xhr.responseText) as T);
      } catch (error) {
        reject(error);
      }
    };
    xhr.onerror = () => reject(new Error("Network request failed"));
    xhr.ontimeout = () =>
      reject(new Error(`Timed out after ${timeoutMs} ms`));
    xhr.send();
  });
}

/**
 * GETs a JSON document. Uses `fetch` first and falls back to the
 * React Native core `XMLHttpRequest` when `fetch` itself fails (not when the
 * server answers with an HTTP error). This keeps the weather working even if
 * the runtime's `fetch` implementation is unavailable or broken, for example
 * a dev client whose native code is older than the JavaScript bundle.
 */
export async function getJson<T>(
  url: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  try {
    return await getJsonWithFetch<T>(url, timeoutMs);
  } catch (error) {
    if (error instanceof HttpStatusError) {
      logNetworkError("fetch", url, error);
      throw error;
    }
    logNetworkError("fetch (retrying with XMLHttpRequest)", url, error);
  }

  try {
    return await getJsonWithXhr<T>(url, timeoutMs);
  } catch (error) {
    logNetworkError("XMLHttpRequest", url, error);
    throw error;
  }
}
