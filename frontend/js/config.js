// verifica se tá rodando em localhost ou no Azure
const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

// exporta a URL base da API dependendo se tá em localhost ou no Azure
export const API_BASE_URL = isLocal ? 'http://localhost:3000' : 'https://SUA-API-NO-AZURE.azurewebsites.net';