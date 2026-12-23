/* eslint-env node, mocha */

import { expect } from "chai";

import { escape, InfluxDB } from "../../src";
import { newClient, writeSampleData } from "./helpers";

describe("data operations", () => {
  let db: InfluxDB;

  beforeEach(() => {
    return newClient()
      .then((client) => {
        db = client;
      })
      .then(() => writeSampleData(db));
  });

  it("shows databases", () => {
    return db
      .getDatabaseNames()
      .then((res) => expect(res).contain("influx_test_db"));
  });

  it("shows shards", () => {
    return db
      .showShards("influx_test_db")
      .then((res) =>
        expect(res[0]).to.have.property("database", "influx_test_db"),
      );
  });

  it("writes complex values (issue #242)", () => {
    const original = JSON.stringify({ a: JSON.stringify({ b: "c c" }) });
    return db.writeMeasurement("complex_value_series", [
      { fields: { msg: original } },
    ]);
  });

  it("round-trips backslashes and quotes in literals and bound parameters", async () => {
    const host = "worker's-host-🍒";
    const path = "C:\\temp\\new\\'a\\'b\\";
    await db.writeMeasurement("response_times", [
      { tags: { host }, fields: { path } },
      { tags: { host: "other" }, fields: { path } },
    ]);

    for (const method of ["GET", "POST"] as const) {
      const rows = await db.query<{ host: string; path: string }>(
        `select * from response_times where path = ${escape.stringLit(path)} and host = $host`,
        { method, placeholders: { host } },
      );
      expect(rows).to.have.length(1);
      expect(rows[0]).to.include({ host, path });
    }
  });

  it("lists measurements", () => {
    return db.getMeasurements().then((res) => {
      expect(res).to.deep.equal(["h2o_feet", "h2o_quality"]);
    });
  });

  it("lists series", () => {
    return db.getSeries().then((res) => {
      expect(res).to.deep.equal([
        "h2o_feet,location=coyote_creek",
        "h2o_feet,location=santa_monica",
        "h2o_quality,location=coyote_creek,randtag=1",
        "h2o_quality,location=coyote_creek,randtag=2",
        "h2o_quality,location=coyote_creek,randtag=3",
      ]);
    });
  });

  it("queries with POST request", () => {
    const expected = ["2015-08-18T00:48:00Z", 56, "coyote_creek", "3"];
    return db
      .queryRaw(
        "SELECT * FROM h2o_quality WHERE time = '2015-08-18T00:48:00Z'",
        {
          method: "POST",
        },
      )
      .then((res) => {
        expect(res.results[0].series[0].values[0]).to.deep.equal(expected);
      });
  });

  it("drops series", () => {
    return db
      .dropSeries({
        where: (e) => e.tag("randtag").equals.value("1"),
        measurement: "h2o_quality",
      })
      .then(() => db.getSeries())
      .then((res) =>
        expect(res).to.not.contain(
          "h2o_quality,location=coyote_creek,randtag=1",
        ),
      );
  });
  it("drops shard", () => {
    let first_shard_number = 0;
    return db
      .showShards("influx_test_db")
      .then((res) => {
        first_shard_number = res[0].id;
      })
      .then(() => db.dropShard(first_shard_number))
      .then(() => db.showShards("influx_test_db"))
      .then((res) => expect(res[0].id).to.not.equal(first_shard_number));
  });

  it("gets measurements", () => {
    return db
      .getMeasurements()
      .then((res) => expect(res).to.deep.equal(["h2o_feet", "h2o_quality"]));
  });

  it("drops measurement", () => {
    return db
      .dropMeasurement("h2o_feet")
      .then(() => db.getMeasurements())
      .then((res) => expect(res).to.not.contain("h2o_feet"));
  });
});
