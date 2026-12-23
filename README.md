<p align="center">
  <img src="https://raw.github.com/node-influx/node-influx/master/logo.png?v3" alt="node-influx, an InfluxDB client for Node.js and Browsers">
</p>

<hr/>

<p align="center">
  <b><!--An InfluxDB Client for Node.js and Browsers--></b>
</p>

<p align="center">
 <a href="https://github.com/node-influx/node-influx/actions">
    <img src="https://img.shields.io/github/actions/workflow/status/node-influx/node-influx/CI.yml?branch=master&style=flat-square"
         alt="CI Status">
  </a>
  <a href="https://coveralls.io/github/node-influx/node-influx?branch=master">
    <img alt="Coveralls github branch" src="https://img.shields.io/coveralls/github/node-influx/node-influx/master.svg?style=flat-square">
  </a>
  <a href="https://www.npmjs.com/package/influx">
    <img src="https://img.shields.io/npm/v/influx.svg?style=flat-square"
          alt="NPM Version">
  </a>
  <a href="https://www.npmjs.com/package/influx">
    <img src="https://img.shields.io/npm/dm/influx.svg?style=flat-square"
         alt="NPM Downloads">

  </a>
</p>

# InfluxDB v1.x JavaScript library

Node and browser library for InfluxDB v1.x and older. For v2, please use the [official client](https://github.com/influxdata/influxdb-client-js/).

<hr/>

## Installation

For Node, simply:

    $ npm install influx@^5.13.2

For browsers, see the [browser setup](https://node-influx.github.io/docs/documents/examples_browser-setup.html) instructions.

## Features

- Simple API for nearly all Influx operations
- Fully supported in Node and the browser
- Performant, processing millions of rows/sec on modest hardware
- Zero dependencies

## Compatibility

Version 5.x.x is compatible with InfluxDB 1.x on Node 4 on onwards, and modern browsers

Version 4.x.x is compatible with InfluxDB 0.9.x - 0.13.x on Node 0.12 and onwards

Version 3.x.x is compatible with InfluxDB 0.8.x - 3.x will no longer have updates by core contributers, please consider upgrading.

## Security

[Report a vulnerability privately](https://github.com/node-influx/node-influx/security/advisories/new). Remove credentials and private data from reports.

## Usage

For tag and field values in an InfluxQL `WHERE` clause, use unquoted placeholders. The client sends the values separately from the query text.

```js
influx.query("SELECT * FROM response_times WHERE host = $host", {
  placeholders: { host: "server-1" },
});
```

If you use `Influx.escape.stringLit()` to format a string literal, pass the original string without pre-escaping quotes or backslashes.

- [API Documentation](https://node-influx.github.io/docs/classes/index.InfluxDB.html)
- [Tutorials & Examples](https://node-influx.github.io/docs/documents/examples_express_response_times_readme.html)
- [Changelog](https://node-influx.github.io/docs/documents/CHANGELOG.html)
- [Contributing](CONTRIBUTING.md)
