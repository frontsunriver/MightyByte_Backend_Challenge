# MightyByte Backend - URL Shortener with Push Delivery

## Author information
### Username
Jhonrel Acharon

### Country
Philippines

## Project

Run:

```
npm start
```

WebSocket: connect to `ws://localhost:3000` and send `{"type":"register","clientId":"<your-id>"}`. Server delivers `{ type: "deliver", id, payload: { shortenedURL } }`. Ack with `{ type: "ack", messageId: id }`.

HTTP:
- POST `/url` with header `x-client-id: <your-id>` and body `{ "url": "classcalc.com" }` returns 202 and pushes result via WS.
- GET `/:code` returns `{ "url": "original" }`.


