import { RequestOptions } from "https";
import type { Url } from "url";

import { IBackoffStrategy } from "./backoff/backoff";

export function parseHttpUrl(address: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(address);
  } catch {
    // Native URL errors may include the input, including credentials.
    throw new TypeError("Invalid InfluxDB connection URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new TypeError("Expected an HTTP or HTTPS connection URL");
  }
  return parsed;
}

// WHATWG URL includes brackets around IPv6 literals. http.request expects
// the address without brackets in the hostname option.
export function requestHostname(url: URL): string {
  return url.hostname.startsWith("[")
    ? url.hostname.slice(1, -1)
    : url.hostname;
}

export class Host {
  public readonly url: Url;

  /**
   * Creates a new Host instance.
   * @param url
   * @param backoff
   */
  constructor(
    url: string,
    private backoff: IBackoffStrategy,
    public readonly options: RequestOptions,
  ) {
    const parsed = parseHttpUrl(url);
    if (parsed.username || parsed.password) {
      throw new TypeError("Supply credentials in the client configuration");
    }
    // Preserve the public IPingStats.url fields for existing consumers.
    this.url = {
      auth: null,
      hash: parsed.hash || null,
      host: parsed.host,
      hostname: requestHostname(parsed),
      href: parsed.href,
      path: parsed.pathname + parsed.search,
      pathname: parsed.pathname,
      port: parsed.port || (parsed.protocol === "https:" ? "443" : "80"),
      protocol: parsed.protocol,
      query: parsed.search.slice(1) || null,
      search: parsed.search || null,
      slashes: true,
    };
  }

  /**
   * Marks a failure on the host and returns the length of time it
   * should be removed from the pool
   * @return removal time in milliseconds
   */
  public fail(): number {
    const value = this.backoff.getDelay();
    this.backoff = this.backoff.next();
    return value;
  }

  /**
   * Should be called when a successful operation is run against the host.
   * It resets the host's backoff strategy.
   */
  public success(): void {
    this.backoff = this.backoff.reset();
  }
}
