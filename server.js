const http = require('http');
const fs = require('fs');

const server = http.createServer((req, res) => {
    // Pinapayagan ang frontend na makipag-usap sa backend nang walang CORS error
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // MODERNONG PARAAN: WHATWG URL API para walang Deprecation Warning, boi!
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
            
            // Diretso sa lokal mong 'mga-user.txt'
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
    } else {
        res.writeHead(404);
        res.end('Hindi nahanap ang page.');
    }
});

// Port 3000
server.listen(3000, () => {
    console.log('Ang Backend Server mo ay tumatakbo na sa http://localhost:3000');
});
