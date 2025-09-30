const express = require('express');
const http = require('http');
const crypto = require('crypto');
const { ensureDataFilesExist, saveMapping, getMapping } = require('./storage');
const { WebSocketManager } = require('./ws');

const PORT = process.env.PORT || 3000;

function generateCode(length = 5) {
	const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
	let code = '';
	for (let i = 0; i < length; i++) {
		const idx = crypto.randomInt(0, chars.length);
		code += chars[idx];
	}
	return code;
}

async function start() {
	ensureDataFilesExist();
	const app = express();
	app.use(express.json());

	const server = http.createServer(app);
	const wsManager = new WebSocketManager(server);

	// Middleware to capture clientId from header for delivery
	app.use((req, res, next) => {
		req.clientId = req.header('x-client-id') || null;
		next();
	});

	app.post('/url', async (req, res) => {
		try {
			const { url } = req.body || {};
			if (!url || typeof url !== 'string') {
				return res.status(400).json({ error: 'Missing or invalid url' });
			}
			const baseUrl = `${req.protocol}://${req.headers.host}`;
			let code = generateCode(5);
			// Save mapping
			await saveMapping(code, url);
			const shortenedURL = `${baseUrl}/${code}`;

			// Push result out-of-band via WebSocket with ack/retry
			if (!req.clientId) {
				// If client did not provide clientId, include it in response for client to connect WS
				// But still respond HTTP 202 to indicate async delivery
				return res.status(202).json({ message: 'Result will be delivered via WebSocket. Provide x-client-id header and register over WS to receive messages.', shortenedURL });
			}
			await wsManager.deliverToClient(req.clientId, { shortenedURL });
			return res.status(202).json({ status: 'queued' });
		} catch (e) {
			return res.status(500).json({ error: 'Internal Server Error' });
		}
	});

	app.get('/:code', async (req, res) => {
		const { code } = req.params;
		const mapping = await getMapping(code);
		if (!mapping) {
			return res.status(404).json({ error: 'Not found' });
		}
		return res.json({ url: mapping.url });
	});

	server.listen(PORT, () => {
		console.log(`Server listening on http://localhost:${PORT}`);
	});
}

start();


