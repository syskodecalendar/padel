/**
 * Patches Benefit InApp.open so hashedString is URL-encoded (required for checkout WebSocket).
 * Stock InApp.min.js concatenates hashedString raw, which breaks on commas/quotes.
 */

function isMobileUa() {
  return /mobile/i.test(navigator.userAgent || navigator.vendor || window.opera)
}

export function normalizeBenefitPaySessionParams(params) {
  const p = { ...(params ?? {}) }
  const secure = p.secure_hash ?? p.secureHash ?? ''
  p.secure_hash = secure
  p.secureHash = secure
  p.paymentType = p.paymentType || 'web'
  p.showResult = (p.showResult === true || p.showResult === 1 || p.showResult === '1') ? 1 : 0
  p.hideMobileQR = (p.hideMobileQR === true || p.hideMobileQR === 1 || p.hideMobileQR === '1') ? 1 : 0
  p.qr_timeout = p.qr_timeout ?? p.merchantTimeout ?? 300
  return p
}

function buildCheckoutIframeQuery(params) {
  const p = normalizeBenefitPaySessionParams(params)
  const parts = [
    `secure_hash=${encodeURIComponent(p.secure_hash)}`,
    `qr_timeout=${encodeURIComponent(p.qr_timeout)}`,
    `merchantId=${encodeURIComponent(p.merchantId)}`,
    `transactionAmount=${encodeURIComponent(p.transactionAmount)}`,
    `transactionCurrency=${encodeURIComponent(p.transactionCurrency)}`,
    `referenceNumber=${encodeURIComponent(p.referenceNumber)}`,
    `hashedString=${encodeURIComponent(p.hashedString ?? '')}`,
    `appId=${encodeURIComponent(p.appId)}`,
    `paymentType=${encodeURIComponent(p.paymentType)}`,
    `showResult=${encodeURIComponent(p.showResult)}`
  ]
  if (isMobileUa()) {
    parts.push(`hideMobileQR=${encodeURIComponent(p.hideMobileQR)}`)
  }
  return parts.join('&')
}

export function installBenefitPaySdkBridge() {
  const inApp = window.InApp
  if (!inApp?.open || inApp.__padelBridgeInstalled) return

  inApp.open = function openWithEncodedParams(sessionParams, onSuccess, onError, onClose) {
    inApp.successCallback = onSuccess
    inApp.errorCallback = onError
    inApp.closeCallback = onClose

    const endpoint = inApp.endpoint
    if (!endpoint) {
      throw new Error('BenefitPay SDK endpoint is not configured')
    }

    const mobile = isMobileUa()
    const innerHeight = mobile ? '100%' : '350px'
    const marginTop = mobile ? '0px' : '40px'
    const src = `${endpoint}/#/home?${buildCheckoutIframeQuery(sessionParams)}`
    const overlay = [
      "<div id='b_p' style='height: 100%!important;background-color: rgba(0,0,0,0.7)!important;",
      'position: fixed;overflow: auto;z-index:9999999999;top: 0;right: 0;bottom: 0;left: 0;',
      "box-sizing: border-box;border-radius: 0!important;'>",
      `<div style='margin: 0 auto;width: 768px;height: ${innerHeight};margin-top: ${marginTop};max-width: 100%;'>`,
      "<div style='position:relative;width:100%;height:100%;'>",
      `<iframe onload='InApp.onMyFrameLoad(this)' style='width: 100%;height: 100%;`,
      "border: 1px solid white !important;background-color:white !important;' ",
      `src='${src.replace(/'/g, '%27')}'></iframe>`,
      '</div></div></div>'
    ].join('')

    if (typeof window.jQuery === 'function') {
      window.jQuery('html').append(overlay)
    } else {
      const wrap = document.createElement('div')
      wrap.innerHTML = overlay
      document.documentElement.appendChild(wrap.firstElementChild)
    }
    return 'open'
  }

  inApp.__padelBridgeInstalled = true
}
