CREATE DATABASE IF NOT EXISTS reconciliacao_financeira
   DEFAULT CHARACTER SET utf8mb4
   DEFAULT COLLATE utf8mb4_unicode_ci;

USE reconciliacao_financeira;

-- tabela pai das remessas importadas
CREATE TABLE IF NOT EXISTS lotes_reconciliacao (
   id INT AUTO_INCREMENT PRIMARY KEY,
   arquivo_vendas VARCHAR(255) NOT NULL,
   arquivo_extrato VARCHAR(255) NOT NULL,
   total_vendas INT NOT NULL DEFAULT 0,
   total_extrato INT NOT NULL DEFAULT 0,
   criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- registros vindos dos CSV do sistema interno
CREATE TABLE IF NOT EXISTS vendas_sistema (
   id INT AUTO_INCREMENT PRIMARY KEY,
   id_lote INT NULL,
   id_pedido VARCHAR(100) NOT NULL UNIQUE, 
   data_venda DATE NOT NULL,
   valor_esperado DECIMAL(10, 2) NOT NULL,
   status_reconciliacao VARCHAR(30) NOT NULL DEFAULT 'PENDENTE',
   CONSTRAINT fk_vendas_lote
      FOREIGN KEY (id_lote) REFERENCES lotes_reconciliacao(id)
      ON DELETE CASCADE
) ENGINE=InnoDB;

-- registros vidos dos CSV do extrato bancário
CREATE TABLE IF NOT EXISTS extrato_bancario (
   id INT AUTO_INCREMENT PRIMARY KEY,
   id_lote INT NULL,
   codigo_transacao_banco VARCHAR(100) NOT NULL UNIQUE,
   data_compensacao DATE NOT NULL,
   valor_recebido DECIMAL(10, 2) NOT NULL,
   status_reconciliacao VARCHAR(30) NOT NULL DEFAULT 'PENDENTE',
   CONSTRAINT fk_extrato_lote
      FOREIGN KEY (id_lote) REFERENCES lotes_reconciliacao(id)
      ON DELETE CASCADE
) ENGINE=InnoDB;

-- resultado conciliado do motor de cruzamento 
CREATE TABLE IF NOT EXISTS resultado_reconciliacao (
   id INT AUTO_INCREMENT PRIMARY KEY,
   id_lote INT NULL,
   id_venda INT NULL,
   id_extrato INT NULL,
   tipo_resultado VARCHAR(50) NOT NULL,
   valor_diferenca DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
   CONSTRAINT fk_resultado_lote =
      FOREIGN KEY (id_lote) REFERENCES lotes_reconciliacao(id)
      ON DELETE CASCADE,
   CONSTRAINT fk_resultado_venda
      FOREIGN KEY (id_venda) REFERENCES vendas_sistema(id)
      ON DELETE CASCADE,
   CONSTRAINT fk_resultado_extrato
      FOREIGN KEY (id_extrato) REFERENCES extrato_bancario(id)
      ON DELETE CASCADE
) ENGINE=InnoDB;