import { RequestOptions } from "https";
import * as url from "url";

import { IBackoffStrategy } from "./backoff/backoff";

// In 5.x the path is either a database name or a proxy prefix. Neither is
// a URL to resolve. Preserve Unicode, literal percent escapes and dot segments.
// Escape the same ASCII characters as the 5.x URL parser (including spaces).
function pathComponent(path: string): string {
  return path.replace(
    /[<>"'\x60 {}|^\r\n\t]/g,
    (c) => "%" + ("0" + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2),
  );
}

export function parseHttpUrl(address: string) {
  const input = address.trim();
  if (!/^https?:\/\//i.test(input)) {
    throw new TypeError("Expected an HTTP or HTTPS connection URL");
  }
  const invalid = "Invalid InfluxDB connection URL";
  // Use the platform parser for the authority. Its serialized pathname
  // would percent-encode non-ASCII names before querystring encoding.
  const parts =
    /^https?:\/\/([^/?#\\]+)(\/[^?#]*)?(\?[^#]*)?(#[\s\S]*)?$/i.exec(input);
  if (!parts) throw new TypeError(invalid);
  const [, authority, path = "/", search, hash] = parts;
  const protocol = input.slice(0, input.indexOf(":") + 1).toLowerCase();
  const userInfo = authority.slice(0, authority.lastIndexOf("@") + 1);
  const explicitPort = /:(\d+)$/.exec(authority);
  let hostname: string;
  let username: string;
  let password: string;
  try {
    const URLConstructor = typeof URL === "function" ? URL : url.URL;
    const origin = protocol + "//" + authority;
    if (URLConstructor) {
      const parsed = new URLConstructor(origin);
      hostname = parsed.hostname;
      if (userInfo) {
        username = decodeURIComponent(parsed.username);
        if (userInfo.includes(":"))
          password = decodeURIComponent(parsed.password);
      }
    } else {
      // Older Node versions have neither a global nor a module URL class.
      const legacy = url.parse(origin);
      hostname = legacy.hostname;
      if (legacy.auth) {
        const colon = legacy.auth.indexOf(":");
        username = colon < 0 ? legacy.auth : legacy.auth.slice(0, colon);
        if (colon >= 0) password = legacy.auth.slice(colon + 1);
      }
    }
  } catch {
    // Native errors may include the input and credentials.
    throw new TypeError(invalid);
  }
  if (!hostname) throw new TypeError(invalid);
  return {
    protocol,
    hostname: hostname.startsWith("[") ? hostname.slice(1, -1) : hostname,
    port: explicitPort ? explicitPort[1] : null,
    username,
    password,
    pathname: pathComponent(path.replace(/\\/g, "/")),
    search: search || null,
    hash: hash || null,
  };
}

export class Host {
  public readonly url: url.Url;

  /**
   * Creates a new Host instance.
   * @param address
   * @param backoff
   */
  constructor(
    address: string,
    private backoff: IBackoffStrategy,
    public readonly options: RequestOptions,
  ) {
    const parsed = parseHttpUrl(address);
    if (parsed.username !== undefined) {
      throw new TypeError("Supply credentials in the client configuration");
    }
    // IPingStats.url has historically been a Url instance, including
    // format() and resolve(). Node's types expose only its data fields.
    const PingUrl = (url as unknown as { Url: new () => url.Url }).Url;
    const { protocol, hostname, port, pathname, search, hash } = parsed;
    const host =
      (hostname.includes(":") ? `[${hostname}]` : hostname) +
      (port ? ":" + port : "");
    const path = pathname + (search || "");
    this.url = Object.assign(new PingUrl(), {
      protocol,
      hostname,
      host,
      port,
      pathname,
      path,
      search,
      hash,
      auth: null,
      href: protocol + "//" + host + path + (hash || ""),
      query: search ? search.slice(1) : null,
      slashes: true,
    });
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
