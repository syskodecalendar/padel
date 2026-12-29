# BENEFIT Payment Gateway — frozen implementation

**Status:** Verified working against sandbox `hosted.htm` (2026-06-18).

Do **not** change these files without bank sign-off and a new sandbox E2E test:

| File | Role |
|------|------|
| `benefitEncryption.js` | JSON array → `encodeURIComponent` → AES-256-CBC, IV `PGKEYENCDECIVSPC`, uppercase hex |
| `BenefitGateway.js` | `trackId`, `responseURL`, `errorURL`, hosted POST body `[{ id: terminalId, trandata }]` |
| `benefitGatewayConfig.js` | Callback URL validation, `hostedRequestId` defaults to terminal ID |

**Plaintext shape (before encrypt):**

```json
[{
  "action": "1",
  "amt": "13.000",
  "currencycode": "048",
  "id": "<terminalId>",
  "password": "<password>",
  "trackId": "<trackId>",
  "responseURL": "https://.../benefit-gateway/response",
  "errorURL": "https://.../benefit-gateway/error",
  "udf1": "",
  "udf2": "",
  "udf3": "",
  "udf4": "",
  "udf5": ""
}]
```

**Amount:** `amountMinor / 100` → 3 decimal BHD string (matches booking quotes).

BenefitPay (popup) is a separate provider — see `BenefitPayGateway.js`.
