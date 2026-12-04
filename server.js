const http = require('http');
const fs = require('fs');
const path = require('path');

const mimeTypes = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    const baseURL = `http://${req.headers.host}`;
    const reqUrl = new URL(req.url, baseURL);
    const pathname = reqUrl.pathname;

    // PARA SA SIGN UP / REGISTER
    if (pathname === '/register' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            const data = JSON.parse(body);
            const userLine = `${data.email}|${data.password}|${data.name}\n`;

            fs.appendFile('mga-user.txt', userLine, (err) => {
                if (err) {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: 'May error sa server.' }));
                } else {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, message: 'Rehistrado ka na, boi!' }));
                }
            });
        });
    }
    // PARA SA LOG IN
    else if (pathname === '/login' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            const data = JSON.parse(body);

            fs.readFile('mga-user.txt', 'utf8', (err, fileData) => {
                if (err && err.code !== 'ENOENT') {
                    res.writeHead(500, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: 'May error.' }));
                    return;
                }

                const users = fileData ? fileData.split('\n') : [];
                let nahanapBa = false;

                for (let user of users) {
                    const [savedEmail, savedPassword] = user.split('|');
                    if (savedEmail === data.email && savedPassword === data.password) {
                        nahanapBa = true;
                        break;
                    }
                }

                if (nahanapBa) {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, message: 'Pasok ka, boi!' }));
                } else {
                    res.writeHead(401, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: false, message: 'Maling email o password!' }));
                }
            });
        });
    }
    // PARA SA MGA HTML, CSS, JS, AT IMAGES
    else if (req.method === 'GET') {
        let filePath = pathname === '/' ? './index.html' : '.' + pathname;
        const extname = path.extname(filePath).toLowerCase();
        const contentType = mimeTypes[extname] || 'application/octet-stream';

        fs.readFile(filePath, (err, content) => {
            if (err) {
                if (err.code === 'ENOENT') {
                    res.writeHead(404, { 'Content-Type': 'text/plain' });
                    res.end('Hindi mahanap ang page.');
                } else {
                    res.writeHead(500);
                    res.end('May error sa server.');
                }
            } else {
                res.writeHead(200, { 'Content-Type': contentType });
                res.end(content);
            }
        });
    } else {
        res.writeHead(404);
        res.end('Hindi mahanap ang page.');
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Ang Backend Server mo ay tumatakbo na sa port ${PORT}`);
});
