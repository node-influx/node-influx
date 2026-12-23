import { expect } from "chai";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, Server } from "node:https";
import { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "../../src/pool";

describe("pool HTTPS", () => {
  let server: Server;
  let origin: string;
  let cert: Buffer;

  before((done) => {
    const dir = mkdtempSync(join(tmpdir(), "influx-test-"));
    try {
      execFileSync(
        "openssl",
        [
          "req",
          "-x509",
          "-newkey",
          "rsa:2048",
          "-nodes",
          "-days",
          "1",
          "-subj",
          "/CN=localhost",
          "-addext",
          "subjectAltName=IP:127.0.0.1",
          "-keyout",
          "key.pem",
          "-out",
          "cert.pem",
        ],
        { cwd: dir, stdio: "pipe" },
      );
      cert = readFileSync(join(dir, "cert.pem"));
      const key = readFileSync(join(dir, "key.pem"));
      server = createServer({ cert, key }, (_req, res) =>
        res.end('{"ok":true}'),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    server.listen(0, "127.0.0.1", () => {
      origin = `https://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });

  after((done) => server.close(done));

  it("uses the supplied CA for HTTPS requests", async () => {
    const pool = new Pool({});
    pool.addHost(origin, { ca: cert });
    expect(await pool.json({ method: "GET", path: "/" })).to.deep.equal({
      ok: true,
    });
  });

  it("rejects an untrusted certificate by default", async () => {
    const pool = new Pool({});
    pool.addHost(origin);
    const error = await pool
      .json({ method: "GET", path: "/" })
      .catch((err) => err);
    expect(error).to.be.an.instanceof(Error);
    expect(error.code).to.equal("DEPTH_ZERO_SELF_SIGNED_CERT");
  });
});
