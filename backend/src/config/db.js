require('dotenv').config();
//usar a versão com promises pra poder usar async/await
const mysql = require('mysql2/promise'); 

// verifica se a variavel de ambiente DB_USE_SSL é igual a 'true'
const usarSSL = process.env.DB_SSL === 'true'; 

// criação do pool de ligações
const pool = mysql.createPool({
   host: process.env.DB_HOST || 'localhost', // onde o mySQL vai rodar 
   port: Number(process.env.DB_PORT) || 3306, // porta padrão do mySQL
   user: process.env.DB_USER || 'root', // utilizador padrão do mySQL
   password: process.env.DB_PASSWORD || '',
   database: process.env.DB_NAME || 'reconciliacao_financeira',
   waitForConnections: true,
   connectionLimit: 10, // permite até 10 ligações simultaneas para processamento rápido
   queueLimit: 0,
   enableKeepAlive: true, // mantem a ligação ativa
   keepAliveInitialDelay: 0, // tempo de espera antes de enviar o primeiro keep alive
   ...(usarSSL && {
      ssl: {
         minVersion: 'TLSv1.2', // versão mínima do TLS
         rejectUnauthorized: true // rejeita certificados não autorizados
      }
   })
});

// teste rápido de ligação ao iniciar ficheiro
pool.getConnection()
   .then(connection => {
      console.log(`Ligação à base de dados MySQL estabelecida com sucesso! (SSL: ${usarSSL ? 'ativo' : 'desativado'})`);
      connection.release(); // devolve a ligação a 'piscina' pra não prender ela
   })
   .catch(err => {
      console.error('Erro: não foi possível ligar a base de dados.', err.message);
   });

// exportando a pool pra ser usado em outros ficheiros da API
module.exports = pool;