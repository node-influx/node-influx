/* eslint-env node, mocha */

import { expect } from "chai";

import { InfluxDB } from "../../src";
import { randomBytes } from "node:crypto";
import { db as database, details, newClient } from "./helpers";

describe("administrative actions", () => {
  let db: InfluxDB;
  beforeEach(() => {
    return newClient().then((client) => {
      db = client;
    });
  });

  describe("users", () => {
    const expectUser = (name: string, admin: boolean): Promise<void> => {
      return db
        .getUsers()
        .then((users) =>
          expect(users.filter((value) => value.user === name)).to.deep.equal([
            { user: name, admin },
          ]),
        )
        .then((): void => undefined);
    };

    const username = "reader_" + randomBytes(8).toString("hex");
    const password = randomBytes(24).toString("hex");
    beforeEach(() => db.createUser(username, password, false));

    afterEach(async () => {
      if ((await db.getUsers()).some((u) => u.user === username)) {
        await db.dropUser(username);
      }
    });

    it("allows a read-only account to query its database", async function () {
      if (!process.env.INFLUX_TEST_USER) this.skip();
      await db.grantPrivilege(username, "READ");
      const reader = new InfluxDB({
        hosts: [details],
        database,
        username,
        password,
      });
      expect(await reader.getMeasurements()).to.deep.equal([]);
      const denied = await reader.getUsers().catch((err) => err);
      expect(denied).to.be.an.instanceof(Error);
      expect(denied.message).to.match(/authoriz|forbidden|privilege/i);
    });

    it("creates users", () => expectUser(username, false));

    it("grants admin privs", () => {
      return db
        .grantAdminPrivilege(username)
        .then(() => expectUser(username, true));
    });

    it("revokes admin privs", () => {
      return db
        .grantAdminPrivilege(username)
        .then(() => db.revokeAdminPrivilege(username))
        .then(() => expectUser(username, false));
    });

    it("grants specific privs", () => {
      return db.grantPrivilege(username, "READ"); // Should not reject
    });

    it("accepts database ALL and lowercase grants without granting server admin", async () => {
      await db.grantPrivilege(username, "ALL");
      await expectUser(username, false);
      await db.revokePrivilege(username, "all");
      await db.grantPrivilege(username, "read");
      await db.revokePrivilege(username, "READ");
    });

    it("drops users", () => {
      return db
        .dropUser(username)
        .then(() => db.getUsers())
        .then((users) =>
          expect(users.map((u) => u.user)).not.to.contain(username),
        );
    });
  });

  describe("retention policies", () => {
    const expectPolicy = (policy: any): Promise<void> => {
      return db
        .showRetentionPolicies()
        .then((rps) =>
          expect(rps.find((p) => p.name === policy.name)).to.deep.equal(policy),
        )
        .then((): void => undefined);
    };

    beforeEach(() => {
      return db.createRetentionPolicy("7d", {
        duration: "7d",
        replication: 1,
        shardGroupDuration: "2h",
      });
    });

    afterEach(() =>
      db.dropRetentionPolicy("7d").catch(() => {
        /* Noop */
      }),
    );

    it("creates policies", () => {
      return expectPolicy({
        default: false,
        duration: "168h0m0s",
        name: "7d",
        replicaN: 1,
        shardGroupDuration: "2h0m0s",
      });
    });

    it("accepts legacy retention inputs on create and alter", async () => {
      const options = {
        duration: " 7d ",
        replication: "1" as any,
        shardGroupDuration: "",
      };
      await db.createRetentionPolicy("legacy", options);
      await db.alterRetentionPolicy("legacy", { ...options, duration: " 2d " });
      const policy = (await db.showRetentionPolicies()).find(
        (p) => p.name === "legacy",
      );
      expect(policy).to.include({ duration: "48h0m0s", replicaN: 1 });
    });

    it("alters policies", () => {
      return db
        .alterRetentionPolicy("7d", {
          duration: "7d",
          replication: 1,
          shardGroupDuration: "1h",
          isDefault: true,
        })
        .then(() => {
          return expectPolicy({
            default: true,
            duration: "168h0m0s",
            name: "7d",
            replicaN: 1,
            shardGroupDuration: "1h0m0s",
          });
        });
    });

    it("drops policies", () => {
      return db
        .dropRetentionPolicy("7d")
        .then(() => db.showRetentionPolicies())
        .then((rps) => expect(rps.map((rp) => rp.name)).to.not.contain("7d"));
    });
  });

  describe("continuous queries", () => {
    const sampleQuery =
      'SELECT MEAN(cpu) INTO "7d"."perf" FROM "1d"."perf" GROUP BY time(1m)';

    beforeEach(() => {
      return Promise.all([
        db.createRetentionPolicy("7d", {
          duration: "7d",
          replication: 1,
        }),
        db.createRetentionPolicy("1d", {
          duration: "1d",
          replication: 1,
        }),
      ]);
    });

    afterEach(() => {
      return Promise.all([
        db.dropRetentionPolicy("7d"),
        db.dropRetentionPolicy("1d"),
        db.dropContinuousQuery("7d_perf").catch(() => {
          /* Noop */
        }),
      ]);
    });

    it("creates continuous queries", () => {
      return db
        .createContinuousQuery("7d_perf", sampleQuery)
        .then(() => db.showContinousQueries())
        .then((queries) => {
          expect(queries.slice()).to.deep.equal([
            {
              name: "7d_perf",
              query:
                'CREATE CONTINUOUS QUERY "7d_perf" ON ' +
                'influx_test_db BEGIN SELECT mean(cpu) INTO influx_test_db."7d".perf ' +
                'FROM influx_test_db."1d".perf GROUP BY time(1m) END',
            },
          ]);
        });
    });

    it("drops continuous queries", () => {
      return db
        .createContinuousQuery("7d_perf", sampleQuery)
        .then(() => db.showContinousQueries())
        .then(() => db.dropContinuousQuery("7d_perf"))
        .then(() => db.showContinousQueries())
        .then((queries) => expect(queries).to.have.length(0));
    });
  });
});
