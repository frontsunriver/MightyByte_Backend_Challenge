const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const URLS_FILE = path.join(DATA_DIR, 'urls.json');
const OUTBOX_FILE = path.join(DATA_DIR, 'outbox.json');

function ensureDataFilesExist() {
	if (!fs.existsSync(DATA_DIR)) {
		fs.mkdirSync(DATA_DIR, { recursive: true });
	}
	if (!fs.existsSync(URLS_FILE)) {
		fs.writeFileSync(URLS_FILE, JSON.stringify({}), 'utf-8');
	}
	if (!fs.existsSync(OUTBOX_FILE)) {
		fs.writeFileSync(OUTBOX_FILE, JSON.stringify([]), 'utf-8');
	}
}

async function readJson(filePath) {
	return new Promise((resolve, reject) => {
		fs.readFile(filePath, 'utf-8', (err, data) => {
			if (err) return reject(err);
			try {
				resolve(JSON.parse(data || 'null'));
			} catch (e) {
				reject(e);
			}
		});
	});
}

async function writeJson(filePath, value) {
	return new Promise((resolve, reject) => {
		fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8', (err) => {
			if (err) return reject(err);
			resolve();
		});
	});
}

async function saveMapping(code, originalUrl) {
	ensureDataFilesExist();
	const map = await readJson(URLS_FILE);
	map[code] = { url: originalUrl, createdAt: Date.now() };
	await writeJson(URLS_FILE, map);
}

async function getMapping(code) {
	ensureDataFilesExist();
	const map = await readJson(URLS_FILE);
	return map[code] || null;
}

async function enqueueDelivery(message) {
	ensureDataFilesExist();
	const outbox = await readJson(OUTBOX_FILE);
	outbox.push(message);
	await writeJson(OUTBOX_FILE, outbox);
}

async function removeFromOutboxById(messageId) {
	ensureDataFilesExist();
	const outbox = await readJson(OUTBOX_FILE);
	const filtered = outbox.filter(m => m.id !== messageId);
	await writeJson(OUTBOX_FILE, filtered);
}

async function listOutbox() {
	ensureDataFilesExist();
	return await readJson(OUTBOX_FILE);
}

module.exports = {
	ensureDataFilesExist,
	saveMapping,
	getMapping,
	enqueueDelivery,
	removeFromOutboxById,
	listOutbox,
};


