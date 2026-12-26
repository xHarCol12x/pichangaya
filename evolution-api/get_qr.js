const fs = require('fs');

const apiKey = process.env.EVOLUTION_API_KEY;
if (!apiKey) {
    console.error('EVOLUTION_API_KEY environment variable is required');
    process.exit(1);
}

const apiUrl = (process.env.EVOLUTION_API_URL || 'http://localhost:8080').replace(/\/$/, '');

fetch(`${apiUrl}/instance/connect/CanchaBot`, {
    method: 'GET',
    headers: {
        apikey: apiKey,
    },
})
    .then((r) => r.json())
    .then((d) => {
        const base64Qr = d.base64 || (d.qrcode && d.qrcode.base64);
        if (base64Qr) {
            fs.writeFileSync(
                'qr.html',
                `<!DOCTYPE html><html><body><h1>Escanea este QR con tu WhatsApp</h1><img src="${base64Qr}" /></body></html>`,
            );
            console.log('QR Code generated and saved to qr.html');
        } else {
            console.log('No QR code returned:', d);
        }
    })
    .catch(console.error);
