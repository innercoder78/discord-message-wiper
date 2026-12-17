// Use the WebSocket implementation shipped with the test driver. Accept
// one loopback connection on the disposable browser's random endpoint.
'use strict';
const [endpoint, bundle] = process.argv.slice(2);
const {ws, wsServer} = require(bundle);
const path = new URL(endpoint).pathname;
const chrome = new ws(endpoint);
chrome.once('open', () => {
  const server = new wsServer({host:'127.0.0.1', port:0, path});
  server.once('listening', () => console.log('ws://127.0.0.1:' + server.address().port + path));
  server.once('connection', driver => {
    server.close();
    driver.on('message', data => {
      const command = JSON.parse(data);
      if (command.method === 'Emulation.setFocusEmulationEnabled') command.params.enabled = false;
      chrome.send(JSON.stringify(command));
    });
    chrome.on('message', data => driver.send(data.toString()));
    driver.once('close', () => chrome.close());
    chrome.once('close', () => driver.close());
  });
});
