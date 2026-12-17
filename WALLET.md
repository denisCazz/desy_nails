# Tessera fedeltà Apple Wallet

La cliente si iscrive da **/tessera** e aggiunge la tessera ad Apple Wallet.
Ogni appuntamento segnato come **completato** aggiunge un timbro; dal pannello
**Admin → Tessere** si possono aggiungere/togliere timbri, segnare il premio
consegnato e mandare un messaggio a tutte le clienti.

Notifiche sul telefono (arrivano solo se la tessera è nel Wallet):

- **Promemoria**: il giorno prima di un appuntamento *confermato* (tra le 9 e le 20).
- **Appuntamento**: quando una richiesta arriva, viene confermata o spostata.
- **Timbri**: a ogni nuovo timbro.
- **Refill**: dopo N giorni (default 21) dall'ultima visita, se non c'è un nuovo appuntamento.
- **Messaggi**: quelli inviati a mano dal pannello.

Vicino all'orario dell'appuntamento la tessera compare anche sul blocco schermo.

## 1. Certificato (una volta sola, serve l'account Apple Developer)

1. developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** →
   *Pass Type IDs* → es. `pass.it.desynails.fedelta`.
2. Apri l'identificativo → **Create Certificate**. Genera la CSR da Accesso Portachiavi
   (Assistente certificato → Richiedi un certificato da un'autorità di certificazione,
   salvata su disco), caricala e scarica `pass.cer`.
3. Doppio clic su `pass.cer`, poi in Accesso Portachiavi esportalo (con la chiave) come
   `pass.p12` con una password.
4. Scarica il certificato intermedio Apple **WWDR G4**:
   https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer
5. Converti in PEM e codifica in base64 (una riga, comoda per Coolify):

```bash
openssl pkcs12 -legacy -in pass.p12 -clcerts -nokeys -out pass-cert.pem
openssl pkcs12 -legacy -in pass.p12 -nocerts -out pass-key.pem   # chiede una passphrase per la chiave
openssl x509 -inform der -in AppleWWDRCAG4.cer -out wwdr.pem
base64 -i pass-cert.pem | tr -d '\n'   # → APPLE_PASS_CERT
base64 -i pass-key.pem | tr -d '\n'    # → APPLE_PASS_KEY
base64 -i wwdr.pem | tr -d '\n'        # → APPLE_WWDR_CERT
```

6. Variabili d'ambiente: `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID` (Membership → Team ID),
   le tre sopra e `APPLE_PASS_KEY_PASSPHRASE` (la passphrase della chiave del punto 5).

Non mettere mai `.p12`/`.pem` nel repository.

## 2. Database

Le tabelle (`sql/005_loyalty.sql`) si creano da sole al deploy: all'avvio il container
applica i file di `sql/` non ancora eseguiti e li registra in `schema_migrations`.
Nei log cercare `[migrazioni]`. In locale: `npm run db:apply`.

I file già applicati non vengono rieseguiti: per cambiare il database aggiungere un nuovo
file numerato (es. `006_...sql`), scritto in modo che si possa rilanciare se si interrompe.

## Note

- Aggiornamenti e notifiche richiedono `APP_URL` in **https** (Apple chiama
  `APP_URL/api/wallet/v1/...`). In locale la tessera si scarica ma non si aggiorna.
- Il lavoro periodico (promemoria, refill, pulizia) gira ogni 10 minuti dentro l'app
  (`src/instrumentation.ts`). Con più istanze dell'app impostare `WALLET_SCHEDULER=off`
  su tutte tranne una.
- Il QR sulla tessera apre la scheda della cliente nel pannello admin (dopo il login).
