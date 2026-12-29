Apple Pay domain association files (committed):

  apple-developer-merchantid-domain-association.txt   ← Apple Merchant ID UI verifies this
  apple-developer-merchantid-domain-association       ← same contents (extensionless fallback)

After marketing deploy, confirm:

  https://padeltourclub.com/.well-known/apple-developer-merchantid-domain-association.txt

Then in Apple Developer → Merchant IDs → your merchant ID → Merchant Domains → Verify.

To enable the payment option on the API:

  EAZY_APPLE_PAY_ENABLED=true

(requires the same Eazy/MPGS credentials as card checkout).
