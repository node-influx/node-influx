# Express Response Times Example

In this example we'll create a server which has an index page that prints out "hello world", and a page `http://localhost:3000/times` which prints out the last ten response times that InfluxDB gave us.

You can see the annotated source code [on Github here](https://github.com/node-influx/node-influx/tree/master/examples/express_response_times).

The end result should look something like this:

```js
➜  ~ curl -s localhost:3000
Hello world!
➜  ~ curl -s localhost:3000/times | jq
[
  {
    "time": "2016-10-09T19:13:26.815Z",
    "duration": 205,
    "host": "ares.peet.io",
    "path": "/"
  }
]
```

Get started by installing and importing everything we need! Use a supported Node.js release and a local development database.

```
npm install influx@^5.13.2 express
```

Now create a new file `app.js` and start writing:

```js
const Influx = require("influx");
const express = require("express");
const http = require("http");
const os = require("os");

const app = express();
```

Create a new Influx client. We tell it to use the `express_response_db` database by default, and give it some information about the schema we're writing. It can use this to be smarter about what data formats it writes and do some basic validation for us.

```js
const influx = new Influx.InfluxDB({
  host: "localhost",
  database: "express_response_db",
  schema: [
    {
      measurement: "response_times",
      fields: {
        path: Influx.FieldType.STRING,
        duration: Influx.FieldType.INTEGER,
      },
      tags: ["host"],
    },
  ],
});
```

> Things we used:
>
> - [new InfluxDB()](https://node-influx.github.io/docs/classes/index.InfluxDB.html#constructor)
> - [Influx.FieldType](https://node-influx.github.io/docs/enums/index.FieldType.html)

Now, we have a working Influx client! We'll make sure the database exists and boot the app.

```js
influx
  .getDatabaseNames()
  .then((names) => {
    if (!names.includes("express_response_db")) {
      return influx.createDatabase("express_response_db");
    }
  })
  .then(() => {
    http.createServer(app).listen(3000, function () {
      console.log("Listening on port 3000");
    });
  })
  .catch(() => {
    console.error(`Error creating Influx database!`);
  });
```

> Things we used:
>
> - [InfluxDB#getDatabaseNames](https://node-influx.github.io/docs/classes/index.InfluxDB.html#getdatabasenames)
> - [InfluxDB#createDatabase](https://node-influx.github.io/docs/classes/index.InfluxDB.html#createdatabase)

Finally, we'll define the middleware and routes we'll use. We have a generic middleware that records the time between when requests comes in, and the time we respond to them. We also have another route called `/times` which prints out the last ten timings we recorded.

```js
app.use((req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - start;
    console.log(`Request took ${duration}ms`);

    influx
      .writePoints([
        {
          measurement: "response_times",
          tags: { host: os.hostname() },
          fields: { duration, path: req.path },
        },
      ])
      .catch(() => {
        console.error("Could not save response time.");
      });
  });
  return next();
});

app.get("/", function (req, res) {
  setTimeout(() => res.end("Hello world!"), Math.random() * 500);
});

app.get("/times", function (req, res) {
  influx
    .query(
      `
    select * from response_times
    where host = $host
    order by time desc
    limit 10
  `,
      { placeholders: { host: os.hostname() } },
    )
    .then((result) => {
      res.json(result);
    })
    .catch(() => {
      console.error("Could not query response times.");
      res.status(500).json({ error: "Could not load response times." });
    });
});
```

InfluxDB binds the value of `placeholders.host` to `$host` in the `WHERE` clause. Leave `$host` unquoted and pass the hostname as-is. The client sends it separately from the query text.

> Things we used:
>
> - [InfluxDB#writePoints](https://node-influx.github.io/docs/classes/index.InfluxDB.html#writepoints)
> - [InfluxDB#query](https://node-influx.github.io/docs/classes/index.InfluxDB.html#query)

That's it! Go ahead and boot your app using `node app.js` and try it out! You can see the complete annotated source code [on Github here](https://github.com/node-influx/node-influx/tree/master/examples/express_response_times).
