import { EazyGateway, initMpgsHostedCheckout } from "./EazyGateway.js";
import { isEazyApplePayEnabled } from "../config/eazyGatewayConfig.js";

export class EazyApplePayGateway extends EazyGateway {
  get provider() {
    return "APPLE_PAY";
  }

  async init(input) {
    if (!isEazyApplePayEnabled()) {
      throw new Error("Apple Pay is not configured");
    }
    return initMpgsHostedCheckout(input);
  }
}

export const applePayGateway = new EazyApplePayGateway();
