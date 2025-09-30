const { WebSocketServer } = require('ws');
const { v4: uuidv4 } = require('uuid');
const {
	listOutbox,
	enqueueDelivery,
	removeFromOutboxById,
} = require('./storage');

class WebSocketManager {
	constructor(server) {
		this.wss = new WebSocketServer({ server });
		this.clientIdToSocket = new Map();
		this.socketToClientId = new Map();
		this.pendingAcks = new Map(); // messageId -> timeoutId
		this.defaultRetryMs = 3000;
		this.maxRetries = 5;
		this._setup();
	}

	_setup() {
		this.wss.on('connection', (socket, req) => {
			// Client sends a registration message: { type: 'register', clientId?: string }
			socket.on('message', async (data) => {
				try {
					const message = JSON.parse(data.toString());
					if (message.type === 'register') {
						const clientId = message.clientId || uuidv4();
						this._registerClient(socket, clientId);
						this._send(socket, { type: 'registered', clientId });
						await this._deliverUndelivered(clientId);
						return;
					}
					if (message.type === 'ack' && message.messageId) {
						await this._handleAck(message.messageId);
						return;
					}
				} catch (e) {
					// ignore malformed
				}
			});

			socket.on('close', () => {
				const clientId = this.socketToClientId.get(socket);
				if (clientId) {
					this.clientIdToSocket.delete(clientId);
					this.socketToClientId.delete(socket);
				}
			});
		});
	}

	_registerClient(socket, clientId) {
		this.clientIdToSocket.set(clientId, socket);
		this.socketToClientId.set(socket, clientId);
	}

	_send(socket, payload) {
		if (socket.readyState === 1) {
			socket.send(JSON.stringify(payload));
		}
	}

	async _deliverUndelivered(clientId) {
		const undelivered = await listOutbox();
		const socket = this.clientIdToSocket.get(clientId);
		for (const msg of undelivered) {
			if (msg.clientId === clientId) {
				this._attemptSend(socket, msg);
			}
		}
	}

	_attemptSend(socket, msg) {
		if (!socket || socket.readyState !== 1) return; // will retry on next connection
		this._send(socket, { type: 'deliver', id: msg.id, payload: msg.payload });
		// set retry timeout
		const timeoutId = setTimeout(async () => {
			const currentSocket = this.clientIdToSocket.get(msg.clientId);
			if (msg.attempts >= this.maxRetries) {
				// give up but keep in outbox for future connections
				return;
			}
			msg.attempts = (msg.attempts || 0) + 1;
			await enqueueDelivery(msg); // re-enqueue updated attempts
			await removeFromOutboxById(msg.id); // remove old copy
			this._attemptSend(currentSocket, msg);
		}, this.defaultRetryMs);
		this.pendingAcks.set(msg.id, timeoutId);
	}

	async _handleAck(messageId) {
		const timeoutId = this.pendingAcks.get(messageId);
		if (timeoutId) {
			clearTimeout(timeoutId);
			this.pendingAcks.delete(messageId);
		}
		await removeFromOutboxById(messageId);
	}

	async deliverToClient(clientId, payload) {
		const message = {
			id: uuidv4(),
			clientId,
			payload,
			attempts: 0,
			createdAt: Date.now(),
		};
		await enqueueDelivery(message);
		const socket = this.clientIdToSocket.get(clientId);
		this._attemptSend(socket, message);
		return message.id;
	}
}

module.exports = { WebSocketManager };


