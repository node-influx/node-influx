import { expect } from "chai";
import { randomBytes } from "node:crypto";
import { InfluxDB } from "../../src";
import { details } from "./helpers";

describe("database names in connection URLs", () => {
  it("keeps Unicode and literal percent escapes distinct on reads and writes", async function () {
    // Connection URLs cannot express custom TLS options or base paths.
    if (details.path || details.options) this.skip();
    const username = process.env.INFLUX_TEST_USER;
    const password = process.env.INFLUX_TEST_PASSWORD;
    const admin = new InfluxDB({ hosts: [details], username, password });
    const auth = username
      ? encodeURIComponent(username) +
        ":" +
        encodeURIComponent(password || "") +
        "@"
      : "";
    const host =
      details.host.includes(":") && !details.host.startsWith("[")
        ? `[${details.host}]`
        : details.host;
    const origin = `${details.protocol || "http"}://${auth}${host}:${details.port}`;
    const name = "météo_" + randomBytes(6).toString("hex");
    const cases = [
      [name, "weather"],
      [encodeURIComponent(name), "other"],
    ];
    const created: string[] = [];
    try {
      for (const [database, measurement] of cases) {
        await admin.createDatabase(database);
        created.push(database);
        await admin.writeMeasurement(measurement, [{ fields: { value: 1 } }], {
          database,
        });
      }
      for (const [database, measurement] of cases) {
        const client = new InfluxDB(`${origin}/${database}`);
        expect(await client.getMeasurements()).to.deep.equal([measurement]);
        for (const method of ["GET", "POST"] as const) {
          expect(
            await client.query(`select * from "${measurement}"`, { method }),
          ).to.have.length(1);
        }
        await client.writeMeasurement(measurement, [{ fields: { value: 2 } }]);
        expect(
          await admin.query(`select * from "${measurement}"`, { database }),
        ).to.have.length(2);
      }
    } finally {
      await Promise.all(
        created.map((database) => admin.dropDatabase(database)),
      );
    }
  });
});
