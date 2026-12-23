/* eslint-env node, mocha */
/* eslint-disable @typescript-eslint/no-var-requires */
/* eslint-disable @typescript-eslint/no-require-imports */

import { FieldType, IHostConfig, InfluxDB } from "../../src";

const sampleData = require("../fixture/integrateSampleData.json");
// These tests change both the database and instance-wide users.
if (process.env.INFLUX_TEST_DISPOSABLE !== "1" || !process.env.INFLUX_HOST) {
  throw new Error(
    "Use a disposable InfluxDB instance. Set INFLUX_HOST and INFLUX_TEST_DISPOSABLE=1 as described at https://node-influx.github.io/docs/documents/examples_testing.html.",
  );
}
export const details: IHostConfig = JSON.parse(process.env.INFLUX_HOST);
if (!details.host || !details.port) {
  throw new Error("INFLUX_HOST must specify the disposable host and port.");
}

export const db = process.env.INFLUX_TEST_DB || "influx_test_db";

export function newClient(): Promise<InfluxDB> {
  const client = new InfluxDB({
    database: db,
    hosts: [details],
    username: process.env.INFLUX_TEST_USER,
    password: process.env.INFLUX_TEST_PASSWORD,
    schema: [
      {
        measurement: "h2o_feet",
        tags: ["location"],
        fields: {
          "level description": FieldType.STRING,
          water_level: FieldType.FLOAT,
        },
      },
      {
        measurement: "h2o_quality",
        tags: ["location", "randtag"],
        fields: { index: FieldType.INTEGER },
      },
    ],
  });

  return client
    .dropDatabase(db)
    .then(() => client.createDatabase(db))
    .then(() => client);
}

export function writeSampleData(client: InfluxDB): Promise<void> {
  return client.writePoints(sampleData, { precision: "s" });
}
