/**
 * @typedef {object} PaymentInitInput
 * @property {string} [trackId]
 * @property {string} [referenceNumber]
 * @property {string} [paymentId]
 * @property {string} merchantOrderId
 * @property {number} amount
 * @property {bigint} amountMinor
 * @property {string} currencyCode
 * @property {string} customerId
 * @property {string} bookingId
 * @property {string|null} clubId
 * @property {string} correlationId
 */

/**
 * @typedef {object} ProcessedPaymentResult
 * @property {boolean} success
 * @property {boolean} [retryable]
 * @property {string} internalStatus
 * @property {string} providerStatus
 * @property {string} [referenceNumber]
 * @property {string} [trackId]
 * @property {Record<string, unknown>} [gatewayMetadata]
 * @property {Record<string, unknown>} [raw]
 * @property {number} [latencyMs]
 */

/**
 * @typedef {object} CheckoutInitResult
 * @property {"redirect"|"popup"} mode
 * @property {string} [redirectUrl]
 * @property {Record<string, string>} [formFields]
 * @property {Record<string, unknown>} [sessionParams]
 * @property {Record<string, unknown>} requestPayload
 */

/**
 * Payment gateway contract — implement per provider.
 *
 * @interface IPaymentGateway
 */
export class IPaymentGateway {
  /** @returns {string} */
  get provider() {
    throw new Error("Not implemented");
  }

  /** @param {PaymentInitInput} _input */
  async createPayment(_input) {
    throw new Error("Not implemented");
  }

  /** @param {PaymentInitInput & { paymentId?: string, referenceNumber?: string }} _ctx @returns {Promise<CheckoutInitResult>} */
  async init(_ctx) {
    throw new Error("Not implemented");
  }

  /** @param {PaymentInitInput & { paymentId?: string, referenceNumber?: string }} _ctx @returns {Promise<ProcessedPaymentResult>} */
  async verify(_ctx) {
    throw new Error("Not implemented");
  }

  /** @param {Record<string, unknown>} _body @returns {Promise<ProcessedPaymentResult>} */
  async processCallback(_body) {
    throw new Error("Not implemented");
  }

  /** @param {Record<string, unknown>} _body @returns {Promise<ProcessedPaymentResult>} */
  async processError(_body) {
    throw new Error("Not implemented");
  }

  /** @param {{ trackId?: string, referenceNumber?: string, paymentId?: string, amountMinor?: bigint, currencyCode?: string }} _input */
  async inquiry(_input) {
    return this.verify(_input);
  }
}
