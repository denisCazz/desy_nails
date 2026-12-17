-- Tessera fedeltà Apple Wallet: tessere, timbri, dispositivi registrati per le notifiche.
-- Idempotente.

CREATE TABLE IF NOT EXISTS loyalty_cards (
  id VARCHAR(64) PRIMARY KEY,
  first_name VARCHAR(120) NOT NULL,
  last_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(64) NOT NULL,
  stamps INT NOT NULL DEFAULT 0,
  rewards_redeemed INT NOT NULL DEFAULT 0,
  auth_token VARCHAR(64) NOT NULL,
  -- Promemoria appuntamento (campo del pass con notifica) e prenotazione a cui si riferisce
  reminder_text VARCHAR(255) NOT NULL DEFAULT '',
  reminder_booking_id VARCHAR(64) NULL,
  -- "È ora del refill": testo e ultima visita completata per cui è già stato mandato
  nudge_text VARCHAR(255) NOT NULL DEFAULT '',
  nudge_booking_id VARCHAR(64) NULL,
  ip_hash VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_loyalty_email (email),
  UNIQUE KEY uq_loyalty_phone (phone),
  INDEX idx_loyalty_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loyalty_stamps (
  id VARCHAR(64) PRIMARY KEY,
  card_id VARCHAR(64) NOT NULL,
  delta INT NOT NULL,
  reason VARCHAR(32) NOT NULL,
  booking_id VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_loyalty_stamps_card FOREIGN KEY (card_id) REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  CONSTRAINT chk_loyalty_stamps_reason CHECK (reason IN ('booking', 'manual', 'redeem')),
  UNIQUE KEY uq_loyalty_stamps_booking (booking_id),
  INDEX idx_loyalty_stamps_card (card_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wallet_registrations (
  device_library_id VARCHAR(128) NOT NULL,
  serial VARCHAR(64) NOT NULL,
  push_token VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (device_library_id, serial),
  CONSTRAINT fk_wallet_reg_card FOREIGN KEY (serial) REFERENCES loyalty_cards(id) ON DELETE CASCADE,
  INDEX idx_wallet_reg_serial (serial)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
