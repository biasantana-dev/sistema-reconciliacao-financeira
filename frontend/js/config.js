const isLocal =
   window.location.hostname === 'localhost' ||
   window.location.hostname === '127.0.0.1';

export const API_BASE_URL = isLocal
   ? 'http://localhost:3000'
   : 'https://api-recon-bia-a2a3d6cedpe2bhd8.spaincentral-01.azurewebsites.net';